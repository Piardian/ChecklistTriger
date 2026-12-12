# XAUUSD Four-Arm Filter Ablation Protocol v1

## Purpose
Exploratory ablation of two predeclared ChecklistTrigger admission filters:
- `risk_below_noise_floor`
- `inducement_liquidity_trap`

This is a post-selection analysis of the existing XAUUSD holdout. It is not an independent confirmatory validation and cannot establish production readiness.

## Arms
1. `baseline`: neither filter bypassed.
2. `risk_bypass_only`: bypass only `risk_below_noise_floor`.
3. `inducement_bypass_only`: bypass only `inducement_liquidity_trap`.
4. `joint_bypass`: bypass both filters.

All other admission gates and the frozen outcome contract remain unchanged. Each arm starts a fresh HistoricalReplayNotifiedStore and is run independently.

## Frozen interval and outcome contract
- Symbol: XAUUSD
- Holdout: 2026-10-11 00:00 UTC inclusive to 2026-12-12 00:00 UTC exclusive
- Entry: POI midpoint
- Entry window: 96 completed M15 bars
- Maximum hold: 96 completed M15 bars
- Dynamic stop buffer: enabled; invalidation buffer 1 pip
- Reaction required
- Target: 2R
- Tiered trailing, partial TP, and break-even: disabled
- Market window and killzone: respected
- Evidence recording: disabled

## Reporting
Per arm: candidates, entries, closed trades, TP/SL/BE, expired/unresolved, net R, expectancy, PF, win rate, drawdown, cost haircuts, and detection-day block bootstrap where sample size permits.

Descriptive total-net-R contrasts:
- Risk bypass main effect = ((risk-only + joint) - (baseline + inducement-only)) / 2
- Inducement bypass main effect = ((inducement-only + joint) - (baseline + risk-only)) / 2
- Interaction = joint - risk-only - inducement-only + baseline

These contrasts are not causal estimates. The bypasses change the candidate stream, deduplication state, candidate timing, and availability of later opportunities. Compare candidate IDs, source timestamps, detected timestamps, and outcomes before making any attribution.

## Environment pinning
Pin replay, killzone, PVP acceleration, expansion external-sweep mode, symbol cooldown, quarantine, and research-ledger settings. Optional Signal Quality, Distance Filter, and entry-reaction environment flags are explicitly unset; reaction semantics are supplied by the frozen outcome options. Explicit outcome options disable partial TP and tiered trailing even if ambient environment values are true.

## Limitations
- OHLC outcomes do not establish intrabar Bid/Ask fill chronology.
- No broker-specific spread, commission, financing, slippage, latency, queue priority, or partial-fill model.
- Cost haircuts are sensitivity scenarios, not measured execution costs.
- Single-symbol replay does not enforce account-level portfolio risk caps.
- Small samples and confidence intervals spanning zero are inconclusive.
- The earlier selected joint-bypass hypothesis creates selection bias; this replay is exploratory.
