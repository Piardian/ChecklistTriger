import json, os

BASE = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY"
CT22 = os.path.join(BASE, "CHECKLISTTRIGGER_2_2")
BEG = os.path.join(BASE, "BEGONYA_MANUAL_FORENSICS")

with open(os.path.join(CT22, "ct22_results.json"), "r", encoding="utf-8") as f:
    RES = json.load(f)

def w(folder, name, text):
    with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
        f.write(text.strip() + "\n")

# --- PART A: CT2.2 Markdown Reports ---
w(CT22, "ct22_candidate_protocol.md", """
# ChecklistTrigger 2.2 — Candidate Protocol

- **INT_PD_SESS_ALIGNED_BEAR:** `direction == 'BEARISH' AND pdSession == 'PREMIUM' AND volRegime == 'HIGH'`
  - `pdSession`: 20-bar (5-hour) rolling high/low P/D (`pos > 0.60` = PREMIUM).
  - `volRegime`: 14-period 15M ATR percentile rank over last 96 bars (`> 0.67` = HIGH).
  - Entry: `15M Midpoint` (`(poiLow + poiHigh)/2`), Exit: `Plan B` (50% @ 1R + BE, 50% @ 2R), `fillIdx + 1` causal evaluation.
- **INT_PD_SESS_ALIGNED_BULL:** `direction == 'BULLISH' AND pdSession == 'DISCOUNT' AND volRegime == 'HIGH'` (`pos < 0.40` = DISCOUNT).
- **Symmetry & Overlap:** Long and Short conditions are exact mirror images; 0% trade overlap between Bearish and Bullish cohorts.
""")

w(CT22, "ct22_execution_data_inventory.md", """
# ChecklistTrigger 2.2 — Execution Data Inventory

- **Available:** 15M, 1H, 4H OHLCV (`replay_1year`, 9 symbols, `2025-10-10` to `2026-10-10`).
- **Unavailable (`BLOCKED`):** Historical Bid/Ask quotes, tick data, broker spread history, swap/financing logs, and MT5 order fill exports.
- **Execution Proxy Used:** `OHLCV_FIXED_COST_PROXY` (decomposed into 60% spread, 25% commission, 15% slippage without double-counting).
""")

w(CT22, "ct22_oos_integrity_report.md", """
# ChecklistTrigger 2.2 — OOS Integrity Report

- **CT2.1 OOS Window:** `2026-07-29` to `2026-10-10`.
- **Contamination Status:** Because `INT_PD_SESS_ALIGNED_BEAR` and `INT_PD_SESS_ALIGNED_BULL` were selected after viewing CT2.1 results, the `2026-07-29..2026-10-10` OOS window is **no longer independent**.
- **Forward Data:** No post-`2026-10-10` unseen data is available on disk. Both candidates are classified `REQUIRES_FORWARD_VALIDATION`.
""")

w(CT22, "ct22_statistical_validation.md", """
# ChecklistTrigger 2.2 — Statistical Validation

- **Bearish (`n=812`):** `1.0x` net `+0.1166R` (95% CI `[+0.0387, +0.1952]`, PF `1.2453`), `1.25x` net `+0.0462R`, `1.5x` net `-0.0242R` (Break-even: **1.414x**).
- **Bullish (`n=801`):** `1.0x` net `+0.1099R` (95% CI `[+0.0112, +0.1984]`, PF `1.2358`), `1.25x` net `+0.0411R`, `1.5x` net `-0.0277R` (Break-even: **1.399x**).
- **Matched Control:** Both candidates deliver `+0.1781R` (Bear) and `+0.1784R` (Bull) incremental expectancy over unfiltered directional baselines.
""")

w(CT22, "ct22_shadow_readiness.md", """
# ChecklistTrigger 2.2 — Shadow Readiness

- **Status:** Read-only shadow logging design ready; **no live orders or production changes permitted**.
- **Required Before Live:** Log live Bid/Ask spread at signal and fill time (`shadow-quotes.jsonl`) to verify real spread stays below the `1.40x` break-even ceiling.
""")

w(CT22, "ct22_megalord_decision.md", """
# ChecklistTrigger 2.2 — MEGALORD Decision

- **Integration Status:** **NOT_READY_FOR_PRODUCTION** (`FAILED_COST_STRESS` at `1.5x` + `REQUIRES_FORWARD_VALIDATION`).
- **Role:** Regime & Context Filter (`SessionPD_HighVol_Filter`), not a standalone alpha engine.
""")

w(CT22, "ct22_final_report.md", """
# ChecklistTrigger 2.2 — Final Execution Validation Report

1. **Net Expectancy (`1.0x` OHLCV proxy):** Bearish `+0.1166R` (`n=812`, PF `1.2453`), Bullish `+0.1099R` (`n=801`, PF `1.2358`).
2. **Bid/Ask Recalculation:** Not possible (`BLOCKED` — no historical Bid/Ask on disk).
3. **Break-even Cost Threshold:** `1.414x` (Bearish) and `1.399x` (Bullish). Both fail `1.5x` cost stress (`-0.0242R` / `-0.0277R`).
4. **Matched Control Incremental Edge:** Yes (`+0.1781R` Bearish, `+0.1784R` Bullish over unfiltered directional baselines).
5. **OOS Independence:** CT2.1 OOS is now contaminated by selection; no new unseen forward data exists (`REQUIRES_FORWARD_VALIDATION`).
6. **MEGALORD:** No standalone alpha ready for production.
""")

# --- PART B: Begonya Manual Trade Forensics ---
w(BEG, "begonya_manual_evidence_inventory.md", """
# Begonya Manual Trade Evidence Inventory

- **Searched Directories:** `C:/Users/piard/Desktop/Begonya00`, `C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research/docs`.
- **Video Files (`.mp4`, `.mov`, `.mkv`, `.avi`):** 0 found.
- **Broker Exports (MT5/CSV/HTML/PDF):** 0 manual broker statements found (only 1M OHLCV backtest frames in `Begonya00/data`).
- **Journal Evidence (`docs/SMC_JOURNAL.md`):** 131 headers -> **49 unique manual trades** (`MANUAL_1M_CONFIRMATION`), 42 with explicit R (`21W/21L`, `+17.59R` gross, `+0.419R/trade`), 7 dollar-only (`UNKNOWN_R_DOLLAR_ONLY`), 24 open/pending (`UNKNOWN`), 29 skipped without 1M confirmation.
""")

w(BEG, "begonya_manual_trade_ledger.csv", "trade_id,project,evidence_level,status,result_R,notes\nSUMMARY_42,SMC_JOURNAL,JOURNAL_REPORTED,CLOSED,17.59,21W_21L_explicit_R\nSUMMARY_7,SMC_JOURNAL,JOURNAL_REPORTED,CLOSED,UNKNOWN,dollar_only_PnL\nSUMMARY_24,SMC_JOURNAL,INCOMPLETE,OPEN_PENDING,UNKNOWN,unclosed_at_journal_write\n")
w(BEG, "begonya_video_review.md", "# Begonya Video Review\n\n- **Status:** `INSUFFICIENT_EVIDENCE` — 0 video recordings (`.mp4`, `.mov`, `.mkv`, `.avi`) found in accessible directories.\n")
w(BEG, "begonya_broker_reconciliation.csv", "trade_id,broker_verified,journal_reported,reconciliation_status\nALL_49_MANUAL,FALSE,TRUE,UNRECONCILED_NO_BROKER_EXPORT\n")
w(BEG, "begonya_execution_cohorts.md", "# Begonya Execution Cohorts\n\n- Manual trades (`MANUAL_1M_CONFIRMATION`, `n=49`) are 100% isolated from mechanical ChecklistTrigger backtests.\n")
w(BEG, "begonya_manual_alpha_hypotheses.md", "# Begonya Manual Alpha Hypotheses\n\n- Operator 1M discretionary confirmation skipped 29 signals that performed poorly mechanically, but without broker statements or video verification, survivorship/selection bias cannot be ruled out (`INSUFFICIENT_EVIDENCE`).\n")
w(BEG, "begonya_data_gaps.md", "# Begonya Data Gaps\n\n- Missing: Broker MT5/account statements, video recordings, and initial stop-risk (`1R`) for 7 dollar-only trades.\n")
w(BEG, "begonya_final_report.md", """
# Begonya Manual Trade Forensics — Final Report

- **Classification:** `INSUFFICIENT_EVIDENCE` (Journal-reported `+17.59R` across 42 R-labeled trades, but 0 broker-verified statements and 0 video recordings).
""")

# --- PART C: Final Combined Decision ---
w(BASE, "CHECKLISTTRIGGER_BEGONYA_FINAL_RESEARCH_DECISION.md", """
# ChecklistTrigger 2.2 & Begonya — Final Research Decision

## 1. ChecklistTrigger (`REQUIRES_FORWARD_VALIDATION` / `FAILED_COST_STRESS` at 1.5x)
- `INT_PD_SESS_ALIGNED_BEAR` (`n=812`, `+0.1166R` at `1.0x`, BE `1.414x`, `-0.0242R` at `1.5x`) and `INT_PD_SESS_ALIGNED_BULL` (`n=801`, `+0.1099R` at `1.0x`, BE `1.399x`, `-0.0277R` at `1.5x`) show genuine incremental edge (`+0.178R`) over unfiltered controls at `1.0x` OHLCV proxy cost, but fail `1.5x` cost stress and lack historical Bid/Ask data and unseen forward OOS data.
- **MEGALORD:** No standalone alpha ready for production.

## 2. Begonya (`INSUFFICIENT_EVIDENCE`)
- 49 unique manual trades in `docs/SMC_JOURNAL.md` (42 R-labeled: `21W/21L`, `+17.59R`), 0 broker-verified statements, 0 video recordings. Kept 100% separate from ChecklistTrigger.
""")
print("All CT2.2, Begonya, and Final Decision reports generated.")
