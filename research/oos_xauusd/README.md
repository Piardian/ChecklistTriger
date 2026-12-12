# XAUUSD Dukascopy OOS data preparation

This is an isolated research utility. It does not change ChecklistTrigger's live pipeline, production filters, broker connection, or Telegram behavior.

## Frozen research window

- Holdout: 2026-10-11 00:00 UTC through 2026-12-12 00:00 UTC (end exclusive; includes Dec 11).
- Warm-up: download from 2026-09-20 00:00 UTC so H4 has at least 50 completed bars before the holdout.
- Instrument: XAUUSD.
- Source: Dukascopy tick quotes (bid and ask).
- Raw ticks must be retained. Do not replace them with M1/M15 bars for the later tick-fill audit.

The earlier 11 Oct–4 Dec summary is not sufficient for the frozen 60+ day gate; extend through 11 Dec and retain the warm-up.

## Download

Install/use the current `dukascopy-node` CLI in a dedicated data-preparation directory. Check its CLI help/version first, then download XAUUSD ticks for the warm-up plus holdout range as CSV with cache/resume enabled and conservative batch pacing. The documented CLI pattern is:

```powershell
npx dukascopy-node -i xauusd -from 2026-09-20 -to 2026-12-12 -t tick -f csv -dir .\\raw_ticks --batch-size 5 --batch-pause 2000 --retries 3 --cache
```

Confirm the actual output directory and CSV header from a one-day pilot before launching the full range. The CLI docs state ticks contain millisecond UTC timestamps, bid, ask, and side volumes; a long range is large and is split into hourly requests. Do not infer completeness from a summary count alone.

## Build bars

```powershell
python research/oos_xauusd/prepare_dukascopy_ticks.py --input .\raw_ticks --output .\xauusd_oos --from-utc 2026-09-20T00:00:00Z --to-utc 2026-12-12T00:00:00Z
```

The script streams CSV/CSV.GZ files in lexical order, checks chronological ordering and ask >= bid, preserves same-millisecond ticks, and writes:
- `XAUUSD_15m.json`, `XAUUSD_1h.json`, `XAUUSD_4h.json`: midpoint OHLC plus bid/ask/spread OHLC fields;
- `source_manifest.json`: input SHA-256 hashes, coverage, tick counts and limitations.

No missing bars are synthesized. Gaps must be reviewed against market closures and source completeness.

## Research gate — do not skip

1. Validate that holdout coverage begins at 2026-10-11 00:00 UTC and reaches 2026-12-11 00:00 UTC or later, with >=50 completed H1/H4 warm-up bars.
2. Verify tick chronology, duplicate handling, quote validity, spread distribution by session, and daily file completeness. Reconcile tick count with provider logs; the earlier 19.5m figure is a metadata count until the raw files are present and independently counted.
3. Freeze the exact ChecklistTrigger commit, config, environment flags and outcome contract. Keep baseline and the joint `risk_below_noise_floor + inducement_trap` bypass on the same candles.
4. Keep signal generation unchanged. The existing replay consumes generic OHLC; this preparation script does not claim to provide tick-level fills. Implement a separate execution evaluator using retained ticks: long entries at ask / exits at bid; short entries at bid / exits at ask; apply stop/target chronologically, conservative collision handling, measured spread and separately documented commission/slippage.
5. Dukascopy is a quote-data source, not proof of the user's broker's executable prices. Do not label the result broker-matched unless the venue and contract specification match. Historical ticks do not reveal actual slippage or commission; do not invent them.
6. Report candidate, triggered, filled, resolved, expired and unresolved counts separately; net realized R, PF, expectancy, drawdown, block-bootstrap CI, spread/cost sensitivity and overlap-aware portfolio results.
7. No parameter retuning on the holdout. No production promotion unless the net result survives justified costs and uncertainty.

## Current status

Preparation utility only. No raw ticks have been downloaded by this repository action, no candles have been built, and no OOS replay or positive-edge claim has been made.

## Isolated signal replay

After copying the prepared JSON files into `xauusd_oos/`, run the replay from the repository root:

```powershell
npx ts-node research/oos_xauusd/run_signal_replay.ts
```

The runner loads the repository `.env` (without printing secrets), freezes the holdout to 2026-10-11 00:00 UTC through 2026-12-12 00:00 UTC, and uses the existing `runHistoricalMarketReplay` + `runPipeline` signal-generation path. It requires at least 50 pre-holdout H1 and H4 bars. The first M15 bar is allowed to occur up to 24 hours after the holdout boundary because the boundary is a Sunday market closure.

Output:
- `xauusd_oos/replay_run/xauusd_signal_replay_report.json`
- Incidental pipeline files, if any, are confined to `xauusd_oos/replay_run/data/`.

The runner sets `IS_REPLAY=true`, disables telemetry and the research ledger, and does not write signal/outcome evidence. It does not edit live data, production strategy code, Telegram, or broker connections. The report includes input hashes, replay configuration, environment-flag values (not secrets), candidate/entry/outcome counts, and limitations.

**Interpretation warning:** this is the signal-generation and existing midpoint-OHLC outcome stage only. It is not an execution-grade result: the current outcome engine does not consume the bid/ask OHLC fields, cannot reconstruct tick chronology, and does not apply broker commission or slippage. The historical replay store also does not reconstruct actual live notification cooldown events. Do not use its win rate or R results as proof of positive expectancy.
