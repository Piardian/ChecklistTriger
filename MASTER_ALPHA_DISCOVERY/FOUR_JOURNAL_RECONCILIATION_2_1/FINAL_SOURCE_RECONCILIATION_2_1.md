# Final Source Reconciliation 2.1

1. **Begonya manual journal found?** `NOT_FOUND_SCOPE_LIMITED` (not in `Begonya00/` or `docs/`).
2. **User-executed trades in Begonya?** `NOT_FOUND_SCOPE_LIMITED`.
3. **Begonya00 SQLite classification?** `CONFIRMED` — `SHADOW_EXECUTION_OBSERVATION_STORE` (5,544,854 bars, 37,126 `trade_snapshots` across 209 distinct `trade_id`s).
4. **Completed trades proven in 37,126 snapshots?** `PARTIALLY_CONFIRMED` / `UNRESOLVED` (periodic observation snapshots, not a closed-trade PnL ledger).
5. **CT Manual +17.59R vs -3.35R?** `CONFIRMED` — `+17.59R` is the 42 R-labeled manual 1M cohort; `-3.35R` mixed mechanical bot R outcomes in `#70-#126`.
6. **CT Shadow 34,597 vs 7 overlap?** `CONFIRMED` — 0 overlapping `recordId`s.
7. **CT2.1–CT2.3 backtest contamination?** `CONFIRMED` — **NONE** (`replay_1year` OHLCV only).
8. **Attribution fixes?** `CONFIRMED` — `docs/SMC_JOURNAL.md` belongs to `CT_MANUAL`, not Begonya.
9. **Measurable cohorts?** `CT_MANUAL` (`JOURNAL_REPORTED` `+17.59R` on 42 trades); `CT_SHADOW` (`INCONCLUSIVE`, n=7); `BEGONYA_MANUAL` (`NOT_FOUND_SCOPE_LIMITED`); `BEGONYA_SHADOW` (`SHADOW_EXECUTION_OBSERVATION_STORE`).
10. **Unresolved?** Begonya manual journal location and historical Bid/Ask tick spread (`BLOCKED`).
