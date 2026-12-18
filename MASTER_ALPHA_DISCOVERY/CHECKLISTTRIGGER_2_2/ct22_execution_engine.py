import json, csv, os, random
from collections import defaultdict
from datetime import datetime, timezone

CT21_SETUPS = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CHECKLISTTRIGGER_2_1\ct21_all_setups.json"
OUT_DIR = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CHECKLISTTRIGGER_2_2"

with open(CT21_SETUPS, "r", encoding="utf-8") as f:
    SETUPS = json.load(f)

def eval_items(items, cost_mult=1.0, seed=42):
    filled = [x for x in items if x["simMid"]["status"] == "FILLED"]
    n_sig = len(items)
    n_fill = len(filled)
    if n_fill == 0:
        return {"n_signals": n_sig, "n_filled": 0, "gross_R": 0.0, "cost_R": 0.0, "net_R": 0.0, "pf": 0.0, "win_rate": 0.0, "max_dd": 0.0, "ci_low": 0.0, "ci_high": 0.0, "oos_R": 0.0, "n_oos": 0}
    gross = [x["simMid"]["grossR_planB"] for x in filled]
    costs = [x["simMid"]["costR"] * cost_mult for x in filled]
    net = [g - c for g, c in zip(gross, costs)]
    wins = [r for r in net if r > 0]
    losses = [r for r in net if r < 0]
    pf = sum(wins) / abs(sum(losses)) if losses else 99.0
    eq, peak, max_dd = 0.0, 0.0, 0.0
    for r in net:
        eq += r
        if eq > peak: peak = eq
        dd = peak - eq
        if dd > max_dd: max_dd = dd

    by_week = defaultdict(list)
    for x, r in zip(filled, net):
        by_week[x["week"]].append(r)
    weeks = list(by_week.keys())
    rng = random.Random(seed)
    boot = []
    if len(weeks) >= 2:
        for _ in range(500):
            s = []
            for _ in range(len(weeks)):
                s.extend(by_week[rng.choice(weeks)])
            boot.append(sum(s) / len(s))
        boot.sort()
        ci_l, ci_h = boot[int(0.025 * len(boot))], boot[int(0.975 * len(boot))]
    else:
        ci_l, ci_h = -1.0, 1.0
    oos = [g - c for x, g, c in zip(filled, gross, costs) if x["split"] == "OOS"]
    return {
        "n_signals": n_sig, "n_filled": n_fill,
        "gross_R": round(sum(gross) / n_fill, 4),
        "cost_R": round(sum(costs) / n_fill, 4),
        "net_R": round(sum(net) / n_fill, 4),
        "pf": round(pf, 4),
        "win_rate": round(len(wins) / n_fill, 4),
        "max_dd": round(max_dd, 2),
        "ci_low": round(ci_l, 4), "ci_high": round(ci_h, 4),
        "oos_R": round(sum(oos) / len(oos), 4) if oos else 0.0,
        "n_oos": len(oos),
    }

CANDIDATES = {
    "INT_PD_SESS_ALIGNED_BEAR": lambda x: x["pdSession"] == "PREMIUM" and x["direction"] == "BEARISH" and x["volRegime"] == "HIGH",
    "INT_PD_SESS_ALIGNED_BULL": lambda x: x["pdSession"] == "DISCOUNT" and x["direction"] == "BULLISH" and x["volRegime"] == "HIGH",
}

# 1. Trade-level execution results
trade_rows = []
for cname, fn in CANDIDATES.items():
    for x in SETUPS:
        if fn(x) and x["simMid"]["status"] == "FILLED":
            g = x["simMid"]["grossR_planB"]
            c = x["simMid"]["costR"]
            trade_rows.append({
                "candidate": cname, "trade_id": x["id"], "symbol": x["symbol"],
                "direction": x["direction"], "split": x["split"], "session": x["session"],
                "month": datetime.fromtimestamp(x["ts"]/1000, tz=timezone.utc).strftime("%Y-%m"),
                "week": x["week"], "gross_R": round(g, 4),
                "spread_R": round(c * 0.60, 4), "commission_R": round(c * 0.25, 4),
                "slippage_R": round(c * 0.15, 4), "total_cost_R": round(c, 4),
                "net_R_1x": round(g - c, 4), "fill_uncertain": x["simMid"]["fillUncertain"],
                "evidence_type": "OHLCV_FIXED_COST_PROXY"
            })

# 2. Cost sensitivity & break-even multiplier
cost_rows = []
for cname, fn in CANDIDATES.items():
    sub = [x for x in SETUPS if fn(x)]
    m1 = eval_items(sub, 1.0)
    be_mult = round(m1["gross_R"] / m1["cost_R"], 3) if m1["cost_R"] > 0 else 0.0
    for mult in [0.5, 1.0, 1.25, 1.5, 2.0]:
        m = eval_items(sub, mult)
        cost_rows.append({"candidate": cname, "cost_mult": mult, "breakeven_mult": be_mult, **m})

# 3. Matched control & incremental edge
ctrl_rows = []
for cname, direc, pd_val in [
    ("INT_PD_SESS_ALIGNED_BEAR", "BEARISH", "PREMIUM"),
    ("INT_PD_SESS_ALIGNED_BULL", "BULLISH", "DISCOUNT"),
]:
    arms = {
        "1_PD_ON_VOL_ON": [x for x in SETUPS if x["direction"] == direc and x["pdSession"] == pd_val and x["volRegime"] == "HIGH"],
        "2_PD_OFF_VOL_OFF": [x for x in SETUPS if x["direction"] == direc],
        "3_PD_OFF_VOL_ON": [x for x in SETUPS if x["direction"] == direc and x["volRegime"] == "HIGH"],
        "4_PD_ON_VOL_OFF": [x for x in SETUPS if x["direction"] == direc and x["pdSession"] == pd_val],
    }
    base_net = eval_items(arms["2_PD_OFF_VOL_OFF"], 1.0)["net_R"]
    for arm_name, items in arms.items():
        m = eval_items(items, 1.0)
        ctrl_rows.append({"candidate": cname, "arm": arm_name, "incremental_vs_unfiltered": round(m["net_R"] - base_net, 4), **m})

# 4. Symbol & Session breakdown
bk_rows = []
for cname, fn in CANDIDATES.items():
    sub = [x for x in SETUPS if fn(x)]
    for sym in sorted(set(x["symbol"] for x in sub)):
        m = eval_items([x for x in sub if x["symbol"] == sym], 1.0)
        bk_rows.append({"candidate": cname, "group_type": "SYMBOL", "group_val": sym, **m})
    for sess in sorted(set(x["session"] for x in sub)):
        m = eval_items([x for x in sub if x["session"] == sess], 1.0)
        bk_rows.append({"candidate": cname, "group_type": "SESSION", "group_val": sess, **m})

def write_csv(name, rows):
    if not rows: return
    with open(os.path.join(OUT_DIR, name), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

write_csv("ct22_trade_level_execution_results.csv", trade_rows)
write_csv("ct22_candidate_cost_sensitivity.csv", cost_rows)
write_csv("ct22_matched_control_results.csv", ctrl_rows)
write_csv("ct22_symbol_session_breakdown.csv", bk_rows)

with open(os.path.join(OUT_DIR, "ct22_results.json"), "w", encoding="utf-8") as f:
    json.dump({"cost_sensitivity": cost_rows, "matched_control": ctrl_rows, "breakdown": bk_rows}, f, indent=2)

print("Cost Sensitivity:")
for r in cost_rows:
    print(f"  {r['candidate']:26s} {r['cost_mult']:4.2f}x net={r['net_R']:+.4f} (BE={r['breakeven_mult']}x)")
print("\nMatched Control:")
for r in ctrl_rows:
    print(f"  {r['candidate']:26s} {r['arm']:18s} n={r['n_filled']:4d} net={r['net_R']:+.4f} inc={r['incremental_vs_unfiltered']:+.4f}")
