# Four Journal Reconciliation 2.0 — Final Decision

1. **ChecklistTrigger Manual (`CT_MANUAL`):** `docs/SMC_JOURNAL.md` (139 headers, 49 manual trades, 42 R-labeled = `+17.59R`, `JOURNAL_REPORTED`).
2. **ChecklistTrigger Shadow (`CT_SHADOW`):** `data/shadow_cohort_ledger.json` (34,597 `WAITING_ENTRY` records, 0 completed) + `shadow_completed_outcomes.jsonl` (7 completed 1M outcomes, `INCONCLUSIVE`).
3. **Begonya Manual (`BEGONYA_MANUAL`):** `BEGONYA_MANUAL_NOT_FOUND` (`NOT_FOUND_SCOPE_LIMITED`).
4. **Begonya Shadow (`BEGONYA_SHADOW`):** `Begonya00/data/execution_observations.sqlite3` (5.54M OHLCV bars, 37,126 trade snapshots, 45 regime shadow candidates).
5. **CT2.1–CT2.3 Backtests:** 100% clean (`replay_1year` OHLCV only).
