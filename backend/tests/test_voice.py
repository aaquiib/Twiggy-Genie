import json

import httpx
import pytest
import websockets

from app import hearing, voice
from app.config import get_settings


@pytest.fixture
async def rumik(monkeypatch):
    """A stand-in for Rumik that plays back a script and records what it was asked to say."""
    asked, script = [], [b"\x01\x00", b"\x02\x00", {"type": "done"}]

    async def play(socket):
        asked.append(json.loads(await socket.recv()))
        for message in script:
            await socket.send(message if isinstance(message, bytes) else json.dumps(message))

    async with websockets.serve(play, "127.0.0.1", 0) as server:
        port = server.sockets[0].getsockname()[1]

        async def open_session(text):
            return f"ws://127.0.0.1:{port}"

        monkeypatch.setattr(voice, "_open_session", open_session)
        monkeypatch.setattr(voice, "allowance", voice.Allowance())
        monkeypatch.setattr(get_settings(), "rumik_api_key", "test")
        yield asked, script


async def test_a_reply_is_read_aloud(rumik, make_user):
    client = await make_user()
    reply = await client.post("/api/voice", json={"text": "**Pav Bhaji** for ₹120 😋"})
    assert reply.status_code == 200
    assert reply.content == b"\x01\x00\x02\x00"
    asked, _ = rumik
    assert asked == [{"text": "Pav Bhaji for ₹120.", **voice.VOICE}]


async def test_a_failure_before_any_sound_is_an_error(rumik, make_user):
    _, script = rumik
    script[:] = [{"error": True, "code": "GENERATION_ERROR"}]
    reply = await (await make_user()).post("/api/voice", json={"text": "Hello"})
    assert (reply.status_code, reply.json()["error"]["code"]) == (502, "VOICE_FAILED")


async def test_voice_needs_a_login_a_key_and_words(rumik, make_user, anonymous, monkeypatch):
    assert (await anonymous.post("/api/voice", json={"text": "Hello"})).status_code == 401
    client = await make_user()
    assert (await client.post("/api/voice", json={"text": "😋"})).status_code == 422
    monkeypatch.setattr(get_settings(), "rumik_api_key", None)
    assert (await client.post("/api/voice", json={"text": "Hello"})).status_code == 503


async def test_one_user_cannot_use_up_the_voice(rumik, make_user, monkeypatch):
    monkeypatch.setattr(get_settings(), "voice_characters_per_user", 100)
    greedy, other = await make_user(), await make_user()
    assert (await greedy.post("/api/voice", json={"text": "Hello"})).status_code == 200
    refused = await greedy.post("/api/voice", json={"text": "Hello"})
    assert (refused.status_code, refused.json()["error"]["code"]) == (429, "VOICE_LIMIT")
    assert (await other.post("/api/voice", json={"text": "Hello"})).status_code == 200


@pytest.mark.parametrize(
    ("written", "said"),
    [
        ("Options:\n\n- **Idli** for ₹120\n- Poha", "Options: Idli for ₹120. Poha."),
        ("2 x Masala Dosa, 1 × Chai", "2 Masala Dosa, 1 Chai."),
        ("[happy] <laugh> Done!", "happy laugh Done!"),
        ("हाँ, ऑर्डर हो गया।", "हाँ, ऑर्डर हो गया।"),
    ],
)
def test_text_is_cleaned_for_speech(written, said):
    assert voice.spoken(written) == said


def test_long_text_is_cut_at_a_sentence():
    said = voice.spoken("This is one sentence. " * 60)
    assert len(said) <= voice.MAX_CHARACTERS and said.endswith("sentence.")


ONE_SECOND = b"\x01\x00" * hearing.SAMPLE_RATE
HEAR = "/api/voice/hear?language=hinglish"


@pytest.fixture
def listeners(monkeypatch):
    """Stand-ins for Groq and OpenAI. Each answers with its reply, or fails if that is a number."""
    replies, asked = {"groq": groq_reply("Make it two."), "openai": {"text": "Haan."}}, []

    async def post(url, *, headers, data, files, timeout):
        name = "groq" if "groq" in url else "openai"
        asked.append((name, data))
        reply, request = replies[name], httpx.Request("POST", url)
        if isinstance(reply, int):
            return httpx.Response(reply, request=request)
        return httpx.Response(200, json=reply, request=request)

    monkeypatch.setattr(hearing.http, "post", post)
    monkeypatch.setattr(hearing, "allowance", voice.Allowance())
    settings = {"groq_api_key": "test", "llm_model": "openai:test", "llm_api_key": "test"}
    for name, value in {**settings, "llm_base_url": None}.items():
        monkeypatch.setattr(get_settings(), name, value)
    return replies, asked


def groq_reply(text, no_speech_prob=0.01, avg_logprob=-0.2):
    part = {"text": text, "no_speech_prob": no_speech_prob, "avg_logprob": avg_logprob}
    return {"text": text, "segments": [part]}


async def test_speech_becomes_text(listeners, make_user, anonymous):
    client = await make_user()
    reply = await client.post(HEAR, content=ONE_SECOND)
    assert (reply.status_code, reply.json()) == (200, {"text": "Make it two."})
    [(name, options)] = listeners[1]
    assert (name, options["language"]) == ("groq", "hi")
    assert (await anonymous.post(HEAR, content=ONE_SECOND)).status_code == 401


async def test_openai_listens_when_groq_is_busy(listeners, make_user):
    replies, asked = listeners
    replies["groq"] = 429
    client = await make_user()
    assert (await client.post(HEAR, content=ONE_SECOND)).json() == {"text": "Haan."}
    assert [name for name, _ in asked] == ["groq", "openai"]
    replies["openai"] = 500
    reply = await client.post(HEAR, content=ONE_SECOND)
    assert (reply.status_code, reply.json()["error"]["code"]) == (502, "HEARING_FAILED")


async def test_noise_is_not_taken_for_words(listeners, make_user):
    replies, _ = listeners
    client = await make_user()
    for noise in [
        groq_reply("Thank you.", no_speech_prob=0.9),
        groq_reply("Haan.", 0.1, -1.5),
        groq_reply(" झाल", 0.47),
    ]:
        replies["groq"] = noise
        assert (await client.post(HEAR, content=ONE_SECOND)).json() == {"text": ""}
    replies["groq"], replies["openai"] = 429, {"text": "नमस्ते"}  # OpenAI repeating its hint
    assert (await client.post(HEAR, content=ONE_SECOND)).json() == {"text": ""}


@pytest.mark.parametrize(
    ("heard", "text"),
    [
        ("...", ""),
        ("뿌리게.", ""),
        (" हाँ, ऑर्डर कर दो।", "हाँ, ऑर्डर कर दो।"),
        ("₹200 ke andar dosa", "₹200 ke andar dosa"),
    ],
)
def test_only_expected_letters_count_as_words(heard, text):
    assert hearing.clean(heard) == text


async def test_hearing_refuses_bad_sound_and_needs_a_key(listeners, make_user, monkeypatch):
    client = await make_user()
    for sound, status in [(b"", 422), (b"\x01" * 9999, 422), (ONE_SECOND * 27, 413)]:
        assert (await client.post(HEAR, content=sound)).status_code == status
    monkeypatch.setattr(get_settings(), "groq_api_key", None)
    monkeypatch.setattr(get_settings(), "llm_model", "groq:test")
    assert (await client.post(HEAR, content=ONE_SECOND)).status_code == 503


async def test_one_user_cannot_use_up_the_listening(listeners, make_user, monkeypatch):
    monkeypatch.setattr(get_settings(), "hearing_seconds_per_user", 1)
    client = await make_user()
    assert (await client.post(HEAR, content=ONE_SECOND)).status_code == 200
    assert (await client.post(HEAR, content=ONE_SECOND)).status_code == 429
    other = await make_user()
    assert (await other.post(HEAR, content=ONE_SECOND)).status_code == 200
