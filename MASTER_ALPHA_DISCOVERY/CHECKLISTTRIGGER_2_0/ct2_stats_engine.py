import json, csv, math, os, random
from collections import defaultdict

BASE_DIR = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CHECKLISTTRIGGER_2_0"
SETUPS_PATH = os.path.join(BASE_DIR, "ct2_all_setups.json")

with open(SETUPS_PATH, "r", encoding="utf-8") as f:
    SETUPS = json.load(f)

print(f"Loaded {len(SETUPS)} causal setups.")

def eval_cohort(items, sim_key="simMid", plan_key="grossR_planB", seed=42):
    n_sig = len(items)
    filled = [x for x in items if x[sim_key]["status"] == "FILLED"]
    n_fill = len(filled)
    if n_fill == 0:
        return {
            "n_signals": n_sig, "n_filled": 0, "fill_rate": 0.0,
            "win_rate": 0.0, "gross_exp": 0.0, "cost_R": 0.0,
            "net_1x": 0.0, "net_1_5x": 0.0, "net_2x": 0.0,
            "pf": 0.0, "max_dd": 0.0, "avg_win": 0.0, "avg_loss": 0.0,
            "ci_low": 0.0, "ci_high": 0.0, "p_val": 1.0,
            "train_1x": 0.0, "val_1x": 0.0, "oos_1x": 0.0,
            "n_train": 0, "n_val": 0, "n_oos": 0, "n_weeks": 0
        }

    gross = [x[sim_key][plan_key] for x in filled]
    costs = [x[sim_key]["costR"] for x in filled]
    net1x = [g - c for g, c in zip(gross, costs)]
    net15x = [g - 1.5 * c for g, c in zip(gross, costs)]
    net2x = [g - 2.0 * c for g, c in zip(gross, costs)]

    wins = [r for r in net1x if r > 0]
    losses = [r for r in net1x if r < 0]
    wr = len(wins) / n_fill
    sum_w = sum(wins)
    sum_l = abs(sum(losses))
    pf = sum_w / sum_l if sum_l > 0 else (99.0 if sum_w > 0 else 0.0)
    avg_w = sum_w / len(wins) if wins else 0.0
    avg_l = -sum_l / len(losses) if losses else 0.0

    # Max DD
    eq, peak, max_dd = 0.0, 0.0, 0.0
    for r in net1x:
        eq += r
        if eq > peak: peak = eq
        dd = peak - eq
        if dd > max_dd: max_dd = dd

    # Weekly block bootstrap (500 resamples)
    by_week = defaultdict(list)
    for x, r in zip(filled, net1x):
        by_week[x["week"]].append(r)
    weeks = list(by_week.keys())
    n_weeks = len(weeks)
    rng = random.Random(seed)
    boot_means = []
    if n_weeks >= 2:
        for _ in range(500):
            sample_r = []
            for _ in range(n_weeks):
                w = rng.choice(weeks)
                sample_r.extend(by_week[w])
            boot_means.append(sum(sample_r) / len(sample_r))
        boot_means.sort()
        ci_low = boot_means[int(0.025 * len(boot_means))]
        ci_high = boot_means[int(0.975 * len(boot_means))]
        p_val = sum(1 for m in boot_means if m <= 0) / len(boot_means)
    else:
        ci_low, ci_high, p_val = -1.0, 1.0, 1.0

    def split_mean(sp):
        sub = [g - c for x, g, c in zip(filled, gross, costs) if x["split"] == sp]
        return (sum(sub) / len(sub) if sub else 0.0), len(sub)

    tr_m, n_tr = split_mean("TRAIN")
    va_m, n_va = split_mean("VAL")
    oo_m, n_oo = split_mean("OOS")

    return {
        "n_signals": n_sig, "n_filled": n_fill, "fill_rate": round(n_fill / n_sig, 4),
        "win_rate": round(wr, 4),
        "gross_exp": round(sum(gross) / n_fill, 4),
        "cost_R": round(sum(costs) / n_fill, 4),
        "net_1x": round(sum(net1x) / n_fill, 4),
        "net_1_5x": round(sum(net15x) / n_fill, 4),
        "net_2x": round(sum(net2x) / n_fill, 4),
        "pf": round(pf, 4),
        "max_dd": round(max_dd, 2),
        "avg_win": round(avg_w, 4),
        "avg_loss": round(avg_l, 4),
        "ci_low": round(ci_low, 4),
        "ci_high": round(ci_high, 4),
        "p_val": round(p_val, 4),
        "train_1x": round(tr_m, 4), "n_train": n_tr,
        "val_1x": round(va_m, 4), "n_val": n_va,
        "oos_1x": round(oo_m, 4), "n_oos": n_oo,
        "n_weeks": n_weeks
    }

def classify(m):
    if m["n_filled"] < 50 or m["n_weeks"] < 8:
        return "INCONCLUSIVE"
    if m["net_1x"] > 0 and m["ci_low"] > 0 and m["net_1_5x"] > 0 and m["oos_1x"] > 0 and m["train_1x"] > 0:
        return "CONFIRMED_POSITIVE_EDGE"
    if m["net_1x"] > 0:
        return "PROMISING_UNCONFIRMED"
    return "NEGATIVE"

experiments = []
def add_exp(hyp_id, family, mech, items, sim_key="simMid", plan_key="grossR_planB"):
    m = eval_cohort(items, sim_key, plan_key)
    status = classify(m)
    row = {"hyp_id": hyp_id, "family": family, "mechanism": mech, "entry": sim_key, "exit": plan_key, "status": status, **m}
    experiments.append(row)
    return row

# 1. P/D Range Anchors (A)
pd_rows = []
for anchor in ["pd4h", "pd1h", "pd15m", "pdD1", "pdPrevDay", "pdW1", "pdSession"]:
    for zone in ["DISCOUNT", "EQUILIBRIUM", "PREMIUM"]:
        for direc in ["BULLISH", "BEARISH"]:
            sub = [x for x in SETUPS if x[anchor] == zone and x["direction"] == direc]
            r = add_exp(f"PD_{anchor}_{zone}_{direc}", "A_PD_ANCHOR", f"{anchor}={zone} dir={direc}", sub)
            pd_rows.append(r)

# 2. 4H x 1H P/D 9-cell Matrix (A & I)
pd_9cell_rows = []
for z4 in ["DISCOUNT", "EQUILIBRIUM", "PREMIUM"]:
    for z1 in ["DISCOUNT", "EQUILIBRIUM", "PREMIUM"]:
        for direc in ["BULLISH", "BEARISH"]:
            sub = [x for x in SETUPS if x["pd4h"] == z4 and x["pd1h"] == z1 and x["direction"] == direc]
            r = add_exp(f"PD9_{z4}_{z1}_{direc}", "A_PD_9CELL", f"4H={z4} x 1H={z1} dir={direc}", sub)
            pd_9cell_rows.append(r)

# 3. MTF Trend (B)
mtf_rows = []
mtf_defs = [
    ("TREND_4H_ALIGNED", lambda x: x["trend4h"] == x["direction"].lower()),
    ("TREND_1H_ALIGNED", lambda x: x["trend1h"] == x["direction"].lower()),
    ("TREND_D1_ALIGNED", lambda x: x["trendD1"] == x["direction"]),
    ("TREND_4H_1H_BOTH_ALIGNED", lambda x: x["trend4h"] == x["direction"].lower() and x["trend1h"] == x["direction"].lower()),
    ("TREND_4H_ALIGNED_1H_PULLBACK", lambda x: x["trend4h"] == x["direction"].lower() and x["trend1h"] != x["direction"].lower()),
    ("TREND_4H_1H_OPPOSITE_TO_SETUP", lambda x: x["trend4h"] != x["direction"].lower() and x["trend1h"] != x["direction"].lower()),
    ("TREND_ALL_3_ALIGNED", lambda x: x["trend4h"] == x["direction"].lower() and x["trend1h"] == x["direction"].lower() and x["trendD1"] == x["direction"]),
]
for name, fn in mtf_defs:
    mtf_rows.append(add_exp(name, "B_MTF_TREND", name, [x for x in SETUPS if fn(x)]))

# 4. Structure & POI (C & D)
sp_rows = []
sp_defs = [
    ("STRUCT_BOS_CONTINUATION", lambda x: x["structType"] == "BOS"),
    ("STRUCT_CHOCH_REVERSAL", lambda x: x["structType"] == "CHoCH"),
    ("STRUCT_CLOSE_BREAK", lambda x: x["isCloseBreak"]),
    ("STRUCT_WICK_BREAK", lambda x: not x["isCloseBreak"]),
    ("POI_OB_ONLY", lambda x: x["poiType"] == "OB_ONLY"),
    ("POI_FVG_ONLY", lambda x: x["poiType"] == "FVG_ONLY"),
    ("POI_OB_AND_FVG", lambda x: x["poiType"] == "OB_AND_FVG"),
    ("POI_FRESH_0_TOUCH", lambda x: x["poiTests"] == 0),
    ("POI_1_TOUCH", lambda x: x["poiTests"] == 1),
    ("POI_2PLUS_TOUCH", lambda x: x["poiTests"] >= 2),
]
for name, fn in sp_defs:
    sp_rows.append(add_exp(name, "C_D_STRUCT_POI", name, [x for x in SETUPS if fn(x)]))

# 5. Liquidity (E)
liq_rows = []
liq_defs = [
    ("LIQ_SWEEP_PRESENT", lambda x: x["hasRecentSweep"]),
    ("LIQ_NO_SWEEP", lambda x: not x["hasRecentSweep"]),
    ("LIQ_SWEEP_PLUS_CHOCH", lambda x: x["hasRecentSweep"] and x["isReversal"]),
    ("LIQ_SWEEP_PLUS_BOS", lambda x: x["hasRecentSweep"] and not x["isReversal"]),
]
for name, fn in liq_defs:
    liq_rows.append(add_exp(name, "E_LIQUIDITY", name, [x for x in SETUPS if fn(x)]))

# 6. Entry & Exit (F & G)
ee_rows = []
for sim_k in ["simMid", "simTouch", "simMarket"]:
    for plan_k in ["grossR_planB", "grossR_planA", "grossR_1_5R", "grossR_3_0R"]:
        ee_rows.append(add_exp(f"EE_{sim_k}_{plan_k}", "F_G_ENTRY_EXIT", f"{sim_k} + {plan_k}", SETUPS, sim_k, plan_k))

# 7. Session & Volatility Regime (H)
sr_rows = []
for sess in ["ASIA", "LONDON", "NY_OVERLAP", "NY_PM", "ROLLOVER"]:
    sr_rows.append(add_exp(f"SESS_{sess}", "H_SESSION", f"session={sess}", [x for x in SETUPS if x["session"] == sess]))
for vol in ["LOW", "MID", "HIGH"]:
    sr_rows.append(add_exp(f"VOL_{vol}", "H_VOLATILITY", f"vol={vol}", [x for x in SETUPS if x["volRegime"] == vol]))

# Holm-Bonferroni correction across all experiments
sorted_idx = sorted(range(len(experiments)), key=lambda i: experiments[i]["p_val"])
m_total = len(experiments)
for rank, idx in enumerate(sorted_idx):
    adj = min(1.0, experiments[idx]["p_val"] * (m_total - rank))
    experiments[idx]["p_holm"] = round(adj, 4)

def write_csv(filename, rows):
    if not rows: return
    path = os.path.join(BASE_DIR, filename)
    keys = list(rows[0].keys())
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=keys)
        w.writeheader()
        w.writerows(rows)

write_csv("ct2_pd_range_anchor_matrix.csv", pd_rows)
write_csv("ct2_pd_trend_interaction_matrix.csv", pd_9cell_rows)
write_csv("ct2_mtf_trend_matrix.csv", mtf_rows)
write_csv("ct2_structure_poi_matrix.csv", sp_rows)
write_csv("ct2_liquidity_matrix.csv", liq_rows)
write_csv("ct2_entry_exit_matrix.csv", ee_rows)
write_csv("ct2_session_regime_matrix.csv", sr_rows)
write_csv("ct2_experiment_registry.csv", experiments)
write_csv("ct2_research_results.csv", experiments)

with open(os.path.join(BASE_DIR, "ct2_results.json"), "w", encoding="utf-8") as f:
    json.dump({"total_setups": len(SETUPS), "total_experiments": len(experiments), "experiments": experiments}, f, indent=2)

# Print summary
confirmed = [e for e in experiments if e["status"] == "CONFIRMED_POSITIVE_EDGE"]
promising = [e for e in experiments if e["status"] == "PROMISING_UNCONFIRMED"]
negative = [e for e in experiments if e["status"] == "NEGATIVE"]
inconc = [e for e in experiments if e["status"] == "INCONCLUSIVE"]

print(f"Total experiments: {len(experiments)}")
print(f"  CONFIRMED_POSITIVE_EDGE: {len(confirmed)}")
print(f"  PROMISING_UNCONFIRMED:   {len(promising)}")
print(f"  NEGATIVE:                {len(negative)}")
print(f"  INCONCLUSIVE:            {len(inconc)}")
if promising:
    print("\nTop PROMISING_UNCONFIRMED:")
    for p in sorted(promising, key=lambda x: x["net_1x"], reverse=True)[:10]:
        print(f"  {p['hyp_id']}: n={p['n_filled']}, net_1x={p['net_1x']}, ci=[{p['ci_low']},{p['ci_high']}], oos={p['oos_1x']}, 1.5x={p['net_1_5x']}")
if confirmed:
    print("\nCONFIRMED_POSITIVE_EDGE:")
    for c in confirmed:
        print(f"  {c['hyp_id']}: n={c['n_filled']}, net_1x={c['net_1x']}, ci=[{c['ci_low']},{c['ci_high']}], oos={c['oos_1x']}, 1.5x={c['net_1_5x']}")
