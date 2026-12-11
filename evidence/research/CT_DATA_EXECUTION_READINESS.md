# ChecklistTrigger — Data & Execution Readiness Audit

**Audit date:** 2026-12-11  
**Repository:** `Piardian/ChecklistTriger`  
**Audited branch:** `main` at `c5cd319b1bfe750c0ca00244b6b90a3cff5be9bc`  
**Audit work branch:** `audit/ct-evidence-ledger-2026-12-11`  
**Scope:** Repository-visible data acquisition, storage, validation, replay, fill assumptions, execution-cost support, and evidence provenance.  
**Mode:** Read-only inspection. No local machine access, no API requests, no downloads, no backtests, no runtime changes.

## 1. Executive decision

**OB-only and FVG-only research is not yet execution-grade ready.**

Repository code supports historical OHLC acquisition and candle replay, but the reviewed main branch does not contain the raw local candle datasets (the `data/` directory is ignored by Git), a reproducible dataset manifest, or a venue-matched historical Bid/Ask/tick/trade archive. The visible acquisition paths store OHLC candles only.

The replay and outcome machinery is useful for preliminary structural research, but it does not establish realistic historical fills by itself. The paper and command-only simulation layers explicitly do not model market paths, broker fills, spread, commission, or slippage.

**Current gates:**
- OHLC acquisition code: **AVAILABLE**
- OHLC validation code: **AVAILABLE, BUT INCOMPLETE FOR RESEARCH QUALITY**
- Raw local historical datasets: **NOT VERIFIABLE FROM GITHUB**
- Dataset provenance / immutable manifest: **NOT FOUND IN REVIEWED TREE**
- Bid/Ask / tick / trade / order-book history: **NOT FOUND IN REVIEWED TREE**
- Realistic spread / commission / slippage model in the reviewed replay path: **NOT ESTABLISHED**
- Execution-grade OB/FVG research: **BLOCKED pending local data and execution evidence**

This is a repository inspection result. It does not prove that the user's local machine lacks these files or that no external provider/archive exists.

## 2. Data inventory

### 2.1 What the repository visibly supports

| Area | Source | Observed capability | Limitation |
|---|---|---|---|
| Candle schema | `server/candleStore.ts` | `timestamp, open, high, low, close`; timeframes include 1m/15m/1h/4h | No bid, ask, trade count, volume, quote size, or tick path in this stored candle schema |
| Twelve Data historical fetch | `server/twelveDataClient.ts` | `time_series` endpoint with bounded dates and OHLC candle parsing | OHLC series only in the inspected implementation |
| Binance fetch | `server/binanceClient.ts` | Binance Spot `/api/v3/klines` OHLC candles | Spot klines, not historical futures bid/ask or tick execution data |
| Historical downloader | `server/downloadHistoricalData.ts` | Writes `SYMBOL_TIMEFRAME.json` for 15m/1h/4h | Writes candle arrays; no dataset manifest/hash sidecar is generated |
| Legacy 1-year downloader | `server/download1YearDataset.ts` | Binance klines for mapped crypto symbols and Twelve Data time-series for mapped FX/commodities | Still OHLC-only; provider/symbol mapping and data provenance need per-file manifest |
| Candle validator | `server/validateHistoricalData.ts` | Checks JSON shape, finite OHLC, positive prices, timestamp monotonicity, and duplicate/overlap intervals | Does not detect missing expected bars/gaps, verify exact start/end coverage, source identity, or file hash |
| Replay | `src/historicalMarketReplay.ts`, `server/marketReplay.ts` | Chronological candle replay and deterministic outcome evaluation | OHLC-based; not a tick/quote execution replay |

### 2.2 Raw data presence

- The recursive GitHub tree for `main` contained 495 entries.
- No tracked `data/` candle directory or raw OHLC dataset files were present.
- `.gitignore` explicitly ignores `data/`, `evidence/`, and runtime/telemetry outputs. Research reports already tracked in the repository are visible, but this does not expose the ignored local datasets.
- The V1 report references 15,138 scanned 15M bars and 27 instruments, but the corresponding raw candle files and per-file hashes were not available in the audited GitHub tree.
- The V2 27-instrument report says 27 instruments were loaded, but the study produced only 11 candidates and 4 terminal outcomes. Its stated 15M date range is approximately five days, not a long multi-regime history.

**Conclusion:** historical data was used in prior research, but its exact local availability, provenance, completeness, and reproducibility cannot be certified from the remote repository alone.

## 3. Data validator gap

The current `server/validateHistoricalData.ts` validator checks:
- file exists and parses as a JSON array;
- each row has finite timestamp and OHLC fields;
- prices are positive;
- OHLC relationships are valid;
- timestamps strictly increase;
- adjacent candle intervals do not overlap.

It does **not** reject a gap when the timestamp delta is larger than the expected timeframe interval. For example, a 15m file can have a 15-minute candle followed by a candle several hours later and still pass this specific chronology check. Some gaps are legitimate (market closures/weekends), but the validator currently does not distinguish expected market closures from unexplained missing bars.

It also does not produce:
- first/last timestamp and coverage duration as a machine-readable manifest;
- expected-vs-observed bar counts by session/calendar;
- missing interval list and gap classification;
- provider, venue, instrument specification, timezone, download timestamp;
- SHA-256 file checksum;
- schema version and source revision;
- explicit data quality acceptance status for a research protocol.

This is a research reproducibility gap, not necessarily a runtime defect.

## 4. Execution-data readiness

### 4.1 Missing microstructure evidence

No dedicated historical Bid/Ask, quote, tick-trade, or order-book data store/provider was identified in the reviewed main tree.

The inspected candle schema and providers supply OHLC candles. Binance integration uses Spot klines; Twelve Data integration uses the time-series OHLC endpoint.

Consequences:
- A candle touching an OB/FVG midpoint does not prove a limit order would have filled at that price.
- A wick through a zone does not establish the order of quote movement, fill, stop, and target.
- Intrabar TP/SL conflicts resolved by a fixed OHLC policy are assumptions, not observed tick chronology.
- Spread cannot be reconstructed reliably from OHLC candles.
- Slippage, partial fills, rejected orders, queue position, and latency are not captured by the reviewed candle-only replay.

This is especially material for narrow stops, shallow touches, and high-turnover strategies.

### 4.2 Cost model

The reviewed historical replay documentation explicitly says the V1 replay does not claim to model spread, slippage, latency, or partial fills. The paper-execution documentation explicitly excludes spread, commission, and slippage. The command-only simulation layer states that it does not use market data or calculate PnL.

No complete, venue-specific cost model was established in the inspected OB/FVG research path. A positive gross R result must therefore not be treated as positive net expectancy.

Before an execution-grade test, specify per instrument and venue:
- spread source and timestamp convention;
- commission schedule and contract multiplier;
- slippage model, including volatility/liquidity dependence;
- order type and limit-fill rule;
- partial fill and rejection treatment;
- swap/funding/borrow where applicable;
- session and market-closure handling.

### 4.3 Replay semantics

The V1 replay contract provides useful safeguards:
- chronological 15M replay clock;
- 1H/4H slices bounded by the current replay timestamp;
- no future candles exposed to candidate generation;
- outcome evaluation starts after the candidate validation close;
- unresolved outcomes are not fabricated;
- same-candle stop/target conflicts use a conservative STOP-first rule.

However, this does not solve the missing quote/tick chronology or transaction-cost problem. A causal OHLC replay is still an OHLC proxy.

## 5. Evidence recorder and local artifacts

The repository has an append-only JSONL evidence architecture:
- signal evidence: `evidence/signals/signal-evidence.jsonl`;
- outcome evidence: `evidence/outcomes/outcome-evidence.jsonl`;
- price path evidence: `evidence/price-paths/price-path-evidence.jsonl`.

These files are written locally by `server/evidenceStore.ts` and are under an ignored `evidence/` directory. The schema captures signal context and outcome details, but the existence of recorder code does not prove the local files exist or contain complete observations.

The remote audit cannot inspect local ignored JSONL files, SQLite databases, or other local data directories. Their existence, row counts, date coverage, and checksums remain unverified.

## 6. Readiness matrix for OB-only / FVG-only

| Gate | Status | Reason |
|---|---|---|
| OB and FVG source modules | PASS — implementation exists | `src/obDetector.ts`, `src/fvgDetector.ts` |
| OHLC historical ingestion path | PASS — code exists | Twelve Data and Binance Spot candle acquisition |
| Raw local OHLC data available now | UNKNOWN | GitHub excludes ignored local data |
| Adequate independent time coverage | NOT VERIFIED | Prior reports show short/small cohorts; local datasets unavailable for inspection |
| Per-file provenance and SHA-256 | NOT FOUND | No manifest found in reviewed tree |
| Missing-bar/gap acceptance | PARTIAL | Validator checks chronology but not expected gaps |
| Venue-matched Bid/Ask/tick history | BLOCKED | No dedicated source/store identified |
| Realistic order-fill reconstruction | BLOCKED | OHLC proxy cannot prove touch/fill chronology |
| Commission/spread/slippage model | NOT ESTABLISHED | Replay docs exclude these execution effects |
| Untouched OOS data manifest | NOT VERIFIED | Local dataset partitions and hashes unavailable |
| Execution-grade experiment readiness | **BLOCKED** | Multiple critical gates remain unresolved |

## 7. Exact local verification needed

The following checks must run on the user's machine or in the isolated local research workspace because GitHub cannot see ignored local files. They must be read-only and must not call any external API.

1. Locate the actual `data/`, `data/historical/`, `data/replay_1year/`, and any SQLite market-data stores.
2. Enumerate files and record byte size, SHA-256, first/last timestamp, row count, timeframe, symbol, provider/venue, and timezone.
3. Validate OHLC integrity and separately report expected missing bars, weekend/session closures, and unexplained gaps.
4. Search all local files and project history for Bid/Ask, quote, tick, trade, order-book, and CVD data; record exact source and date coverage.
5. Search for venue contract specs and historical commission/spread/slippage assumptions; do not infer them from current live spreads.
6. Verify that OB and FVG candidate definitions can be replayed independently with the same baseline, without other SMC filters silently remaining active.
7. Do not download data, call Twelve Data/Binance, run replay/backtest, alter files, or change configuration during this inventory.

Expected output:
- `CT_LOCAL_DATA_MANIFEST.csv`
- `CT_LOCAL_DATA_GAP_REPORT.md`
- `CT_EXECUTION_DATA_INVENTORY.md`
- `CT_OB_FVG_READINESS_DECISION.md`

## 8. Final decision

**Do not start OB-only or FVG-only performance experiments yet.**

The remote repository proves the OHLC ingestion and causal replay scaffolding exists. It does not prove that the local raw datasets are present and reproducible, and it does not show the quote/tick and transaction-cost evidence needed for execution-grade fill validation.

The next action is a strictly read-only local inventory. If only OHLC data exists, OB/FVG may later receive a clearly labeled *OHLC-proxy exploratory study*, but it must not be presented as execution-grade or used to approve Megalord production alpha integration.
