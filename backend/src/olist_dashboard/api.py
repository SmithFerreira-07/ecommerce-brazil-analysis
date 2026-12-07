from __future__ import annotations

from datetime import date
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from olist_dashboard.analytics.categories import get_categories
from olist_dashboard.analytics.geography import get_geography
from olist_dashboard.analytics.logistics import get_logistics
from olist_dashboard.analytics.overview import get_filter_options, get_overview
from olist_dashboard.analytics.payments import get_payments
from olist_dashboard.config import load_settings
from olist_dashboard.db import AnalyticsDatabase, DatabaseNotReadyError
from olist_dashboard.filters import DashboardFilters


# reads and checks filter values sent with API requests
def parse_filters(
    start_date: Annotated[date | None, Query()] = None,
    end_date: Annotated[date | None, Query()] = None,
    state: Annotated[str | None, Query(min_length=2, max_length=2)] = None,
    category: Annotated[str | None, Query(min_length=1, max_length=120)] = None,
    status: Annotated[str | None, Query(min_length=1, max_length=40)] = None,
) -> DashboardFilters:
    return DashboardFilters(
        start_date=start_date,
        end_date=end_date,
        state=state.upper() if state else None,
        category=category,
        status=status,
    )


# sets up API routes, frontend access, and dashboard page fallback
def create_app(database: AnalyticsDatabase | None = None) -> FastAPI:
    settings = load_settings()
    db = database if database is not None else AnalyticsDatabase(settings.db_path)

    app = FastAPI(
        title="Olist Brazil E-Commerce Analytics API",
        version="0.1.0",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=False,
        allow_methods=["GET"],
        allow_headers=["*"],
    )

    @app.exception_handler(DatabaseNotReadyError)
    async def handle_db_not_ready(_request: Request, exc: DatabaseNotReadyError) -> JSONResponse:
        return JSONResponse(status_code=503, content={"detail": str(exc), "code": "DB_NOT_READY"})

    @app.get("/api/health")
    def health() -> dict[str, Any]:
        ready = db.is_ready()
        return {
            "status": "ok" if ready else "db_missing",
            "ready": ready,
            "db_path": str(db.db_path),
        }

    @app.get("/api/filters/options")
    def filter_options() -> dict[str, Any]:
        return get_filter_options(db)

    @app.get("/api/overview")
    def overview(filters: Annotated[DashboardFilters, Depends(parse_filters)]) -> dict[str, Any]:
        return get_overview(db, filters)

    @app.get("/api/geography")
    def geography(filters: Annotated[DashboardFilters, Depends(parse_filters)]) -> dict[str, Any]:
        return get_geography(db, filters)

    @app.get("/api/logistics")
    def logistics(filters: Annotated[DashboardFilters, Depends(parse_filters)]) -> dict[str, Any]:
        return get_logistics(db, filters)

    @app.get("/api/categories")
    def categories(filters: Annotated[DashboardFilters, Depends(parse_filters)]) -> dict[str, Any]:
        return get_categories(db, filters)

    @app.get("/api/payments")
    def payments(filters: Annotated[DashboardFilters, Depends(parse_filters)]) -> dict[str, Any]:
        return get_payments(db, filters)

    dist_dir = settings.frontend_dist_dir.resolve()
    index_html = dist_dir / "index.html"
    if index_html.is_file():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str) -> FileResponse:
            if full_path == "api" or full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API endpoint not found")
            candidate = (dist_dir / full_path).resolve()
            if full_path and candidate.is_file() and candidate.is_relative_to(dist_dir):
                return FileResponse(candidate)
            return FileResponse(index_html)

    return app


app = create_app()
