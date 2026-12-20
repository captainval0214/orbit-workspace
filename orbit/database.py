import os
import tempfile
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.orm import DeclarativeBase, sessionmaker

ROOT = Path(__file__).resolve().parent.parent


class Base(DeclarativeBase):
    pass


def database_url():
    default = Path(tempfile.gettempdir()) / "orbit.sqlite3" if os.getenv("RENDER") else ROOT / "orbit.sqlite3"
    return URL.create("sqlite", database=str(Path(os.getenv("ORBIT_DB_PATH", default)).resolve()))


def create_database(url=None):
    url = url or database_url()
    engine = create_engine(url, connect_args={"check_same_thread": False, "timeout": 15})
    return engine, sessionmaker(bind=engine, expire_on_commit=False)
