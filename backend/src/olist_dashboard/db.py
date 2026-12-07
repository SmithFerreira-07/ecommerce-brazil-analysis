from __future__ import annotations

from collections.abc import Generator, Sequence
from contextlib import contextmanager
from pathlib import Path
from typing import Any

import duckdb

REQUIRED_TABLES = ("fact_orders", "fact_order_items", "fact_payments")


class DatabaseNotReadyError(RuntimeError):
    pass


class AnalyticsDatabase:
    def __init__(self, db_path: Path, shared_conn: duckdb.DuckDBPyConnection | None = None) -> None:
        self._db_path = db_path
        self._shared_conn = shared_conn

    @property
    def db_path(self) -> Path:
        return self._db_path

    def is_ready(self) -> bool:
        if self._shared_conn is not None:
            return self._has_required_tables(self._shared_conn)
        if not self._db_path.exists():
            return False
        with duckdb.connect(str(self._db_path), read_only=True) as conn:
            return self._has_required_tables(conn)

    # reuses the shared database connection or opens a read-only one
    @contextmanager
    def connection(self) -> Generator[duckdb.DuckDBPyConnection]:
        if self._shared_conn is not None:
            yield self._shared_conn
            return
        if not self._db_path.exists():
            raise DatabaseNotReadyError(
                f"Analytical database not found at {self._db_path}. "
                "Run `make fetch` (or `cd backend && uv run olist-fetch`) to download and build it."
            )
        conn = duckdb.connect(str(self._db_path), read_only=True)
        try:
            yield conn
        finally:
            conn.close()

    # runs a SQL query and returns each result row as a dictionary
    def fetch_all(self, sql: str, params: Sequence[Any] = ()) -> list[dict[str, Any]]:
        with self.connection() as conn:
            cursor = conn.execute(sql, list(params))
            columns = [desc[0] for desc in cursor.description]
            return [dict(zip(columns, row, strict=True)) for row in cursor.fetchall()]

    def fetch_one(self, sql: str, params: Sequence[Any] = ()) -> dict[str, Any]:
        rows = self.fetch_all(sql, params)
        if not rows:
            raise RuntimeError("Expected at least one row from analytical query.")
        return rows[0]

    @staticmethod
    def _has_required_tables(conn: duckdb.DuckDBPyConnection) -> bool:
        existing = {
            row[0]
            for row in conn.execute(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'main'"
            ).fetchall()
        }
        return all(name in existing for name in REQUIRED_TABLES)
