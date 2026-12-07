from __future__ import annotations

from dataclasses import replace
from typing import Any

from olist_dashboard.analytics.sql import FREIGHT_SHARE_PCT_SQL, LATE_RATE_PCT_SQL
from olist_dashboard.db import AnalyticsDatabase
from olist_dashboard.filters import DashboardFilters


# summarizes orders by state for the map and lists the top 20 cities
def get_geography(db: AnalyticsDatabase, filters: DashboardFilters) -> dict[str, Any]:
    map_where, map_params = replace(filters, state=None).to_sql_where()
    city_where, city_params = filters.to_sql_where()

    states = db.fetch_all(
        f"""
        SELECT
            customer_state AS state,
            ROUND(COALESCE(SUM(order_gmv), 0.0), 2) AS gmv,
            COUNT(*) AS orders,
            COUNT(DISTINCT customer_unique_id) AS unique_customers,
            ROUND(COALESCE(AVG(NULLIF(order_gmv, 0)), 0.0), 2) AS avg_order_value,
            ROUND(COALESCE(AVG(freight_total), 0.0), 2) AS avg_freight,
            ROUND({FREIGHT_SHARE_PCT_SQL}, 2) AS freight_share_pct,
            ROUND(COALESCE(AVG(delivery_days), 0.0), 1) AS avg_delivery_days,
            {LATE_RATE_PCT_SQL} AS late_rate_pct,
            ROUND(COALESCE(AVG(review_score), 0.0), 2) AS avg_review_score
        FROM fact_orders
        WHERE {map_where} AND customer_state IS NOT NULL
        GROUP BY customer_state
        ORDER BY gmv DESC
        """,
        map_params,
    )

    top_cities = db.fetch_all(
        f"""
        SELECT
            customer_city AS city,
            customer_state AS state,
            ROUND(COALESCE(SUM(order_gmv), 0.0), 2) AS gmv,
            COUNT(*) AS orders,
            ROUND(COALESCE(AVG(freight_total), 0.0), 2) AS avg_freight,
            ROUND(COALESCE(AVG(delivery_days), 0.0), 1) AS avg_delivery_days,
            ROUND(COALESCE(AVG(review_score), 0.0), 2) AS avg_review_score
        FROM fact_orders
        WHERE {city_where} AND customer_city IS NOT NULL
        GROUP BY customer_city, customer_state
        ORDER BY gmv DESC
        LIMIT 20
        """,
        city_params,
    )

    return {
        "states": states,
        "top_cities": top_cities,
    }
