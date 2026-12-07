# Overview

Analysis of Olist's Brazilian e-commerce dataset to explore sales trends, customer behavior, delivery performance, product categories, payment methods, and regional differences through an interactive dashboard with binder inspired design (HuggingFace and Motherduck use this type of style alot!)

Just clone the repo and run bun start, it'll auto fetch the database and transform in a .duckdb file

[Software Demo Video] ON RUBRIC
[Dataset Source](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce)

# Data Analysis Results
* **How does delivery performance affect customer review scores?**
  37.9% of all 1-star reviews were late deliveries (averaging 21.3 days), compared to just 3.0% of 5-star reviews (averaging 10.6 days). Lateness is a big driver of how clients rate the product.

* **Which product categories drive the most revenue and the highest/lowest satisfaction?**
  The highest-rated categories were Luggage & Accessories, Stationery, and Pet Shop, while the lowest-rated were Office Furniture, Bed, Bath & Table, and Furniture & Decor. The highest-revenue categories were Health & Beauty, Watches & Gifts, and Bed, Bath & Table.

* **How do customers pay, and how often do they return?**
  Credit cards dominate at 78.3%, followed by boleto. The data shows that customers rarely made more than one order, indicating that this dataset was largely driven by new customer acquisition instead of repeat purchases.

# Development Environment

I used Python with FastAPI for the backend calculations, TypeScript and React with TanStack Query for the frontend, and DuckDB for the database. For the tooling and libraries, I used Bun and uv, ECharts for the charts with Zod validation, and Lucide for icons and SVGs.

# Useful Websites

* [Motherduck DuckDB Cheat Sheet](https://motherduck.com/duckdb-cheatsheet-full/)
* [TanStack Query Docs](https://tanstack.com/query/latest/docs/framework/react/overview)


# Future Work

* Add customer cohort analysis to track repeat purchases and retention over time.
* Investigate which factors are most associated with late deliveries and low review scores.
* Add an option to export filtered dashboard data and charts for further analysis.