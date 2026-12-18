import re, csv, os
from collections import Counter

JOURNAL_PATH = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\docs\SMC_JOURNAL.md"
OUT_DIR = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\BEGONYA_FINAL_AUDIT"

with open(JOURNAL_PATH, "r", encoding="utf-8", errors="replace") as f:
    text = f.read()

# Split by markdown headers (## or ###)
sections = re.split(r'(?m)^(#{2,3}\s+.+)$', text)
entries = []
for i in range(1, len(sections), 2):
    header = sections[i].strip()
    body = sections[i+1] if i+1 < len(sections) else ""
    # Extract R value if explicitly stated (e.g., +2.5R, -1.0R, +1R)
    r_matches = re.findall(r'([+-]?\d+(?:\.\d+)?)\s*R\b', body)
    dollar_matches = re.findall(r'([+-]?\$\s*\d+(?:\.\d+)?|[+-]?\d+(?:\.\d+)?\s*\$)', body)
    is_skipped = bool(re.search(r'(?i)(pas geçildi|atlandı|skipped|1m onay.*yok|no 1m|değmedi|expired)', body))
    is_open = bool(re.search(r'(?i)(açık|bekleyen|pending|open)', body)) and not r_matches

    cohort = "JOURNAL_OTHER"
    if re.search(r'^#{2,3}\s+H[1-5]\b', header):
        cohort = "EARLY_BOT_AUTOPSY"
    elif is_skipped:
        cohort = "SKIPPED_NO_1M_OR_UNFILLED"
    elif r_matches:
        cohort = "MANUAL_REALIZED_R"
    elif dollar_matches:
        cohort = "MANUAL_DOLLAR_ONLY"
    elif is_open:
        cohort = "OPEN_PENDING"

    r_val = float(r_matches[-1]) if (cohort == "MANUAL_REALIZED_R" and r_matches) else None
    sym_m = re.search(r'\b(EURUSD|GBPUSD|USDCAD|USDJPY|XAUUSD|BTCUSD|ETHUSD|SOLUSD|LTCUSD|AUDJPY|CADJPY|EURGBP|NAS100|US30)\b', header + " " + body)
    dir_m = re.search(r'\b(LONG|SHORT|BUY|SELL|BULLISH|BEARISH)\b', header + " " + body, re.I)

    entries.append({
        "trade_id": f"J_{len(entries)+1:03d}",
        "journal_header": header[:80],
        "instrument": sym_m.group(1) if sym_m else "UNKNOWN",
        "direction": dir_m.group(1).upper() if dir_m else "UNKNOWN",
        "cohort": cohort,
        "result_R": r_val if r_val is not None else "UNKNOWN",
        "dollar_only": dollar_matches[0] if (cohort == "MANUAL_DOLLAR_ONLY" and dollar_matches) else "NONE",
        "evidence_level": "JOURNAL_REPORTED" if cohort in ("MANUAL_REALIZED_R", "MANUAL_DOLLAR_ONLY") else "INCOMPLETE",
        "missing_fields": "entry_price,stop_loss,position_size,broker_id"
    })

def write_csv(name, rows):
    if not rows: return
    with open(os.path.join(OUT_DIR, name), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

write_csv("begonya_trade_ledger_full.csv", entries)
write_csv("begonya_trade_id_reconciliation.csv", [{"trade_id": e["trade_id"], "header": e["journal_header"], "cohort": e["cohort"]} for e in entries])

counts = Counter(e["cohort"] for e in entries)
write_csv("begonya_cohort_classification.csv", [{"cohort": k, "count": v} for k, v in counts.items()])

r_trades = [e["result_R"] for e in entries if isinstance(e["result_R"], float)]
wins = [r for r in r_trades if r > 0]
losses = [r for r in r_trades if r < 0]
bes = [r for r in r_trades if r == 0]
write_csv("begonya_recalculated_performance.csv", [{
    "n_r_labeled": len(r_trades), "wins": len(wins), "losses": len(losses), "be": len(bes),
    "win_rate": round(len(wins)/len(r_trades), 4) if r_trades else 0.0,
    "gross_realized_R": round(sum(r_trades), 2),
    "avg_R_per_trade": round(sum(r_trades)/len(r_trades), 4) if r_trades else 0.0
}])
write_csv("begonya_missing_fields.csv", [{"field": "broker_statement", "status": "MISSING"}, {"field": "initial_risk_1R_for_dollar_only", "status": "MISSING"}, {"field": "entry_exit_timestamps", "status": "PARTIAL_OR_MISSING"}])

print(f"Parsed {len(entries)} journal headers.")
print(f"Cohort counts: {dict(counts)}")
print(f"Recalculated R-labeled: n={len(r_trades)}, W={len(wins)}, L={len(losses)}, BE={len(bes)}, sum={sum(r_trades):+.2f}R")
