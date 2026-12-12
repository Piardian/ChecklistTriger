# XAUUSD Frozen Joint-Bypass OOS Protocol V1

## Research question

Does the predeclared XAUUSD candidate configuration improve on the unmodified ChecklistTrigger baseline during the later holdout interval?

- Control: unmodified baseline.
- Candidate: bypass only `risk_below_noise_floor` and `inducement_liquidity_trap`.
- Both arms use the same M15/H1/H4 candle inputs, holdout timestamps, replay settings, and outcome contract.
- The bypass is available only when `IS_REPLAY=true`; it is not a production configuration switch.

## Frozen interval and source

- Holdout: 2026-10-11 00:00:00 UTC inclusive to 2026-12-12 00:00:00 UTC exclusive.
- Input files: `XAUUSD_15m.json`, `XAUUSD_1h.json`, `XAUUSD_4h.json`, plus `source_manifest.json`.
- The input manifest and each candle file are SHA-256 hashed into the output report.
- H1/H4 pre-holdout candles are warm-up only; candidate generation is evaluated from the holdout start.
- No synthetic candles or cache splicing are permitted.

## Frozen outcome contract

- Contract identifier: `CHECKLISTTRIGGER_OUTCOME_CONTRACT_V1`.
- Entry: POI midpoint.
- Entry window: 96 completed M15 candles.
- Maximum hold: 96 completed M15 candles.
- Stop buffer: dynamic buffer enabled.
- Entry reaction: required.
- Target: 2R.
- Tiered trailing: explicitly false.
- Partial TP: explicitly false.
- Break-even: disabled (no break-even trigger and tiered trailing disabled).
- Market-window and killzone filters: respected in both arms.
- Evidence recording: disabled.

Explicit false research options must override any true values loaded from `.env`. The outcome engine regression tests enforce this precedence.

## Reporting

The runner emits:
- candidate, triggered, closed, TP, SL, BE, expired and unresolved counts;
- gross net R, expectancy, PF, win rate and trade-sequence drawdown;
- maximum concurrent positions;
- deterministic detection-day block-bootstrap 95% CI when the sample is large enough;
- flat 0.05R / 0.10R / 0.20R / 0.30R cost sensitivity;
- point-in-time feature snapshots for both arms;
- input hashes, replay configuration and limitations.

The cost haircuts are scenario analysis only. They are not measured broker costs. The replay consumes OHLC candles and does not model Bid/Ask tick chronology, actual spread, commission, slippage, latency, queue priority or partial fills.

## Interpretation

The joint bypass was selected after earlier 180-day single-filter results were inspected. It is therefore a predeclared candidate for this later validation period, not an independently discovered rule. Do not retune thresholds on this interval.

A positive gross result is not an execution-grade edge. Small trade counts, a bootstrap interval spanning zero, or material sensitivity to costs must be classified as inconclusive / not validated. No production filter or live runtime is changed by this experiment.

## Run

From the repository root on branch `research/xauusd-joint-bypass-oos-v1`:

```powershell
.\research\oos_xauusd\run_feature_snapshot.ps1 -DatasetZip C:\path\to\xauusd_oos.zip
```

Expected outputs are written under `xauusd_oos\replay_run`.
