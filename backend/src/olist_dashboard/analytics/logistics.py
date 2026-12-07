from __future__ import annotations

from typing import Any

from olist_dashboard.analytics.sql import LATE_RATE_PCT_SQL, ON_TIME_RATE_PCT_SQL
from olist_dashboard.db import AnalyticsDatabase
from olist_dashboard.filters import DashboardFilters


# summarizes delivery times and delays, compares delays with reviews, and tracks monthly trends
def get_logistics(db: AnalyticsDatabase, filters: DashboardFilters) -> dict[str, Any]:
    where_sql, params = filters.to_sql_where()

    summary_row = db.fetch_one(
        f"""
        SELECT
            COUNT(*) FILTER (WHERE delivered_ts IS NOT NULL) AS delivered_orders,
            COALESCE(AVG(delivery_days), 0.0) AS avg_delivery_days,
            COALESCE(MEDIAN(delivery_days), 0.0) AS median_delivery_days,
            COALESCE(QUANTILE_CONT(delivery_days, 0.9), 0.0) AS p90_delivery_days,
            {ON_TIME_RATE_PCT_SQL} AS on_time_rate_pct,
            COUNT(*) FILTER (WHERE is_late = TRUE) AS late_orders
        FROM fact_orders
        WHERE {where_sql}
        """,
        params,
    )

    delay_histogram = db.fetch_all(
        f"""
        WITH bucket_defs(bucket_order, bucket) AS (
            VALUES
                (1, '15+ days early'),
                (2, '8-14 days early'),
                (3, '3-7 days early'),
                (4, '0-2 days early'),
                (5, '1-3 days late'),
                (6, '4-7 days late'),
                (7, '8-14 days late'),
                (8, '15+ days late')
        ),
        bucketed AS (
            SELECT
                CASE
                    WHEN delay_days <= -15 THEN 1
                    WHEN delay_days BETWEEN -14 AND -8 THEN 2
                    WHEN delay_days BETWEEN -7 AND -3 THEN 3
                    WHEN delay_days BETWEEN -2 AND 0 THEN 4
                    WHEN delay_days BETWEEN 1 AND 3 THEN 5
                    WHEN delay_days BETWEEN 4 AND 7 THEN 6
                    WHEN delay_days BETWEEN 8 AND 14 THEN 7
                    ELSE 8
                END AS bucket_order,
                review_score
            FROM fact_orders
            WHERE {where_sql} AND delay_days IS NOT NULL
        )
        SELECT
            d.bucket,
            b.bucket_order,
            COUNT(*) AS orders,
            ROUND(COALESCE(AVG(b.review_score), 0.0), 2) AS avg_review_score
        FROM bucketed b
        JOIN bucket_defs d ON b.bucket_order = d.bucket_order
        GROUP BY d.bucket, b.bucket_order
        ORDER BY b.bucket_order
        """,
        params,
    )

    review_vs_delay = db.fetch_all(
        f"""
        SELECT
            CAST(ROUND(review_score) AS INTEGER) AS score,
            COUNT(*) AS orders,
            ROUND(COALESCE(AVG(delivery_days), 0.0), 1) AS avg_delivery_days,
            ROUND(COALESCE(AVG(delay_days), 0.0), 1) AS avg_delay_days,
            {LATE_RATE_PCT_SQL} AS late_rate_pct
        FROM fact_orders
        WHERE {where_sql} AND review_score IS NOT NULL
        GROUP BY CAST(ROUND(review_score) AS INTEGER)
        ORDER BY score
        """,
        params,
    )

    monthly_delivery = db.fetch_all(
        f"""
        SELECT
            STRFTIME(purchase_month, '%Y-%m') AS month,
            COUNT(*) FILTER (WHERE delivered_ts IS NOT NULL) AS delivered_orders,
            ROUND(COALESCE(AVG(delivery_days), 0.0), 1) AS avg_delivery_days,
            {LATE_RATE_PCT_SQL} AS late_rate_pct
        FROM fact_orders
        WHERE {where_sql}
        GROUP BY purchase_month
        ORDER BY purchase_month
        """,
        params,
    )

    return {
        "summary": {
            "delivered_orders": int(summary_row["delivered_orders"]),
            "avg_delivery_days": round(float(summary_row["avg_delivery_days"]), 1),
            "median_delivery_days": round(float(summary_row["median_delivery_days"]), 1),
            "p90_delivery_days": round(float(summary_row["p90_delivery_days"]), 1),
            "on_time_rate_pct": round(float(summary_row["on_time_rate_pct"]), 1),
            "late_orders": int(summary_row["late_orders"]),
        },
        "delay_histogram": delay_histogram,
        "review_vs_delay": review_vs_delay,
        "monthly_delivery": monthly_delivery,
    }
