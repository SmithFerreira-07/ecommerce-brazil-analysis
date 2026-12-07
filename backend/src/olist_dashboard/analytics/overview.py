from __future__ import annotations

from typing import Any

from olist_dashboard.analytics.sql import FREIGHT_SHARE_PCT_SQL, ON_TIME_RATE_PCT_SQL
from olist_dashboard.db import AnalyticsDatabase
from olist_dashboard.filters import DashboardFilters


# gets the date range, states, categories, and order statuses for the dashboard filters
def get_filter_options(db: AnalyticsDatabase) -> dict[str, Any]:
    date_bounds = db.fetch_one(
        """
        SELECT
            CAST(MIN(purchase_date) AS VARCHAR) AS min_date,
            CAST(MAX(purchase_date) AS VARCHAR) AS max_date,
            COUNT(*) AS total_orders
        FROM fact_orders
        """
    )
    states = [
        row["customer_state"]
        for row in db.fetch_all(
            """
            SELECT customer_state
            FROM fact_orders
            WHERE customer_state IS NOT NULL
            GROUP BY customer_state
            ORDER BY customer_state
            """
        )
    ]
    categories = [
        row["category_en"]
        for row in db.fetch_all(
            """
            SELECT category_en, SUM(item_total) AS gmv
            FROM fact_order_items
            WHERE category_en IS NOT NULL
            GROUP BY category_en
            ORDER BY gmv DESC
            """
        )
    ]
    statuses = [
        row["order_status"]
        for row in db.fetch_all(
            """
            SELECT order_status, COUNT(*) AS cnt
            FROM fact_orders
            WHERE order_status IS NOT NULL
            GROUP BY order_status
            ORDER BY cnt DESC
            """
        )
    ]
    return {
        "min_date": date_bounds["min_date"],
        "max_date": date_bounds["max_date"],
        "total_orders": int(date_bounds["total_orders"] or 0),
        "states": states,
        "categories": categories,
        "statuses": statuses,
    }


# calculates summary metrics, monthly trends, order statuses, and top states
def get_overview(db: AnalyticsDatabase, filters: DashboardFilters) -> dict[str, Any]:
    where_sql, params = filters.to_sql_where()

    kpis_row = db.fetch_one(
        f"""
        SELECT
            COALESCE(SUM(order_gmv), 0.0) AS total_gmv,
            COUNT(*) AS total_orders,
            COUNT(DISTINCT customer_unique_id) AS unique_customers,
            COALESCE(AVG(NULLIF(order_gmv, 0)), 0.0) AS avg_order_value,
            COALESCE(AVG(freight_total), 0.0) AS avg_freight,
            {FREIGHT_SHARE_PCT_SQL} AS freight_share_pct,
            COALESCE(AVG(delivery_days), 0.0) AS avg_delivery_days,
            {ON_TIME_RATE_PCT_SQL} AS on_time_rate_pct,
            COALESCE(AVG(review_score), 0.0) AS avg_review_score
        FROM fact_orders
        WHERE {where_sql}
        """,
        params,
    )

    monthly_trend = db.fetch_all(
        f"""
        SELECT
            STRFTIME(purchase_month, '%Y-%m') AS month,
            ROUND(COALESCE(SUM(order_gmv), 0.0), 2) AS gmv,
            COUNT(*) AS orders,
            ROUND(COALESCE(AVG(NULLIF(order_gmv, 0)), 0.0), 2) AS aov
        FROM fact_orders
        WHERE {where_sql}
        GROUP BY purchase_month
        ORDER BY purchase_month
        """,
        params,
    )

    status_breakdown = db.fetch_all(
        f"""
        SELECT
            order_status AS status,
            COUNT(*) AS orders,
            ROUND(COALESCE(SUM(order_gmv), 0.0), 2) AS gmv
        FROM fact_orders
        WHERE {where_sql}
        GROUP BY order_status
        ORDER BY orders DESC
        """,
        params,
    )

    top_states = db.fetch_all(
        f"""
        SELECT
            customer_state AS state,
            ROUND(COALESCE(SUM(order_gmv), 0.0), 2) AS gmv,
            COUNT(*) AS orders
        FROM fact_orders
        WHERE {where_sql} AND customer_state IS NOT NULL
        GROUP BY customer_state
        ORDER BY gmv DESC
        LIMIT 8
        """,
        params,
    )

    return {
        "kpis": {
            "total_gmv": round(float(kpis_row["total_gmv"]), 2),
            "total_orders": int(kpis_row["total_orders"]),
            "unique_customers": int(kpis_row["unique_customers"]),
            "avg_order_value": round(float(kpis_row["avg_order_value"]), 2),
            "avg_freight": round(float(kpis_row["avg_freight"]), 2),
            "freight_share_pct": round(float(kpis_row["freight_share_pct"]), 2),
            "avg_delivery_days": round(float(kpis_row["avg_delivery_days"]), 1),
            "on_time_rate_pct": round(float(kpis_row["on_time_rate_pct"]), 1),
            "avg_review_score": round(float(kpis_row["avg_review_score"]), 2),
        },
        "monthly_trend": monthly_trend,
        "status_breakdown": status_breakdown,
        "top_states": top_states,
    }
