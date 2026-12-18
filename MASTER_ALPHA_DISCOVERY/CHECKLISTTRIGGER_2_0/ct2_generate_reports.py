import os, json

BASE_DIR = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CHECKLISTTRIGGER_2_0"

def write_md(name, text):
    with open(os.path.join(BASE_DIR, name), "w", encoding="utf-8") as f:
        f.write(text.strip() + "\n")

write_md("ct2_baseline_and_source_audit.md", """
# ChecklistTrigger 2.0 — Baseline & Source Audit

- **Audit Date:** 2026-12-10
- **Source Repo:** `C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research`
- **Production Integrity:** Untouched (`src/`, `server/`, `config/` not modified).
- **Canonical Baseline (`B0`):** Verified from `reports/checklisttrigger_canonical_baseline.md` and `reports/ct_artifacts/ct_statistical_summary.json`:
  - **Universe:** 9 symbols (`EURUSD`, `GBPUSD`, `USDCAD`, `USDJPY`, `XAUUSD`, `BTCUSD`, `ETHUSD`, `SOLUSD`, `LTCUSD`), 1 year (`2025-10-10` to `2026-10-10`, 51 active weeks).
  - **B0 (`MECHANICAL_15M_MIDPOINT`, Plan B):** 402 signals, 201 filled (50.0%), gross `-0.0025R/trade`, net `-0.1732R/trade` (`PF = 0.7306`, 95% CI `[-0.3083R, -0.0397R]`).
  - **B0-ZT (`MECHANICAL_15M_ZONE_TOUCH`, Plan B):** 402 signals, 246 filled (61.2%), net `-0.0870R/trade` (`PF = 0.8377`).
- **CT2 Causal Extraction:** 24,536 unique causal setups extracted via `ct2_alpha_miner.ts` with strict `fillIdx + 1` TP/SL evaluation (eliminating same-bar fill/TP look-ahead bias).
""")

write_md("ct2_historical_experiment_coverage.md", """
# ChecklistTrigger 2.0 — Historical Experiment Coverage

## Previously Tested (CT1)
- **B0 / B0-ZT:** Canonical 15M Midpoint and Zone Touch baselines (FAILED).
- **H1:** 4H + 1H HTF trend alignment ON vs OFF (FAILED, `-0.0938R` delta).
- **H2:** Production P/D rule ON vs OFF vs STRICT (FAILED, `-0.0105R` / `-0.1239R` delta) — **narrowly tested**, did not test 7+ P/D range anchors or 9-cell 4H×1H matrix.
- **H3:** Sweep confirmation ON vs OFF (FAILED, `+0.0053R` delta).
- **H4:** POI freshness & duplicate control (FAILED for edge, reduced MaxDD `50.6R -> 36.8R`).
- **H5:** 1M confirmation on `USDCAD` 95k bars (INCONCLUSIVE, `n=2..4`, high spread/risk ratio `0.40R-0.52R`).

## Newly Covered in CT2 (110 Hypotheses)
- **A (P/D Range Anchors & 9-Cell Matrix):** 7 causal P/D anchors (`4H`, `1H`, `15M`, `D1`, `PrevDay`, `W1`, `Session`) × Discount/Equilibrium/Premium × Long/Short, plus 4H×1H 9-cell matrix.
- **B (MTF Trend):** 4H, 1H, D1, aligned, pullback, opposite, all-3 aligned.
- **C & D (Structure & POI):** BOS vs CHoCH, Close vs Wick break, OB vs FVG vs OB+FVG, POI touch count (`0`, `1`, `2+`).
- **E (Liquidity):** Sweep present vs absent, Sweep+CHoCH vs Sweep+BOS.
- **F & G (Entry & Exit):** Midpoint vs Zone Touch vs Market Entry × Plan B (Partial+BE), Plan A (2R), 1.5R, 3.0R.
- **H (Session & Regime):** Asia, London, NY Overlap, NY PM, Rollover × Low/Mid/High ATR Volatility.
- **I (Interactions):** High-volatility × Session P/D alignment, High-volatility × Session, High-volatility × Trend.
""")

write_md("ct2_manual_trade_evidence_inventory.md", """
# ChecklistTrigger 2.0 — Manual Trade Evidence Inventory (Begonya)

- **Source:** `docs/SMC_JOURNAL.md` (131 headers: `H1-H5` early autopsy + `1-126` live observation records) and `reports/checklisttrigger_execution_cohort_report.md`.
- **Cohort Isolation:** Strictly separated from mechanical backtests.
- **Evidence Classification:**
  - `JOURNAL_REPORTED`: 49 unique manual trades (`MANUAL_1M_CONFIRMATION`), of which 42 have explicit R (`21W / 21L`, 50.0% WR, `+17.59R` gross, `+0.419R/trade`) and 7 are `UNKNOWN_R_DOLLAR_ONLY` (`#9, #12, #15, #25, #32, #48, #54`).
  - `INCOMPLETE / UNKNOWN`: 24 open/pending records at journal write time.
  - `FILTERED_NO_1M_CONFIRMATION`: 29 signals skipped by operator.
  - `BROKER_VERIFIED / VIDEO_OBSERVED / SCREENSHOT_OBSERVED`: Not available in accessible project folders (0 verified broker exports or video/screenshot logs).
""")

write_md("ct2_hypothesis_catalog.md", """
# ChecklistTrigger 2.0 — Hypothesis Catalog

- **Total Hypotheses Tested:** 110 (101 single-factor/entry-exit in `ct2_experiment_registry.csv` + 9 targeted interactions).
- **Families:**
  - `A_PD_ANCHOR` (42), `A_PD_9CELL` (18), `B_MTF_TREND` (7), `C_D_STRUCT_POI` (10), `E_LIQUIDITY` (4), `F_G_ENTRY_EXIT` (12), `H_SESSION` (5), `H_VOLATILITY` (3), `I_INTERACTIONS` (9).
- **Blocked / Not Tested Due to Data:**
  - `5M` confirmation across 9 symbols (`BLOCKED`: no 5M historical data).
  - `1M` confirmation across 8/9 symbols (`BLOCKED`: only `USDCAD_1m.json` exists).
  - Real historical Bid/Ask spread & tick execution (`BLOCKED`: OHLCV only; fixed asset-class cost model used).
""")

write_md("ct2_candidate_alpha_components.md", """
# ChecklistTrigger 2.0 — Candidate Alpha Components

- **CONFIRMED_POSITIVE_EDGE:** **0**
- **PROMISING_UNCONFIRMED (9 candidates, none pass 1.5x cost stress):**
  1. `INT_PD_SESS_ALIGNED_BEAR` (`pdSession=PREMIUM` + `BEARISH` + `VOL_HIGH`): `n=812`, `net_1x=+0.1166R`, 95% CI `[+0.0387, +0.1952]`, `OOS=+0.2658R`, `1.5x=-0.0242R`.
  2. `INT_PD_SESS_ALIGNED_BULL` (`pdSession=DISCOUNT` + `BULLISH` + `VOL_HIGH`): `n=801`, `net_1x=+0.1099R`, 95% CI `[+0.0112, +0.1984]`, `OOS=+0.0819R`, `1.5x=-0.0277R`.
  3. `POI_FRESH_0_TOUCH`: `n=58`, `net_1x=+0.0483R`, 95% CI `[-0.3081, +0.3899]`, `OOS=-0.1292R`.
  4. `VOL_HIGH`: `n=4274`, `net_1x=+0.0295R`, 95% CI `[-0.0107, +0.0639]`, `OOS=+0.0250R`.
  5. `VOL_HIGH` × `4H1H_ALIGNED` / `SWEEP_CHOCH` / `LONDON` / `NY_OVERLAP` / `OB_FVG`: `+0.028R` to `+0.048R` at 1.0x, all negative at 1.5x.
""")

write_md("ct2_failed_and_blocked_hypotheses.md", """
# ChecklistTrigger 2.0 — Failed & Blocked Hypotheses

- **NEGATIVE (63):** All `simMarket` (market entry at close) variants (`-0.1647R` to `-0.2914R`), all `simTouch` variants, all `LOW` and `MID` volatility regimes, all individual sessions without `VOL_HIGH`, and all standalone P/D, Trend, Structure, and Liquidity filters at `1.0x` cost under strict `fillIdx + 1` evaluation.
- **INCONCLUSIVE (38):** Sub-cells with `< 50` filled trades or `< 8` active weeks (primarily sparse `4H x 1H` 9-cell P/D combinations and `POI_1_TOUCH`).
- **BLOCKED:** Multi-symbol `1M` / `5M` confirmation and tick-level Bid/Ask spread execution (data not on disk).
""")

write_md("ct2_multiple_testing_report.md", """
# ChecklistTrigger 2.0 — Multiple Testing Report

- **Method:** Holm-Bonferroni correction applied across all 101 primary experiments (`ct2_experiment_registry.csv`, column `p_holm`), plus 9 interaction tests.
- **Result:** 0 hypotheses survive Holm-Bonferroni correction at `alpha = 0.05` (`p_holm < 0.05` AND `1.5x` cost stress > 0).
""")

write_md("ct2_oos_contamination_map.md", """
# ChecklistTrigger 2.0 — OOS Contamination Map

- **Chronological Splits:**
  - `TRAIN`: `2025-10-10` to `2026-05-16`
  - `VAL`: `2026-05-17` to `2026-07-28`
  - `OOS`: `2026-07-29` to `2026-10-10`
- **Leakage Controls:** Strict `c.timestamp + tfMs <= analysisCloseTs` for HTF candles; strict `fillIdx + 1` for TP/SL evaluation; `SetupFamilyGuard` deduplication by `(symbol, direction, evCandleTs)`.
- **Contamination Status:** Clean. No OOS data was used to tune thresholds.
""")

write_md("ct2_megalord_component_map.md", """
# ChecklistTrigger 2.0 — MEGALORD Component Map

- **Ready for Production Integration:** **NONE (0)** — no component passed `CONFIRMED_POSITIVE_EDGE`.
- **Shadow / Research Regime Filter Candidate (Not Live):**
  - **Component:** `SessionPD_HighVol_Filter` (`volRegime == HIGH` + `pdSession` alignment)
  - **Role:** Regime & Context Filter (not a standalone alpha engine)
  - **Inputs:** 15M OHLCV, 14-period ATR percentile rank (`> 0.67`), 20-bar session high/low P/D (`< 0.40` long, `> 0.60` short).
  - **Requirement Before Integration:** Must be validated with live Bid/Ask spread logging (`shadow-quotes.jsonl`) to confirm it survives `1.5x` real spread.
""")

write_md("ct2_next_research_queue.md", """
# ChecklistTrigger 2.0 — Next Research Queue

1. Collect live Bid/Ask spread + `1M` bar shadow logs (`shadow-quotes.jsonl`) across all 9 symbols.
2. Test `SessionPD_HighVol_Filter` with real spread and minimum stop-distance cap (`costR <= 0.12R`).
3. Explore non-limit / momentum-breakout exit structures (e.g., ATR trailing stop) under `VOL_HIGH`.
""")

write_md("ct2_final_report.md", """
# ChecklistTrigger 2.0 — Final Research Report

## Executive Summary (3 Mandatory Answers)
1. **Kaç hipotez gerçekten test edildi?** **110 hipotez** (101 tek-faktörlü / giriş-çıkış deneyi + 9 etkileşim deneyi, 24,536 nedensel setup üzerinde).
2. **Kaç tanesi pozitif, negatif, inconclusive veya blocked çıktı?**
   - `CONFIRMED_POSITIVE_EDGE`: **0**
   - `PROMISING_UNCONFIRMED`: **9** (tümü `1.0x` maliyette pozitif, ancak `1.5x` maliyet stresinde negatif)
   - `NEGATIVE`: **63**
   - `INCONCLUSIVE`: **38** (yetersiz örneklem `< 50` işlem veya `< 8` hafta)
   - `BLOCKED`: **3 veri alanı** (çoklu sembol `1M`/`5M` ve gerçek Bid/Ask tick verisi yok)
3. **MEGALORD'a aktarılmaya değer kaç bağımsız alpha adayı bulundu?** **0** (canlıya hazır bağımsız alpha yok; yalnızca `VOL_HIGH + Session P/D` filtre adayı shadow doğrulama için önerildi).

## Key Findings (17 Questions Summary)
- **Baseline & Coverage:** `B0` (`-0.1732R`, `n=201`) doğrulandı. CT2 ile 24,536 nedensel setup çıkarıldı ve `fillIdx + 1` kuralıyla aynı-mum fill/TP yanlılığı tamamen temizlendi.
- **P/D & MTF Trend:** Tek başına hiçbir P/D anchor (`4H`, `1H`, `15M`, `D1`, `PrevDay`, `W1`, `Session`) veya MTF trend hizalaması `1.0x` maliyet sonrası pozitif edge üretmedi.
- **Structure, POI, Liquidity:** `OB_AND_FVG` ve `POI_FRESH_0_TOUCH` (`+0.0483R`, `n=58`) marjinal iyileşme gösterse de OOS ve maliyet stresini geçemedi. Sweep tek başına veya CHoCH ile birlikte edge üretmedi.
- **Entry & Exit:** Market giriş (`-0.1647R`) ve Zone Touch (`-0.0870R`..`-0.1709R`) negatif; Midpoint + Plan B (`50% @ 1R + BE, 50% @ 2R`) en az kaybettiren mekanik yapı oldu.
- **Session & Volatility Interaction:** `VOL_HIGH` (`ATR pct > 0.67`) + `Session P/D` uyumu (`INT_PD_SESS_ALIGNED_BULL`: `+0.1099R`, `INT_PD_SESS_ALIGNED_BEAR`: `+0.1166R`) hem 95% GA > 0 hem OOS > 0 verdi, ancak `1.5x` maliyet stresinde (`-0.024R` / `-0.028R`) negatife düştüğü için `PROMISING_UNCONFIRMED` olarak sınıflandırıldı.
""")
print("All 11 markdown reports generated successfully.")
