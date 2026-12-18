# ChecklistTrigger 2.3.1 & Begonya — Final Closeout

1. **Bearish dependency on shallow fills:** High — removing `238` `SHALLOW_WICK_PENETRATION_PROXY` trades drops `1.0x` net expectancy from `+0.1166R` to `+0.0190R` (`FAILED_FILL_ASSUMPTION`).
2. **Bullish cost ceiling:** Positive up to `1.25x` (`+0.0411R`), negative at `1.5x` (`-0.0277R`).
3. **Deeper wick penetration:** Strictly a proxy (`DEEPER_WICK_PENETRATION_PROXY`), not confirmed broker fill.
4. **Matched opportunity analysis:** `MATCHED_ANALYSIS_BLOCKED` for causal claims; descriptive decomposition provided.
5. **Session-range P/D vs intraday session:** Strictly separated (`pdSession` = 20-bar rolling P/D; `session` = UTC hours).
6. **Begonya unique manual trades:** 49 in prior manual audit (`42` R-labeled `+17.59R`); 139 total markdown headers parsed in `begonya_reconciled_trade_ledger.csv`.
7. **Evidence level:** All ChecklistTrigger results are `OHLCV_FIXED_COST_PROXY`; all Begonya results are `JOURNAL_REPORTED`.
