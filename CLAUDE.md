# triRedding

## What

A website that tracks swim, bike, run and strength training toward a race. It also shows how each movement works (biomechanics) and how the training is fuelled (nutrition).

Two programs that only talk over HTTP:

- `backend/`: FastAPI, SQLModel, Alembic, SQLite. Python 3.11+.
- `frontend/`: Angular 22 with standalone components and signals. Charts are hand-drawn SVG, with d3 used only for scales and line paths.

```
backend/app/
  models.py            database tables
  schemas.py           what the API accepts and returns
  deps.py              get_current_user, the one place login will go
  routers/             one file per group of URLs, all under /api
  services/progress.py turns sessions into chart numbers, no database access
  biomech/             builds the movements: geometry, body proportions, library
  seed.py              the user, the race, and sample training
backend/migrations/    Alembic
frontend/src/app/
  core/                API access, types, units, dates
  charts/              bar chart, line chart, pool lanes, race meters
  movement/            the animated figure and its player
  pages/               one file per page
  shared/              the session table
```

| Page | Shows |
| --- | --- |
| `/` | Weeks to the race, every week of training as pool lanes, longest session against race distance |
| `/swim` `/bike` `/run` | Weekly distance, pace or speed, sessions, the movement. All three are `pages/endurance.ts` |
| `/strength` | Top set per lift, weekly sets, sessions, the squat |
| `/movement/:id` | The figure from the side or front, with joint angles in step |
| `/nutrition` | Daily carbs, protein and fat, plus carbs per hour in long sessions |
| `/log` | The form for a new session |

**Not built yet:** login, editing (sessions can only be added and deleted), changing the race or units on the site, imports from Garmin or Strava, targets, video capture, hosting.

## Why

Jacob is training for Ironman 70.3 Northern California in Redding (May 23, 2027) and wants one place for all of it. It's for him first, then for other people. That leads to four rules:

1. **Every row has an owner.** There's one user today, but every table a person owns has a `user_id` and every query filters on it. That way, adding accounts means changing `get_current_user` and not every route.
2. **Never pass off a model as a measurement.** The built-in movements are drawings of typical technique. Each one carries a `source` and a `source_note`, and the site shows the note. Sample training is marked `is_sample`, and the site says so.
3. **Movements are joint positions, not animations.** Pose estimation from video produces the same thing, so real footage can later use the same player and charts (`source: "capture"`).
4. **Nutrition is about fuel for training.** It records what was eaten. It has no calorie targets or weight goals, so ask Jacob before adding any.

## How

### Run

```bash
cd backend && source .venv/bin/activate && uvicorn app.main:app --reload   # port 8000
cd frontend && npm start                                                   # port 4200, sends /api to 8000
```

First-time setup is in `README.md`.

### Check before calling something done

```bash
cd backend && ruff format . && ruff check . && pytest
cd frontend && npm run format && npm test && npm run build
```

Then open the page you changed at desktop and phone width, in light and dark mode, and with no data.

### Rules

- **Units.** Store and send metres, seconds, kilograms and grams. Convert only in `core/units.ts`.
- **Dates.** A session's date is the athlete's calendar day, as `YYYY-MM-DD`. The browser sends it, and no API route works out "today". In the frontend use `core/dates.ts`, never `new Date('2026-12-21')`, which is the day before in Colorado.
- **Talking to the API.** Read with `api.read()` and change with `api.write()`, which refreshes whatever is on screen. Don't inject `HttpClient` in a page.
- **Types.** `schemas.py` and `core/models.ts` describe the same things. Change them together.
- **Colors.** Use the tokens in `styles.css`. Each sport keeps its color everywhere, and the four were checked together for contrast and color blindness.
- **Charts.** One vertical scale each. Every value must also be readable by keyboard and in the table under the chart.
- **Words on the site.** Plain and short, sentence case. Say what happened and what to do next.

### Common changes

**Add a field to a session:** `models.py`, then `alembic revision --autogenerate -m "add heart rate"`, read the new file, `alembic upgrade head`, then `schemas.py`, `core/models.ts` and `pages/log-session.ts`. A test fails if you skip the migration. Never delete the database to get past a schema change, because it holds real training.

**Add a movement:** in `biomech/library.py`, write a function that returns one frame for a phase from 0 to 1, and register it in `MOVEMENTS`. The page and the shared tests pick it up. Look at it from both sides, since a pose can pass every test and still look wrong.

**Add a route:** depend on `CurrentUser`, filter on `user.id`, and add it to `test_one_athlete_cannot_see_or_delete_anothers_data`.

### Before other people use it

1. Real login in `get_current_user`, and a way to create an account.
2. Postgres through `DATABASE_URL`. The code avoids SQLite-only features but hasn't been run on Postgres.
3. Hosting with the site and `/api` on one domain over HTTPS.
4. A way for people to export and delete everything they've logged.
