# Tokenwise AI Token Spend and Chargeback

Internal web application for importing AI gateway usage logs and reference CSVs, applying deterministic cleaning/pricing/attribution rules (`BR-01`–`BR-21`), and generating monthly department chargebacks and budget breach dates.

> **Stack Note:** Section 4 and Section 9 of `BUILD_SPEC2.md` specify a Python backend. This submission uses a **NestJS / TypeScript** monolithic backend with **TypeORM + PostgreSQL** and a **React (Vite)** frontend to maximize delivery speed and end-to-end type safety while keeping all business rules in a framework-free `src/domain/` module.

## Architecture

- **`src/domain/`** — Pure TypeScript rules engine (`BR-01`–`BR-21`) with zero NestJS or TypeORM imports. Uses `decimal.js` (precision 40, `ROUND_HALF_UP`) so money is never processed as binary floats.
- **`src/api/`** — Thin NestJS REST API handling multipart CSV uploads (`multer`), idempotent month replacement, JSON summaries, and CSV exports.
- **`src/database/` & `database/`** — TypeORM `DataSource` (`src/database/data-source.ts`), entities (`database/entities/`), and migrations (`database/migrations/`). Money columns use PostgreSQL `NUMERIC`.
- **`web/`** — React + TypeScript dashboard covering Dashboard, Department Detail (daily running charge vs. budget), Data Quality/Exclusions, and Price Sheet periods.
- **`results/summary.json`** — Output of the `2026-11` billing pack matching Section 8.

## Quick Start (One Command)

```bash
cp .env.example .env
docker compose up --build