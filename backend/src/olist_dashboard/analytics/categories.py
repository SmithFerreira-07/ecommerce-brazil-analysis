from __future__ import annotations

from typing import Any

from olist_dashboard.analytics.sql import LATE_RATE_PCT_SQL
from olist_dashboard.db import AnalyticsDatabase
from olist_dashboard.filters import DashboardFilters


# ranks product categories and sellers by total sales
def get_categories(db: AnalyticsDatabase, filters: DashboardFilters) -> dict[str, Any]:
    where_sql, params = filters.to_sql_where(category_column="category_en")

    categories = db.fetch_all(
        f"""
        SELECT
            category_en AS category,
            ROUND(COALESCE(SUM(item_total), 0.0), 2) AS gmv,
            ROUND(COALESCE(SUM(price), 0.0), 2) AS revenue,
            ROUND(COALESCE(SUM(freight_value), 0.0), 2) AS freight,
            COUNT(*) AS items_sold,
            COUNT(DISTINCT order_id) AS orders,
            ROUND(COALESCE(AVG(price), 0.0), 2) AS avg_price,
            ROUND(COALESCE(AVG(review_score), 0.0), 2) AS avg_review_score,
            {LATE_RATE_PCT_SQL} AS late_rate_pct
        FROM fact_order_items
        WHERE {where_sql}
        GROUP BY category_en
        ORDER BY gmv DESC
        LIMIT 25
        """,
        params,
    )

    top_sellers = db.fetch_all(
        f"""
        SELECT
            seller_id,
            COALESCE(seller_city, 'unknown') AS seller_city,
            COALESCE(seller_state, '--') AS seller_state,
            ROUND(COALESCE(SUM(item_total), 0.0), 2) AS gmv,
            COUNT(*) AS items_sold,
            COUNT(DISTINCT order_id) AS orders,
            ROUND(COALESCE(AVG(review_score), 0.0), 2) AS avg_review_score,
            {LATE_RATE_PCT_SQL} AS late_rate_pct
        FROM fact_order_items
        WHERE {where_sql}
        GROUP BY seller_id, seller_city, seller_state
        ORDER BY gmv DESC
        LIMIT 30
        """,
        params,
    )

    return {
        "categories": categories,
        "top_sellers": top_sellers,
    }
