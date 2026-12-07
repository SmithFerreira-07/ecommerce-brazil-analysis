from __future__ import annotations

ON_TIME_RATE_PCT_SQL = (
    "COALESCE("
    "AVG(CASE WHEN NOT is_late THEN 100.0 ELSE 0.0 END) "
    "FILTER (WHERE is_late IS NOT NULL), "
    "0.0)"
)

LATE_RATE_PCT_SQL = (
    "ROUND("
    "COALESCE("
    "AVG(CASE WHEN is_late THEN 100.0 ELSE 0.0 END) "
    "FILTER (WHERE is_late IS NOT NULL), "
    "0.0), 1)"
)

FREIGHT_SHARE_PCT_SQL = (
    "CASE WHEN COALESCE(SUM(order_gmv), 0) > 0 "
    "THEN (SUM(freight_total) / SUM(order_gmv)) * 100.0 "
    "ELSE 0.0 END"
)
