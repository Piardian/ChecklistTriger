# ChecklistTrigger 2.1 — Statistical Audit

- **Total Setups Extracted:** 24536 unique causal setups across 9 symbols (`EURUSD`, `GBPUSD`, `USDCAD`, `USDJPY`, `XAUUSD`, `BTCUSD`, `ETHUSD`, `SOLUSD`, `LTCUSD`).
- **Look-Ahead & Execution Controls:**
  - HTF candles filtered strictly by `c.timestamp + tfMs <= analysisCloseTs`.
  - Limit order TP/SL evaluation starts strictly at `fillIdx + 1` (zero same-bar fill/TP artifact).
  - Chronological splits: `TRAIN` (`<= 2026-05-16`), `VAL` (`2026-05-17..2026-07-28`), `OOS` (`>= 2026-07-29`).
  - Weekly block-bootstrap 95% CI (500 resamples) and Holm-Bonferroni correction (`p_holm`) across all 115 experiments.
  - Asset-specific cost stress: `1.0x`, `1.5x`, `2.0x` (note: no real Bid/Ask tick data on disk; fixed cost model used).
- **Sample Sufficiency:** 114 / 115 experiments have `>= 50` filled trades and `>= 8` active weeks (`1` `INCONCLUSIVE`).
