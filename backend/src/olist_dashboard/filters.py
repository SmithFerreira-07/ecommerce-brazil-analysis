from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Any, Literal

CategoryColumn = Literal["primary_category", "category_en"]


@dataclass(frozen=True)
class DashboardFilters:
    start_date: date | None = None
    end_date: date | None = None
    state: str | None = None
    category: str | None = None
    status: str | None = None

    # builds a SQL condition and values from the selected dashboard filters
    def to_sql_where(
        self, category_column: CategoryColumn = "primary_category"
    ) -> tuple[str, list[Any]]:
        clauses: list[str] = []
        params: list[Any] = []

        if self.start_date is not None:
            clauses.append("purchase_date >= ?")
            params.append(self.start_date)
        if self.end_date is not None:
            clauses.append("purchase_date <= ?")
            params.append(self.end_date)
        if self.state:
            clauses.append("customer_state = ?")
            params.append(self.state.upper())
        if self.category:
            clauses.append(f"{category_column} = ?")
            params.append(self.category)
        if self.status:
            clauses.append("order_status = ?")
            params.append(self.status)

        if not clauses:
            return "1 = 1", params
        return " AND ".join(clauses), params
