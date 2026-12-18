# ChecklistTrigger 2.0 — Failed & Blocked Hypotheses

- **NEGATIVE (63):** All `simMarket` (market entry at close) variants (`-0.1647R` to `-0.2914R`), all `simTouch` variants, all `LOW` and `MID` volatility regimes, all individual sessions without `VOL_HIGH`, and all standalone P/D, Trend, Structure, and Liquidity filters at `1.0x` cost under strict `fillIdx + 1` evaluation.
- **INCONCLUSIVE (38):** Sub-cells with `< 50` filled trades or `< 8` active weeks (primarily sparse `4H x 1H` 9-cell P/D combinations and `POI_1_TOUCH`).
- **BLOCKED:** Multi-symbol `1M` / `5M` confirmation and tick-level Bid/Ask spread execution (data not on disk).
