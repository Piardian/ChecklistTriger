#!/usr/bin/env python3
"""Deterministic post-pipeline conditional combination analysis.

Input is the JSON produced by scripts/run_combination_replay.ts.
Only closed trades with finite rrAchieved are used for expectancy.
No external packages or market-data requests are used.
"""
from __future__ import annotations

import argparse
import csv
import itertools
import json
import math
import random
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

FEATURES = (
    "htf_aligned",
    "pd_4h_directional",
    "pd_1h_directional",
    "poi_fresh",
    "sweep_4h_aligned",
    "killzone",
    "market_window",
    "regime_balanced",
    "regime_expansion_aligned",
    "grade_a",
)
CLOSED = {"TAKE_PROFIT", "STOP_LOSS", "BREAK_EVEN"}
BOOTSTRAPS = 1000
SEED = 20261211


def week_key(timestamp_ms: int) -> str:
    dt = datetime.fromtimestamp(timestamp_ms / 1000, tz=timezone.utc)
    year, week, _ = dt.isocalendar()
    return f"{year}-W{week:02d}"


def day_key(timestamp_ms: int) -> str:
    return datetime.fromtimestamp(timestamp_ms / 1000, tz=timezone.utc).date().isoformat()


def bool_features(row: dict[str, Any]) -> dict[str, bool]:
    f = row.get("features") or {}
    direction = f.get("direction")
    wanted_bias = "bullish" if direction == "long" else "bearish"
    wanted_pd = "discount" if direction == "long" else "premium"
    wanted_sweep = "sweep_low" if direction == "long" else "sweep_high"
    regime = f.get("marketRegime")
    regime_direction = f.get("marketRegimeDirection")
    return {
        "htf_aligned": f.get("bias4H") == wanted_bias and f.get("bias1H") == wanted_bias,
        "pd_4h_directional": f.get("pd4H") == wanted_pd,
        "pd_1h_directional": f.get("pd1H") == wanted_pd,
        "poi_fresh": isinstance(f.get("poiTestCount"), (int, float)) and f.get("poiTestCount") == 0,
        "sweep_4h_aligned": f.get("externalSweep4hType") == wanted_sweep,
        "killzone": f.get("killzoneActive") is True,
        "market_window": f.get("marketWindowActive") is True,
        "regime_balanced": regime == "BALANCED_SWING",
        "regime_expansion_aligned": regime == "EXPANSION_LIQUIDATION" and regime_direction == wanted_bias,
        "grade_a": isinstance(f.get("grade"), str) and f.get("grade", "").upper().startswith("A"),
    }


def load_rows(path: Path) -> list[dict[str, Any]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if raw.get("researchMode") != "POST_PIPELINE_CONDITIONAL_ABLATION":
        raise ValueError("Input is not a recognized post-pipeline combination replay.")
    rows = []
    for run in raw.get("runs", []):
        for trade in run.get("trades", []):
            ts = trade.get("detectedTimestamp")
            if not isinstance(ts, (int, float)):
                continue
            row = dict(trade)
            row["_detected_ms"] = int(ts)
            row["_features"] = bool_features(row)
            rows.append(row)
    rows.sort(key=lambda r: (r["_detected_ms"], str(r.get("signalId", ""))))
    if len(rows) < 2:
        raise ValueError("Not enough candidate rows to form chronological discovery/holdout split.")
    return rows


def usable_returns(rows: list[dict[str, Any]]) -> list[tuple[int, float]]:
    result = []
    for row in rows:
        if row.get("outcomeStatus") not in CLOSED:
            continue
        value = row.get("rrAchieved")
        exit_ts = row.get("exitTimestamp")
        if isinstance(value, (int, float)) and math.isfinite(value) and isinstance(exit_ts, (int, float)):
            result.append((int(row["_detected_ms"]), float(value)))
    return result


def metrics(rows: list[dict[str, Any]], cost_r: float = 0.0) -> dict[str, Any]:
    pairs = usable_returns(rows)
    values = [r - cost_r for _, r in pairs]
    if not values:
        return {"n": 0, "weeks": 0, "expectancy_r": None, "profit_factor": None,
                "win_rate": None, "net_r": 0.0, "trade_sequence_max_dd_r": None}
    gains = sum(x for x in values if x > 0)
    losses = -sum(x for x in values if x < 0)
    ordered = sorted(pairs, key=lambda x: x[0])
    equity = peak = drawdown = 0.0
    for _, raw in ordered:
        equity += raw - cost_r
        peak = max(peak, equity)
        drawdown = max(drawdown, peak - equity)
    weeks = len({week_key(ts) for ts, _ in pairs})
    return {
        "n": len(values),
        "weeks": weeks,
        "expectancy_r": sum(values) / len(values),
        "profit_factor": gains / losses if losses > 0 else (None if gains == 0 else "INF"),
        "win_rate": sum(1 for x in values if x > 0) / len(values),
        "net_r": sum(values),
        "trade_sequence_max_dd_r": drawdown,
    }


def bootstrap_stats(rows: list[dict[str, Any]], rng: random.Random) -> dict[str, Any]:
    pairs = usable_returns(rows)
    if len(pairs) < 10:
        return {"ci95_low": None, "ci95_high": None, "p_positive": None}
    by_day: dict[str, list[float]] = defaultdict(list)
    for ts, value in pairs:
        by_day[day_key(ts)].append(value)
    blocks = list(by_day.values())
    if len(blocks) < 5:
        return {"ci95_low": None, "ci95_high": None, "p_positive": None}
    observed = sum(v for _, v in pairs) / len(pairs)
    samples = []
    null_exceed = 0
    for _ in range(BOOTSTRAPS):
        selected = [blocks[rng.randrange(len(blocks))] for _ in range(len(blocks))]
        flat = [x for block in selected for x in block]
        if not flat:
            continue
        mean = sum(flat) / len(flat)
        samples.append(mean)
        null_flat = [x - observed for block in selected for x in block]
        null_mean = sum(null_flat) / len(null_flat)
        # Under the null, the centered bootstrap statistic is tested against zero.
        if null_mean >= 0.0:
            null_exceed += 1
    samples.sort()
    if not samples:
        return {"ci95_low": None, "ci95_high": None, "p_positive": None}
    low = samples[int(0.025 * (len(samples) - 1))]
    high = samples[int(0.975 * (len(samples) - 1))]
    return {
        "ci95_low": low,
        "ci95_high": high,
        "p_positive": (null_exceed + 1) / (BOOTSTRAPS + 1),
    }


def holm_adjust(items: list[dict[str, Any]]) -> None:
    valid = [x for x in items if isinstance(x.get("train_p_positive"), (int, float))]
    valid.sort(key=lambda x: x["train_p_positive"])
    m = len(valid)
    running = 0.0
    for i, item in enumerate(valid):
        adjusted = min(1.0, (m - i) * item["train_p_positive"])
        running = max(running, adjusted)
        item["holm_adjusted_p"] = running
    for item in items:
        item.setdefault("holm_adjusted_p", None)


def selected_rows(rows: list[dict[str, Any]], combo: tuple[str, ...], poi_type: str | None) -> list[dict[str, Any]]:
    result = []
    for row in rows:
        if poi_type and (row.get("features") or {}).get("poiType") != poi_type:
            continue
        flags = row["_features"]
        if all(flags.get(name, False) for name in combo):
            result.append(row)
    return result


def analyze(input_path: Path, output_path: Path) -> dict[str, Any]:
    rows = load_rows(input_path)
    timestamps = [r["_detected_ms"] for r in rows]
    min_ts = min(timestamps)
    max_ts = max(timestamps)
    split_ts = min_ts + int((max_ts - min_ts) * 0.70)

    # Train outcomes must also close before the discovery/holdout boundary.
    train_all = [
        r for r in rows
        if r["_detected_ms"] < split_ts
        and isinstance(r.get("exitTimestamp"), (int, float))
        and r["exitTimestamp"] <= split_ts
    ]
    holdout_all = [r for r in rows if r["_detected_ms"] >= split_ts]

    rng = random.Random(SEED)
    results: list[dict[str, Any]] = []
    cohorts: list[str | None] = [None, "OB", "FVG"]
    combos = [combo for size in (1, 2, 3) for combo in itertools.combinations(FEATURES, size)]
    for cohort in cohorts:
        label = cohort or "ALL"
        for combo in combos:
            train_selected = selected_rows(train_all, combo, cohort)
            holdout_selected = selected_rows(holdout_all, combo, cohort)
            train_m = metrics(train_selected)
            holdout_m = metrics(holdout_selected)
            train_ci = bootstrap_stats(train_selected, rng)
            holdout_ci = bootstrap_stats(holdout_selected, rng)
            eligible = train_m["n"] >= 50 and train_m["weeks"] >= 8
            item = {
                "cohort": label,
                "combination": " + ".join(combo),
                "features": list(combo),
                "train": train_m,
                "train_ci95": {k: train_ci[k] for k in ("ci95_low", "ci95_high")},
                "train_p_positive": train_ci["p_positive"] if eligible else None,
                "train_min_sample_eligible": eligible,
                "holdout": holdout_m,
                "holdout_ci95": {k: holdout_ci[k] for k in ("ci95_low", "ci95_high")},
                "holdout_cost_stress": {
                    "0.10R_per_trade": metrics(holdout_selected, 0.10)["expectancy_r"],
                    "0.25R_per_trade": metrics(holdout_selected, 0.25)["expectancy_r"],
                    "0.50R_per_trade": metrics(holdout_selected, 0.50)["expectancy_r"],
                },
                "classification": "INSUFFICIENT_SAMPLE",
            }
            results.append(item)

    holm_adjust(results)
    for item in results:
        tr = item["train"]
        ho = item["holdout"]
        lo = item["train_ci95"]["ci95_low"]
        ho_lo = item["holdout_ci95"]["ci95_low"]
        if (
            item["train_min_sample_eligible"]
            and tr["expectancy_r"] is not None and tr["expectancy_r"] > 0
            and lo is not None and lo > 0
            and item["holm_adjusted_p"] is not None and item["holm_adjusted_p"] < 0.05
            and ho["n"] >= 30 and ho["weeks"] >= 4
            and ho["expectancy_r"] is not None and ho["expectancy_r"] > 0
            and ho_lo is not None and ho_lo > 0
        ):
            item["classification"] = "HOLDOUT_POSITIVE_GROSS_REQUIRES_COST_AND_FORWARD_VALIDATION"
        elif tr["n"] < 50 or tr["weeks"] < 8:
            item["classification"] = "INSUFFICIENT_SAMPLE"
        else:
            item["classification"] = "NOT_ROBUST_OR_NOT_REPLICATED"

    results.sort(
        key=lambda x: (
            x["classification"] == "HOLDOUT_POSITIVE_GROSS_REQUIRES_COST_AND_FORWARD_VALIDATION",
            x["train"]["expectancy_r"] if x["train"]["expectancy_r"] is not None else -999,
        ),
        reverse=True,
    )
    report = {
        "schemaVersion": 1,
        "analysisMode": "PREDECLARED_POST_PIPELINE_CONDITIONAL_ABLATION",
        "input": input_path.name,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "candidateRows": len(rows),
        "chronologicalSplit": {
            "discoveryTrainBeforeMs": split_ts,
            "holdoutFromMs": split_ts,
            "latestDetectionMs": max_ts,
            "trainOutcomeMustCloseBeforeSplit": True,
        },
        "minimumEvidence": {
            "trainTrades": 50,
            "trainWeeks": 8,
            "holdoutTrades": 30,
            "holdoutWeeks": 4,
            "combinationSizeMax": 3,
            "bootstrapReplicates": BOOTSTRAPS,
            "seed": SEED,
        },
        "costStress": "Illustrative fixed costs in R per completed trade; not broker-calibrated transaction costs.",
        "interpretation": [
            "This analysis is conditional on candidates already admitted by the existing pipeline.",
            "It cannot establish the standalone alpha of upstream-rejected OB/FVG or other components.",
            "Train outcomes crossing the split boundary are excluded from discovery statistics.",
            "The bootstrap resamples detection-day blocks; Holm correction is applied across all cohort/combination tests.",
            "Even a holdout-positive gross result is not confirmed positive edge until realistic venue costs, fill evidence, and forward validation pass.",
            "Trade-sequence drawdown ignores overlapping capital usage and is not portfolio drawdown.",
        ],
        "combinationCount": len(results),
        "holmTests": sum(1 for x in results if x["train_p_positive"] is not None),
        "results": results,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    csv_path = output_path.with_suffix(".csv")
    with csv_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=[
            "cohort", "combination", "train_n", "train_weeks", "train_expectancy_r",
            "train_ci95_low", "train_ci95_high", "train_p_positive", "holm_adjusted_p",
            "holdout_n", "holdout_weeks", "holdout_expectancy_r", "holdout_ci95_low",
            "holdout_ci95_high", "holdout_pf", "holdout_cost_0_25R", "classification",
        ])
        writer.writeheader()
        for x in results:
            writer.writerow({
                "cohort": x["cohort"],
                "combination": x["combination"],
                "train_n": x["train"]["n"],
                "train_weeks": x["train"]["weeks"],
                "train_expectancy_r": x["train"]["expectancy_r"],
                "train_ci95_low": x["train_ci95"]["ci95_low"],
                "train_ci95_high": x["train_ci95"]["ci95_high"],
                "train_p_positive": x["train_p_positive"],
                "holm_adjusted_p": x["holm_adjusted_p"],
                "holdout_n": x["holdout"]["n"],
                "holdout_weeks": x["holdout"]["weeks"],
                "holdout_expectancy_r": x["holdout"]["expectancy_r"],
                "holdout_ci95_low": x["holdout_ci95"]["ci95_low"],
                "holdout_ci95_high": x["holdout_ci95"]["ci95_high"],
                "holdout_pf": x["holdout"]["profit_factor"],
                "holdout_cost_0_25R": x["holdout_cost_stress"]["0.25R_per_trade"],
                "classification": x["classification"],
            })
    return report


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path, help="JSON output from run_combination_replay.ts")
    parser.add_argument("--output", type=Path, default=None)
    args = parser.parse_args()
    output = args.output or args.input.with_name(args.input.stem + "-analysis.json")
    report = analyze(args.input, output)
    candidates = [
        x for x in report["results"]
        if x["classification"] == "HOLDOUT_POSITIVE_GROSS_REQUIRES_COST_AND_FORWARD_VALIDATION"
    ]
    print(f"candidate_rows={report['candidateRows']} combinations={report['combinationCount']}")
    print(f"holm_tests={report['holmTests']} holdout_positive_gross={len(candidates)}")
    print(f"report={output}")
    print(f"csv={output.with_suffix('.csv')}")


if __name__ == "__main__":
    main()
