# Orbit Workspace

[**Open live demo**](https://orbit-workspace-qrz4.onrender.com/board) | [Overview](https://orbit-workspace-qrz4.onrender.com/) | [Delivery insights](https://orbit-workspace-qrz4.onrender.com/insights)

A full-stack portfolio workspace built with FastAPI, SQLAlchemy, SQLite, Alembic, Jinja, Bootstrap and vanilla JavaScript. Explore the overview, task board, calendar, delivery timeline, team, delivery insights and activity feed.

## Screenshots

![Orbit workspace overview](docs/screenshots/overview.png)

<table>
  <tr>
    <td><strong>Task board</strong></td>
    <td><strong>Delivery insights</strong></td>
  </tr>
  <tr>
    <td><a href="docs/screenshots/board.png"><img src="docs/screenshots/board.png" alt="Orbit task board" width="420"></a></td>
    <td><a href="docs/screenshots/insights.png"><img src="docs/screenshots/insights.png" alt="Orbit delivery insights" width="420"></a></td>
  </tr>
</table>

## Explore the demo

- Create, edit, delete and move tasks on the board.
- Select calendar dates to view the agenda or add a task.
- Explore delivery insights with 7-, 30- and 90-day completion trends, team workload and upcoming deadlines.
- Start the guided tour from the header or search pages and tasks with Ctrl/Cmd + K.
- Reset the current workspace from the header to restore sample tasks and activity.

## Architecture

```text
main.py                 FastAPI application factory and startup migrations
orbit/
  database.py           SQLite engine and sessions
  models.py             Workspace, task and activity tables
  schemas.py            Pydantic request and response models
  routes.py             Page and API controllers
  services.py           Workspace rules and delivery calculations
templates/              Jinja views
static/                 Browser UI and animations
migrations/             Alembic migration history
tests/                  API and persistence tests
render.yaml             Render free web service blueprint
```

Each browser stores a demo workspace ID in local storage. Tasks and activity are saved in SQLite under that ID. Clearing browser storage makes the previous workspace inaccessible from that browser. The demo has no accounts. Avoid entering personal information.

## Run locally

Python 3.12 is recommended. In PowerShell, from this folder

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe app.py
```

Open http://127.0.0.1:3000 if the browser does not open automatically. Use `--port 3001` or `--no-browser` as needed. The first startup applies migrations and creates `orbit.sqlite3`. The optional `ORBIT_DB_PATH` environment variable selects another SQLite file. The previous `demo.sqlite` file is not used or modified.

Interactive API documentation is at http://127.0.0.1:3000/docs.

## Tests

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

GitHub Actions runs the tests on pushes and pull requests. Tests use temporary SQLite databases.

## Deploy on Render

1. Put this project in a Git repository, excluding local databases and virtual environments.
2. In Render, create a Blueprint using the repository containing `render.yaml`.
3. Review the free web service plan and deploy. No separate database service is required.
4. Open the service URL after deployment. The app applies migrations at startup and Render checks `/healthz`.

For a manual web service, use `pip install -r requirements.txt` as the build command and `uvicorn main:app --host 0.0.0.0 --port $PORT` as the start command.

Render's free web service has an ephemeral filesystem. SQLite changes are lost when the service restarts, redeploys or spins down. Each returning browser gets fresh sample data on its next visit after a reset of the filesystem. Local SQLite files persist normally. Free web services can take about a minute to wake after idling. See https://render.com/docs/free for current limits.
