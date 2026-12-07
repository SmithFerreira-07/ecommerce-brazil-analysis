from __future__ import annotations

from fastapi.testclient import TestClient


def test_health_ready(client: TestClient) -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["ready"] is True
    assert body["status"] == "ok"


def test_filter_options(client: TestClient) -> None:
    res = client.get("/api/filters/options")
    assert res.status_code == 200
    body = res.json()
    assert body["min_date"] == "2018-01-10"
    assert body["max_date"] == "2018-02-20"
    assert body["total_orders"] == 4
    assert body["states"] == ["MG", "RJ", "SP"]
    assert "bed_bath_table" in body["categories"]
    assert "delivered" in body["statuses"]


def test_overview_avoids_review_fanout_and_filters_by_state(client: TestClient) -> None:
    all_res = client.get("/api/overview")
    assert all_res.status_code == 200
    kpis = all_res.json()["kpis"]
    assert kpis["total_gmv"] == 898.0
    assert kpis["total_orders"] == 4
    assert kpis["unique_customers"] == 3

    sp_res = client.get("/api/overview", params={"state": "SP"})
    assert sp_res.status_code == 200
    sp_kpis = sp_res.json()["kpis"]
    assert sp_kpis["total_orders"] == 2
    assert sp_kpis["total_gmv"] == 445.0
    assert sp_kpis["on_time_rate_pct"] == 100.0


def test_geography_keeps_all_states_while_filtering_cities(client: TestClient) -> None:
    res = client.get("/api/geography", params={"state": "RJ"})
    assert res.status_code == 200
    body = res.json()
    state_codes = {row["state"] for row in body["states"]}
    assert state_codes == {"SP", "RJ", "MG"}
    assert len(body["top_cities"]) == 1
    assert body["top_cities"][0]["city"] == "rio de janeiro"


def test_logistics_metrics(client: TestClient) -> None:
    res = client.get("/api/logistics")
    assert res.status_code == 200
    body = res.json()
    summary = body["summary"]
    assert summary["delivered_orders"] == 3
    assert summary["late_orders"] == 1
    assert len(body["delay_histogram"]) >= 2
    assert any(
        row["score"] == 1 and row["late_rate_pct"] == 100.0
        for row in body["review_vs_delay"]
    )


def test_categories_and_sellers(client: TestClient) -> None:
    res = client.get("/api/categories")
    assert res.status_code == 200
    body = res.json()
    assert body["categories"][0]["category"] == "health_beauty"
    assert len(body["top_sellers"]) == 2


def test_payments_and_repeat_customers(client: TestClient) -> None:
    res = client.get("/api/payments")
    assert res.status_code == 200
    body = res.json()
    assert body["methods"][0]["payment_type"] == "credit_card"
    assert body["retention_summary"]["total_unique_customers"] == 3
    assert body["retention_summary"]["repeat_customers"] == 1
    assert body["retention_summary"]["repeat_customer_rate_pct"] == 33.33


def test_unknown_api_route_returns_404_json(client: TestClient) -> None:
    res = client.get("/api/nonexistent")
    assert res.status_code == 404
    assert res.json()["detail"] == "API endpoint not found"
