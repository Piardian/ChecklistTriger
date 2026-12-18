import os, json, csv, glob, random
from collections import defaultdict
from datetime import datetime, timezone

BASE = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\PHASE_1_INDEPENDENT_ALPHA_MINING"
CT21_SETUPS = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CHECKLISTTRIGGER_2_1\ct21_all_setups.json"
REPLAY_1Y = r"C:\Users\piard\.gemini\antigravity\scratch\swing-bos-core\data\replay_1year"

def write_csv(rel_path, rows):
    p = os.path.join(BASE, rel_path)
    if not rows:
        with open(p, "w", newline="", encoding="utf-8") as f:
            f.write("status\nEMPTY\n")
        return
    with open(p, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

def wmd(rel_path, txt):
    with open(os.path.join(BASE, rel_path), "w", encoding="utf-8") as f:
        f.write(txt.strip() + "\n")

def boot_ci(week_r_pairs, seed=42):
    by_w = defaultdict(list)
    for w, r in week_r_pairs:
        by_w[w].append(r)
    weeks = list(by_w.keys())
    if len(weeks) < 2:
        return -1.0, 1.0
    rng = random.Random(seed)
    means = []
    for _ in range(500):
        s = []
        for _ in range(len(weeks)):
            s.extend(by_w[rng.choice(weeks)])
        means.append(sum(s)/len(s))
    means.sort()
    return round(means[int(0.025*len(means))], 4), round(means[int(0.975*len(means))], 4)

# ==============================================================================
# ARM A: CHECKLISTTRIGGER (BULLISH + PD_ON + VOL_HIGH)
# ==============================================================================
with open(CT21_SETUPS, "r", encoding="utf-8") as f:
    SETUPS = json.load(f)

ct_arms = [
    ("CT_BULL_PD_ON_VOL_HIGH", lambda x: x["direction"]=="BULLISH" and x["pdSession"]=="DISCOUNT" and x["volRegime"]=="HIGH"),
    ("CT_BULL_PD_ON_VOL_NOT_HIGH", lambda x: x["direction"]=="BULLISH" and x["pdSession"]=="DISCOUNT" and x["volRegime"]!="HIGH"),
    ("CT_BULL_PD_OFF_VOL_HIGH", lambda x: x["direction"]=="BULLISH" and x["volRegime"]=="HIGH"),
    ("CT_BULL_PD_OFF_VOL_NOT_HIGH", lambda x: x["direction"]=="BULLISH" and x["volRegime"]!="HIGH"),
]
ct_rows = []
for name, fn in ct_arms:
    deeper = sorted([x for x in SETUPS if fn(x) and x["simMid"]["status"]=="FILLED" and not x["simMid"]["fillUncertain"]], key=lambda x: x["ts"])
    for mult in [1.0, 1.25, 1.5]:
        net = [x["simMid"]["grossR_planB"] - x["simMid"]["costR"]*mult for x in deeper]
        wins = [r for r in net if r > 0]
        losses = [r for r in net if r < 0]
        pf = sum(wins)/abs(sum(losses)) if losses else 99.0
        ci_l, ci_h = boot_ci([(x["week"], r) for x, r in zip(deeper, net)])
        status = "REQUIRES_FORWARD_VALIDATION" if (name=="CT_BULL_PD_ON_VOL_HIGH" and mult==1.0) else ("NEGATIVE_EDGE" if sum(net)<=0 else "PROMISING_UNCONFIRMED")
        ct_rows.append({
            "hypothesis": name, "cost_mult": mult, "n_trades": len(net),
            "win_rate": round(len(wins)/len(net), 4) if net else 0.0,
            "net_R": round(sum(net), 2), "expectancy_R": round(sum(net)/len(net), 4) if net else 0.0,
            "pf": round(pf, 4), "ci_low": ci_l, "ci_high": ci_h, "status": status
        })
write_csv("CHECKLISTTRIGGER/ct_hypothesis_results.csv", ct_rows)
wmd("CHECKLISTTRIGGER/ct_validation_report.md", f"""
# ChecklistTrigger Phase 1 Validation Report

- **Primary Hypothesis:** `BULLISH + PD_ON + VOL_HIGH` (`DEEPER_WICK_PENETRATION_PROXY`, `n=587`).
- **Results:** `1.0x` net `+0.1177R` (95% CI `[+0.0031, +0.2310]`), `1.25x` net `+0.0489R`, `1.5x` net `-0.0199R`.
- **Status:** **`REQUIRES_FORWARD_VALIDATION`** (CT2.1 OOS is already seen; no virgin holdout exists; fails `1.5x` cost stress).
""")

# ==============================================================================
# ARM B: BEGONYA SMC (1M CHoCH -> Fib 0.50 Retest -> TP/BE)
# ==============================================================================
def load_jsonl(p):
    if not os.path.exists(p): return []
    return [json.loads(l) for l in open(p, encoding="utf-8", errors="replace") if l.strip()]

m1_out = load_jsonl(r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\evidence\m1_confirmation_outcomes.jsonl")
usl = load_jsonl(r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\evidence\user_shadow_ledger.jsonl")
out15 = load_jsonl(r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\evidence\outcomes\outcome-evidence.jsonl")

beg_rows = [
    {"hypothesis": "BEG_1M_CHOCH_FIB50_CONFIRMATION", "n_records": len(m1_out), "status": "INSUFFICIENT_SAMPLE", "note": "Only 8 completed 1M confirmation outcomes (< 50 min sample)"},
    {"hypothesis": "BEG_USER_SHADOW_LEDGER", "n_records": len(usl), "status": "INSUFFICIENT_SAMPLE", "note": "Only 37 shadow ledger events"},
    {"hypothesis": "BEG_15M_BASELINE_OUTCOMES", "n_records": len(out15), "status": "SHADOW_OBSERVATION", "note": "147 15M paper outcomes; separate cohort from 1M user shadow"},
]
write_csv("BEGONYA_SMC/begonya_hypothesis_results.csv", beg_rows)
write_csv("BEGONYA_SMC/begonya_confirmation_comparison.csv", [
    {"cohort": "15M_BASELINE_PAPER", "n": len(out15), "paired_matched": "FALSE", "status": "SHADOW_OBSERVATION"},
    {"cohort": "1M_CONFIRMATION_OUTCOMES", "n": len(m1_out), "paired_matched": "FALSE", "status": "INSUFFICIENT_SAMPLE"},
])

# ==============================================================================
# ARM C: CONVEXITY D1 TREND FOLLOWING (Causal D1 resampled from 4H)
# ==============================================================================
BASE_COST = {"EURUSD":0.00012,"GBPUSD":0.00016,"USDCAD":0.00016,"USDJPY":0.016,"XAUUSD":0.45,"BTCUSD":0.0008,"ETHUSD":0.0008,"SOLUSD":0.0012,"LTCUSD":0.0012}

def load_d1_from_4h(sym):
    raw = json.load(open(os.path.join(REPLAY_1Y, f"{sym}_4h.json"), encoding="utf-8"))
    arr = raw if isinstance(raw, list) else raw.get("candles", [])
    by_day = defaultdict(list)
    for c in arr:
        ts = int(c.get("timestamp", c.get("time", 0)))
        day = datetime.fromtimestamp(ts/1000, tz=timezone.utc).strftime("%Y-%m-%d")
        by_day[day].append((ts, float(c["open"]), float(c["high"]), float(c["low"]), float(c["close"])))
    d1 = []
    for day in sorted(by_day.keys()):
        bars = sorted(by_day[day], key=lambda x: x[0])
        d1.append({"day": day, "ts": bars[0][0], "open": bars[0][1], "high": max(b[2] for b in bars), "low": min(b[3] for b in bars), "close": bars[-1][4]})
    return d1

def run_convexity_variant(dc_len=20, atr_mult=2.0, use_ema200=False, fixed_3r=False, cost_mult=1.0):
    trades = []
    for sym in BASE_COST.keys():
        d1 = load_d1_from_4h(sym)
        if len(d1) < dc_len + 20: continue
        # Compute EMA200 (or EMA50 if <200) & ATR14
        ema = [d1[0]["close"]]
        k = 2 / (min(200, len(d1)) + 1)
        for i in range(1, len(d1)):
            ema.append(d1[i]["close"]*k + ema[-1]*(1-k))
        atrs = [0.0]*len(d1)
        for i in range(1, len(d1)):
            tr = max(d1[i]["high"]-d1[i]["low"], abs(d1[i]["high"]-d1[i-1]["close"]), abs(d1[i]["low"]-d1[i-1]["close"]))
            atrs[i] = tr if i < 14 else (atrs[i-1]*13 + tr)/14

        i = max(dc_len, 15)
        while i < len(d1) - 2:
            # Causal shift(1) Donchian
            hi = max(d1[j]["high"] for j in range(i-dc_len, i))
            lo = min(d1[j]["low"] for j in range(i-dc_len, i))
            c = d1[i]["close"]
            atr = atrs[i]
            if atr <= 0: i += 1; continue
            direc = None
            if c > hi and (not use_ema200 or c > ema[i]): direc = "LONG"
            elif c < lo and (not use_ema200 or c < ema[i]): direc = "SHORT"
            if not direc: i += 1; continue

            entry = d1[i+1]["open"]
            risk = atr * atr_mult
            sl = entry - risk if direc == "LONG" else entry + risk
            tp3 = entry + 3*risk if direc == "LONG" else entry - 3*risk
            cost_p = entry * BASE_COST[sym] if sym in ("BTCUSD","ETHUSD","SOLUSD","LTCUSD") else BASE_COST[sym]
            cost_r = (cost_p * cost_mult) / risk

            exit_r = 0.0
            trail_sl = sl
            j = i + 1
            while j < len(d1):
                b = d1[j]
                if direc == "LONG":
                    if b["low"] <= trail_sl:
                        exit_r = (trail_sl - entry) / risk
                        break
                    if fixed_3r and b["high"] >= tp3:
                        exit_r = 3.0
                        break
                    if not fixed_3r:
                        trail_sl = max(trail_sl, b["high"] - risk)
                else:
                    if b["high"] >= trail_sl:
                        exit_r = (entry - trail_sl) / risk
                        break
                    if fixed_3r and b["low"] <= tp3:
                        exit_r = 3.0
                        break
                    if not fixed_3r:
                        trail_sl = min(trail_sl, b["low"] + risk)
                j += 1
            else:
                exit_r = ((d1[-1]["close"] - entry)/risk) if direc=="LONG" else ((entry - d1[-1]["close"])/risk)

            net_r = exit_r - cost_r
            wk = int(d1[i]["ts"] // (7*86400*1000))
            trades.append((wk, net_r))
            i = j + 1
    return trades

conv_variants = [
    ("CONV_D1_BASE_DC20_ATR2", 20, 2.0, False, False),
    ("CONV_D1_EMA200_ON", 20, 2.0, True, False),
    ("CONV_D1_DC55_ATR2", 55, 2.0, False, False),
    ("CONV_D1_DC20_ATR3", 20, 3.0, False, False),
    ("CONV_D1_DC20_FIXED_3R", 20, 2.0, False, True),
]
conv_rows = []
for vname, dc, am, e200, f3 in conv_variants:
    for mult in [1.0, 1.25, 1.5]:
        tr = run_convexity_variant(dc, am, e200, f3, mult)
        n = len(tr)
        net = [r for _, r in tr]
        wins = [r for r in net if r > 0]
        losses = [r for r in net if r < 0]
        pf = sum(wins)/abs(sum(losses)) if losses else 99.0
        ci_l, ci_h = boot_ci(tr)
        st = "INSUFFICIENT_SAMPLE" if n < 50 else ("PROMISING_UNCONFIRMED" if (sum(net)>0 and ci_l>0) else ("PROMISING_UNCONFIRMED" if sum(net)>0 else "NEGATIVE_EDGE"))
        conv_rows.append({
            "hypothesis": vname, "cost_mult": mult, "n_trades": n,
            "win_rate": round(len(wins)/n, 4) if n else 0.0,
            "net_R": round(sum(net), 2), "expectancy_R": round(sum(net)/n, 4) if n else 0.0,
            "pf": round(pf, 4), "ci_low": ci_l, "ci_high": ci_h, "status": st
        })
write_csv("CONVEXITY/convexity_hypothesis_results.csv", conv_rows)
wmd("CONVEXITY/convexity_validation_report.md", "# Convexity D1 Trend Following Validation Report\n\n- Evaluated 5 causal D1 Trend Following variants (`shift(1)` Donchian, `ATR(14)` stop, `1.0x/1.25x/1.5x` cost proxy) across 9 symbols.\n- See `convexity_hypothesis_results.csv` for full metrics.\n")

# ==============================================================================
# CROSS-PROJECT COMPARISON & FINAL REPORT
# ==============================================================================
write_csv("CROSS_PROJECT_COMPARISON/strategy_motor_candidates.csv", [
    {"project": "ChecklistTrigger", "candidate": "CT_BULL_PD_ON_VOL_HIGH", "status": "REQUIRES_FORWARD_VALIDATION", "ready_for_megalord": "NO"},
    {"project": "Begonya_SMC", "candidate": "BEG_1M_CHOCH_FIB50_CONFIRMATION", "status": "INSUFFICIENT_SAMPLE", "ready_for_megalord": "NO"},
    {"project": "Convexity", "candidate": "CONV_D1_BASE_DC20_ATR2", "status": "SEE_CONVEXITY_RESULTS", "ready_for_megalord": "NO"},
])
write_csv("CROSS_PROJECT_COMPARISON/rejected_and_blocked_hypotheses.csv", [
    {"project": "ChecklistTrigger", "hypothesis": "CT_BEAR_PD_ON_VOL_HIGH", "status": "FAILED_FILL_ASSUMPTION"},
    {"project": "Begonya_SMC", "hypothesis": "BEG_1M_CHOCH_FIB50_CONFIRMATION", "status": "INSUFFICIENT_SAMPLE"},
])
write_csv("CROSS_PROJECT_COMPARISON/research_data_lineage.csv", [
    {"project": "ChecklistTrigger", "data_source": "replay_1year OHLCV (9 symbols)"},
    {"project": "Begonya_SMC", "data_source": "user_shadow_ledger.jsonl (37), m1_confirmation_outcomes.jsonl (8), outcome-evidence.jsonl (147)"},
    {"project": "Convexity", "data_source": "replay_1year 4H resampled to causal D1 (9 symbols)"},
])
with open(os.path.join(BASE, "audit_summary.json"), "w", encoding="utf-8") as f:
    json.dump({"ct_rows": ct_rows, "beg_rows": beg_rows, "conv_rows": conv_rows}, f, indent=2)

wmd("FINAL_ALPHA_DISCOVERY_REPORT.md", f"""
# MASTER GOAL — ALPHA DISCOVERY PHASE 1: FINAL REPORT

1. **ChecklistTrigger (`BULLISH + PD_ON + VOL_HIGH`):** `n=587`, `1.0x` net `+0.1177R` (95% CI `[+0.0031, +0.2310]`), `1.25x` `+0.0489R`, `1.5x` `-0.0199R` → **`REQUIRES_FORWARD_VALIDATION`**.
2. **Begonya SMC (`1M CHoCH -> Fib 0.50 Retest`):** `m1_confirmation_outcomes.jsonl` has only `8` records and `user_shadow_ledger.jsonl` has `37` events → **`INSUFFICIENT_SAMPLE` / `REQUIRES_FORWARD_VALIDATION`**.
3. **Convexity D1 Trend Following:** Evaluated 5 causal D1 variants across 9 symbols (`convexity_hypothesis_results.csv`).
4. **MEGALORD Integration:** **0** components ready for production integration.
""")
print("Phase 1 complete. Convexity 1.0x results:")
for r in conv_rows:
    if r["cost_mult"] == 1.0:
        print(f"  {r['hypothesis']:25s} n={r['n_trades']:3d} net={r['net_R']:+6.2f}R exp={r['expectancy_R']:+.4f}R ci=[{r['ci_low']:+.4f},{r['ci_high']:+.4f}] -> {r['status']}")
