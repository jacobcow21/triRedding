from sqlmodel import select

from app.deps import get_current_user
from app.main import app
from app.models import StrengthSet, User
from app.seed import seed
from tests.conftest import TODAY

RIDE = {"sport": "bike", "date": "2026-12-19", "duration_s": 7200, "distance_m": 50000,
        "carbs_g": 90}  # fmt: skip
LIFT = {
    "sport": "strength",
    "date": "2026-12-18",
    "duration_s": 3000,
    "sets": [
        {"exercise": "Back squat", "reps": 5, "weight_kg": 90},
        {"exercise": "Back squat", "reps": 5, "weight_kg": 100},
        {"exercise": "Leg curl", "reps": 10, "weight_kg": 40},
    ],
}


def test_me_has_the_race(client):
    me = client.get("/api/me").json()
    assert me["goal"]["date"] == "2027-05-23"
    assert me["has_sample_data"] is False


def test_log_list_and_delete_a_session(client, session):
    created = client.post("/api/workouts", json=LIFT)
    assert created.status_code == 201
    assert [s["weight_kg"] for s in created.json()["sets"]] == [90, 100, 40]
    client.post("/api/workouts", json=RIDE)

    assert [w["sport"] for w in client.get("/api/workouts").json()] == ["bike", "strength"]
    assert len(client.get("/api/workouts?sport=bike").json()) == 1

    assert client.delete(f"/api/workouts/{created.json()['id']}").status_code == 204
    assert session.exec(select(StrengthSet)).all() == []


def test_sets_only_go_on_strength_sessions(client):
    assert client.post("/api/workouts", json=RIDE | {"sets": LIFT["sets"]}).status_code == 422
    assert client.post("/api/workouts", json=LIFT | {"distance_m": 5}).status_code == 422


def test_weekly_fills_empty_weeks(client):
    client.post("/api/workouts", json=RIDE)
    weeks = client.get("/api/progress/weekly?start=2026-12-07&end=2026-12-21").json()
    assert len(weeks) == 3 * 4  # three weeks, four sports
    bike = {w["week_start"]: w["duration_s"] for w in weeks if w["sport"] == "bike"}
    assert bike == {"2026-12-07": 0, "2026-12-14": 7200, "2026-12-21": 0}


def test_longest_lifts_and_fueling(client):
    client.post("/api/workouts", json=RIDE)
    client.post("/api/workouts", json=RIDE | {"distance_m": 60000, "duration_s": 3600})
    client.post("/api/workouts", json=LIFT)

    assert client.get("/api/progress/longest").json() == [
        {"sport": "bike", "date": "2026-12-19", "distance_m": 60000}
    ]
    squat = [p for p in client.get("/api/progress/lifts").json() if p["exercise"] == "Back squat"]
    assert [p["weight_kg"] for p in squat] == [100]
    # The one-hour ride is too short to count.
    assert [f["carbs_g_per_hour"] for f in client.get("/api/nutrition/fueling").json()] == [45]


def test_saving_a_nutrition_day_twice_replaces_it(client):
    url = "/api/nutrition/days/2026-12-20"
    client.put(url, json={"carbs_g": 300, "protein_g": 140, "fat_g": 70})
    client.put(url, json={"carbs_g": 350, "protein_g": 150, "fat_g": 80})
    days = client.get("/api/nutrition/days?start=2026-12-01&end=2026-12-31").json()
    assert [d["carbs_g"] for d in days] == [350]


def test_clearing_sample_data_keeps_real_sessions(client, session):
    seed(session, TODAY)
    client.post("/api/workouts", json=RIDE | {"notes": "mine"})
    assert client.get("/api/me").json()["has_sample_data"] is True

    assert client.delete("/api/sample-data").status_code == 204
    assert client.get("/api/me").json()["has_sample_data"] is False
    assert [w["notes"] for w in client.get("/api/workouts").json()] == ["mine"]


def test_one_athlete_cannot_see_or_delete_anothers_data(client, session):
    """The rule that has to hold before anyone else can use this. Add new routes here."""
    seed(session, TODAY)
    workout_id = client.get("/api/workouts").json()[0]["id"]

    stranger = User(name="Stranger")
    session.add(stranger)
    session.commit()
    app.dependency_overrides[get_current_user] = lambda: stranger

    span = "start=2026-01-01&end=2026-12-31"
    for path in (
        "/api/workouts",
        "/api/progress/longest",
        "/api/progress/lifts",
        "/api/nutrition/fueling",
        f"/api/nutrition/days?{span}",
    ):
        assert client.get(path).json() == [], path
    weekly = client.get(f"/api/progress/weekly?{span}").json()
    assert sum(w["sessions"] for w in weekly) == 0
    assert client.get("/api/me").json()["goal"] is None
    assert client.delete(f"/api/workouts/{workout_id}").status_code == 404
    client.delete("/api/sample-data")

    del app.dependency_overrides[get_current_user]
    assert len(client.get("/api/workouts").json()) > 0
