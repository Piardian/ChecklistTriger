# Four Journal Reconciliation — Final Decision

1. **Physical Locations:** `CT_MANUAL` = `docs/SMC_JOURNAL.md`; `CT_SHADOW` = `data/shadow_cohort_ledger.json`; `BEGONYA_MANUAL` = `NOT_FOUND`; `BEGONYA_SHADOW` = `Begonya00/data/execution_observations.sqlite3`.
2. **Cross-Project Contamination:** `docs/SMC_JOURNAL.md` (ChecklistTrigger) was misattributed to Begonya in CT2.2/CT2.3. Corrected here.
3. **CT2.1–CT2.3 Lineage:** Clean — used `replay_1year` OHLCV only, zero journal contamination.
