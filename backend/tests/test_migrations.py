from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlmodel import create_engine

BACKEND = Path(__file__).parents[1]


def test_migrations_match_the_models(tmp_path):
    """Fails when models.py changes without a new migration."""
    config = Config(BACKEND / "alembic.ini")
    config.attributes["engine"] = create_engine(f"sqlite:///{tmp_path}/test.db")
    command.upgrade(config, "head")
    command.check(config)
