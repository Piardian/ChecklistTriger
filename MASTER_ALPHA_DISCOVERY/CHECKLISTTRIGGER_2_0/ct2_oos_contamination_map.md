# ChecklistTrigger 2.0 — OOS Contamination Map

- **Chronological Splits:**
  - `TRAIN`: `2025-10-10` to `2026-05-16`
  - `VAL`: `2026-05-17` to `2026-07-28`
  - `OOS`: `2026-07-29` to `2026-10-10`
- **Leakage Controls:** Strict `c.timestamp + tfMs <= analysisCloseTs` for HTF candles; strict `fillIdx + 1` for TP/SL evaluation; `SetupFamilyGuard` deduplication by `(symbol, direction, evCandleTs)`.
- **Contamination Status:** Clean. No OOS data was used to tune thresholds.
