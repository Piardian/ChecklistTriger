# ChecklistTrigger 2.0 — Baseline & Source Audit

- **Audit Date:** 2026-12-10
- **Source Repo:** `C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research`
- **Production Integrity:** Untouched (`src/`, `server/`, `config/` not modified).
- **Canonical Baseline (`B0`):** Verified from `reports/checklisttrigger_canonical_baseline.md` and `reports/ct_artifacts/ct_statistical_summary.json`:
  - **Universe:** 9 symbols (`EURUSD`, `GBPUSD`, `USDCAD`, `USDJPY`, `XAUUSD`, `BTCUSD`, `ETHUSD`, `SOLUSD`, `LTCUSD`), 1 year (`2025-10-10` to `2026-10-10`, 51 active weeks).
  - **B0 (`MECHANICAL_15M_MIDPOINT`, Plan B):** 402 signals, 201 filled (50.0%), gross `-0.0025R/trade`, net `-0.1732R/trade` (`PF = 0.7306`, 95% CI `[-0.3083R, -0.0397R]`).
  - **B0-ZT (`MECHANICAL_15M_ZONE_TOUCH`, Plan B):** 402 signals, 246 filled (61.2%), net `-0.0870R/trade` (`PF = 0.8377`).
- **CT2 Causal Extraction:** 24,536 unique causal setups extracted via `ct2_alpha_miner.ts` with strict `fillIdx + 1` TP/SL evaluation (eliminating same-bar fill/TP look-ahead bias).
