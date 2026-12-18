import os, json

BASE = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY"
CT23 = os.path.join(BASE, "CHECKLISTTRIGGER_2_3")
BEG = os.path.join(BASE, "BEGONYA_FINAL_AUDIT")

def w(folder, name, text):
    with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
        f.write(text.strip() + "\n")

# CT2.3 Markdowns
w(CT23, "ct23_fill_uncertainty_root_cause.md", """
# ChecklistTrigger 2.3 — Fill Uncertainty Root Cause

- **Code Condition (`ct21_alpha_miner.ts`):** `fillUncertain = pen < 0.5 * costPrice` where `pen = entryPrice - b.low` (Bullish) or `b.high - entryPrice` (Bearish).
- **Meaning:** Out of 1,613 filled trades (`812` Bearish, `801` Bullish), **452 trades** (`238` Bearish, `214` Bullish) only touched the limit price by less than half the round-trip spread/cost. On OHLCV bars without Bid/Ask, these shallow wick touches are **unconfirmed fills**.
""")

w(CT23, "ct23_matched_opportunity_analysis.md", """
# ChecklistTrigger 2.3 — Matched Opportunity & PD/VOL Decomposition

- **Confirmed-Only (`fill_uncertain=False`) Decomposition (`ct23_pd_vol_decomposition.csv`):**
  - `VOL_HIGH` alone (`PD_OFF_VOL_ON`) provides the primary lift over unfiltered directional baselines.
  - Adding `pdSession` (`PD_ON_VOL_ON`) improves `INT_PD_SESS_ALIGNED_BULL` (`n=587`, `+0.1177R`, 95% CI `[+0.0031, +0.2310]`, OOS `+0.0673R`), whereas `INT_PD_SESS_ALIGNED_BEAR` (`n=574`) drops to `+0.0190R` (95% CI `[-0.0757, +0.1202]`) once uncertain fills are removed.
""")

w(CT23, "ct23_execution_data_status.md", """
# ChecklistTrigger 2.3 — Execution Data Status

- **Historical Bid/Ask / Tick / Broker Spread:** `BLOCKED` (not stored by user; `OHLCV_FIXED_COST_PROXY` is the only available historical execution model).
- **Required Future Data:** Live `shadow-quotes.jsonl` recording Bid/Ask at signal and fill timestamps.
""")

w(CT23, "ct23_final_decision.md", """
# ChecklistTrigger 2.3 — Final Decision

- **`INT_PD_SESS_ALIGNED_BEAR`:** **`FAILED_FILL_ASSUMPTION`** — Removing `238` uncertain shallow wick fills collapses net expectancy from `+0.1166R` to **`+0.0190R`** (95% CI `[-0.0757, +0.1202]`).
- **`INT_PD_SESS_ALIGNED_BULL`:** **`PROMISING_UNCONFIRMED` / `REQUIRES_FORWARD_VALIDATION`** — Survives confirmed-only fill removal (`n=587`, `+0.1177R`, 95% CI `[+0.0031, +0.2310]`, OOS `+0.0673R` at `1.0x` OHLCV proxy), but fails `1.5x` cost stress and lacks historical Bid/Ask and unseen forward data.
- **MEGALORD:** **0** components ready for production integration.
""")

# Begonya Markdowns
w(BEG, "begonya_manual_behavior_analysis.md", """
# Begonya Manual Behavior Analysis

- **Source:** `docs/SMC_JOURNAL.md` (139 parsed headers; 38 raw R-labeled entries, 14 dollar-only, 34 skipped, 6 open/pending, 5 early bot autopsy, 42 other).
- **Evidence Level:** `JOURNAL_REPORTED` (0 `BROKER_VERIFIED` statements, 0 video recordings).
- **Conclusion:** Manual `1M` confirmation filtering cannot be promoted to a mechanical alpha rule without broker-verified execution logs and initial stop-risk (`1R`) records.
""")

w(BEG, "begonya_final_decision.md", """
# Begonya Final Decision

- **Classification:** **`INSUFFICIENT_EVIDENCE`** (`JOURNAL_REPORTED_POSITIVE` in raw journal, but `0` broker-verified trades and `0` video recordings).
""")

# Combined Final Decision 2.3
w(BASE, "CHECKLISTTRIGGER_BEGONYA_FINAL_RESEARCH_DECISION_2_3.md", """
# ChecklistTrigger 2.3 & Begonya — Final Research Decision

## 1. ChecklistTrigger
- **`INT_PD_SESS_ALIGNED_BEAR`:** `FAILED_FILL_ASSUMPTION` (`+0.1166R` -> `+0.0190R` when `238` uncertain fills are removed).
- **`INT_PD_SESS_ALIGNED_BULL`:** `PROMISING_UNCONFIRMED` / `REQUIRES_FORWARD_VALIDATION` (`+0.1177R`, `n=587`, 95% CI `[+0.0031, +0.2310]` at `1.0x` OHLCV proxy; fails `1.5x` cost stress; Bid/Ask `BLOCKED`).
- **MEGALORD:** **0** components ready for production.

## 2. Begonya
- **`INSUFFICIENT_EVIDENCE`:** `docs/SMC_JOURNAL.md` parsed at trade level (`begonya_trade_ledger_full.csv`), 0 broker-verified statements, kept 100% separate from ChecklistTrigger.
""")
print("All CT2.3, Begonya, and Final Decision 2.3 reports generated.")
