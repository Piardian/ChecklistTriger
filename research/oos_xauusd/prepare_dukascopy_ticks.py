#!/usr/bin/env python3
"""Build UTC XAUUSD M15/H1/H4 mid + bid/ask OHLC from Dukascopy tick CSVs.

Input CSV columns supported:
  timestamp,askPrice,bidPrice[,askVolume,bidVolume]
or timestamp/ask/bid aliases. Timestamps may be Unix milliseconds or ISO-8601.
The script streams files in lexical order and refuses out-of-order ticks. It never
fills market closures or missing intervals with synthetic candles.

Output rows contain midpoint OHLC in open/high/low/close (for the existing
ChecklistTrigger signal pipeline) plus bid*/ask*/spread* OHLC for execution
research. Keep the original tick files: bar data cannot reconstruct intrabar
tick ordering or actual tick-level fills.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Iterable, Iterator, Optional

TF_MS = {"15m": 900_000, "1h": 3_600_000, "4h": 14_400_000}


def parse_time(value: str) -> int:
    value = value.strip()
    try:
        number = float(value)
        if math.isfinite(number):
            # Dukascopy tick timestamps are epoch milliseconds.
            return int(number if number >= 100_000_000_000 else number * 1000)
    except ValueError:
        pass
    normalized = value.replace("Z", "+00:00")
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        raise ValueError("ISO timestamp must include timezone/UTC offset")
    return int(dt.astimezone(timezone.utc).timestamp() * 1000)


def open_text(path: Path):
    return gzip.open(path, "rt", encoding="utf-8-sig", newline="") if path.suffix.lower() == ".gz" else path.open("r", encoding="utf-8-sig", newline="")


def find_column(headers, aliases):
    normalized = {h.strip().lower(): h for h in headers}
    for alias in aliases:
        if alias in normalized:
            return normalized[alias]
    return None


def rows_from_file(path: Path) -> Iterator[tuple[int, float, float]]:
    with open_text(path) as handle:
        sample = handle.read(8192)
        handle.seek(0)
        try:
            dialect = csv.Sniffer().sniff(sample, delimiters=",;\t")
        except csv.Error:
            dialect = csv.excel
        reader = csv.DictReader(handle, dialect=dialect)
        if not reader.fieldnames:
            raise ValueError(f"{path}: missing CSV header")
        ts_col = find_column(reader.fieldnames, ("timestamp", "time", "datetime", "date"))
        ask_col = find_column(reader.fieldnames, ("askprice", "ask", "ask_price"))
        bid_col = find_column(reader.fieldnames, ("bidprice", "bid", "bid_price"))
        if not (ts_col and ask_col and bid_col):
            raise ValueError(f"{path}: expected timestamp, askPrice and bidPrice columns; got {reader.fieldnames}")
        for line_no, row in enumerate(reader, start=2):
            try:
                ts = parse_time(row[ts_col])
                ask = float(row[ask_col])
                bid = float(row[bid_col])
            except Exception as exc:
                raise ValueError(f"{path}:{line_no}: invalid tick: {exc}") from exc
            if not (math.isfinite(ask) and math.isfinite(bid) and ask > 0 and bid > 0):
                raise ValueError(f"{path}:{line_no}: non-finite or non-positive quote")
            if ask < bid:
                raise ValueError(f"{path}:{line_no}: ask below bid ({ask} < {bid})")
            yield ts, bid, ask


def new_bar(bucket: int, bid: float, ask: float) -> dict:
    mid = (bid + ask) / 2.0
    return {
        "timestamp": bucket,
        "open": mid, "high": mid, "low": mid, "close": mid,
        "bid": bid, "ask": ask, "spread": ask - bid,
        "bidOpen": bid, "bidHigh": bid, "bidLow": bid, "bidClose": bid,
        "askOpen": ask, "askHigh": ask, "askLow": ask, "askClose": ask,
        "spreadOpen": ask - bid, "spreadHigh": ask - bid,
        "spreadLow": ask - bid, "spreadClose": ask - bid,
        "tickCount": 1,
    }


def update_bar(bar: dict, bid: float, ask: float) -> None:
    mid = (bid + ask) / 2.0
    bar["high"] = max(bar["high"], mid)
    bar["low"] = min(bar["low"], mid)
    bar["close"] = mid
    bar["bidHigh"] = max(bar["bidHigh"], bid)
    bar["bidLow"] = min(bar["bidLow"], bid)
    bar["bidClose"] = bid
    bar["bid"] = bid
    bar["askHigh"] = max(bar["askHigh"], ask)
    bar["askLow"] = min(bar["askLow"], ask)
    bar["askClose"] = ask
    bar["ask"] = ask
    spread = ask - bid
    bar["spread"] = spread
    bar["spreadHigh"] = max(bar["spreadHigh"], spread)
    bar["spreadLow"] = min(bar["spreadLow"], spread)
    bar["spreadClose"] = spread
    bar["tickCount"] += 1


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Directory containing raw Dukascopy tick CSV/CSV.GZ files")
    parser.add_argument("--output", required=True, help="Output directory")
    parser.add_argument("--from-utc", required=True, help="Inclusive ISO UTC start, e.g. 2026-09-20T00:00:00Z")
    parser.add_argument("--to-utc", required=True, help="Exclusive ISO UTC end, e.g. 2026-12-12T00:00:00Z")
    args = parser.parse_args()

    start_ms, end_ms = parse_time(args.from_utc), parse_time(args.to_utc)
    if start_ms >= end_ms:
        parser.error("--from-utc must be earlier than --to-utc")

    source = Path(args.input)
    output = Path(args.output)
    files = sorted([*source.glob("*.csv"), *source.glob("*.csv.gz")])
    if not files:
        raise SystemExit(f"No .csv or .csv.gz files found in {source}")

    bars: Dict[str, list] = {tf: [] for tf in TF_MS}
    current: Dict[str, Optional[dict]] = {tf: None for tf in TF_MS}
    last_ts = None
    tick_count = 0
    in_range_ticks = 0
    duplicate_ms = 0
    first_ts = None
    last_in_range = None
    spread_sum = 0.0
    spread_max = 0.0

    for file in files:
        print(f"Reading {file.name}", flush=True)
        for ts, bid, ask in rows_from_file(file):
            tick_count += 1
            if last_ts is not None and ts < last_ts:
                raise SystemExit(f"Out-of-order tick at {file.name}: {ts} < {last_ts}. Sort/partition input correctly; no silent reordering.")
            if last_ts == ts:
                duplicate_ms += 1
            last_ts = ts
            if ts < start_ms or ts >= end_ms:
                continue
            in_range_ticks += 1
            first_ts = ts if first_ts is None else first_ts
            last_in_range = ts
            spread = ask - bid
            spread_sum += spread
            spread_max = max(spread_max, spread)
            for tf, width in TF_MS.items():
                bucket = (ts // width) * width
                bar = current[tf]
                if bar is None:
                    current[tf] = new_bar(bucket, bid, ask)
                elif bar["timestamp"] == bucket:
                    update_bar(bar, bid, ask)
                else:
                    bars[tf].append(bar)
                    current[tf] = new_bar(bucket, bid, ask)

    for tf in TF_MS:
        if current[tf] is not None:
            bars[tf].append(current[tf])

    if in_range_ticks == 0:
        raise SystemExit("No ticks fell inside the requested UTC interval.")

    output.mkdir(parents=True, exist_ok=True)
    summaries = {}
    for tf, rows in bars.items():
        target = output / f"XAUUSD_{tf}.json"
        with target.open("w", encoding="utf-8") as handle:
            json.dump(rows, handle, separators=(",", ":"), allow_nan=False)
        summaries[tf] = {
            "bars": len(rows),
            "first_bar_utc": datetime.fromtimestamp(rows[0]["timestamp"] / 1000, timezone.utc).isoformat(),
            "last_bar_utc": datetime.fromtimestamp(rows[-1]["timestamp"] / 1000, timezone.utc).isoformat(),
            "ticks_per_bar_min": min(r["tickCount"] for r in rows),
            "ticks_per_bar_max": max(r["tickCount"] for r in rows),
        }

    manifest = {
        "symbol": "XAUUSD",
        "provider": "Dukascopy",
        "source_format": "dukascopy-node tick CSV",
        "timestamp_unit": "unix_epoch_milliseconds",
        "timezone": "UTC",
        "requested_from_utc_inclusive": args.from_utc,
        "requested_to_utc_exclusive": args.to_utc,
        "first_tick_utc": datetime.fromtimestamp(first_ts / 1000, timezone.utc).isoformat(),
        "last_tick_utc": datetime.fromtimestamp(last_in_range / 1000, timezone.utc).isoformat(),
        "files": [{"name": f.name, "size_bytes": f.stat().st_size, "sha256": sha256(f)} for f in files],
        "input_files_count": len(files),
        "ticks_read_total": tick_count,
        "ticks_in_requested_range": in_range_ticks,
        "same_millisecond_tick_pairs": duplicate_ms,
        "mean_observed_spread_price_units": spread_sum / in_range_ticks,
        "max_observed_spread_price_units": spread_max,
        "bars": summaries,
        "bar_semantics": "OHLC is tick-by-tick midpoint; bid*/ask*/spread* preserve side-specific OHLC; no synthetic candles",
        "limitations": [
            "Dukascopy quotes are not automatically the user's execution broker's quotes.",
            "Historical quote ticks do not provide actual slippage or commission.",
            "Keep raw ticks for tick-chronological fill simulation; OHLC alone loses intrabar order.",
            "The existing ChecklistTrigger replay engine consumes generic OHLC; this output does not by itself implement bid/ask execution accounting."
        ]
    }
    (output / "source_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(json.dumps({"status": "DATA_PREPARED", "ticks_in_range": in_range_ticks, "bars": summaries, "manifest": str(output / "source_manifest.json")}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
