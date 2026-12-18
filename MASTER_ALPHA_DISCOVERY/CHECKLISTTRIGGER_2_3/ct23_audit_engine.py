import json, csv, os, random
from collections import defaultdict

CT21_SETUPS = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CHECKLISTTRIGGER_2_1\ct21_all_setups.json"
OUT_DIR = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CHECKLISTTRIGGER_2_3"

with open(CT21_SETUPS, "r", encoding="utf-8") as f:
    SETUPS = json.load(f)

def eval_trades(filled_items, cost_mult=1.0, conservative_uncertain=False, seed=42):
    n = len(filled_items)
    if n == 0:
        return {"n_trades": 0, "win_rate": 0.0, "gross_exp": 0.0, "net_exp": 0.0, "pf": 0.0, "max_dd": 0.0, "avg_win": 0.0, "avg_loss": 0.0, "ci_low": 0.0, "ci_high": 0.0, "oos_net": 0.0, "n_oos": 0}
    gross, net = [], []
    for x in filled_items:
        g = x["simMid"]["grossR_planB"]
        c = x["simMid"]["costR"] * cost_mult
        if conservative_uncertain and x["simMid"]["fillUncertain"]:
            # Scenario D: shallow wick touch assumed unfilled (0R) or adverse; we model as 0R (no fill)
            continue
        gross.append(g)
        net.append(g - c)
    if not net:
        return {"n_trades": 0, "win_rate": 0.0, "gross_exp": 0.0, "net_exp": 0.0, "pf": 0.0, "max_dd": 0.0, "avg_win": 0.0, "avg_loss": 0.0, "ci_low": 0.0, "ci_high": 0.0, "oos_net": 0.0, "n_oos": 0}
    n_eff = len(net)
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
    for x, r in zip(filled_items, net):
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
    oos = [r for x, r in zip(filled_items, net) if x["split"] == "OOS"]
    return {
        "n_trades": n_eff,
        "win_rate": round(len(wins) / n_eff, 4),
        "gross_exp": round(sum(gross) / n_eff, 4),
        "net_exp": round(sum(net) / n_eff, 4),
        "pf": round(pf, 4),
        "max_dd": round(max_dd, 2),
        "avg_win": round(sum(wins) / len(wins), 4) if wins else 0.0,
        "avg_loss": round(sum(losses) / len(losses), 4) if losses else 0.0,
        "ci_low": round(ci_l, 4), "ci_high": round(ci_h, 4),
        "oos_net": round(sum(oos) / len(oos), 4) if oos else 0.0,
        "n_oos": len(oos),
    }

CANDS = {
    "INT_PD_SESS_ALIGNED_BEAR": lambda x: x["pdSession"] == "PREMIUM" and x["direction"] == "BEARISH" and x["volRegime"] == "HIGH",
    "INT_PD_SESS_ALIGNED_BULL": lambda x: x["pdSession"] == "DISCOUNT" and x["direction"] == "BULLISH" and x["volRegime"] == "HIGH",
}

scenario_rows = []
rev_rows = []
for cname, fn in CANDS.items():
    opps = [x for x in SETUPS if fn(x)]
    filled_all = [x for x in opps if x["simMid"]["status"] == "FILLED"]
    confirmed = [x for x in filled_all if not x["simMid"]["fillUncertain"]]
    uncertain = [x for x in filled_all if x["simMid"]["fillUncertain"]]
    print(f"{cname}: opps={len(opps)}, filled_all={len(filled_all)}, confirmed={len(confirmed)}, uncertain={len(uncertain)}")

    for mult in [1.0, 1.25, 1.5, 2.0]:
        mA = eval_trades(filled_all, mult)
        scenario_rows.append({"candidate": cname, "scenario": "A_OPTIMISTIC_ALL_FILLS", "cost_mult": mult, "n_opps": len(opps), "fill_rate": round(len(filled_all)/len(opps), 4), **mA})
        mB = eval_trades(confirmed, mult)
        scenario_rows.append({"candidate": cname, "scenario": "B_CONFIRMED_ONLY", "cost_mult": mult, "n_opps": len(opps), "fill_rate": round(len(confirmed)/len(opps), 4), **mB})
        mU = eval_trades(uncertain, mult)
        scenario_rows.append({"candidate": cname, "scenario": "C_UNCERTAIN_ONLY", "cost_mult": mult, "n_opps": len(opps), "fill_rate": round(len(uncertain)/len(opps), 4), **mU})

    # Revised performance summary at 1.0x
    mB1 = eval_trades(confirmed, 1.0)
    rev_rows.append({"candidate": cname, "n_opps": len(opps), "n_confirmed": len(confirmed), "n_uncertain": len(uncertain), "confirmed_net_1x": mB1["net_exp"], "confirmed_pf": mB1["pf"], "confirmed_ci_low": mB1["ci_low"], "confirmed_ci_high": mB1["ci_high"], "confirmed_oos": mB1["oos_net"]})

# PD & VOL decomposition
decomp_rows = []
for cname, direc, pd_val in [("INT_PD_SESS_ALIGNED_BEAR", "BEARISH", "PREMIUM"), ("INT_PD_SESS_ALIGNED_BULL", "BULLISH", "DISCOUNT")]:
    arms = {
        "PD_ON_VOL_ON": [x for x in SETUPS if x["direction"] == direc and x["pdSession"] == pd_val and x["volRegime"] == "HIGH" and x["simMid"]["status"] == "FILLED" and not x["simMid"]["fillUncertain"]],
        "PD_OFF_VOL_OFF": [x for x in SETUPS if x["direction"] == direc and x["simMid"]["status"] == "FILLED" and not x["simMid"]["fillUncertain"]],
        "PD_OFF_VOL_ON": [x for x in SETUPS if x["direction"] == direc and x["volRegime"] == "HIGH" and x["simMid"]["status"] == "FILLED" and not x["simMid"]["fillUncertain"]],
        "PD_ON_VOL_OFF": [x for x in SETUPS if x["direction"] == direc and x["pdSession"] == pd_val and x["simMid"]["status"] == "FILLED" and not x["simMid"]["fillUncertain"]],
    }
    for arm, items in arms.items():
        m = eval_trades(items, 1.0)
        decomp_rows.append({"candidate": cname, "arm": arm, "fill_mode": "CONFIRMED_ONLY", **m})

# Symbol & Session robustness (Confirmed-only)
rob_rows = []
for cname, fn in CANDS.items():
    confirmed = [x for x in SETUPS if fn(x) and x["simMid"]["status"] == "FILLED" and not x["simMid"]["fillUncertain"]]
    for sym in sorted(set(x["symbol"] for x in confirmed)):
        m = eval_trades([x for x in confirmed if x["symbol"] == sym], 1.0)
        rob_rows.append({"candidate": cname, "group_type": "SYMBOL", "group_val": sym, "status": "INCONCLUSIVE" if m["n_trades"] < 50 else ("POSITIVE" if m["net_exp"] > 0 else "NEGATIVE"), **m})
    for sess in sorted(set(x["session"] for x in confirmed)):
        m = eval_trades([x for x in confirmed if x["session"] == sess], 1.0)
        rob_rows.append({"candidate": cname, "group_type": "SESSION", "group_val": sess, "status": "INCONCLUSIVE" if m["n_trades"] < 50 else ("POSITIVE" if m["net_exp"] > 0 else "NEGATIVE"), **m})

def write_csv(name, rows):
    if not rows: return
    with open(os.path.join(OUT_DIR, name), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

write_csv("ct23_fill_scenario_results.csv", scenario_rows)
write_csv("ct23_candidate_revised_performance.csv", rev_rows)
write_csv("ct23_pd_vol_decomposition.csv", decomp_rows)
write_csv("ct23_symbol_session_robustness.csv", rob_rows)

with open(os.path.join(OUT_DIR, "ct23_results.json"), "w", encoding="utf-8") as f:
    json.dump({"scenarios": scenario_rows, "revised": rev_rows, "decomposition": decomp_rows, "robustness": rob_rows}, f, indent=2)

print("\nScenario B (Confirmed-Only) @ 1.0x:")
for r in rev_rows:
    print(f"  {r['candidate']:26s} conf={r['n_confirmed']} uncert={r['n_uncertain']} net1x={r['confirmed_net_1x']:+.4f} ci=[{r['confirmed_ci_low']:+.4f},{r['confirmed_ci_high']:+.4f}] oos={r['confirmed_oos']:+.4f}")
