"""What the API accepts and returns. Mirror any change in frontend/src/app/core/models.ts."""

import datetime as dt

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models import Sport, Units


class GoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    location: str
    date: dt.date
    swim_m: float
    bike_m: float
    run_m: float


class MeOut(BaseModel):
    name: str
    units: Units
    goal: GoalOut | None
    training_since: dt.date | None  # date of the first logged session
    has_sample_data: bool


class SetIn(BaseModel):
    exercise: str = Field(min_length=1, max_length=80)
    reps: int = Field(ge=1, le=200)
    weight_kg: float = Field(ge=0, le=1000)


class SetOut(SetIn):
    model_config = ConfigDict(from_attributes=True)


class WorkoutIn(BaseModel):
    sport: Sport
    date: dt.date
    duration_s: int = Field(gt=0, le=24 * 3600)
    distance_m: float | None = Field(default=None, gt=0, le=1_000_000)
    effort: int | None = Field(default=None, ge=1, le=10)
    carbs_g: float | None = Field(default=None, ge=0, le=2000)
    notes: str = Field(default="", max_length=2000)
    sets: list[SetIn] = Field(default=[], max_length=100)

    @model_validator(mode="after")
    def sets_belong_to_strength(self):
        if self.sets and self.sport != Sport.strength:
            raise ValueError("Only strength sessions can have sets")
        if self.distance_m is not None and self.sport == Sport.strength:
            raise ValueError("Strength sessions don't have a distance")
        return self


class WorkoutOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sport: Sport
    date: dt.date
    duration_s: int
    distance_m: float | None
    effort: int | None
    carbs_g: float | None
    notes: str
    is_sample: bool
    sets: list[SetOut]


class WeekOut(BaseModel):
    """One sport in one week. Weeks start on Monday; weeks with no training are included."""

    week_start: dt.date
    sport: Sport
    sessions: int
    duration_s: int
    distance_m: float


class LongestOut(BaseModel):
    sport: Sport
    date: dt.date
    distance_m: float


class LiftPoint(BaseModel):
    """The heaviest set of one exercise on one day."""

    date: dt.date
    exercise: str
    weight_kg: float
    reps: int


class NutritionDayIn(BaseModel):
    carbs_g: float = Field(ge=0, le=3000)
    protein_g: float = Field(ge=0, le=1000)
    fat_g: float = Field(ge=0, le=1000)


class NutritionDayOut(NutritionDayIn):
    model_config = ConfigDict(from_attributes=True)

    date: dt.date
    is_sample: bool


class FuelingOut(BaseModel):
    workout_id: int
    date: dt.date
    sport: Sport
    duration_s: int
    carbs_g: float
    carbs_g_per_hour: float
