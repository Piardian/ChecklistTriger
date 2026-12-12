# XAUUSD BID/ASK Tick Evaluator — Research Design v1

Status: DESIGN FROZEN FOR IMPLEMENTATION REVIEW; no execution-grade claim.
Base: `research/xauusd-four-arm-filter-ablation-v1`
Branch: `research/xauusd-bid-ask-evaluator-v1`

## 1. Verified current-state findings

1. `run_signal_replay.ts` sets `entryMode: 'midpoint'`, `requireReaction: true`, and passes midpoint M15/H1/H4 candles to `runHistoricalMarketReplay`.
2. `runHistoricalMarketReplay` calls `evaluateOutcome(candidate, boundedOutcomeCandles, outcomeOptions)` directly. There is currently no outcome-evaluator injection point.
3. `evaluateOutcome` builds a midpoint plan, scans candle OHLC for pending-entry touch, applies `isSliceThroughCandle` to the M15 candle, and resolves post-entry stop/target from OHLC. It cannot recover intrabar chronology.
4. `isSliceThroughCandle` is defined in `src/entryMechanics.ts`; its decision uses the candle's open, close, high, low, body/range and wick/range ratios. The reaction rule therefore depends on the exact M15 midpoint candle, not tick order alone.
5. `prepare_dukascopy_ticks.py` accepts timestamp + bid + ask, builds midpoint OHLC plus side-specific BID/ASK OHLC, and explicitly warns that bars cannot reconstruct tick chronology. The raw CSV must be retained for tick-sequential execution simulation.
6. Dukascopy is a separate quote source from The5ers/MT5. Even a correct Dukascopy tick simulation is not venue-matched execution evidence for the user's account.

## 2. Research-only architecture

Do not modify the production outcome path or existing OHLC baseline. Add an opt-in evaluator seam to historical replay, defaulting unconditionally to the existing `evaluateOutcome`. The XAUUSD research runner may supply a tick evaluator through that seam. The seam must not alter candidate generation, filters, market-window logic, killzone logic, deduplication, or feature snapshots.

The tick evaluator receives:
- the unchanged candidate;
- the unchanged midpoint M15 candle series;
- the frozen `OutcomeTrackerOptions`;
- an immutable, timestamp-ordered raw quote stream with `timestampMs`, `bid`, `ask`.

It returns the existing `OutcomeTrackingResult` contract so downstream reporting remains comparable. It must also emit evaluator version, source hash, quote count, and fill/exit reason metadata in a separate research evidence record; do not overload the legacy outcome fields.

## 3. Frozen mechanics

### Signal and reaction parity
- All supplied Dukascopy candle timestamps are UTC bar-open timestamps. A 15M signal becomes observable only at `bar.timestamp + 15 minutes`.
- The XAUUSD replay opts into `requireClosedCandles`: the candidate pipeline may see only M15/H1/H4 bars whose open timestamp plus that timeframe's duration is at or before the M15 decision close. This prevents partially formed H1/H4 bars from leaking their final OHLC values into lower-timeframe decisions.
- Tick evaluation starts strictly after the signal bar has closed; the first subsequent M15 candle is included in the evaluator's candle window.
- Candidate and plan construction remain unchanged: use `buildResearchOutcomePlan` and the same midpoint entry/stop/target levels.
- Entry-window counting and max-hold counting remain based on the same M15 market candles and weekend exclusion.
- For each M15 bar, run the existing `isSliceThroughCandle(direction, midpointCandle, zoneLow, zoneHigh)` decision unchanged.
- If the existing rule cancels the pending entry, no tick inside that bar may fill it. Do not replace this with a tick-derived approximation.
- Pre-entry stop invalidation retains the current bar-level semantics initially; a later parity test must define any side-aware tick refinement before it is enabled.

### Executable quote sides
- Long entry: ASK; long exit/stop/target monitoring: BID.
- Short entry: BID; short exit/stop/target monitoring: ASK.
- Pending long limit is eligible when ASK reaches or falls below the planned entry; pending short limit when BID reaches or rises above it.
- Stops are market-triggered on the executable exit side. A stop gap is filled at the first observed executable quote, never at a more favorable unavailable stop price.
- Targets are limit exits on the executable exit side. Fill policy must be explicit and conservative; do not assume a fill merely because a quote touched a level unless the chosen model is documented and tested.
- Entry and exit prices, realized R, spread cost and any modeled slippage must be calculated from actual quote-side prices. Do not subtract spread a second time if bid/ask prices already embed it.

### Intrabar chronology
- Process raw ticks strictly in timestamp order. Reject out-of-order records; do not silently sort.
- Same-timestamp quote ordering must be deterministic and source-order-preserving.
- Entry and exit cannot occur before candidate detection time.
- Once entry is filled, subsequent ticks determine stop/target chronology. On a single tick that cannot logically hit both distinct levels, no OHLC-style same-candle tie-break is needed.
- If quote data has gaps, stale intervals, crossed markets, invalid prices, or missing side values, record and reject/mark unresolved rather than synthesizing quotes.

## 4. Required tests before any replay

1. Long pending entry: ASK touch fills; BID-only touch does not.
2. Short pending entry: BID touch fills; ASK-only touch does not.
3. Long stop triggers on BID, not ASK.
4. Short stop triggers on ASK, not BID.
5. Long target triggers on BID; short target triggers on ASK.
6. A stop gap fills at the first observed adverse executable quote.
7. Target touch follows the explicitly selected limit-fill policy.
8. Reaction-filter parity: accepted/rejected M15 candles match `isSliceThroughCandle` exactly for both directions, and cancellation occurs only when the legacy midpoint entry level is touched.
9. Reaction rejection cancels the pending entry, matching the legacy evaluator's `break` semantics; it does not merely skip one bar.
10. Closed-bar availability test: no partial H1/H4 candle is exposed before its close, while the just-closed M15 candle is available at the M15 decision time.
10. Tick order, duplicate timestamps, quote validation and missing-data cases are deterministic.
11. Entry window, expiry, weekend exclusion and max-hold semantics match the current OHLC evaluator.
12. With zero spread and a synthetic quote path that maps exactly to candle extrema, compare outcomes against the OHLC evaluator; differences must be explained, not hidden.
13. Existing test suite and typecheck pass; baseline OHLC replay output hash remains unchanged.

## 5. Costs and interpretation

- Bid/ask quotes embed spread in entry/exit prices. Report spread separately for diagnostics, but do not double-charge it.
- Commission, financing/swap and slippage are not established by the available source data. Keep them as explicit configurable sensitivity inputs until verified from the account's MT5 symbol specification and actual fills.
- Dukascopy quote stream is proxy data, not The5ers execution venue data. Label all results `PROXY_QUOTE_RESEARCH_ONLY`.
- The previous four-arm replay remains midpoint/OHLC and must not be retroactively relabeled as BID/ASK validation.

## 6. Stop conditions

Stop before implementation or replay if:
- raw timestamped BID/ASK ticks are unavailable to the evaluator (side-specific OHLC is insufficient);
- candidate detection timestamps cannot be paired causally with the same M15 candle series;
- exact reaction parity cannot be preserved;
- target-fill assumptions cannot be stated and tested;
- the change requires modifying production signal/filter logic.

No deployment, live connection, broker order routing, or production behavior change is in scope.
