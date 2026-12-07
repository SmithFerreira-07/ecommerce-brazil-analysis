from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import duckdb
import pytest
from fastapi.testclient import TestClient

from olist_dashboard.api import create_app
from olist_dashboard.db import AnalyticsDatabase
from olist_dashboard.ingest import build_analytical_tables


@pytest.fixture()
def seeded_db() -> Iterator[AnalyticsDatabase]:
    conn = duckdb.connect(":memory:")
    conn.execute(
        """
        CREATE TABLE orders (
            order_id VARCHAR,
            customer_id VARCHAR,
            order_status VARCHAR,
            order_purchase_timestamp VARCHAR,
            order_approved_at VARCHAR,
            order_delivered_carrier_date VARCHAR,
            order_delivered_customer_date VARCHAR,
            order_estimated_delivery_date VARCHAR
        );
        INSERT INTO orders VALUES
            (
                'o1', 'c1', 'delivered', '2018-01-10 10:00:00', '2018-01-10 11:00:00',
                '2018-01-12 00:00:00', '2018-01-18 12:00:00', '2018-01-22 00:00:00'
            ),
            (
                'o2', 'c2', 'delivered', '2018-01-15 14:00:00', '2018-01-15 15:00:00',
                '2018-01-18 00:00:00', '2018-02-05 10:00:00', '2018-01-30 00:00:00'
            ),
            (
                'o3', 'c3', 'delivered', '2018-02-04 09:00:00', '2018-02-04 09:30:00',
                '2018-02-05 00:00:00', '2018-02-10 16:00:00', '2018-02-15 00:00:00'
            ),
            (
                'o4', 'c4', 'canceled', '2018-02-20 18:00:00', NULL,
                NULL, NULL, '2018-03-05 00:00:00'
            );

        CREATE TABLE customers (
            customer_id VARCHAR,
            customer_unique_id VARCHAR,
            customer_zip_code_prefix VARCHAR,
            customer_city VARCHAR,
            customer_state VARCHAR
        );
        INSERT INTO customers VALUES
            ('c1', 'u1', '01310', 'sao paulo', 'SP'),
            ('c2', 'u2', '20040', 'rio de janeiro', 'RJ'),
            ('c3', 'u1', '01310', 'sao paulo', 'SP'),
            ('c4', 'u3', '30140', 'belo horizonte', 'MG');

        CREATE TABLE sellers (
            seller_id VARCHAR,
            seller_zip_code_prefix VARCHAR,
            seller_city VARCHAR,
            seller_state VARCHAR
        );
        INSERT INTO sellers VALUES
            ('s1', '01001', 'sao paulo', 'SP'),
            ('s2', '80010', 'curitiba', 'PR');

        CREATE TABLE products (
            product_id VARCHAR,
            product_category_name VARCHAR
        );
        INSERT INTO products VALUES
            ('p1', 'cama_mesa_banho'),
            ('p2', 'beleza_saude'),
            ('p3', 'esporte_lazer');

        CREATE TABLE category_translation (
            product_category_name VARCHAR,
            product_category_name_english VARCHAR
        );
        INSERT INTO category_translation VALUES
            ('cama_mesa_banho', 'bed_bath_table'),
            ('beleza_saude', 'health_beauty'),
            ('esporte_lazer', 'sports_leisure');

        CREATE TABLE order_items (
            order_id VARCHAR,
            order_item_id INTEGER,
            product_id VARCHAR,
            seller_id VARCHAR,
            shipping_limit_date VARCHAR,
            price DOUBLE,
            freight_value DOUBLE
        );
        INSERT INTO order_items VALUES
            ('o1', 1, 'p1', 's1', '2018-01-14 00:00:00', 120.0, 20.0),
            ('o1', 2, 'p2', 's1', '2018-01-14 00:00:00', 80.0, 10.0),
            ('o2', 1, 'p2', 's2', '2018-01-19 00:00:00', 300.0, 45.0),
            ('o3', 1, 'p3', 's1', '2018-02-08 00:00:00', 200.0, 15.0),
            ('o4', 1, 'p1', 's2', '2018-02-24 00:00:00', 90.0, 18.0);

        CREATE TABLE order_payments (
            order_id VARCHAR,
            payment_sequential INTEGER,
            payment_type VARCHAR,
            payment_installments INTEGER,
            payment_value DOUBLE
        );
        INSERT INTO order_payments VALUES
            ('o1', 1, 'credit_card', 3, 230.0),
            ('o2', 1, 'credit_card', 6, 345.0),
            ('o3', 1, 'boleto', 1, 215.0),
            ('o4', 1, 'voucher', 1, 108.0);

        CREATE TABLE order_reviews (
            review_id VARCHAR,
            order_id VARCHAR,
            review_score INTEGER
        );
        INSERT INTO order_reviews VALUES
            ('r1', 'o1', 5),
            ('r1b', 'o1', 5),
            ('r2', 'o2', 1),
            ('r3', 'o3', 4);
        """
    )
    build_analytical_tables(conn)
    db = AnalyticsDatabase(Path(":memory:"), shared_conn=conn)
    try:
        yield db
    finally:
        conn.close()


@pytest.fixture()
def client(seeded_db: AnalyticsDatabase) -> TestClient:
    return TestClient(create_app(seeded_db))
