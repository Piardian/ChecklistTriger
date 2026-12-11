# Combination Ablation V1 — Research Protocol

## Purpose

Measure the incremental value of a small, predeclared set of candidate-level filters on the existing ChecklistTrigger candidate pipeline. This is a **post-pipeline conditional ablation**, not a test of standalone OB/FVG alpha or a new strategy implementation.

## Scope and safety

- Uses only local `data/<SYMBOL>_{15m,1h,4h}.json` OHLC files.
- Replays 15M chronologically; 1H/4H data are cut off at each replay timestamp.
- Candidate generation reuses the existing `runPipeline` function.
- `recordEvidence=false`, `respectMarketWindow=false`, and `respectKillzone=false`; the latter two are captured as candidate features and evaluated as filters after generation.
- No broker, exchange, market-data API, Telegram, scheduler, or live process is called.
- The replay writes only a uniquely named report under `evidence/combination-research/`; it does not overwrite the canonical replay evidence folders.

## Frozen outcome model

- Entry: POI midpoint.
- Target: 2R.
- Entry window: 16 completed 15M candles.
- Maximum hold: 32 completed 15M candles.
- Static 1-pip-size invalidation buffer (`dynamicBuffer=false`).
- Entry reaction requirement disabled for parity with the V1 baseline.
- Costs are not included in the replay.

Do not change these settings within the same experiment batch. Any change creates a new protocol version and must be reported separately.

## Candidate-level factors

The analyzer tests singles, pairs, and triples from this frozen set:

1. 4H and 1H bias aligned with trade direction.
2. 4H premium/discount aligned with direction (long=discount, short=premium).
3. 1H premium/discount aligned with direction.
4. POI freshness (`poiTestCount == 0`).
5. 4H external sweep aligned with direction.
6. Killzone membership.
7. Hard market-window membership.
8. Balanced market regime.
9. Expansion/liquidation regime aligned with direction.
10. Grade A-family.

OB and FVG are evaluated as separate cohorts. The experiment does not yet test iFVG/1M confirmation because this replay dataset has no 1M candles. It does not test DXY, yields, VIX, or macro event-vintage filters.

## Statistics and anti-overfitting controls

- Chronological 70% discovery / 30% holdout split.
- Discovery trades whose outcomes close after the split are excluded from training statistics.
- Combinations of size 1–3 only; all tested combinations are included in Holm correction.
- Discovery minimum: 50 closed trades and 8 calendar weeks.
- Holdout minimum: 30 closed trades and 4 calendar weeks.
- 1,000 deterministic detection-day block-bootstrap replicates with a fixed seed.
- Report expectancy, profit factor, win rate, net R, and trade-sequence drawdown.
- Report fixed 0.10R / 0.25R / 0.50R cost sensitivities as illustrations only, not broker-calibrated costs.

## Commands

First perform the separate read-only local data audit. Only after data provenance and timestamp quality are reviewed:

```powershell
npm run build
$env:COMBO_DATA_DIR = "data"
$env:COMBO_SYMBOLS = "EURUSD,XAUUSD,BTCUSD,USDCAD,GBPUSD"
npm run research:combo:replay
```

Then analyze the generated JSON file:

```powershell
python scripts/analyze_combination_ablation.py evidence/combination-research/<generated-report>.json
```

The analyzer writes a JSON report and CSV table beside the input file.

## Interpretation contract

- A positive discovery result is not evidence of an edge.
- A positive holdout gross result remains `REQUIRES_COST_AND_FORWARD_VALIDATION`.
- No result is execution-grade without venue-matched historical Bid/Ask or tick data and realistic spread, commission, slippage, latency, and fill assumptions.
- The pipeline itself has upstream filters. This design cannot recover candidates already rejected before `runPipeline` returns them; conclusions are conditional on the current admitted candidate population.
- `trade_sequence_max_dd_r` ignores overlapping positions and must not be interpreted as portfolio drawdown.
- No combination is automatically promoted into live or Megalord configuration.
