# ChecklistTrigger 2.3 — Final Decision

- **`INT_PD_SESS_ALIGNED_BEAR`:** **`FAILED_FILL_ASSUMPTION`** — Removing `238` uncertain shallow wick fills collapses net expectancy from `+0.1166R` to **`+0.0190R`** (95% CI `[-0.0757, +0.1202]`).
- **`INT_PD_SESS_ALIGNED_BULL`:** **`PROMISING_UNCONFIRMED` / `REQUIRES_FORWARD_VALIDATION`** — Survives confirmed-only fill removal (`n=587`, `+0.1177R`, 95% CI `[+0.0031, +0.2310]`, OOS `+0.0673R` at `1.0x` OHLCV proxy), but fails `1.5x` cost stress and lacks historical Bid/Ask and unseen forward data.
- **MEGALORD:** **0** components ready for production integration.
