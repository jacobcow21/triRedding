import datetime as dt
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlmodel import select

from app.deps import CurrentUser, SessionDep
from app.models import Sport, StrengthSet, Workout
from app.schemas import WorkoutIn, WorkoutOut

router = APIRouter(prefix="/workouts", tags=["workouts"])


@router.get("")
def list_workouts(
    session: SessionDep,
    user: CurrentUser,
    sport: Sport | None = None,
    start: dt.date | None = None,
    end: dt.date | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 50,
) -> list[WorkoutOut]:
    """Newest first."""
    query = select(Workout).where(Workout.user_id == user.id)
    if sport:
        query = query.where(Workout.sport == sport)
    if start:
        query = query.where(Workout.date >= start)
    if end:
        query = query.where(Workout.date <= end)
    rows = session.exec(query.order_by(Workout.date.desc(), Workout.id.desc()).limit(limit))
    return [WorkoutOut.model_validate(row) for row in rows]


@router.post("", status_code=201)
def create_workout(body: WorkoutIn, session: SessionDep, user: CurrentUser) -> WorkoutOut:
    workout = Workout(user_id=user.id, **body.model_dump(exclude={"sets"}))
    workout.sets = [
        StrengthSet(position=position, **s.model_dump()) for position, s in enumerate(body.sets)
    ]
    session.add(workout)
    session.commit()
    session.refresh(workout)
    return WorkoutOut.model_validate(workout)


@router.delete("/{workout_id}", status_code=204)
def delete_workout(workout_id: int, session: SessionDep, user: CurrentUser) -> None:
    workout = session.get(Workout, workout_id)
    # Same answer for "missing" and "someone else's", so ids can't be probed.
    if workout is None or workout.user_id != user.id:
        raise HTTPException(404, "Session not found")
    session.delete(workout)
    session.commit()
