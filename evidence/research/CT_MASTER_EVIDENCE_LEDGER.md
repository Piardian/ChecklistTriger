# ChecklistTrigger — Master Evidence Ledger

**Audit date:** 2026-12-11  
**Repository:** `Piardian/ChecklistTriger`  
**Audited base:** `main` at `c5cd319b1bfe750c0ca00244b6b90a3cff5be9bc`  
**Working branch:** `audit/ct-evidence-ledger-2026-12-11`  
**Scope:** Read-only evidence synthesis. No strategy source, configuration, runtime, broker, market-data service, scheduler, or live-trading changes.

## 1. Executive decision

**No ChecklistTrigger component is currently validated as production-grade positive alpha.** The repository contains substantial SMC detection, filtering, scoring, entry, risk, and research infrastructure. That establishes implementation coverage, not predictive edge.

The strongest conclusion supported by the evidence reviewed is:
- Several filters may reduce exposure to poor setups in specific small counterfactual samples.
- The reviewed historical and live-journal samples are too small, overlapping, proxy-dependent, or execution-uncertain to establish a robust positive expectancy.
- No component should be promoted into Megalord as a proven alpha source on this evidence alone.
- Some components may still be useful as **risk controls, candidate-quality descriptors, execution mechanics, or research hypotheses**. Those roles must not be mislabeled as alpha.

## 2. Evidence hierarchy and interpretation

| Evidence class | What it establishes | What it does not establish |
|---|---|---|
| Source implementation | A rule or calculation exists in code | That the rule predicts returns |
| Unit tests | Code behaves as tested for specified cases | Historical profitability or robustness |
| Historical replay | Outcomes under the replay's data, timing, fills, and cost model | Live execution validity unless those assumptions are realistic |
| Counterfactual ablation | Incremental effect in the tested sample and pipeline | Generalizable causal value outside that sample |
| Live journal reconstruction | Observed outcomes for recorded setups | Unbiased prospective performance |
| Execution-grade OOS / forward evidence | Potential evidence of deployable expectancy if costs, fills, and sampling are sound | Guaranteed future performance |

Use the terms **implemented**, **tested**, **promising**, **inconclusive**, **failed**, and **confirmed** precisely. “Confirmed positive edge” requires positive net expectancy after realistic costs, adequate independent sample size, OOS/forward validation, and no unresolved material fill or look-ahead issue.

## 3. Evidence inventory

### 3.1 Current GitHub research reports

| Report | Dataset / scope | Main result | Evidence status |
|---|---|---|---|
| `evidence/research/v1-canonical-counterfactual-audit.md` | 27 instruments scanned; 15 canonical candidates; 12 resolved, 3 unresolved; terminal N=5 | Baseline: 1 TP / 4 STOP, -2R. Removing 4H direction or 4H P/D worsened results in this small sample. | Replay reproduction marked valid; sample insufficient for production rules |
| `evidence/research/v1-filter-attribution-audit.md` | Earlier filter attribution | Earlier population/outcome accounting was superseded after reconciliation. | Do not use standalone |
| `evidence/research/v1-filter-attribution-reconciliation.md` | Reconciliation of V1 filter audit | Explains why earlier attribution is not canonical. | Use reconciliation, not superseded figures |
| `evidence/research/v1-filter-oos-validation.md` | V1 OOS subset | Very small terminal sample (N=2 in reviewed report). | Insufficient |
| `evidence/research/v1-v2-56-live-audit.md` | 56 reconstructed live journal setups; 23 terminal | 12 TP / 11 STOP among terminal outcomes. Grade-level outcomes are non-monotonic in this sample. | Observational; not proof of grade alpha |
| `evidence/research/v2-27-instrument-historical-replay-audit.md` | 27 instruments scanned; 11 candidates; 4 terminal outcomes | 1 TP / 3 STOP; no A+ setups observed. | Insufficient sample |
| `evidence/research/v2-expanded-historical-oos-audit.md` | Expanded historical replay | Still a small candidate/terminal population. | Insufficient |
| `evidence/research/v2-elite-criteria-causal-research.md` | 56 live journal setups; counterfactual A+ criteria | Candidate A+ rule packages selected 0 TP / 2 STOP in terminal subset. | Decision: do not implement |
| `evidence/research/v2-grade-information-value-audit.md` | Grade/outcome information value | No reliable monotonic grade-to-outcome relationship established. | No proven grade alpha |
| `evidence/research/v2-ablation-audit.md` | Feature/grade sensitivity on separated datasets | Narrative removal had no grade effect on the reviewed historical candidate subset. | Sensitivity evidence, not edge |
| `evidence/research/v2-quality-aggregation-56-live-audit.md` | 56 live journal records | Evaluates grade aggregation and calibration. | Not proof of alpha |
| `evidence/research/v2-signal-discovery-yield-audit.md` | 15,138 bars; structure events and POI scans | Large detection funnel produced only 12 candidate setups. | Yield/coverage evidence, not expectancy |
| `evidence/research/v2-a-plus-ceiling-fix-56-live-audit.md` | 56 live journal records | Grade-ceiling and candidate rule analysis. | Not prospective validation |

### 3.2 Prior research artifacts referenced from earlier audit history

The following findings were available in the prior research record but the corresponding dedicated reports were **not present in the audited GitHub main tree** at the time of this audit. Treat these as historical evidence summaries, not as independently re-fetched repository artifacts in this branch.

| Artifact / experiment | Reported result | Interpretation |
|---|---|---|
| CT2.1 (115 experiments) | 13/115 positive at 1.0x cost; none passed both OOS and 1.5x cost stress | No robust positive component identified |
| CT2.1 4H × 1H P/D matrix | 18/18 cells tested; strongest cited cell +0.0063R, but 1.5x cost -0.1825R and CI crossed zero | Not an edge; does not establish 4H × 1H × 15M triple-timeframe coverage |
| CT2.1 session/P-D aligned cells | Base-cost positive values around +0.11R, but negative at 1.5x cost | Cost-fragile |
| CT2.3 fill audit | 1,613 filled trades; 452 shallow-wick fills uncertain without historical Bid/Ask/tick data | OHLC fill assumptions materially affect conclusions |
| CT2.3 bearish confirmed-only | Expectancy fell from +0.1166R to +0.0190R after uncertain fills removed; CI crossed zero | Failed fill-assumption robustness |
| CT2.3 bullish confirmed-only | n=587, +0.1177R, CI barely above zero on OHLCV proxy; failed 1.5x stress and lacked venue-matched Bid/Ask/forward validation | Promising proxy result, unconfirmed |
| Dec 9 H1–H5 audit, canonical 15M midpoint baseline | 402 signals / 201 filled; -0.1732R per filled trade, PF 0.7306 | Negative baseline under that replay |
| H1 HTF alignment | Expectancy worsened from -0.0695R to -0.1634R in the tested cohort | No positive marginal contribution in that cohort |
| H2 P/D alignment | Production P/D vs off delta -0.0105R; strict P/D delta -0.1239R | No positive marginal contribution |
| H3 sweep confirmation | Delta +0.0053R, absolute expectancy -0.1580R | Small relative improvement is not alpha |
| H4 POI freshness / dedup | Reduced duplicate/stale signals and max DD, but expectancy worsened by -0.0407R | Signal hygiene / risk effect, not positive edge |
| H5 1M entry confirmation | Two small USDCAD cohorts, 2/4 fills, both negative; micro-stop cost burden high | Insufficient sample; not validated |

**Do not add sample counts across CT2.0, CT2.1, CT2.3, V1, V2, and H1–H5.** These studies overlap in data, candidates, signal definitions, and/or replay populations. Summing them would create false sample size.

## 4. Repository and reproducibility constraints

- Audited `main` commit: `c5cd319b1bfe750c0ca00244b6b90a3cff5be9bc`.
- The GitHub tree contained 495 entries; `evidence/research/` contained 28 files at audit time.
- The raw `data/` directory was absent from the GitHub tree (README indicates data is Git-ignored). Historical reproduction therefore depends on local datasets and their exact hashes, date ranges, and provenance.
- Dedicated CT2.1, CT2.3, Dec 9 H1–H5, and the proposed master ledger/component/gap documents were not present in the audited main tree before this audit branch.
- CI workflow uses Node 20.x and 22.x, with install, typecheck, test, and build steps. At the audited commit, TypeScript typecheck passed; Node 22.x test step failed; Node 20.x step was cancelled; build did not run. Failure cause was not established in the reviewed output.
- `main` was reported unprotected in the audited branch metadata. This audit branch does not change branch protection.

## 5. Component-level conclusions

| Component family | Implementation evidence | Research evidence | Current classification |
|---|---|---|---|
| Swing / BOS / CHoCH | Detector modules and tests | V1/V2 observational and replay evidence; no robust edge | Implemented; alpha unconfirmed |
| Displacement | Scorer and leg logic | Strong displacement did not reliably improve live outcomes in reviewed sample | Implemented; hypothesis / quality feature |
| Order Block | Detector and POI lifecycle | Usually bundled with FVG/other filters | Implemented; independent alpha unproven |
| FVG | Detector and POI lifecycle | Usually bundled with OB/other filters | Implemented; independent alpha unproven |
| Premium / Discount | Calculator and HTF usage | CT2.1 and V1 ablations are not robustly positive | Implemented; filter/risk hypothesis |
| HTF bias / alignment | HTF bias calculator | H1 test worsened result in one cohort; V1 sample small | Implemented; no confirmed alpha |
| Liquidity sweep / magnets | Sweep and liquidity modules | H3 marginal delta near zero; live sample not conclusive | Implemented; no confirmed alpha |
| POI freshness / test count | POI test counter and validity/lifecycle modules | Can reduce stale/duplicate signals; tested expectancy did not improve in H4 summary | Signal hygiene / possible risk control |
| Entry mechanics | Midpoint, edge, zone touch, 1M Unicorn logic | 1M validation too small; fill uncertainty material | Execution mechanics; not alpha by itself |
| Risk engine / stop sizing | Risk and asset metric modules | No evidence that sizing alone creates predictive edge | Risk management |
| Market regime | 1H OHLC-derived ATR/impulse regime | No robust independent OOS alpha evidence found | Regime filter hypothesis, not external macro |
| Session / killzone | Session and killzone logic | Interaction evidence incomplete / small | Timing filter hypothesis |
| News guard | Local JSON schedules + optional shared events | No automatic calendar provider found in inspected code | Operational risk gate; schedule freshness concern |
| Grade / narrative | Setup quality and narrative modules | Grade monotonicity not established; narrative removal had zero grade effect in reviewed ablation | Scoring / presentation; alpha unconfirmed |

## 6. Megalord integration gate

No component is approved as a proven alpha module. A future component may be considered for shadow integration only after:
1. A frozen causal definition and no-look-ahead proof.
2. Independent ablation against a fixed baseline.
3. Adequate multi-symbol, multi-regime sample with untouched OOS.
4. Venue-matched bid/ask or tick-level fill reconstruction where required.
5. Commission, spread, slippage, funding/borrow, and latency modeled conservatively.
6. Positive net expectancy with confidence interval and multiple-testing correction addressed.
7. 1.5x and preferably 2.0x cost stress remaining economically viable.
8. Forward shadow evidence with immutable signal/fill logs.

**Current decision: 0 confirmed alpha components; 0 components approved for production alpha integration.**

## 7. Files in this audit set

- `CT_MASTER_EVIDENCE_LEDGER.md`
- `CT_COMPONENT_UNIVERSE.md`
- `CT_RESEARCH_GAP_MATRIX.md`

These documents are an evidence synthesis, not a new experiment or a claim that missing historical raw data has been recovered.
