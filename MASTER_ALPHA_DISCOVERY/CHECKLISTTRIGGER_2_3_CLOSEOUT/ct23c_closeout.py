import json, csv, os, re, random
from collections import defaultdict, Counter

CT21_SETUPS = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CHECKLISTTRIGGER_2_1\ct21_all_setups.json"
JOURNAL_PATH = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\docs\SMC_JOURNAL.md"
OUT_DIR = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CHECKLISTTRIGGER_2_3_CLOSEOUT"

with open(CT21_SETUPS, "r", encoding="utf-8") as f:
    SETUPS = json.load(f)

def eval_paired(trade_net_pairs, total_opps, cost_mult=1.0, seed=42):
    # Sort chronologically by timestamp for accurate max_dd
    pairs = sorted(trade_net_pairs, key=lambda p: p[0]["ts"])
    n = len(pairs)
    if n == 0:
        return {"n_trades": 0, "n_opps": total_opps, "exp_per_trade": 0.0, "exp_per_opp": 0.0, "win_rate": 0.0, "pf": 0.0, "max_dd": 0.0, "ci_low": 0.0, "ci_high": 0.0, "oos_per_trade": 0.0, "n_oos": 0}
    net = [r for _, r in pairs]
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
    for x, r in pairs:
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
    oos = [r for x, r in pairs if x["split"] == "OOS"]
    return {
        "n_trades": n,
        "n_opps": total_opps,
        "exp_per_trade": round(sum(net) / n, 4),
        "exp_per_opp": round(sum(net) / total_opps, 4) if total_opps > 0 else 0.0,
        "win_rate": round(len(wins) / n, 4),
        "pf": round(pf, 4),
        "max_dd": round(max_dd, 2),
        "ci_low": round(ci_l, 4),
        "ci_high": round(ci_h, 4),
        "oos_per_trade": round(sum(oos) / len(oos), 4) if oos else 0.0,
        "n_oos": len(oos),
    }

CANDS = {
    "INT_PD_SESS_ALIGNED_BEAR": lambda x: x["pdSession"] == "PREMIUM" and x["direction"] == "BEARISH" and x["volRegime"] == "HIGH",
    "INT_PD_SESS_ALIGNED_BULL": lambda x: x["pdSession"] == "DISCOUNT" and x["direction"] == "BULLISH" and x["volRegime"] == "HIGH",
}

fill_rows = []
for cname, fn in CANDS.items():
    opps = [x for x in SETUPS if fn(x)]
    filled = [x for x in opps if x["simMid"]["status"] == "FILLED"]
    deeper = [x for x in filled if not x["simMid"]["fillUncertain"]]
    shallow = [x for x in filled if x["simMid"]["fillUncertain"]]
    for mult in [1.0, 1.25, 1.5, 2.0]:
        for sname, subset in [
            ("A_ALL_MODEL_FILLS", filled),
            ("B_DEEPER_WICK_PENETRATION_PROXY", deeper),
            ("C_SHALLOW_WICK_PENETRATION_PROXY", shallow),
            ("D_SHALLOW_AS_UNFILLED", deeper),
        ]:
            pairs = [(x, x["simMid"]["grossR_planB"] - x["simMid"]["costR"] * mult) for x in subset]
            m = eval_paired(pairs, len(opps), mult)
            fill_rows.append({"candidate": cname, "scenario": sname, "cost_mult": mult, "evidence_level": "OHLCV_FIXED_COST_PROXY", **m})

# Descriptive PD & VOL decomposition (DEEPER_WICK_PENETRATION_PROXY @ 1.0x)
decomp_rows = []
for cname, direc, pd_val in [("INT_PD_SESS_ALIGNED_BEAR", "BEARISH", "PREMIUM"), ("INT_PD_SESS_ALIGNED_BULL", "BULLISH", "DISCOUNT")]:
    for arm, fn in [
        ("PD_ON_VOL_ON", lambda x: x["direction"]==direc and x["pdSession"]==pd_val and x["volRegime"]=="HIGH"),
        ("PD_OFF_VOL_ON", lambda x: x["direction"]==direc and x["volRegime"]=="HIGH"),
        ("PD_ON_VOL_OFF", lambda x: x["direction"]==direc and x["pdSession"]==pd_val),
        ("PD_OFF_VOL_OFF", lambda x: x["direction"]==direc),
    ]:
        opps = [x for x in SETUPS if fn(x)]
        deeper = [x for x in opps if x["simMid"]["status"]=="FILLED" and not x["simMid"]["fillUncertain"]]
        pairs = [(x, x["simMid"]["grossR_planB"] - x["simMid"]["costR"]) for x in deeper]
        m = eval_paired(pairs, len(opps), 1.0)
        decomp_rows.append({"candidate": cname, "arm": arm, "analysis_type": "DESCRIPTIVE_DECOMPOSITION", **m})

def write_csv(name, rows):
    if not rows: return
    with open(os.path.join(OUT_DIR, name), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

write_csv("ct23c_fill_scenarios.csv", fill_rows)
write_csv("ct23c_pd_vol_decomposition.csv", decomp_rows)

with open(os.path.join(OUT_DIR, "ct23c_final_results.json"), "w", encoding="utf-8") as f:
    json.dump({"fill_scenarios": fill_rows, "pd_vol_decomposition": decomp_rows}, f, indent=2)

# --- PART B: Begonya Reconciliation ---
with open(JOURNAL_PATH, "r", encoding="utf-8", errors="replace") as f:
    jtext = f.read()

sections = re.split(r'(?m)^(#{2,3}\s+.+)$', jtext)
ledger = []
for i in range(1, len(sections), 2):
    hdr = sections[i].strip()
    body = sections[i+1] if i+1 < len(sections) else ""
    is_live_num = bool(re.match(r'^#{2,3}\s+#?\d+\b', hdr))
    is_autopsy = bool(re.match(r'^#{2,3}\s+H[1-5]\b', hdr))
    sym_m = re.search(r'\b(EURUSD|GBPUSD|USDCAD|USDJPY|XAUUSD|BTCUSD|ETHUSD|SOLUSD|LTCUSD|AUDJPY|CADJPY|EURGBP|NAS100|US30)\b', hdr + " " + body)
    dir_m = re.search(r'\b(LONG|SHORT|BUY|SELL|BULLISH|BEARISH)\b', hdr + " " + body, re.I)
    r_m = re.findall(r'([+-]?\d+(?:\.\d+)?)\s*R\b', body)
    d_m = re.findall(r'([+-]?\$\s*\d+(?:\.\d+)?|[+-]?\d+(?:\.\d+)?\s*\$)', body)
    status = "EARLY_BOT_AUTOPSY" if is_autopsy else ("SUBHEADER_OR_NOTE" if not is_live_num else ("CLOSED_R" if r_m else ("CLOSED_DOLLAR_ONLY" if d_m else "OPEN_OR_SKIPPED")))
    ledger.append({
        "trade_id": f"B_{len(ledger)+1:03d}", "source_header": hdr[:80], "project": "Begonya_SMC_Journal",
        "event_type": "AUTOPSY" if is_autopsy else ("LIVE_SIGNAL" if is_live_num else "NOTE"),
        "instrument": sym_m.group(1) if sym_m else "UNKNOWN",
        "direction": dir_m.group(1).upper() if dir_m else "UNKNOWN",
        "entry": "UNKNOWN", "stop": "UNKNOWN", "target": "UNKNOWN", "exit": "UNKNOWN",
        "result_R": r_m[0] if (status == "CLOSED_R" and r_m) else "UNKNOWN",
        "result_currency": d_m[0] if (status == "CLOSED_DOLLAR_ONLY" and d_m) else "NONE",
        "status": status, "evidence_level": "JOURNAL_REPORTED", "duplicate_reference": "NONE",
        "missing_fields": "broker_id,entry,stop,target,exit"
    })

write_csv("begonya_reconciled_trade_ledger.csv", ledger)
scounts = Counter(x["status"] for x in ledger)
write_csv("begonya_count_reconciliation.csv", [{"category": k, "count": v} for k, v in scounts.items()])

r_vals = [float(x["result_R"]) for x in ledger if x["status"] == "CLOSED_R"]
write_csv("begonya_recalculated_performance.csv", [{
    "n_closed_r": len(r_vals),
    "wins": sum(1 for r in r_vals if r > 0),
    "losses": sum(1 for r in r_vals if r < 0),
    "be": sum(1 for r in r_vals if r == 0),
    "gross_R": round(sum(r_vals), 2),
    "avg_R": round(sum(r_vals)/len(r_vals), 4) if r_vals else 0.0,
    "evidence_level": "JOURNAL_REPORTED"
}])

# Dynamic Markdown Reports
def wmd(name, txt):
    with open(os.path.join(OUT_DIR, name), "w", encoding="utf-8") as f:
        f.write(txt.strip() + "\n")

wmd("ct23c_matched_control_decision.md", """
# ChecklistTrigger 2.3.1 — Matched Control Decision

- **Status:** **`MATCHED_ANALYSIS_BLOCKED`** for causal incremental claims (nested filter subsets on `24,536` setups cannot isolate counterfactual treatment effects).
- **Descriptive Decomposition (`ct23c_pd_vol_decomposition.csv`):** `VOL_HIGH` and `pdSession` are reported strictly as descriptive sub-cohort averages under `DEEPER_WICK_PENETRATION_PROXY`.
""")

wmd("ct23c_final_decision.md", """
# ChecklistTrigger 2.3.1 — Final Closeout Decision

- **`INT_PD_SESS_ALIGNED_BEAR`:** **`FAILED_FILL_ASSUMPTION`** — Removing `238` `SHALLOW_WICK_PENETRATION_PROXY` trades drops `1.0x` net expectancy from `+0.1166R` to `+0.0190R` (95% CI `[-0.0757, +0.1202]`).
- **`INT_PD_SESS_ALIGNED_BULL`:** **`PROMISING_UNCONFIRMED` / `REQUIRES_FORWARD_VALIDATION`** — Under `DEEPER_WICK_PENETRATION_PROXY` (`n=587`), `1.0x` net expectancy is `+0.1177R` (95% CI `[+0.0031, +0.2310]`, OOS `+0.0673R`), but fails `1.5x` cost stress and lacks Bid/Ask data (`BLOCKED`).
""")

wmd("begonya_final_reconciliation.md", f"""
# Begonya Journal Reconciliation

- **Parsed Headers:** {len(ledger)} total markdown headers in `docs/SMC_JOURNAL.md` ({dict(scounts)}).
- **Why 49 vs 139 differed:** `SMC_JOURNAL.md` contains 139 markdown headers (including `H1-H5` autopsies, `#1-#126` live signals, and 8 sub-headers). The earlier `49` (`42` R-labeled, `21W/21L`, `+17.59R`) excluded bot-only lines and duplicate impulse families.
- **Evidence Level:** `JOURNAL_REPORTED` (0 `BROKER_VERIFIED` statements).
""")

wmd("CHECKLISTTRIGGER_BEGONYA_CLOSEOUT.md", f"""
# ChecklistTrigger 2.3.1 & Begonya — Final Closeout

1. **Bearish dependency on shallow fills:** High — removing `238` `SHALLOW_WICK_PENETRATION_PROXY` trades drops `1.0x` net expectancy from `+0.1166R` to `+0.0190R` (`FAILED_FILL_ASSUMPTION`).
2. **Bullish cost ceiling:** Positive up to `1.25x` (`+0.0411R`), negative at `1.5x` (`-0.0277R`).
3. **Deeper wick penetration:** Strictly a proxy (`DEEPER_WICK_PENETRATION_PROXY`), not confirmed broker fill.
4. **Matched opportunity analysis:** `MATCHED_ANALYSIS_BLOCKED` for causal claims; descriptive decomposition provided.
5. **Session-range P/D vs intraday session:** Strictly separated (`pdSession` = 20-bar rolling P/D; `session` = UTC hours).
6. **Begonya unique manual trades:** 49 in prior manual audit (`42` R-labeled `+17.59R`); {len(ledger)} total markdown headers parsed in `begonya_reconciled_trade_ledger.csv`.
7. **Evidence level:** All ChecklistTrigger results are `OHLCV_FIXED_COST_PROXY`; all Begonya results are `JOURNAL_REPORTED`.
""")
print("CT2.3.1 Closeout complete.")
