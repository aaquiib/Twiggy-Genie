import json

import pytest
import websockets

from app import voice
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
