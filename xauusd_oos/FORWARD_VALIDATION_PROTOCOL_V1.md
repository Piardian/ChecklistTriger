# XAUUSD Four-Arm Independent Forward Validation Protocol v1

**Status:** PRE-REGISTERED DESIGN — NOT YET RUN  
**Research branch:** `research/xauusd-four-arm-filter-ablation-v1`  
**Prior replay holdout:** 2026-10-11T00:00:00Z to 2026-12-12T00:00:00Z (exclusive)  
**Decision scope:** Research only. No production, broker, or live-order changes.

## 1. Objective

Independently test whether bypassing either or both of the following ChecklistTrigger gates improves XAUUSD net expectancy under realistic execution:

- `risk_below_noise_floor`
- `inducement_liquidity_trap`

The prior four-arm replay is exploratory and post-selection. Its results must not be reused as confirmatory evidence. This protocol freezes the next test before its outcomes are observed.

## 2. Frozen arms

Run all arms over the exact same chronological market stream, code version, data source, and execution model:

1. `baseline`: no bypasses.
2. `risk_bypass_only`: bypass only `risk_below_noise_floor`.
3. `inducement_bypass_only`: bypass only `inducement_liquidity_trap`.
4. `joint_bypass`: bypass both named gates.

Every other signal rule, filter, session/killzone rule, cooldown, quarantine, POI lifecycle rule, candidate deduplication rule, entry window, invalidation rule, target, and maximum holding period must remain identical to the frozen baseline implementation. No arm-specific tuning is allowed.

Before collecting confirmatory observations, record the exact repository commit, configuration/environment manifest, protocol hash, data-source identity, and hashes of all code/config inputs. The replay-only bypass guard must remain enforced. No production behavior may be changed.

## 3. Chronological holdout

- Start only after this protocol and the four arm configurations are frozen.
- Use data strictly later than the prior holdout end, 2026-12-12T00:00:00Z.
- Do not include any earlier bars/ticks in outcome evaluation. Earlier history may be used only for indicator warm-up, with warm-up observations excluded from scoring.
- Do not inspect interim arm performance, alter thresholds, stop selectively, or restart the test based on observed results.
- Continue until **both** conditions are met: at least 100 closed trades per arm and at least 30 distinct detection days in each arm. Also require at least 90 calendar days of forward collection. If the criteria are not reached within 180 calendar days, close the test as INCONCLUSIVE rather than lowering thresholds.
- If a market-data outage or schema/quality failure occurs, pause collection for all arms together, log the interval and reason, and resume only under the same frozen protocol. Never silently fill missing data.

These are minimum evidence gates, not a guarantee of statistical power. Report actual counts and uncertainty; do not describe the thresholds as proof.

## 4. Market data and execution

### Required source data

Use timestamped tick-level BID and ASK quotes from the intended execution venue/broker, or document explicitly that the source is only a proxy. Preserve raw source files unchanged and record:

- venue/provider and instrument symbol specification;
- timezone and timestamp precision;
- bid, ask, quote update sequence, and missing/duplicate/out-of-order records;
- contract size, tick size/value, trading hours, and financing rules where applicable;
- raw-file hashes and data-preparation code/version.

A midpoint-only feed is insufficient for execution-grade conclusions.

### Fill and cost model

- Long entries execute against ASK; long exits execute against BID.
- Short entries execute against BID; short exits execute against ASK.
- Apply the actual account/venue commission schedule and documented financing/swap charges.
- Model slippage from observed quote/trade data using a predeclared rule. If actual order/fill data are unavailable, state the proxy and keep the result below execution-grade.
- Resolve stop/target chronology from ordered BID/ASK ticks, not candle OHLC assumptions.
- Record rejected/unfilled entries, spread at signal and fill, slippage, commission, financing, and net P&L for every trade.
- Do not substitute a flat R haircut for measured costs in the primary result. Flat-R haircuts may be shown only as secondary sensitivity analysis.

## 5. Outcome contract and accounting

Freeze one outcome contract for all arms before the first scored observation. Keep entry window, maximum hold, invalidation, target R, and exit policy unchanged across arms. Use the same risk normalization and position-sizing convention for every arm.

For every candidate, preserve:
- candidate and signal IDs;
- arm, detection timestamp, source-signal timestamp, direction, POI type;
- feature snapshot captured at detection time (no retrospective feature reconstruction);
- whether entry was triggered, rejected, expired, or unresolved;
- entry/exit timestamps and executable bid/ask prices;
- gross R, every cost component, and net R;
- exit reason, MFE/MAE, and data-quality flags.

An expired or unfilled candidate is not a closed trade and must not be silently counted as a loss or omitted from candidate-flow reporting. Report candidate counts, fill rates, and closed-trade counts separately.

## 6. Endpoints and statistical analysis

### Primary endpoint

Per-arm mean **net R per closed trade**, after spread, commission, slippage, and financing. Report the numerator, denominator, mean, median, standard deviation, and 95% confidence interval.

### Predeclared contrasts

Calculate these four contrasts in net R:
- risk bypass only minus baseline;
- inducement bypass only minus baseline;
- joint bypass minus baseline;
- joint bypass minus the better single-bypass arm (selected by observed net expectancy; label this last comparison exploratory unless multiplicity is handled).

For the three gate-effect contrasts against baseline, use a detection-day block bootstrap with a fixed seed recorded in the report and at least 10,000 replicates. Preserve within-day dependence. Apply Holm correction across the three primary gate-effect comparisons. Report unadjusted and adjusted p-values/intervals where available. Do not treat individual ticks or candles as independent samples.

### Secondary endpoints

Profit factor, win rate, maximum drawdown, trade count, candidate-to-fill conversion, average cost in R and price units, exposure time, and performance by predeclared market regime/session. Subgroup analyses are descriptive unless separately preregistered and adequately powered.

## 7. Data integrity and leakage controls

- Verify monotonic timestamps and duplicate handling.
- Verify no future candle, incomplete higher-timeframe bar, or post-detection feature enters a signal snapshot.
- Verify BID/ASK side correctness for every entry and exit.
- Verify no same-candle ambiguity is resolved using future information.
- Verify all four arms consume identical raw market data and timestamps.
- Reconcile candidate IDs across arms; report shared and arm-specific candidates.
- Hash raw data, prepared data, protocol, code, and final outputs.
- Run a deterministic replay twice and require identical candidate/trade ledgers and summary metrics.

Any material violation invalidates confirmatory status; document it and rerun only with a new protocol version and a new untouched forward period.

## 8. Decision rules

- **PROMISING, not proven:** positive net expectancy but confidence interval includes zero, or minimum evidence/quality gates are not met.
- **INCONCLUSIVE:** insufficient trades/detection days, material data-quality limitation, or confidence interval includes zero without convincing robustness.
- **FAILED:** net expectancy is non-positive after measured costs, or the result is materially dependent on a fragile execution/data assumption.
- **RESEARCH PASS (not automatic deployment):** positive net expectancy after measured costs, 95% confidence interval above zero for the relevant Holm-adjusted primary contrast, adequate evidence gates, deterministic replication, and no material integrity violations.

No result from this protocol authorizes live deployment. Any operational acceptance, paper forward test, and deployment decision require separate approval and controls.

## 9. Current readiness blockers

The prior four-arm report used midpoint entry and OHLC outcome replay, reported no repository commit, and explicitly stated it was not execution-grade. The earlier tick dataset ends at the prior holdout boundary. Therefore this protocol is **designed but not yet executable as an independent confirmatory test** until a new post-boundary dataset is collected and venue-matched BID/ASK, commission, and slippage inputs are available.

## 10. Required final artifacts

1. Frozen protocol and SHA-256.
2. Code commit and complete configuration/environment manifest.
3. Raw tick manifest and integrity report.
4. BID/ASK execution and cost-model validation report.
5. Per-arm candidate and trade ledgers.
6. Deterministic rerun comparison.
7. Statistical report with block-bootstrap and Holm correction.
8. Final decision report explicitly stating limitations and whether the result is execution-grade.
