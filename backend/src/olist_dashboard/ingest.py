from __future__ import annotations

import argparse
from pathlib import Path

import duckdb

from olist_dashboard.config import KAGGLE_DATASET_SLUG, load_settings
from olist_dashboard.db import REQUIRED_TABLES

CSV_TABLES: dict[str, str] = {
    "orders": "olist_orders_dataset.csv",
    "order_items": "olist_order_items_dataset.csv",
    "order_payments": "olist_order_payments_dataset.csv",
    "order_reviews": "olist_order_reviews_dataset.csv",
    "customers": "olist_customers_dataset.csv",
    "sellers": "olist_sellers_dataset.csv",
    "products": "olist_products_dataset.csv",
    "category_translation": "product_category_name_translation.csv",
}

OPTIONAL_CSV_TABLES: dict[str, str] = {
    "geolocation": "olist_geolocation_dataset.csv",
}


# combines raw CSV tables into tables ready for analysis
def build_analytical_tables(conn: duckdb.DuckDBPyConnection) -> None:
    conn.execute(
        """
        CREATE OR REPLACE TABLE fact_orders AS
        WITH item_agg AS (
            SELECT
                oi.order_id,
                COUNT(*) AS item_count,
                SUM(oi.price) AS items_revenue,
                SUM(oi.freight_value) AS freight_total,
                SUM(oi.price + oi.freight_value) AS order_gmv,
                ARG_MAX(
                    COALESCE(
                        ct.product_category_name_english,
                        p.product_category_name,
                        'uncategorized'
                    ),
                    oi.price
                ) AS primary_category
            FROM order_items oi
            LEFT JOIN products p ON oi.product_id = p.product_id
            LEFT JOIN category_translation ct
                ON p.product_category_name = ct.product_category_name
            GROUP BY oi.order_id
        ),
        payment_agg AS (
            SELECT
                order_id,
                SUM(payment_value) AS payment_total,
                ARG_MAX(payment_type, payment_value) AS primary_payment_type,
                MAX(payment_installments) AS max_installments
            FROM order_payments
            GROUP BY order_id
        ),
        review_agg AS (
            SELECT
                order_id,
                AVG(review_score)::DOUBLE AS review_score
            FROM order_reviews
            GROUP BY order_id
        ),
        enriched AS (
            SELECT
                o.order_id,
                o.customer_id,
                c.customer_unique_id,
                c.customer_city,
                c.customer_state,
                o.order_status,
                CAST(o.order_purchase_timestamp AS TIMESTAMP) AS purchase_ts,
                CAST(o.order_purchase_timestamp AS DATE) AS purchase_date,
                CAST(
                    DATE_TRUNC('month', CAST(o.order_purchase_timestamp AS TIMESTAMP))
                    AS DATE
                ) AS purchase_month,
                TRY_CAST(o.order_delivered_customer_date AS TIMESTAMP) AS delivered_ts,
                TRY_CAST(o.order_estimated_delivery_date AS TIMESTAMP) AS estimated_ts,
                COALESCE(ia.item_count, 0) AS item_count,
                COALESCE(ia.items_revenue, 0.0)::DOUBLE AS items_revenue,
                COALESCE(ia.freight_total, 0.0)::DOUBLE AS freight_total,
                COALESCE(ia.order_gmv, 0.0)::DOUBLE AS order_gmv,
                COALESCE(ia.primary_category, 'uncategorized') AS primary_category,
                COALESCE(pa.payment_total, 0.0)::DOUBLE AS payment_total,
                COALESCE(pa.primary_payment_type, 'unknown') AS primary_payment_type,
                COALESCE(pa.max_installments, 0) AS max_installments,
                ra.review_score
            FROM orders o
            LEFT JOIN customers c ON o.customer_id = c.customer_id
            LEFT JOIN item_agg ia ON o.order_id = ia.order_id
            LEFT JOIN payment_agg pa ON o.order_id = pa.order_id
            LEFT JOIN review_agg ra ON o.order_id = ra.order_id
        )
        SELECT
            *,
            CASE
                WHEN delivered_ts IS NOT NULL
                THEN DATE_DIFF('day', purchase_ts, delivered_ts)
                ELSE NULL
            END AS delivery_days,
            CASE
                WHEN delivered_ts IS NOT NULL AND estimated_ts IS NOT NULL
                THEN DATE_DIFF('day', estimated_ts, delivered_ts)
                ELSE NULL
            END AS delay_days,
            CASE
                WHEN delivered_ts IS NOT NULL AND estimated_ts IS NOT NULL
                THEN delivered_ts > estimated_ts
                ELSE NULL
            END AS is_late,
            ROW_NUMBER() OVER (
                PARTITION BY customer_unique_id
                ORDER BY purchase_ts, order_id
            ) AS customer_order_seq
        FROM enriched;
        """
    )

    conn.execute(
        """
        CREATE OR REPLACE TABLE fact_order_items AS
        SELECT
            oi.order_id,
            oi.order_item_id,
            oi.product_id,
            oi.seller_id,
            s.seller_city,
            s.seller_state,
            fo.customer_state,
            fo.order_status,
            fo.purchase_date,
            fo.purchase_month,
            COALESCE(
                ct.product_category_name_english,
                p.product_category_name,
                'uncategorized'
            ) AS category_en,
            oi.price::DOUBLE AS price,
            oi.freight_value::DOUBLE AS freight_value,
            (oi.price + oi.freight_value)::DOUBLE AS item_total,
            fo.review_score,
            fo.delivery_days,
            fo.is_late
        FROM order_items oi
        JOIN fact_orders fo ON oi.order_id = fo.order_id
        LEFT JOIN sellers s ON oi.seller_id = s.seller_id
        LEFT JOIN products p ON oi.product_id = p.product_id
        LEFT JOIN category_translation ct
            ON p.product_category_name = ct.product_category_name;
        """
    )

    conn.execute(
        """
        CREATE OR REPLACE TABLE fact_payments AS
        SELECT
            op.order_id,
            op.payment_sequential,
            op.payment_type,
            op.payment_installments,
            op.payment_value::DOUBLE AS payment_value,
            fo.purchase_date,
            fo.purchase_month,
            fo.customer_state,
            fo.order_status,
            fo.primary_category
        FROM order_payments op
        JOIN fact_orders fo ON op.order_id = fo.order_id;
        """
    )


def _count_rows(conn: duckdb.DuckDBPyConnection, table_name: str) -> int:
    row = conn.execute(f"SELECT COUNT(*) FROM {table_name}").fetchone()
    return int(row[0]) if row else 0


def _load_csv_table(conn: duckdb.DuckDBPyConnection, table_name: str, csv_path: Path) -> int:
    conn.execute(
        f"CREATE TABLE {table_name} AS SELECT * FROM read_csv_auto(?, header=true)",
        [str(csv_path)],
    )
    return _count_rows(conn, table_name)


# loads CSV files into a temporary database, then replaces the target database
def ingest_from_directory(source_dir: Path, db_path: Path) -> dict[str, int]:
    missing = [
        filename for filename in CSV_TABLES.values() if not (source_dir / filename).is_file()
    ]
    if missing:
        raise FileNotFoundError(
            f"Missing required Olist CSV files in {source_dir}: {', '.join(missing)}"
        )

    db_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = db_path.with_suffix(".duckdb.tmp")
    if tmp_path.exists():
        tmp_path.unlink()

    counts: dict[str, int] = {}
    with duckdb.connect(str(tmp_path)) as conn:
        for table_name, filename in CSV_TABLES.items():
            counts[table_name] = _load_csv_table(conn, table_name, source_dir / filename)

        for table_name, filename in OPTIONAL_CSV_TABLES.items():
            csv_path = source_dir / filename
            if csv_path.is_file():
                counts[table_name] = _load_csv_table(conn, table_name, csv_path)

        build_analytical_tables(conn)
        for fact_table in REQUIRED_TABLES:
            counts[fact_table] = _count_rows(conn, fact_table)

    tmp_path.replace(db_path)
    return counts


def download_from_kaggle() -> Path:
    import kagglehub

    downloaded = kagglehub.dataset_download(KAGGLE_DATASET_SLUG)
    return Path(downloaded)


def main() -> None:
    settings = load_settings()
    parser = argparse.ArgumentParser(
        description="Download the Kaggle Olist dataset and build the DuckDB analytical database."
    )
    parser.add_argument(
        "--source-dir",
        type=Path,
        default=None,
        help="Optional local folder containing Olist CSVs (skips Kaggle download).",
    )
    parser.add_argument(
        "--db-path",
        type=Path,
        default=settings.db_path,
        help=f"Output DuckDB path (default: {settings.db_path}).",
    )
    args = parser.parse_args()

    if args.source_dir is not None:
        source_dir = args.source_dir
        print(f"Using local CSV directory: {source_dir}")
    elif settings.raw_dir.is_dir() and (settings.raw_dir / CSV_TABLES["orders"]).is_file():
        source_dir = settings.raw_dir
        print(f"Found existing CSVs in {source_dir}")
    else:
        print(f"Downloading {KAGGLE_DATASET_SLUG} via kagglehub...")
        source_dir = download_from_kaggle()
        print(f"Downloaded to: {source_dir}")

    print(f"Building DuckDB analytical store at {args.db_path}...")
    counts = ingest_from_directory(source_dir, args.db_path)
    for table, count in counts.items():
        print(f"  {table:<22} {count:>10,} rows")
    print("Done.")


if __name__ == "__main__":
    main()
