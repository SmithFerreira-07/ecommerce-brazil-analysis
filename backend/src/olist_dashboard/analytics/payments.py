from __future__ import annotations

from typing import Any

from olist_dashboard.db import AnalyticsDatabase
from olist_dashboard.filters import DashboardFilters


# breaks down payment methods, credit card installments, and repeat customer rate
def get_payments(db: AnalyticsDatabase, filters: DashboardFilters) -> dict[str, Any]:
    where_sql, params = filters.to_sql_where()

    methods = db.fetch_all(
        f"""
        WITH grouped AS (
            SELECT
                payment_type,
                SUM(payment_value) AS total_value,
                COUNT(*) AS transactions,
                AVG(payment_value) AS avg_value
            FROM fact_payments
            WHERE {where_sql} AND payment_type <> 'not_defined'
            GROUP BY payment_type
        ),
        grand AS (
            SELECT COALESCE(SUM(total_value), 0.0) AS grand_total FROM grouped
        )
        SELECT
            g.payment_type,
            ROUND(g.total_value, 2) AS total_value,
            g.transactions,
            ROUND(g.avg_value, 2) AS avg_value,
            ROUND(
                CASE
                    WHEN grand.grand_total > 0
                    THEN (g.total_value / grand.grand_total) * 100.0
                    ELSE 0.0
                END,
                2
            ) AS share_pct
        FROM grouped g
        CROSS JOIN grand
        ORDER BY g.total_value DESC
        """,
        params,
    )

    installments = db.fetch_all(
        f"""
        SELECT
            CASE
                WHEN payment_installments >= 12 THEN '12+'
                ELSE CAST(payment_installments AS VARCHAR)
            END AS installment_bucket,
            CASE
                WHEN payment_installments >= 12 THEN 12
                ELSE payment_installments
            END AS sort_order,
            COUNT(*) AS transactions,
            ROUND(COALESCE(SUM(payment_value), 0.0), 2) AS total_value,
            ROUND(COALESCE(AVG(payment_value), 0.0), 2) AS avg_value
        FROM fact_payments
        WHERE {where_sql}
          AND payment_type = 'credit_card'
          AND payment_installments > 0
        GROUP BY installment_bucket, sort_order
        ORDER BY sort_order
        """,
        params,
    )

    customer_retention = db.fetch_all(
        f"""
        SELECT
            STRFTIME(purchase_month, '%Y-%m') AS month,
            COUNT(*) FILTER (WHERE customer_order_seq = 1) AS new_orders,
            COUNT(*) FILTER (WHERE customer_order_seq > 1) AS repeat_orders,
            ROUND(
                CASE
                    WHEN COUNT(*) > 0
                    THEN (COUNT(*) FILTER (WHERE customer_order_seq > 1) * 100.0) / COUNT(*)
                    ELSE 0.0
                END,
                2
            ) AS repeat_rate_pct
        FROM fact_orders
        WHERE {where_sql}
        GROUP BY purchase_month
        ORDER BY purchase_month
        """,
        params,
    )

    retention_row = db.fetch_one(
        f"""
        WITH customer_counts AS (
            SELECT customer_unique_id, COUNT(*) AS order_cnt
            FROM fact_orders
            WHERE {where_sql}
            GROUP BY customer_unique_id
        )
        SELECT
            COUNT(*) AS total_unique_customers,
            COUNT(*) FILTER (WHERE order_cnt > 1) AS repeat_customers
        FROM customer_counts
        """,
        params,
    )

    total_customers = int(retention_row["total_unique_customers"])
    repeat_customers = int(retention_row["repeat_customers"])
    repeat_rate = round((repeat_customers / total_customers) * 100.0, 2) if total_customers else 0.0

    return {
        "methods": methods,
        "installments": installments,
        "customer_retention": customer_retention,
        "retention_summary": {
            "total_unique_customers": total_customers,
            "repeat_customers": repeat_customers,
            "repeat_customer_rate_pct": repeat_rate,
        },
    }
