from fastapi import APIRouter
from sqlmodel import func, select

from app.deps import CurrentUser, SessionDep
from app.models import Goal, NutritionDay, Workout
from app.schemas import GoalOut, MeOut

router = APIRouter(tags=["me"])


@router.get("/me")
def read_me(session: SessionDep, user: CurrentUser) -> MeOut:
    goal = session.exec(
        select(Goal).where(Goal.user_id == user.id).order_by(Goal.date.desc())
    ).first()
    training_since = session.exec(
        select(func.min(Workout.date)).where(Workout.user_id == user.id)
    ).one()
    has_sample_data = any(
        session.exec(select(table.id).where(table.user_id == user.id, table.is_sample)).first()
        for table in (Workout, NutritionDay)
    )
    return MeOut(
        name=user.name,
        units=user.units,
        goal=GoalOut.model_validate(goal) if goal else None,
        training_since=training_since,
        has_sample_data=has_sample_data,
    )


@router.delete("/sample-data", status_code=204)
def clear_sample_data(session: SessionDep, user: CurrentUser) -> None:
    """Deletes only rows made by app.seed. Anything the athlete logged stays."""
    for table in (Workout, NutritionDay):
        for row in session.exec(select(table).where(table.user_id == user.id, table.is_sample)):
            session.delete(row)
    session.commit()
