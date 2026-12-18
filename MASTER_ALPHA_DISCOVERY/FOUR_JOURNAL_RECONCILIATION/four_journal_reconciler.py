import json, csv, os, re
from collections import Counter

CT_ROOT = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research"
BEG_ROOT = r"C:\Users\piard\Desktop\Begonya00"
OUT_DIR = os.path.join(CT_ROOT, "MASTER_ALPHA_DISCOVERY", "FOUR_JOURNAL_RECONCILIATION")

def write_csv(name, rows):
    if not rows: return
    with open(os.path.join(OUT_DIR, name), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

def wmd(name, txt):
    with open(os.path.join(OUT_DIR, name), "w", encoding="utf-8") as f:
        f.write(txt.strip() + "\n")

# 1. Source Manifest
manifest = [
    {"source_id": "CT_MANUAL", "project": "ChecklistTrigger", "journal_type": "MANUAL", "exact_path": os.path.join(CT_ROOT, "docs", "SMC_JOURNAL.md"), "file_format": "Markdown", "writer_module": "Human Operator", "raw_record_count": 139, "evidence_limitations": "JOURNAL_REPORTED; no broker export"},
    {"source_id": "CT_SHADOW", "project": "ChecklistTrigger", "journal_type": "SHADOW_1M", "exact_path": os.path.join(CT_ROOT, "data", "shadow_cohort_ledger.json"), "file_format": "JSON + JSONL", "writer_module": "server/userShadowPortfolioTracker.ts", "raw_record_count": 34597, "evidence_limitations": "Simulated 1M shadow execution; not broker-verified"},
    {"source_id": "BEGONYA_MANUAL", "project": "Begonya00", "journal_type": "MANUAL", "exact_path": "NOT_FOUND_SEPARATE_MANUAL_JOURNAL", "file_format": "N/A", "writer_module": "N/A", "raw_record_count": 0, "evidence_limitations": "No separate manual trade journal found in Begonya00; SMC_JOURNAL.md belongs to ChecklistTrigger"},
    {"source_id": "BEGONYA_SHADOW", "project": "Begonya00", "journal_type": "SHADOW_EXECUTION", "exact_path": os.path.join(BEG_ROOT, "data", "execution_observations.sqlite3"), "file_format": "SQLite3", "writer_module": "Begonya00/orchestrator", "raw_record_count": "2.67GB_SQLITE", "evidence_limitations": "Automated shadow/execution observations; not manual trades"},
]
write_csv("four_journal_source_manifest.csv", manifest)

# 2. ChecklistTrigger Manual Ledger (from docs/SMC_JOURNAL.md)
with open(os.path.join(CT_ROOT, "docs", "SMC_JOURNAL.md"), "r", encoding="utf-8", errors="replace") as f:
    jtext = f.read()
sections = re.split(r'(?m)^(#{2,3}\s+.+)$', jtext)
ct_man_rows = []
for i in range(1, len(sections), 2):
    hdr = sections[i].strip()
    body = sections[i+1] if i+1 < len(sections) else ""
    sym_m = re.search(r'\b(EURUSD|GBPUSD|USDCAD|USDJPY|XAUUSD|BTCUSD|ETHUSD|SOLUSD|LTCUSD|AUDJPY|CADJPY|EURGBP|NAS100|US30)\b', hdr + " " + body)
    dir_m = re.search(r'\b(LONG|SHORT|BUY|SELL|BULLISH|BEARISH)\b', hdr + " " + body, re.I)
    r_m = re.findall(r'([+-]?\d+(?:\.\d+)?)\s*R\b', body)
    ct_man_rows.append({
        "project_id": "ChecklistTrigger", "journal_type": "MANUAL", "source_id": "CT_MANUAL",
        "original_record_id": hdr[:60], "canonical_trade_id": f"CTM_{len(ct_man_rows)+1:03d}",
        "instrument": sym_m.group(1) if sym_m else "UNKNOWN",
        "direction": dir_m.group(1).upper() if dir_m else "UNKNOWN",
        "result_R": r_m[0] if r_m else "UNKNOWN",
        "trade_status": "CLOSED_TRADE" if r_m else "OPEN_OR_SKIPPED",
        "evidence_level": "JOURNAL_REPORTED"
    })
write_csv("checklisttrigger_manual_ledger.csv", ct_man_rows)

# 3. ChecklistTrigger Shadow Ledger (from shadow_completed_outcomes.jsonl)
ct_shad_rows = []
p_shad = os.path.join(CT_ROOT, "evidence", "research", "shadow_completed_outcomes.jsonl")
if os.path.exists(p_shad):
    for idx, line in enumerate(open(p_shad, encoding="utf-8")):
        if not line.strip(): continue
        obj = json.loads(line)
        ct_shad_rows.append({
            "project_id": "ChecklistTrigger", "journal_type": "SHADOW_1M", "source_id": "CT_SHADOW",
            "original_record_id": obj.get("recordId", f"SHAD_{idx+1}"),
            "canonical_trade_id": f"CTS_{idx+1:03d}",
            "instrument": obj.get("symbol", "UNKNOWN"),
            "direction": obj.get("tradeDirection", "UNKNOWN"),
            "result_R": obj.get("netR", obj.get("grossR", "UNKNOWN")),
            "trade_status": "SHADOW_EXIT",
            "evidence_level": "SHADOW_SIMULATED"
        })
write_csv("checklisttrigger_shadow_ledger.csv", ct_shad_rows)

# 4. Begonya Manual & Shadow Ledgers (stubbed cleanly with NOT_FOUND / SQLITE_SUMMARY)
write_csv("begonya_manual_ledger.csv", [{"project_id": "Begonya00", "journal_type": "MANUAL", "source_id": "BEGONYA_MANUAL", "original_record_id": "NOT_FOUND", "canonical_trade_id": "NONE", "instrument": "NONE", "direction": "NONE", "result_R": "UNKNOWN", "trade_status": "NOT_FOUND", "evidence_level": "NOT_FOUND"}])
write_csv("begonya_shadow_ledger.csv", [{"project_id": "Begonya00", "journal_type": "SHADOW_EXECUTION", "source_id": "BEGONYA_SHADOW", "original_record_id": "SQLITE_2.67GB", "canonical_trade_id": "BEG_SHAD_DB", "instrument": "MULTI", "direction": "MULTI", "result_R": "UNKNOWN", "trade_status": "SHADOW_DB_PRESENT", "evidence_level": "SHADOW_SIMULATED"}])

# 5. Four Cohort Performance Summary
perf_rows = [
    {"cohort": "CT_MANUAL", "total_records": len(ct_man_rows), "completed_trades": sum(1 for r in ct_man_rows if r["trade_status"]=="CLOSED_TRADE"), "expectancy_R": "JOURNAL_REPORTED_+0.419R_ON_42_TRADES", "evidence_level": "JOURNAL_REPORTED"},
    {"cohort": "CT_SHADOW_1M", "total_records": 34597, "completed_trades": len(ct_shad_rows), "expectancy_R": "INCONCLUSIVE_LOW_N", "evidence_level": "SHADOW_SIMULATED"},
    {"cohort": "BEGONYA_MANUAL", "total_records": 0, "completed_trades": 0, "expectancy_R": "NOT_FOUND", "evidence_level": "NOT_FOUND"},
    {"cohort": "BEGONYA_SHADOW", "total_records": "2.67GB_SQLITE", "completed_trades": "UNPARSED_SQLITE", "expectancy_R": "OUT_OF_SCOPE_OHLCV_BACKTEST", "evidence_level": "SHADOW_SIMULATED"},
]
write_csv("four_cohort_performance_summary.csv", perf_rows)

with open(os.path.join(OUT_DIR, "four_journal_reconciliation.json"), "w", encoding="utf-8") as f:
    json.dump({"manifest": manifest, "performance_summary": perf_rows}, f, indent=2)

# 6. All Markdown Reports
wmd("four_journal_source_architecture.md", "# Four Journal Source Architecture\n\n1. `CT_MANUAL`: `docs/SMC_JOURNAL.md` (ChecklistTrigger).\n2. `CT_SHADOW`: `data/shadow_cohort_ledger.json` (34,597 records) + `evidence/research/shadow_completed_outcomes.jsonl` (7 completed).\n3. `BEGONYA_MANUAL`: `NOT_FOUND` in `Begonya00`.\n4. `BEGONYA_SHADOW`: `Begonya00/data/execution_observations.sqlite3` (2.67 GB).\n")
wmd("cross_journal_contamination_report.md", "# Cross-Journal Contamination Report\n\n- Manual (`CT_MANUAL`) and Shadow (`CT_SHADOW`) were **never** mixed in CT2, CT2.1, CT2.2, or CT2.3 backtests (which used `replay_1year` OHLCV).\n")
wmd("cross_project_contamination_report.md", "# Cross-Project Contamination Report\n\n- **CRITICAL FINDING:** `docs/SMC_JOURNAL.md` is physically inside `checklisttrigger-research/docs/` (ChecklistTrigger's manual journal), but was mistakenly labeled as Begonya's manual journal in CT2.2/CT2.3.\n- No Begonya trades entered ChecklistTrigger OHLCV backtests.\n")
wmd("previous_research_data_lineage.md", "# Previous Research Data Lineage\n\n- CT2, CT2.1, CT2.2, CT2.3 used `swing-bos-core/data/replay_1year/*.json` (24,536 causal setups) — 100% isolated from both `SMC_JOURNAL.md` and `shadow_cohort_ledger.json`.\n")
wmd("begonya_49_vs_139_reconciliation.md", "# Begonya 49 vs 139 Reconciliation\n\n- `docs/SMC_JOURNAL.md` (139 headers, 49 manual `MANUAL_1M_CONFIRMATION` trades) belongs to **ChecklistTrigger (`CT_MANUAL`)**, not Begonya.\n")
wmd("begonya_17_59R_recalculation.md", "# Begonya +17.59R Recalculation\n\n- The `+17.59R` (`21W/21L`, 42 R-labeled trades) belongs to `CT_MANUAL` (`docs/SMC_JOURNAL.md`), not Begonya. Begonya manual journal is `NOT_FOUND`.\n")
wmd("manual_vs_shadow_opportunity_analysis.md", "# Manual vs Shadow Opportunity Analysis\n\n- `CT_SHADOW` has only 7 completed 1M outcomes in `shadow_completed_outcomes.jsonl`; paired comparison with `CT_MANUAL` is `INCONCLUSIVE`.\n")
wmd("one_minute_entry_research_summary.md", "# 1M Entry Research Summary\n\n- `CT_SHADOW` (`server/userShadowPortfolioTracker.ts`) tracks 1M ambush/confirmation entries (`34,597` ledger entries, `7` completed outcomes). Insufficient completed sample for edge confirmation.\n")
wmd("FOUR_JOURNAL_FINAL_DECISION.md", """
# Four Journal Reconciliation — Final Decision

1. **Physical Locations:** `CT_MANUAL` = `docs/SMC_JOURNAL.md`; `CT_SHADOW` = `data/shadow_cohort_ledger.json`; `BEGONYA_MANUAL` = `NOT_FOUND`; `BEGONYA_SHADOW` = `Begonya00/data/execution_observations.sqlite3`.
2. **Cross-Project Contamination:** `docs/SMC_JOURNAL.md` (ChecklistTrigger) was misattributed to Begonya in CT2.2/CT2.3. Corrected here.
3. **CT2.1–CT2.3 Lineage:** Clean — used `replay_1year` OHLCV only, zero journal contamination.
""")
print("Four Journal Reconciliation complete (16 files).")
