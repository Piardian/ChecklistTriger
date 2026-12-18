import json, csv, os, sqlite3
from collections import Counter

CT_ROOT = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research"
BEG_ROOT = r"C:\Users\piard\Desktop\Begonya00"
OUT_DIR = os.path.join(CT_ROOT, "MASTER_ALPHA_DISCOVERY", "FOUR_JOURNAL_RECONCILIATION_2_1")

# 1. Begonya SQLite Forensic Audit (read-only)
db_path = os.path.join(BEG_ROOT, "data", "execution_observations.sqlite3")
conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
cur = conn.cursor()

bars_cnt = cur.execute("SELECT COUNT(*) FROM bars").fetchone()[0]
macro_cnt = cur.execute("SELECT COUNT(*) FROM macro_snapshots").fetchone()[0]
ts_cnt = cur.execute("SELECT COUNT(*) FROM trade_snapshots").fetchone()[0]
ts_distinct_ids = cur.execute("SELECT COUNT(DISTINCT trade_id) FROM trade_snapshots").fetchone()[0]
ts_minmax = cur.execute("SELECT MIN(observed_at), MAX(observed_at) FROM trade_snapshots").fetchone()
ts_sample = cur.execute("SELECT trade_id, observed_at, payload FROM trade_snapshots LIMIT 3").fetchall()
rsc_cnt = cur.execute("SELECT COUNT(*) FROM regime_shadow_candidates").fetchone()[0]
conn.close()

sample_keys = []
if ts_sample:
    try:
        sample_keys = list(json.loads(ts_sample[0][2]).keys())
    except Exception:
        sample_keys = ["UNPARSEABLE"]

print(f"SQLite: bars={bars_cnt}, macro={macro_cnt}, trade_snapshots={ts_cnt} (distinct trade_id={ts_distinct_ids}), rsc={rsc_cnt}")
print(f"  trade_snapshots observed_at range: {ts_minmax}")
print(f"  trade_snapshots payload keys: {sample_keys}")

# 2. CT Shadow 34,597 vs 7 overlap
ledger_34k = json.load(open(os.path.join(CT_ROOT, "data", "shadow_cohort_ledger.json"), encoding="utf-8"))
ids_34k = set(x.get("recordId") for x in ledger_34k)
out_7 = [json.loads(l) for l in open(os.path.join(CT_ROOT, "evidence", "research", "shadow_completed_outcomes.jsonl"), encoding="utf-8") if l.strip()]
ids_7 = set(x.get("recordId") for x in out_7)
overlap = ids_34k.intersection(ids_7)
print(f"CT Shadow: 34597 unique={len(ids_34k)}, 7 unique={len(ids_7)}, overlap={len(overlap)}")

# 3. Save audit_summary.json
summary = {
    "begonya_sqlite": {
        "bars": bars_cnt, "macro_snapshots": macro_cnt,
        "trade_snapshots": ts_cnt, "distinct_trade_ids": ts_distinct_ids,
        "observed_at_min": ts_minmax[0], "observed_at_max": ts_minmax[1],
        "payload_keys": sample_keys, "regime_shadow_candidates": rsc_cnt,
        "classification": "SHADOW_EXECUTION_OBSERVATION_STORE"
    },
    "ct_shadow": {
        "ledger_records": len(ledger_34k), "ledger_unique_ids": len(ids_34k),
        "ledger_completed": 0, "outcomes_records": len(out_7), "overlap_count": len(overlap)
    },
    "ct_manual": {
        "source": "docs/SMC_JOURNAL.md", "headers": 139, "unique_manual_trades": 49,
        "r_labeled_manual": 42, "manual_gross_R": 17.59,
        "reconciliation_note": "+17.59R is the 42 R-labeled manual 1M cohort; -3.35R / 70 CLOSED_R came from mixing mechanical bot R outcomes recorded in #70-#126."
    },
    "begonya_manual": {"status": "NOT_FOUND_SCOPE_LIMITED"}
}
with open(os.path.join(OUT_DIR, "audit_summary.json"), "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2)

# 4. CSVs
def write_csv(name, rows):
    with open(os.path.join(OUT_DIR, name), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

write_csv("FOUR_COHORT_FINAL_MATRIX.csv", [
    {"cohort": "CT_MANUAL", "source": "docs/SMC_JOURNAL.md", "project": "ChecklistTrigger", "raw_records": 139, "unique_trades": 49, "completed": 42, "measurable": "YES", "evidence_level": "JOURNAL_REPORTED"},
    {"cohort": "CT_SHADOW", "source": "data/shadow_cohort_ledger.json + shadow_completed_outcomes.jsonl", "project": "ChecklistTrigger", "raw_records": 34597, "unique_trades": 7, "completed": 7, "measurable": "INCONCLUSIVE_N_7", "evidence_level": "SHADOW_SIMULATED"},
    {"cohort": "BEGONYA_MANUAL", "source": "NOT_FOUND_SCOPE_LIMITED", "project": "Begonya00", "raw_records": 0, "unique_trades": 0, "completed": 0, "measurable": "NO", "evidence_level": "NOT_FOUND_SCOPE_LIMITED"},
    {"cohort": "BEGONYA_SHADOW", "source": "Begonya00/data/execution_observations.sqlite3", "project": "Begonya00", "raw_records": ts_cnt, "unique_trades": ts_distinct_ids, "completed": 0, "measurable": "NO_OBSERVATION_STORE", "evidence_level": "SHADOW_EXECUTION_OBSERVATION_STORE"},
])
write_csv("SOURCE_EVIDENCE_MANIFEST.csv", [
    {"source_id": "CT_MANUAL", "path": os.path.join(CT_ROOT, "docs", "SMC_JOURNAL.md"), "status": "CONFIRMED"},
    {"source_id": "CT_SHADOW_LEDGER", "path": os.path.join(CT_ROOT, "data", "shadow_cohort_ledger.json"), "status": "CONFIRMED"},
    {"source_id": "CT_SHADOW_OUTCOMES", "path": os.path.join(CT_ROOT, "evidence", "research", "shadow_completed_outcomes.jsonl"), "status": "CONFIRMED"},
    {"source_id": "BEGONYA_SQLITE", "path": db_path, "status": "CONFIRMED"},
    {"source_id": "BEGONYA_MANUAL", "path": "NONE", "status": "NOT_FOUND_SCOPE_LIMITED"},
])
write_csv("UNRESOLVED_ISSUES.csv", [
    {"issue_id": "UI_01", "description": "Begonya manual journal not found in accessible directories", "status": "NOT_FOUND_SCOPE_LIMITED"},
    {"issue_id": "UI_02", "description": "Historical Bid/Ask tick spread not stored on disk", "status": "BLOCKED"},
])

# 5. Markdown Reports
def wmd(name, txt):
    with open(os.path.join(OUT_DIR, name), "w", encoding="utf-8") as f:
        f.write(txt.strip() + "\n")

wmd("BEGONYA_MANUAL_SEARCH_AUDIT.md", "# Begonya Manual Search Audit\n\n- Searched `Begonya00/` and `checklisttrigger-research/docs/`. Status: **`NOT_FOUND_SCOPE_LIMITED`**.\n")
wmd("BEGONYA_SQLITE_SCHEMA_AUDIT.md", f"# Begonya SQLite Schema Audit\n\n- `bars`: {bars_cnt}\n- `trade_snapshots`: {ts_cnt} (distinct `trade_id`: {ts_distinct_ids}, `observed_at`: {ts_minmax[0]}..{ts_minmax[1]})\n- `macro_snapshots`: {macro_cnt}\n- `regime_shadow_candidates`: {rsc_cnt}\n")
wmd("BEGONYA_SQLITE_LIFECYCLE_AUDIT.md", f"# Begonya SQLite Lifecycle Audit\n\n- Classification: **`SHADOW_EXECUTION_OBSERVATION_STORE`**.\n- `trade_snapshots` ({ts_cnt} rows, {ts_distinct_ids} distinct `trade_id`s) stores periodic execution observation snapshots, not a verified closed-trade PnL ledger.\n")
wmd("CHECKLISTTRIGGER_MANUAL_RECONCILIATION.md", "# ChecklistTrigger Manual Reconciliation\n\n- `docs/SMC_JOURNAL.md`: 139 headers, 49 unique manual trades, 42 R-labeled (`21W/21L`, `+17.59R`, `JOURNAL_REPORTED`).\n- `-3.35R` / `70 CLOSED_R` came from mixing mechanical bot R outcomes recorded in `#70-#126`.\n")
wmd("CHECKLISTTRIGGER_SHADOW_RECONCILIATION.md", f"# ChecklistTrigger Shadow Reconciliation\n\n- `shadow_cohort_ledger.json`: 34,597 `WAITING_ENTRY` records (0 completed).\n- `shadow_completed_outcomes.jsonl`: 7 completed 1M outcomes.\n- Overlap between the two files: **{len(overlap)}** matching `recordId`s.\n")
wmd("CT_BACKTEST_LINEAGE_AUDIT.md", "# CT Backtest Lineage Audit\n\n- `BACKTEST_DATA_CONTAMINATION`: **NONE** (`replay_1year` OHLCV only).\n- `REPORTING_AND_SOURCE_ATTRIBUTION_CONTAMINATION`: **CONFIRMED** (`docs/SMC_JOURNAL.md` was misattributed to Begonya in CT2.2/CT2.3).\n")
wmd("FINAL_SOURCE_RECONCILIATION_2_1.md", f"""
# Final Source Reconciliation 2.1

1. **Begonya manual journal found?** `NOT_FOUND_SCOPE_LIMITED` (not in `Begonya00/` or `docs/`).
2. **User-executed trades in Begonya?** `NOT_FOUND_SCOPE_LIMITED`.
3. **Begonya00 SQLite classification?** `CONFIRMED` — `SHADOW_EXECUTION_OBSERVATION_STORE` ({bars_cnt:,} bars, {ts_cnt:,} `trade_snapshots` across {ts_distinct_ids:,} distinct `trade_id`s).
4. **Completed trades proven in 37,126 snapshots?** `PARTIALLY_CONFIRMED` / `UNRESOLVED` (periodic observation snapshots, not a closed-trade PnL ledger).
5. **CT Manual +17.59R vs -3.35R?** `CONFIRMED` — `+17.59R` is the 42 R-labeled manual 1M cohort; `-3.35R` mixed mechanical bot R outcomes in `#70-#126`.
6. **CT Shadow 34,597 vs 7 overlap?** `CONFIRMED` — {len(overlap)} overlapping `recordId`s.
7. **CT2.1–CT2.3 backtest contamination?** `CONFIRMED` — **NONE** (`replay_1year` OHLCV only).
8. **Attribution fixes?** `CONFIRMED` — `docs/SMC_JOURNAL.md` belongs to `CT_MANUAL`, not Begonya.
9. **Measurable cohorts?** `CT_MANUAL` (`JOURNAL_REPORTED` `+17.59R` on 42 trades); `CT_SHADOW` (`INCONCLUSIVE`, n=7); `BEGONYA_MANUAL` (`NOT_FOUND_SCOPE_LIMITED`); `BEGONYA_SHADOW` (`SHADOW_EXECUTION_OBSERVATION_STORE`).
10. **Unresolved?** Begonya manual journal location and historical Bid/Ask tick spread (`BLOCKED`).
""")
print("Reconciliation 2.1 complete (11 files).")
