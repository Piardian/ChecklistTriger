# ChecklistTrigger 2.3 & Begonya — Final Research Decision

## 1. ChecklistTrigger
- **`INT_PD_SESS_ALIGNED_BEAR`:** `FAILED_FILL_ASSUMPTION` (`+0.1166R` -> `+0.0190R` when `238` uncertain fills are removed).
- **`INT_PD_SESS_ALIGNED_BULL`:** `PROMISING_UNCONFIRMED` / `REQUIRES_FORWARD_VALIDATION` (`+0.1177R`, `n=587`, 95% CI `[+0.0031, +0.2310]` at `1.0x` OHLCV proxy; fails `1.5x` cost stress; Bid/Ask `BLOCKED`).
- **MEGALORD:** **0** components ready for production.

## 2. Begonya
- **`INSUFFICIENT_EVIDENCE`:** `docs/SMC_JOURNAL.md` parsed at trade level (`begonya_trade_ledger_full.csv`), 0 broker-verified statements, kept 100% separate from ChecklistTrigger.
