"""Capa de base de datos con degradación segura.

Por defecto usa PostgreSQL (según el DAS). Si el servidor Postgres no está
disponible o la base `hampiq` aún no está provisionada, el backend **no se cae**:
registra un aviso y cae a SQLite local (hampiq.db). Así el resto del sistema
funciona mientras se configura Postgres (ver backend/scripts/setup_postgres.ps1).
"""
import sys
from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from .config import DATABASE_URL

_SQLITE_FALLBACK = "sqlite:///./hampiq.db"


def _make_engine(url: str):
    if url.startswith("sqlite"):
        return create_engine(url, connect_args={"check_same_thread": False})
    # Postgres u otro: timeout corto para no colgar el arranque si el server no responde.
    return create_engine(url, pool_pre_ping=True, connect_args={"connect_timeout": 2})


def _engine_or_fallback():
    url = DATABASE_URL
    try:
        eng = _make_engine(url)
        with eng.connect() as c:
            c.execute(text("SELECT 1"))
        return eng, url
    except Exception as e:
        if url.startswith("sqlite"):
            raise
        print(
            f"[hampiq] No se pudo conectar a la BD configurada ({url.split('@')[-1]}): {e.__class__.__name__}. "
            f"Cayendo a SQLite local ({_SQLITE_FALLBACK}). Para usar Postgres, ejecuta "
            f"backend/scripts/setup_postgres.ps1 y reinicia el backend.",
            file=sys.stderr,
        )
        return _make_engine(_SQLITE_FALLBACK), _SQLITE_FALLBACK


engine, DATABASE_URL_EFFECTIVE = _engine_or_fallback()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def run_light_migrations() -> None:
    """Añade columnas nuevas a tablas que ya existen (no hay Alembic en este proto).

    `create_all` crea tablas ausentes pero NO altera las existentes, así que una BD
    ya sembrada no tendría las columnas nuevas. Este helper es idempotente: solo
    agrega la columna si falta. `ADD COLUMN ... DEFAULT` es válido tanto en SQLite
    como en PostgreSQL, y `TRUE`/`FALSE` funcionan en ambos. (`TIMESTAMP` en
    Postgres queda sin zona horaria; suficiente para este prototipo.)
    """
    from sqlalchemy import inspect

    insp = inspect(engine)
    tables = set(insp.get_table_names())
    wanted: dict[str, dict[str, str]] = {
        "usuarios": {
            "notif_email": "BOOLEAN NOT NULL DEFAULT TRUE",
            "notif_sms": "BOOLEAN NOT NULL DEFAULT TRUE",
            "notif_push": "BOOLEAN NOT NULL DEFAULT FALSE",
            "activo": "BOOLEAN NOT NULL DEFAULT TRUE",
            "failed_logins": "INTEGER NOT NULL DEFAULT 0",
            "locked_until": "TIMESTAMP",
            # DEFAULT TRUE a propósito: las cuentas ya existentes se dan por
            # verificadas; solo los registros nuevos (default False del ORM) verifican.
            "correo_verificado": "BOOLEAN NOT NULL DEFAULT TRUE",
        },
        "auditoria": {
            "prev_hash": "VARCHAR(64)",
            "entry_hash": "VARCHAR(64)",
        },
    }
    with engine.begin() as conn:
        for table, cols in wanted.items():
            if table not in tables:
                continue  # BD nueva: create_all la creará con todas las columnas.
            existing = {c["name"] for c in insp.get_columns(table)}
            for name, ddl in cols.items():
                if name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
