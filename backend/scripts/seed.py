"""Load the dataset. Safe to run again: existing rows are updated."""

import json
from pathlib import Path

from sqlalchemy import create_engine, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Dish, Restaurant

DATA = Path(__file__).parent.parent / "data"


def upsert(session: Session, model, rows: list[dict]) -> None:
    for start in range(0, len(rows), 1000):
        stmt = insert(model).values(rows[start : start + 1000])
        updates = {key: stmt.excluded[key] for key in rows[0] if key != "id"}
        session.execute(stmt.on_conflict_do_update(index_elements=["id"], set_=updates))


def main() -> None:
    engine = create_engine(get_settings().database_url)
    with Session(engine) as session, session.begin():
        for model, file in ((Restaurant, "restaurants.json"), (Dish, "dishes.json")):
            upsert(session, model, json.loads((DATA / file).read_text(encoding="utf-8")))
            print(model.__tablename__, session.scalar(select(func.count()).select_from(model)))


if __name__ == "__main__":
    main()
