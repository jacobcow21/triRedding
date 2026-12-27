"""Turns logged sessions into the numbers the charts draw. No database access in here."""

import datetime as dt
from collections.abc import Iterable

from app.models import Sport, Workout
from app.schemas import FuelingOut, LiftPoint, LongestOut, WeekOut

# Shorter sessions rarely need fuel, so they would only add noise to the fuelling chart.
FUELING_MIN_DURATION_S = 75 * 60


def monday_of(day: dt.date) -> dt.date:
    return day - dt.timedelta(days=day.weekday())


def weekly_totals(workouts: Iterable[Workout], start: dt.date, end: dt.date) -> list[WeekOut]:
    weeks: dict[tuple[dt.date, Sport], WeekOut] = {}
    week = monday_of(start)
    while week <= end:
        for sport in Sport:
            weeks[week, sport] = WeekOut(
                week_start=week, sport=sport, sessions=0, duration_s=0, distance_m=0
            )
        week += dt.timedelta(days=7)

    for workout in workouts:
        total = weeks.get((monday_of(workout.date), workout.sport))
        if total is None:
            continue
        total.sessions += 1
        total.duration_s += workout.duration_s
        total.distance_m += workout.distance_m or 0
    return list(weeks.values())


def longest_by_sport(workouts: Iterable[Workout]) -> list[LongestOut]:
    best: dict[Sport, Workout] = {}
    for workout in workouts:
        if workout.distance_m is None:
            continue
        current = best.get(workout.sport)
        if current is None or workout.distance_m > current.distance_m:
            best[workout.sport] = workout
    return [
        LongestOut(sport=sport, date=best[sport].date, distance_m=best[sport].distance_m)
        for sport in Sport
        if sport in best
    ]


def top_sets(workouts: Iterable[Workout]) -> list[LiftPoint]:
    best: dict[tuple[dt.date, str], LiftPoint] = {}
    for workout in workouts:
        for s in workout.sets:
            key = (workout.date, s.exercise)
            current = best.get(key)
            if current is None or (s.weight_kg, s.reps) > (current.weight_kg, current.reps):
                best[key] = LiftPoint(
                    date=workout.date, exercise=s.exercise, weight_kg=s.weight_kg, reps=s.reps
                )
    return sorted(best.values(), key=lambda point: (point.exercise, point.date))


def fueling(workouts: Iterable[Workout]) -> list[FuelingOut]:
    """Long endurance sessions where carbs were logged. A logged zero counts; a blank doesn't."""
    return [
        FuelingOut(
            workout_id=w.id,
            date=w.date,
            sport=w.sport,
            duration_s=w.duration_s,
            carbs_g=w.carbs_g,
            carbs_g_per_hour=round(w.carbs_g / (w.duration_s / 3600), 1),
        )
        for w in sorted(workouts, key=lambda w: w.date)
        if w.sport != Sport.strength
        and w.carbs_g is not None
        and w.duration_s >= FUELING_MIN_DURATION_S
    ]
