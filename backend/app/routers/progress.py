import datetime as dt

from fastapi import APIRouter, HTTPException
from sqlmodel import select

from app.deps import CurrentUser, SessionDep
from app.models import Sport, Workout
from app.schemas import LiftPoint, LongestOut, WeekOut
from app.services import progress

router = APIRouter(prefix="/progress", tags=["progress"])


@router.get("/weekly")
def weekly(start: dt.date, end: dt.date, session: SessionDep, user: CurrentUser) -> list[WeekOut]:
    if end < start:
        raise HTTPException(422, "end is before start")
    if (end - start).days > 3 * 366:
        raise HTTPException(422, "Ask for three years or less")
    rows = session.exec(
        select(Workout).where(
            Workout.user_id == user.id,
            Workout.date >= progress.monday_of(start),
            Workout.date <= end,
        )
    )
    return progress.weekly_totals(rows, start, end)


@router.get("/longest")
def longest(session: SessionDep, user: CurrentUser) -> list[LongestOut]:
    rows = session.exec(
        select(Workout).where(Workout.user_id == user.id, Workout.distance_m.is_not(None))
    )
    return progress.longest_by_sport(rows)


@router.get("/lifts")
def lifts(session: SessionDep, user: CurrentUser) -> list[LiftPoint]:
    rows = session.exec(
        select(Workout).where(Workout.user_id == user.id, Workout.sport == Sport.strength)
    )
    return progress.top_sets(rows)
