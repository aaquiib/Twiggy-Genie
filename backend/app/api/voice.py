from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from app import hearing, voice
from app.api.deps import CurrentUser, RateLimit
from app.errors import ServiceError
from app.schemas import CallLanguage, HeardOut, SpeakIn

router = APIRouter(prefix="/api")


@router.post("/voice", tags=["chat"], dependencies=[Depends(RateLimit(60))])
async def speak(data: SpeakIn, user: CurrentUser) -> StreamingResponse:
    """Read a reply aloud. Streams raw 16-bit mono PCM at 24 kHz."""
    headers = {"Cache-Control": "no-store", "X-Accel-Buffering": "no"}
    return StreamingResponse(
        await voice.speak(user, data.text), media_type="application/octet-stream", headers=headers
    )


@router.post("/voice/hear", tags=["chat"], dependencies=[Depends(RateLimit(40))])
async def hear(request: Request, user: CurrentUser, language: CallLanguage) -> HeardOut:
    """Write down what was said. Takes raw 16-bit mono PCM at 16 kHz as the request body."""
    sound = bytearray()
    async for chunk in request.stream():
        sound += chunk
        if len(sound) > hearing.MAX_SECONDS * hearing.BYTES_PER_SECOND:
            raise ServiceError("BAD_SOUND", "That is too much sound at once.", status=413)
    return HeardOut(text=await hearing.hear(user, bytes(sound), language))
