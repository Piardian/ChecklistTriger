# ChecklistTrigger 2.2 — Final Execution Validation Report

1. **Net Expectancy (`1.0x` OHLCV proxy):** Bearish `+0.1166R` (`n=812`, PF `1.2453`), Bullish `+0.1099R` (`n=801`, PF `1.2358`).
2. **Bid/Ask Recalculation:** Not possible (`BLOCKED` — no historical Bid/Ask on disk).
3. **Break-even Cost Threshold:** `1.414x` (Bearish) and `1.399x` (Bullish). Both fail `1.5x` cost stress (`-0.0242R` / `-0.0277R`).
4. **Matched Control Incremental Edge:** Yes (`+0.1781R` Bearish, `+0.1784R` Bullish over unfiltered directional baselines).
5. **OOS Independence:** CT2.1 OOS is now contaminated by selection; no new unseen forward data exists (`REQUIRES_FORWARD_VALIDATION`).
6. **MEGALORD:** No standalone alpha ready for production.
