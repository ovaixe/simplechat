"""Application settings.

Kept tiny on purpose. The only knobs worth exposing for a demo are the
database URL (so SQLite -> Postgres is a one-line change) and the allowed
CORS origins for the dev frontend.
"""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # SQLAlchemy abstracts the backend, so pointing this at a Postgres URL
    # (e.g. postgresql+psycopg://...) is all it takes to switch databases.
    database_url: str = "sqlite:///./chat.db"

    # Origins allowed to call the API / open the websocket during development.
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # Hard cap on a single message length, enforced server-side.
    max_message_length: int = 2000

    # Default page size for history requests.
    history_page_size: int = 50

    class Config:
        env_file = ".env"


settings = Settings()
