# ChecklistTrigger 2.0 — Hypothesis Catalog

- **Total Hypotheses Tested:** 110 (101 single-factor/entry-exit in `ct2_experiment_registry.csv` + 9 targeted interactions).
- **Families:**
  - `A_PD_ANCHOR` (42), `A_PD_9CELL` (18), `B_MTF_TREND` (7), `C_D_STRUCT_POI` (10), `E_LIQUIDITY` (4), `F_G_ENTRY_EXIT` (12), `H_SESSION` (5), `H_VOLATILITY` (3), `I_INTERACTIONS` (9).
- **Blocked / Not Tested Due to Data:**
  - `5M` confirmation across 9 symbols (`BLOCKED`: no 5M historical data).
  - `1M` confirmation across 8/9 symbols (`BLOCKED`: only `USDCAD_1m.json` exists).
  - Real historical Bid/Ask spread & tick execution (`BLOCKED`: OHLCV only; fixed asset-class cost model used).
