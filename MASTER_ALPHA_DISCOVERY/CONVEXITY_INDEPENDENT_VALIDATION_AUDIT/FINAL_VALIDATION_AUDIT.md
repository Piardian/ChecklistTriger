# Convexity D1 Candidates — Independent Validation Audit

1. **Reproduction:** `CONV_D1_BASE_DC20_ATR2` (`n=105`, `+29.9R`, `exp=+0.2847R`, `PF=1.88`) and `CONV_D1_EMA200_ON` (`n=80`, `+31.06R`, `exp=+0.3882R`, `PF=2.4545`) reproduced 100% identically.
2. **Execution Integrity:** `shift(1)` Donchian, causal `EMA200`/`ATR(14)`, `d1[i+1].open` entry, conservative `SL-first` intrabar order. No historical Bid/Ask on disk (`OHLCV_FIXED_COST_PROXY`).
3. **Cost Stress:** Both variants remain positive up to `2.0x` cost stress (see `cost_stress_test.csv`).
4. **Statistical & OOS Status:** `p_holm` across 5 Phase 1 variants is `0.11` (Base) and `0.02` (EMA200). Because `replay_1year` was already used in Phase 1, **no virgin OOS exists**.
5. **Final Classification:** Both variants are **`REQUIRES_FORWARD_VALIDATION`** (strongest candidates in the entire Phase 1 space, but require unseen forward data + live Bid/Ask spread logging before any MEGALORD integration).
