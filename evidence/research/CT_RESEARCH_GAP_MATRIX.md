# ChecklistTrigger — Research Gap Matrix

**Audit date:** 2026-12-11  
**Base commit:** `c5cd319b1bfe750c0ca00244b6b90a3cff5be9bc`  
**Scope:** Evidence gaps only. This document does not authorize or initiate new experiments.

## Status definitions

- **DONE — code:** Source implementation exists.
- **DONE — test:** Unit or deterministic behavior tests exist.
- **TESTED — inconclusive:** Historical/observational study exists but does not establish positive edge.
- **PARTIAL:** Tested only in a bundle, narrow universe, short period, or inadequate sample.
- **NOT FOUND:** No dedicated implementation or report identified in the reviewed main tree.
- **BLOCKED:** A meaningful test cannot be completed with the currently identified data/evidence.
- **UNTESTED*:** No independent test was found in the reviewed reports; this is not proof it was never tested elsewhere.

## 1. Existing evidence and gaps

| Hypothesis / component | Code status | Research status | Primary gap | Priority |
|---|---|---|---|---|
| Swing / BOS / CHoCH | DONE — code/tests | TESTED — inconclusive | Need larger independent OOS with fixed signal/outcome definitions | Medium |
| Displacement quality | DONE — code/tests | TESTED — inconclusive | Strong displacement did not map monotonically to better outcomes in 56-record sample | Medium |
| OB alone | DONE — code/tests | UNTESTED* independently | Must separate OB from FVG, P/D, HTF, sweep and session filters | High |
| FVG alone | DONE — code/tests | PARTIAL | Existing studies bundle it with OB and other conditions | High |
| OB + FVG combination | DONE — code/tests | PARTIAL | Need factorial or pre-registered incremental attribution; avoid post-hoc combinations | Medium |
| 4H × 1H P/D matrix | DONE — code | TESTED — inconclusive | 18/18 cells reported tested; no robust cost/OOS pass | Closed for current evidence |
| 4H × 1H × 15M P/D | Code primitives exist | UNTESTED* | No dedicated triple-timeframe independent study identified | Medium |
| 4H × 1H × 15M × 5M P/D | Code primitives exist | UNTESTED* | No dedicated four-timeframe study identified | Low |
| HTF trend alignment | DONE — code/tests | TESTED — negative/mixed in reviewed cohorts | H1 audit showed worsening; reconcile definitions before any new test | Low |
| Liquidity sweep | DONE — code/tests | TESTED — inconclusive | H3 marginal improvement was tiny and absolute expectancy remained negative | Low |
| Sweep + CHoCH | DONE — primitives | PARTIAL | Need isolated interaction test, not bundled discretionary classification | Medium |
| POI freshness / test count | DONE — code/tests | TESTED — mixed | Reduced stale/duplicate candidates but did not improve expectancy in H4 cohort | Low |
| POI lifecycle / dedup | DONE — code/tests | TESTED as hygiene | Preserve as correctness control; measure false rejection and candidate impact | Medium |
| IFVG alone | Not found as independently tested module | UNTESTED* | Define inversion event causally; distinguish from ordinary FVG retest | Medium |
| Breaker Block as distinct zone | NOT FOUND as separate lifecycle | UNTESTED* | Implement explicit zone semantics before testing | Low |
| Mitigation Block | NOT FOUND | UNTESTED* | Source/module discovery and unambiguous definition required | Low |
| IFVG + FVG + OB combinations | Partial primitives | UNTESTED* | Too many degrees of freedom; pre-register limited hypotheses | Low |
| OB + BB + FVG + IFVG | Partial / some not found | UNTESTED* | Avoid combinatorial mining; first define each component | Low |
| 1M entry confirmation / Unicorn | DONE — code | PARTIAL | Very small USDCAD sample; default option does not require iFVG; no multi-symbol OOS | Low |
| Market regime (price-derived) | DONE — code/tests | PARTIAL | Need independent incremental value after baseline features and costs | Medium |
| Session / killzone | DONE — code/tests | PARTIAL | Need adequate per-session sample and interaction controls | Medium |
| SMC + macro filter | No external macro engine found | BLOCKED historically | Point-in-time macro series and synchronized timestamps required | High, but data first |
| DXY + SMC | NOT FOUND | BLOCKED / UNTESTED* | Historical synchronized DXY and causal join | Medium |
| Yields + SMC | NOT FOUND | BLOCKED / UNTESTED* | Point-in-time yield data and vintage controls | Medium |
| VIX / risk-on-off + SMC | NOT FOUND | BLOCKED / UNTESTED* | Point-in-time index data, market-hours alignment | Medium |
| SMC + volatility + macro + session | No complete pipeline identified | UNTESTED* | Too many interacting degrees of freedom; test incremental blocks in sequence | Low |
| RSI / MACD / VWAP interactions | NOT FOUND in scan | UNTESTED* | Source discovery and pre-registered rationale | Low |
| Volume delta / CVD / order flow | NOT FOUND in scan | BLOCKED | Venue-matched trades/quotes and historical reconstruction | High if pursued |
| News freeze | DONE — code | PARTIAL operationally | Static event file may be stale; no automatic provider found | High operationally |
| Grade / narrative | DONE — code/tests | TESTED — inconclusive | Grade-outcome monotonicity not established; narrative ablation zero effect in subset | Low |
| Risk sizing | DONE — code/tests | Not an alpha hypothesis | Validate sizing, constraints and realized risk separately | Operational |

## 2. Cross-cutting blockers

### A. Data provenance and reproducibility
- Raw `data/` is absent from GitHub main because it is Git-ignored.
- Every replay must identify exact input file hashes, symbols, timeframes, date ranges, timezone, missing-bar policy, and data source.
- Do not interpret “27 instruments scanned” as 27 instruments with adequate trade samples. The V2 replay generated only 11 candidates and 4 terminal outcomes in the reviewed report.

### B. Execution realism
- OHLC bars cannot always resolve intrabar order of entry, stop, and target.
- CT2.3 historical summary identified 452 shallow-wick fills as uncertain without historical venue-matched Bid/Ask/tick data.
- Any strategy with tight stops is particularly sensitive to spread, slippage, and fill sequence.
- Include commission, spread, slippage, funding/borrow where applicable, latency, partial fills, and rejection behavior.

### C. Statistical validity
- Do not reuse the same data for hypothesis discovery, threshold tuning, and final OOS claims.
- Freeze definitions before testing.
- Report trade count, independent time span, symbol distribution, expectancy, PF, drawdown, confidence intervals, and per-regime performance.
- Apply multiple-testing correction when many cells, features, thresholds, or combinations are examined.
- Avoid treating a positive base-cost result as robust if it fails 1.5x/2x cost stress.

### D. Causal integrity
- All higher-timeframe values must be formed only from bars closed at the signal timestamp.
- No future POI mutation, outcome leakage into grades, or wall-clock timestamp substitutions.
- Signal timestamp, entry eligibility, order activation, fill, stop/target sequence, and expiry must be separately recorded.

### E. Macro data
- Macro inputs need point-in-time availability, release timestamps, revisions/vintages, timezone normalization, and synchronized market data.
- A price-derived ATR/impulse regime is not a substitute for DXY, VIX, yields, or economic-calendar information.

## 3. Priority order for future research (not an instruction to start now)

1. **Close the evidence-provenance gap:** recover the local datasets and exact hashes/date ranges corresponding to CT2.1, CT2.3, and H1–H5; place report artifacts and manifests in the research evidence tree without exposing private data.
2. **Resolve execution-data blockers:** establish whether venue-matched historical Bid/Ask/tick data exists for the intended instruments and dates. If it does not, classify fill-sensitive hypotheses as blocked rather than substituting optimistic OHLC assumptions.
3. **Reconcile canonical baseline definitions:** confirm signal timestamp, POI lifecycle, candidate deduplication, entry window, same-candle stop/target policy, costs, and outcome accounting across CT versions.
4. **Only then select one narrowly defined component:** prefer a component with an independent causal definition (e.g., OB alone or FVG alone) over a large confluence bundle.
5. **Run one frozen ablation and untouched OOS test:** no parameter search after viewing holdout results; use a predeclared cost model and multiple-testing plan.
6. **Shadow forward validation:** only after historical evidence passes, and only with immutable signal and execution logs.

## 4. Explicit non-goals for this audit

- No new backtests or parameter sweeps.
- No source-code or configuration changes.
- No connection to broker, MT5, Binance, TwelveData, Telegram, or live execution.
- No Task Scheduler or Windows service changes.
- No claim that a component is profitable based on code coverage, unit tests, small samples, or gross returns.

## 5. Decision

**Current state: 0 confirmed positive-alpha components.**  
**Megalord: no component approved for production alpha integration.**

ChecklistTrigger still contains reusable structural, POI, filter, entry, risk, and research infrastructure. The rational next move is not to combine everything. It is to preserve implementation/hygiene components, close data and execution gaps, then test one isolated component at a time under frozen protocols.
