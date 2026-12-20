from contextlib import asynccontextmanager

from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi import HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from orbit.database import ROOT, create_database
from orbit.routes import api, pages


def create_app(database_url=None, migrate=True):
    engine, sessions = create_database(database_url)

    @asynccontextmanager
    async def lifespan(app):
        if migrate:
            config = Config(str(ROOT / "alembic.ini"))
            config.set_main_option("script_location", str(ROOT / "migrations"))
            with engine.begin() as connection:
                config.attributes["connection"] = connection
                command.upgrade(config, "head")
        yield
        engine.dispose()

    root_app = FastAPI(title="Orbit Workspace", lifespan=lifespan)
    root_app.state.sessions = sessions
    root_app.state.engine = engine
    root_app.include_router(pages)
    root_app.include_router(api)
    root_app.mount("/static", StaticFiles(directory=str(ROOT / "static")), name="static")

    @root_app.get("/favicon.ico", include_in_schema=False)
    def favicon():
        return FileResponse(ROOT / "static" / "favicon.ico", media_type="image/vnd.microsoft.icon")

    @root_app.get("/healthz", include_in_schema=False)
    def health():
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))
        except SQLAlchemyError:
            raise HTTPException(status_code=503, detail="Database unavailable.") from None
        return {"status": "ok"}

    return root_app


app = create_app()
