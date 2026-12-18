# ChecklistTrigger 2.2 & Begonya — Final Research Decision

## 1. ChecklistTrigger (`REQUIRES_FORWARD_VALIDATION` / `FAILED_COST_STRESS` at 1.5x)
- `INT_PD_SESS_ALIGNED_BEAR` (`n=812`, `+0.1166R` at `1.0x`, BE `1.414x`, `-0.0242R` at `1.5x`) and `INT_PD_SESS_ALIGNED_BULL` (`n=801`, `+0.1099R` at `1.0x`, BE `1.399x`, `-0.0277R` at `1.5x`) show genuine incremental edge (`+0.178R`) over unfiltered controls at `1.0x` OHLCV proxy cost, but fail `1.5x` cost stress and lack historical Bid/Ask data and unseen forward OOS data.
- **MEGALORD:** No standalone alpha ready for production.

## 2. Begonya (`INSUFFICIENT_EVIDENCE`)
- 49 unique manual trades in `docs/SMC_JOURNAL.md` (42 R-labeled: `21W/21L`, `+17.59R`), 0 broker-verified statements, 0 video recordings. Kept 100% separate from ChecklistTrigger.
