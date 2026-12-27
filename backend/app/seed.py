"""Creates the local user, their race, and made-up training to look at.

    python -m app.seed            # add the user, race and sample data if missing
    python -m app.seed --empty    # user and race only

Sample rows are marked is_sample, so "Clear sample data" on the website removes only them.
"""

import argparse
import datetime as dt
import random

from sqlmodel import Session, select

from app.db import engine
from app.models import Goal, NutritionDay, Sport, StrengthSet, User, Workout
from app.services.progress import monday_of

MILE = 1609.344
YARD = 0.9144
POUND = 0.45359237

RACE = {
    "name": "Ironman 70.3 Northern California",
    "location": "Redding, California",
    "date": dt.date(2027, 5, 23),
    "swim_m": 1.2 * MILE,
    "bike_m": 56 * MILE,
    "run_m": 13.1 * MILE,
}

WEEKS = 9
# Share of a normal week. The sixth is an easy one.
WEEK_LOAD = [0.80, 0.86, 0.92, 0.98, 1.04, 0.70, 1.06, 1.13, 1.20]

# exercise, starting weight in lb, lb added per week, reps
LIFTS = {
    "Push": [("Bench press", 135, 2.5, 6), ("Overhead press", 85, 1.25, 8)],
    "Pull": [("Barbell row", 125, 2.5, 8), ("Lat pulldown", 120, 2.5, 10)],
    "Legs": [("Back squat", 185, 5, 5), ("Romanian deadlift", 155, 5, 8)],
}


def sample_workouts(user_id: int, today: dt.date) -> list[Workout]:
    rng = random.Random(703)
    first_monday = monday_of(today) - dt.timedelta(weeks=WEEKS - 1)
    workouts: list[Workout] = []

    def log(week: int, weekday: int, sport: Sport, minutes: float, **extra) -> None:
        day = first_monday + dt.timedelta(weeks=week, days=weekday)
        if day < today:
            workouts.append(
                Workout(
                    user_id=user_id,
                    sport=sport,
                    date=day,
                    duration_s=round(minutes * 60),
                    is_sample=True,
                    **extra,
                )
            )

    def endurance(week, weekday, sport, distance_m, seconds_per_m, effort, notes, carbs=None):
        seconds = distance_m * seconds_per_m * rng.uniform(0.98, 1.02)
        carbs_g = round(carbs * seconds / 3600) if carbs is not None else None
        log(week, weekday, sport, seconds / 60, distance_m=round(distance_m), effort=effort,
            notes=notes, carbs_g=carbs_g)  # fmt: skip

    for week, load in enumerate(WEEK_LOAD):
        jitter = rng.uniform(0.96, 1.04)
        swim_pace = (128 - 1.6 * week) / (100 * YARD)
        endurance(week, 1, Sport.swim, round(1100 * load * jitter / 50) * 50 * YARD,
                  swim_pace, 5, "Drills and steady 100s")  # fmt: skip
        if week >= 3:
            endurance(week, 4, Sport.swim, round(1350 * load / 50) * 50 * YARD,
                      swim_pace * 1.02, 6, "Continuous swim")  # fmt: skip

        bike_speed = (16.4 + 0.18 * week) * MILE / 3600
        endurance(week, 2, Sport.bike, 11 * load * MILE, 1 / bike_speed, 6, "Indoor intervals")
        endurance(week, 5, Sport.bike, (17 + 2.1 * week) * min(load, 1.05) * MILE,
                  1 / (bike_speed * 0.97), 5, "Long ride", carbs=22 + 4 * week)  # fmt: skip

        run_pace = (9.3 - 0.06 * week) * 60 / MILE
        endurance(week, 1, Sport.run, 3.2 * load * MILE, run_pace * 1.04, 3, "Easy")
        endurance(week, 3, Sport.run, 4.0 * load * MILE, run_pace * 0.88, 8, "VO2 intervals")
        endurance(week, 6, Sport.run, (5.0 + 0.55 * week) * min(load, 1.05) * MILE,
                  run_pace * 1.06, 5, "Long run", carbs=10 + 4 * week)  # fmt: skip

        for weekday, (split, lifts) in zip((0, 2, 4), LIFTS.items(), strict=True):
            sets = []
            for exercise, start_lb, step_lb, reps in lifts:
                heavy = start_lb + step_lb * week - (10 if week == 5 else 0)
                for share in (0.85, 0.95, 1.0):
                    pounds = round(heavy * share / 2.5) * 2.5
                    sets.append((exercise, reps, pounds * POUND))
            log(week, weekday, Sport.strength, rng.uniform(44, 58), effort=7, notes=split,
                sets=[StrengthSet(position=i, exercise=e, reps=r, weight_kg=kg)
                      for i, (e, r, kg) in enumerate(sets)])  # fmt: skip
    return workouts


def sample_nutrition(user_id: int, today: dt.date, workouts: list[Workout]) -> list[NutritionDay]:
    rng = random.Random(56)
    minutes: dict[dt.date, float] = {}
    for w in workouts:
        minutes[w.date] = minutes.get(w.date, 0) + w.duration_s / 60
    days = []
    for back in range(28, 0, -1):
        day = today - dt.timedelta(days=back)
        if rng.random() < 0.07:
            continue  # a day nobody logged
        days.append(
            NutritionDay(
                user_id=user_id,
                date=day,
                carbs_g=round(270 + 1.5 * minutes.get(day, 0) + rng.uniform(-25, 25)),
                protein_g=round(rng.uniform(135, 165)),
                fat_g=round(rng.uniform(68, 92)),
                is_sample=True,
            )
        )
    return days


def seed(session: Session, today: dt.date, with_samples: bool = True) -> None:
    user = session.exec(select(User).order_by(User.id)).first()
    if user is None:
        user = User(name="Athlete")
        session.add(user)
        session.commit()
        session.refresh(user)
    if session.exec(select(Goal).where(Goal.user_id == user.id)).first() is None:
        session.add(Goal(user_id=user.id, **RACE))

    has_training = session.exec(select(Workout.id).where(Workout.user_id == user.id)).first()
    if with_samples and has_training is None:
        workouts = sample_workouts(user.id, today)
        session.add_all(workouts)
        logged = set(session.exec(select(NutritionDay.date).where(NutritionDay.user_id == user.id)))
        days = sample_nutrition(user.id, today, workouts)
        session.add_all([day for day in days if day.date not in logged])
    session.commit()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--empty", action="store_true", help="skip the made-up training")
    args = parser.parse_args()
    with Session(engine) as db:
        seed(db, dt.date.today(), with_samples=not args.empty)
    print("Ready.")
