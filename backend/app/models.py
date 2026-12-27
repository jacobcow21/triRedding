"""Database tables.

Everything is stored in SI units: metres, seconds, kilograms, grams. The website converts
for display. Every table a person owns has a user_id, and every query filters on it.
"""

import datetime as dt
from enum import StrEnum

from sqlalchemy import UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel


class Sport(StrEnum):
    swim = "swim"
    bike = "bike"
    run = "run"
    strength = "strength"


class Units(StrEnum):
    imperial = "imperial"
    metric = "metric"


class User(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str
    units: Units = Units.imperial


class Goal(SQLModel, table=True):
    """A race. The website counts down to the one furthest in the future."""

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True, ondelete="CASCADE")
    name: str
    location: str = ""
    date: dt.date
    swim_m: float
    bike_m: float
    run_m: float


class Workout(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True, ondelete="CASCADE")
    sport: Sport = Field(index=True)
    # The day on the athlete's own calendar, sent by the browser. Never worked out on the server.
    date: dt.date = Field(index=True)
    duration_s: int
    distance_m: float | None = None
    effort: int | None = None  # how hard it felt, 1 to 10
    carbs_g: float | None = None  # eaten or drunk during the session
    notes: str = ""
    is_sample: bool = Field(default=False, index=True)

    sets: list["StrengthSet"] = Relationship(
        back_populates="workout",
        cascade_delete=True,
        sa_relationship_kwargs={"order_by": "StrengthSet.position"},
    )


class StrengthSet(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    workout_id: int = Field(foreign_key="workout.id", index=True, ondelete="CASCADE")
    position: int
    exercise: str = Field(index=True)
    reps: int
    weight_kg: float

    workout: Workout = Relationship(back_populates="sets")


class NutritionDay(SQLModel, table=True):
    """What was eaten in a whole day. Fuel taken during a session is Workout.carbs_g."""

    __table_args__ = (UniqueConstraint("user_id", "date"),)

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True, ondelete="CASCADE")
    date: dt.date = Field(index=True)
    carbs_g: float
    protein_g: float
    fat_g: float
    is_sample: bool = Field(default=False, index=True)
