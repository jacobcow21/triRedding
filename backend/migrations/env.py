from logging.config import fileConfig

from alembic import context
from sqlmodel import SQLModel

import app.models  # noqa: F401  (registers the tables)
from app.db import engine

fileConfig(context.config.config_file_name, disable_existing_loggers=False)


def set_foreign_keys(connection, state: str) -> None:
    if connection.dialect.name == "sqlite":
        connection.exec_driver_sql(f"PRAGMA foreign_keys={state}")
        connection.commit()


# Tests pass their own engine in; everything else uses the app's.
with context.config.attributes.get("engine", engine).connect() as connection:
    # Batch mode drops and rebuilds tables, the only way SQLite can alter most columns. With
    # foreign keys on, dropping "workout" would cascade and delete every strength set.
    set_foreign_keys(connection, "OFF")
    context.configure(
        connection=connection, target_metadata=SQLModel.metadata, render_as_batch=True
    )
    with context.begin_transaction():
        context.run_migrations()
    set_foreign_keys(connection, "ON")
