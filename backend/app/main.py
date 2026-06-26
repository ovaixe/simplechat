"""FastAPI application: REST history endpoint + the chat websocket.

Two clean paths:
  * REST  ``GET /api/messages`` is the source of truth for history (initial
    load and scroll-up pagination).
  * WS    ``/ws`` carries only live events (new messages, typing, presence).

Keeping persistence on REST and "live" on the socket makes reconnects cheap and
each path easy to reason about.
"""

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .connection_manager import manager
from .database import Base, SessionLocal, engine, get_db
from .models import Message
from .schemas import MessageOut, message_event, presence_event, typing_event


@asynccontextmanager
async def lifespan(app: FastAPI):
    # No migration tooling for a demo — create tables on startup.
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="SimpleChat", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/api/messages", response_model=list[MessageOut])
def get_messages(
    before: int | None = Query(default=None, description="Return messages with id < before"),
    limit: int = Query(default=settings.history_page_size, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[Message]:
    """Return a page of history, oldest-first.

    We fetch the newest ``limit`` rows below the ``before`` cursor (descending),
    then reverse so the client can append them in natural reading order.
    """
    stmt = select(Message)
    if before is not None:
        stmt = stmt.where(Message.id < before)
    stmt = stmt.order_by(Message.id.desc()).limit(limit)

    rows = db.execute(stmt).scalars().all()
    return list(reversed(rows))


def _clean_text(raw: object) -> str | None:
    """Validate/normalise an incoming message body; None if unusable."""
    if not isinstance(raw, str):
        return None
    text = raw.strip()
    if not text:
        return None
    return text[:settings.max_message_length]


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    username = (websocket.query_params.get("username") or "").strip()
    if not username:
        # 1008 = policy violation; the client treats this as "fix your input".
        await websocket.close(code=1008)
        return
    username = username[:64]

    await manager.connect(websocket, username)
    # Announce the newly-updated roster to everyone, including the joiner.
    await manager.broadcast(presence_event(manager.online_users()))

    try:
        while True:
            data = await websocket.receive_json()
            event_type = data.get("type")

            if event_type == "message":
                text = _clean_text(data.get("text"))
                if text is None:
                    continue
                # Persist, then broadcast the stored row (with its real id).
                with SessionLocal() as db:
                    message = Message(username=username, text=text)
                    db.add(message)
                    db.commit()
                    db.refresh(message)
                    payload = message_event(message)
                await manager.broadcast(payload)

            elif event_type == "typing":
                is_typing = bool(data.get("isTyping"))
                # Typing is ephemeral and only interesting to other people.
                await manager.broadcast(
                    typing_event(username, is_typing), exclude=websocket
                )

    except WebSocketDisconnect:
        pass
    finally:
        await manager.disconnect(websocket, username)
        await manager.broadcast(presence_event(manager.online_users()))
