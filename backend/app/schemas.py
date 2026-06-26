"""Pydantic schemas and WebSocket payload builders.

REST responses are validated through ``MessageOut``. The websocket protocol is
plain JSON dicts with a ``type`` discriminator; the small builder functions
below keep the wire format in one place so the client and server can't drift.
"""

from datetime import datetime, timezone

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_serializer


def iso_utc(value: datetime) -> str:
    """Serialize a datetime as ISO-8601 with an explicit UTC offset.

    SQLite doesn't preserve tzinfo, so values read back are naive. We treat
    those as UTC (which is how they were written) and emit an offset, so the
    browser parses them unambiguously instead of assuming local time.
    """
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat()


class MessageOut(BaseModel):
    """A persisted chat message, as returned over REST and the socket."""

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: int
    username: str
    text: str
    # Read from the ORM's ``created_at`` attribute, serialize as ``createdAt``.
    createdAt: datetime = Field(
        validation_alias=AliasChoices("createdAt", "created_at")
    )

    @field_serializer("createdAt")
    def _serialize_created_at(self, value: datetime) -> str:
        return iso_utc(value)


def message_event(message) -> dict:
    """Build a ``message`` websocket event from a Message row."""
    return {
        "type": "message",
        "id": message.id,
        "username": message.username,
        "text": message.text,
        "createdAt": iso_utc(message.created_at),
    }


def typing_event(username: str, is_typing: bool) -> dict:
    return {"type": "typing", "username": username, "isTyping": is_typing}


def presence_event(users: list[str]) -> dict:
    return {"type": "presence", "users": users}
