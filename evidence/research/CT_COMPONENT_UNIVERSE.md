# ChecklistTrigger — Component Universe

**Audit date:** 2026-12-11  
**Audited source:** `main` at `c5cd319b1bfe750c0ca00244b6b90a3cff5be9bc`  
**Purpose:** Separate predictive alpha hypotheses from filters, signal hygiene, execution mechanics, risk controls, and external data dependencies.

## Classification rules

- **Alpha candidate:** A component that may contain incremental predictive information about future net returns. It is not “alpha” until independently validated.
- **Filter / regime gate:** Selects when or in which market conditions another setup may be used. It can reduce losses without generating standalone alpha.
- **Execution mechanic:** Determines entry, stop, target, order handling, or fill assumptions.
- **Risk management:** Controls exposure, position size, or loss magnitude.
- **Signal hygiene:** Removes duplicates, stale zones, invalid states, or operational noise.
- **Scoring / presentation:** Aggregates or explains other features; not independent information unless demonstrated otherwise.
- **External macro input:** Data from outside the instrument's own price/volume series, such as DXY, yields, VIX, or economic releases.

## A. Structural and price-action components

| Component | Source location(s) identified | Role | Existing evidence | Independent status |
|---|---|---|---|---|
| Swing detection | `src/swingDetector.ts` | Structure primitive | Unit tests / downstream replay | Implemented; alpha not isolated |
| BOS / CHoCH | `src/structureDetector.ts` | Structure event / candidate feature | V1/V2 observational samples | Implemented; no confirmed edge |
| Displacement quality | `src/displacementQualityScorer.ts`, `src/displacementLeg.ts` | Candidate-quality feature | 56-live audit suggests strongest displacement was not consistently superior | Implemented; unconfirmed |
| Range / dealing-range calculation | `src/rangeCalculator.ts` | Context primitive | Used by P/D and downstream rules | Implemented; independent test not identified |
| Premium / Discount | `src/premiumDiscountCalculator.ts` | Location filter / feature | CT2.1 and V1 counterfactuals; cost/OOS robustness absent | Tested; not confirmed |
| HTF bias | `src/htfBiasCalculator.ts` | Directional filter | H1 and V1 tests; results not robustly positive | Tested; not confirmed |
| Liquidity sweep | `src/sweepDetector.ts` | Trigger / context feature | H3 marginal delta +0.0053R in one audit; absolute expectancy remained negative | Tested; not confirmed |
| Liquidity magnets (EQH/EQL) | `src/liquidityMagnetDetector.ts` | Context / target feature | Implementation and tests; no independent expectancy evidence found | Implemented; untested independently |
| Order Block | `src/obDetector.ts` | POI candidate | Combined with FVG/filters in reviewed studies | Implemented; isolated alpha unknown |
| Fair Value Gap | `src/fvgDetector.ts` | POI candidate | Combined with OB/filters in reviewed studies | Implemented; isolated alpha unknown |
| POI touch/test count | `src/poiTestCounter.ts` | Freshness / signal hygiene | CT2.1/H4 findings; not a robust positive expectancy driver | Implemented; filter effect mixed |
| POI consolidation / validity | `src/poiConsolidator.ts`, `src/poiValidity.ts` | Dedup / lifecycle hygiene | Replay validity and H4 audit | Implemented; hygiene, not alpha |
| Opposing obstacle | `src/opposingObstacleDetector.ts` | Trade-space / target obstruction filter | Code identified; isolated evidence not found | Implemented; untested independently |

## B. Regime, timing, and event filters

| Component | Source location(s) identified | Role | Existing evidence | Independent status |
|---|---|---|---|---|
| Price-derived market regime | `src/marketRegimeDetector.ts` | Regime gate | Code derives regime from 1H OHLC, ATR expansion, and 4H impulse | Implemented; no independent OOS alpha |
| Market session | `src/marketSession.ts` | Time-of-day filter | Session interaction work partial | Implemented; partial evidence |
| Killzone | `server/killzone.ts` | Time-of-day gate | Unit tests; limited interaction evidence | Implemented; partial evidence |
| News freeze | `server/newsGuard.ts`, `config/news_events.json` | Event-risk gate | Static JSON and optional shared events; no automatic calendar feed found | Implemented; operational freshness gap |
| External macro regime | No dedicated DXY/VIX/yield/macro engine identified in inspected main tree | External context gate | H-001 historically blocked by missing vintage/venue-matched data | Not found / blocked |

**Important distinction:** `marketRegimeDetector.ts` describes its regime as “macro intraday”, but the inspected implementation uses instrument price candles (1H OHLC, ATR, and recent impulse). It is not an external macro-data engine.

## C. Entry, execution, and risk

| Component | Source location(s) identified | Role | Existing evidence | Independent status |
|---|---|---|---|---|
| Entry mechanics | `src/entryMechanics.ts` | Midpoint / edge / zone-touch plans and stop/target calculations | Replay tests; fill assumptions remain material | Execution mechanic |
| 1M Unicorn sniper | `src/entryMechanics.ts` | Micro-timeframe entry confirmation | 1M sample small and bundled; no robust multi-symbol OOS | Partial; unconfirmed |
| Risk engine | `src/riskEngine.ts` | Position sizing / exposure | Implementation and tests | Risk management, not alpha |
| Asset metrics | `src/assetMetrics.ts` | Asset-class pip/scale calibration | Used by entry/risk calculations | Calibration support |
| Signal validation gate | `src/signalValidationGate.ts` | Signal acceptance / operational validation | Replay clock issue documented in prior audit history | Hygiene / validation |
| Model determination | `src/modelDeterminer.ts` | Setup/model selection | Source identified; isolated edge not found | Classification logic |
| Setup quality rules | `src/setupQualityRules.ts` | Grade caps / rule evaluation | V2 grade and A+ audits | Scoring/filter; not proven alpha |
| Setup intelligence evaluator | `src/setupIntelligenceEvaluator.ts` | Quality aggregation | V2 audits show grade monotonicity not established | Scoring; unconfirmed |
| Narrative engine | `src/narrativeEngine.ts` | Explanation/aggregation | Historical ablation: removing narrative did not change grades in reviewed 11-candidate subset | Redundant in tested subset; not alpha |

### 1M Unicorn implementation caveat

The inspected `evaluate1mUnicornSniperEntry` logic in `src/entryMechanics.ts` has a `requireFullUnicorn` option whose default is `false`. Under that default, a valid SFP plus MSS/Breaker-style condition can confirm without requiring iFVG. The “Breaker” check is a local swing break / MSS-style condition, not evidence of a separately detected breaker-block zone with its own retest. Therefore the function name must not be interpreted as proof that all three named confluences are mandatory or independently profitable.

## D. Components not found in inspected main-code scan

The following were not identified as dedicated modules in the reviewed main tree. This means **not found in this scan**, not proof that no local experiment, branch, notebook, or external project ever implemented them.

| Component | Status | What is needed |
|---|---|---|
| Dedicated Mitigation Block detector | Not found | Source definition + isolated detector tests + outcome study |
| Dedicated Breaker Block zone lifecycle | Not found as a distinct module in inspected scan | Explicit zone creation, invalidation, retest semantics |
| DXY integration | Not found | Historical synchronized DXY series and causal join |
| VIX / volatility index integration | Not found | Point-in-time data and causal alignment |
| Bond-yield integration | Not found | Point-in-time yield series and timestamp/vintage controls |
| RSI / MACD / VWAP modules | Not found in inspected scan | Source discovery and pre-registered hypothesis |
| Volume delta / CVD / order-book imbalance | Not found in inspected scan | Venue-specific historical trades/quotes/order-book data |
| Automatic economic calendar provider | Not found | Provider, historical event vintages, revisions, timezone and impact mapping |

## E. What can be salvaged for Megalord today?

| Component group | Potential use | Allowed current status |
|---|---|---|
| BOS / CHoCH / swing structure | Candidate event definitions and structural context | Research inputs only |
| OB / FVG / P-D / HTF | Candidate location and context features | Research inputs only |
| Sweep / displacement | Candidate trigger/quality features | Research inputs only |
| POI lifecycle / dedup | Remove stale or duplicate candidates | Hygiene controls, subject to regression checks |
| Session / killzone / news guard | Restrict trading windows and event exposure | Risk gates, not alpha |
| Market regime | Condition the selection of other motors | Experimental gate only |
| Entry mechanics | Standardize execution and backtest assumptions | Execution layer only |
| Risk engine | Normalize risk and exposure | Risk layer only |
| Grade / narrative | Explain and rank candidates | Do not use as alpha until independently validated |

**Current approval:** No component is approved as a proven positive-alpha module. Shadow-only use may be considered after frozen definitions, reliable event data, and a valid independent test.
