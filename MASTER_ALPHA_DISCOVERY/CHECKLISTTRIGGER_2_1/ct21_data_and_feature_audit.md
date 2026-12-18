# ChecklistTrigger 2.1 — Data & Feature Audit

## 1. CT2 Contradictions Resolved
- In CT2, `ct2_results.json` and `ct2_research_results.csv` contained 101 experiments (`61 NEGATIVE`, `2 PROMISING_UNCONFIRMED`, `38 INCONCLUSIVE`), while `ct2_final_report.md` cited 110 experiments (`63 NEGATIVE`, `9 PROMISING_UNCONFIRMED`) because 9 interaction tests were run via an ad-hoc script and not persisted to JSON/CSV.
- In CT2.1, **all 115 experiments** are computed by a single canonical script (`ct21_stats_engine.py`) and persisted to `ct21_results.json` and `ct21_research_results.csv`.

## 2. P/D Feature Engineering Bug Repaired
- **Root Cause in CT2:** `ct2_alpha_miner.ts` used `calculateRange()`, which only populates `rangeLow`/`rangeHigh` during consolidation (`isRange === true`). As a result, `pd4h` had 24,522 `UNKNOWN`s, and `pd1h` / `pd15m` had 24,536 `UNKNOWN`s (100% `UNKNOWN`).
- **Fix in CT2.1:** `ct21_alpha_miner.ts` computes causal swing-based P/D (`getSwingRange(swings)`) for `4H`, `1H`, and `15M`, plus `pdRolling24h`, `pdPrevDay`, `pdW1`, `pdSession`, and `pdStructEvent` — resulting in **0 `UNKNOWN`s** across all 24536 setups.
