from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app import voice
from app.api.deps import CurrentUser, RateLimit
from app.schemas import SpeakIn

router = APIRouter(prefix="/api")


@router.post("/voice", tags=["chat"], dependencies=[Depends(RateLimit(20))])
async def speak(data: SpeakIn, user: CurrentUser) -> StreamingResponse:
    """Read a reply aloud. Streams raw 16-bit mono PCM at 24 kHz."""
    headers = {"Cache-Control": "no-store", "X-Accel-Buffering": "no"}
    return StreamingResponse(
        await voice.speak(user, data.text), media_type="application/octet-stream", headers=headers
    )
