import datetime as dt

from fastapi import APIRouter
from sqlmodel import select

from app.deps import CurrentUser, SessionDep
from app.models import NutritionDay, Workout
from app.schemas import FuelingOut, NutritionDayIn, NutritionDayOut
from app.services import progress

router = APIRouter(prefix="/nutrition", tags=["nutrition"])


@router.get("/days")
def list_days(
    start: dt.date, end: dt.date, session: SessionDep, user: CurrentUser
) -> list[NutritionDayOut]:
    """Oldest first. Days with nothing logged are left out rather than returned as zero."""
    rows = session.exec(
        select(NutritionDay)
        .where(
            NutritionDay.user_id == user.id, NutritionDay.date >= start, NutritionDay.date <= end
        )
        .order_by(NutritionDay.date)
    )
    return [NutritionDayOut.model_validate(row) for row in rows]


@router.put("/days/{day}")
def save_day(
    day: dt.date, body: NutritionDayIn, session: SessionDep, user: CurrentUser
) -> NutritionDayOut:
    """Creates the day, or replaces it if it was already logged."""
    row = session.exec(
        select(NutritionDay).where(NutritionDay.user_id == user.id, NutritionDay.date == day)
    ).first() or NutritionDay(user_id=user.id, date=day, **body.model_dump())
    row.sqlmodel_update(body.model_dump())
    row.is_sample = False
    session.add(row)
    session.commit()
    session.refresh(row)
    return NutritionDayOut.model_validate(row)


@router.get("/fueling")
def fueling(session: SessionDep, user: CurrentUser) -> list[FuelingOut]:
    """Carbs per hour for sessions of 75 minutes or more."""
    rows = session.exec(
        select(Workout).where(Workout.user_id == user.id, Workout.carbs_g.is_not(None))
    )
    return progress.fueling(rows)
