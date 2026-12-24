from sqlalchemy import create_engine

from alembic import context
from app.config import get_settings
from app.models import Base


def is_ours(name: str | None, type_: str, _) -> bool:
    """LangGraph creates and updates its own chat-memory tables."""
    return type_ != "table" or not name.startswith("checkpoint")


engine = create_engine(get_settings().database_url)
with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata, include_name=is_ours)
    with context.begin_transaction():
        context.run_migrations()
