# ChecklistTrigger 2.0 — MEGALORD Component Map

- **Ready for Production Integration:** **NONE (0)** — no component passed `CONFIRMED_POSITIVE_EDGE`.
- **Shadow / Research Regime Filter Candidate (Not Live):**
  - **Component:** `SessionPD_HighVol_Filter` (`volRegime == HIGH` + `pdSession` alignment)
  - **Role:** Regime & Context Filter (not a standalone alpha engine)
  - **Inputs:** 15M OHLCV, 14-period ATR percentile rank (`> 0.67`), 20-bar session high/low P/D (`< 0.40` long, `> 0.60` short).
  - **Requirement Before Integration:** Must be validated with live Bid/Ask spread logging (`shadow-quotes.jsonl`) to confirm it survives `1.5x` real spread.
