# triRedding

Tracks swim, bike, run and strength training toward a race, and shows the movement and the fuel behind it. The first race is Ironman 70.3 Northern California in Redding on May 23, 2027.

## Set up

You need Python 3.11 or newer, and Node 22.22.3 or newer (24.15 or newer if you're on 24).

**API**, in one terminal:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
alembic upgrade head             # creates the database
python -m app.seed               # adds your race and some made-up training
uvicorn app.main:app --reload    # http://localhost:8000/docs
```

**Website**, in a second terminal:

```bash
cd frontend
npm install
npm start                        # http://localhost:4200
```

After the first time, you only need the `source`, `uvicorn` and `npm start` lines.

## Use your own data

Press **Clear sample data** at the top of the site, then **Log session**. Clearing removes only the made-up rows. To skip them from the start, run `python -m app.seed --empty`.

Your training lives in `backend/triredding.db`. Git ignores that file, so copy it somewhere safe now and then.

## Check your changes

```bash
cd backend && ruff check . && pytest
cd frontend && npm test && npm run build
```

`CLAUDE.md` explains what each part does and the rules the code follows.
