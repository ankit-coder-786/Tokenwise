# AI Usage Log

## Tools Used

- **Gemini** — Spec deconstruction, `BR-01`–`BR-21` domain module design, TypeORM entity/service refactoring, React UI scaffolding, Vitest dry-run harness, and documentation drafts.

## How AI Output Was Checked

- **Decimal & Rounding Audit:** Verified that all money math in `src/domain/` uses `decimal.js` with `ROUND_HALF_UP`, that individual requests are never rounded before summing, and that largest-remainder cent allocation breaks ties by `department_code` A–Z.
- **Rule Bugs Caught & Fixed:**
  - Removed an unnecessary ternary guard on `billed_events` in `src/domain/engine.ts` so it directly computes `validEvents.length - (UNKNOWN_MODEL + NO_PRICE_IN_EFFECT)`.

## Verification Loop:
- - Ran `npx tsc --noEmit` on both backend and `web/`.
  - Ran `npx vitest run` including `tests/domain/engine.dry-run.test.ts` against the real `data/` CSV pack to verify `results/summary.json` keys, sorting, and totals.
