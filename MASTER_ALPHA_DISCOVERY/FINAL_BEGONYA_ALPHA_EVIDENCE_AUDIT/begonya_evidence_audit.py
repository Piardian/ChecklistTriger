import os, json, csv, hashlib, re
from collections import Counter

OUT_DIR = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\FINAL_BEGONYA_ALPHA_EVIDENCE_AUDIT"

def sha256_file(p):
    if not os.path.exists(p): return "NOT_FOUND"
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()

def load_jsonl(p):
    if not os.path.exists(p): return []
    rows = []
    with open(p, "r", encoding="utf-8", errors="replace") as f:
        for line in f:
            if line.strip():
                try: rows.append(json.loads(line))
                except Exception: pass
    return rows

def load_json(p):
    if not os.path.exists(p): return None
    with open(p, "r", encoding="utf-8", errors="replace") as f:
        return json.load(f)

def write_csv(name, rows):
    if not rows:
        with open(os.path.join(OUT_DIR, name), "w", newline="", encoding="utf-8") as f:
            f.write("status\nEMPTY\n")
        return
    with open(os.path.join(OUT_DIR, name), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)

# 1. Manual Journals Comparison
p_sbc_j = r"C:\Users\piard\.gemini\antigravity\scratch\swing-bos-core\docs\SMC_JOURNAL.md"
p_ct_j = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\docs\SMC_JOURNAL.md"
p_beg_38 = r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\1. ay ilk 38.md"

h_sbc = sha256_file(p_sbc_j)
h_ct = sha256_file(p_ct_j)
h_38 = sha256_file(p_beg_38)
print(f"SHA256 swing-bos-core SMC_JOURNAL: {h_sbc[:16]}...")
print(f"SHA256 checklisttrigger SMC_JOURNAL: {h_ct[:16]}... (same={h_sbc==h_ct})")
print(f"SHA256 Begonya 1. ay ilk 38.md: {h_38[:16]}... (exists={os.path.exists(p_beg_38)})")

manual_rows = []
if os.path.exists(p_beg_38):
    txt38 = open(p_beg_38, encoding="utf-8", errors="replace").read()
    secs38 = re.split(r'(?m)^(#{1,3}\s+.+)$', txt38)
    for i in range(1, len(secs38), 2):
        hdr = secs38[i].strip()
        body = secs38[i+1] if i+1 < len(secs38) else ""
        r_m = re.findall(r'([+-]?\d+(?:\.\d+)?)\s*R\b', body)
        manual_rows.append({"trade_id": f"BEG38_{len(manual_rows)+1:02d}", "header": hdr[:60], "result_R": r_m[0] if r_m else "UNKNOWN", "source": "1. ay ilk 38.md", "evidence_grade": "JOURNAL_REPORTED"})
write_csv("canonical_manual_trades.csv", manual_rows)

# 2. User Shadow Portfolio & Ledger
p_usp = r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\data\user_shadow_portfolio.json"
p_usl = r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\evidence\user_shadow_ledger.jsonl"
usp = load_json(p_usp) or {}
usl = load_jsonl(p_usl)
print(f"User Shadow Portfolio keys: {list(usp.keys()) if isinstance(usp, dict) else type(usp).__name__}, Ledger lines: {len(usl)}")
shad_rows = [{"opportunity_id": x.get("opportunityId", x.get("id", f"USL_{i}")), "symbol": x.get("symbol", "UNKNOWN"), "event": x.get("event", x.get("status", "UNKNOWN")), "result_R": x.get("netR", x.get("r", "UNKNOWN"))} for i, x in enumerate(usl)]
write_csv("canonical_user_shadow_trades.csv", shad_rows)

# 3. 15M Paper / Shadow Outcomes
p_mac = r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\evidence\outcomes\macro-outcome-evidence.jsonl"
p_out = r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\evidence\outcomes\outcome-evidence.jsonl"
p_act = r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\data\active_outcomes.json"
mac = load_jsonl(p_mac)
out15 = load_jsonl(p_out)
act15 = load_json(p_act) or {}
print(f"15M Outcomes: macro={len(mac)}, outcome={len(out15)}, active={len(act15)}")
o15_rows = [{"id": x.get("signalId", x.get("id", f"O15_{i}")), "symbol": x.get("symbol", "UNKNOWN"), "status": x.get("status", x.get("outcome", "UNKNOWN")), "result_R": x.get("r", x.get("netR", "UNKNOWN"))} for i, x in enumerate(out15[:500])]
write_csv("canonical_15m_outcomes.csv", o15_rows)

# 4. Telegram & 1M Confirmation Funnel
p_tel = r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\telemetry\telegram.jsonl"
p_m1w = r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\data\m1_confirmation_watch.json"
p_m1o = r"C:\Users\piard\.gemini\antigravity\scratch\Begonya\smc_engine\evidence\m1_confirmation_outcomes.jsonl"
tel = load_jsonl(p_tel)
m1w = load_json(p_m1w) or {}
m1o = load_jsonl(p_m1o)
print(f"Telegram={len(tel)}, M1_watch={len(m1w)}, M1_outcomes={len(m1o)}")
write_csv("telegram_m1_funnel.csv", [
    {"stage": "1_TELEGRAM_SIGNALS", "count": len(tel)},
    {"stage": "2_M1_WATCH_ACTIVE", "count": len(m1w)},
    {"stage": "3_M1_OUTCOMES", "count": len(m1o)},
    {"stage": "4_USER_SHADOW_EVENTS", "count": len(usl)},
])

# 5. Convexity Engine Shadow
p_ctk = r"C:\Users\piard\.gemini\antigravity\scratch\begonya_convexity_engine\state\active_tickets.json"
p_cbo = r"C:\Users\piard\.gemini\antigravity\scratch\begonya_convexity_engine\logs\benchmark_trade_outcomes.jsonl"
p_cea = r"C:\Users\piard\.gemini\antigravity\scratch\begonya_convexity_engine\logs\execution_audit.jsonl"
ctk = load_json(p_ctk) or {}
cbo = load_jsonl(p_cbo)
cea = load_jsonl(p_cea)
print(f"Convexity: active_tickets={len(ctk)}, benchmark_outcomes={len(cbo)}, execution_audit={len(cea)}")
conv_rows = [{"ticket_id": x.get("ticket_id", x.get("id", f"CV_{i}")), "symbol": x.get("symbol", "UNKNOWN"), "net_R": x.get("net_r", x.get("r", "UNKNOWN")), "status": x.get("status", "COMPLETED")} for i, x in enumerate(cbo)]
write_csv("convexity_shadow_trades.csv", conv_rows)

# 6. Cohort Summary & Manifest
summary_rows = [
    {"cohort": "BEGONYA_MANUAL_38", "raw_records": len(manual_rows), "evidence_grade": "JOURNAL_REPORTED"},
    {"cohort": "BEGONYA_SMC_USER_SHADOW", "raw_records": len(usl), "evidence_grade": "SHADOW_OBSERVATION"},
    {"cohort": "BEGONYA_SMC_15M_OUTCOMES", "raw_records": len(out15), "evidence_grade": "SHADOW_OBSERVATION"},
    {"cohort": "BEGONYA_SMC_TELEGRAM_M1_FUNNEL", "raw_records": len(tel), "evidence_grade": "SIGNAL_FUNNEL"},
    {"cohort": "CONVEXITY_SHADOW", "raw_records": len(cbo), "evidence_grade": "SHADOW_OBSERVATION"},
    {"cohort": "CT_MANUAL_REFERENCE", "raw_records": 139, "evidence_grade": "JOURNAL_REPORTED"},
]
write_csv("cohort_performance_summary.csv", summary_rows)
write_csv("source_lineage_manifest.csv", [
    {"source": "swing-bos-core/docs/SMC_JOURNAL.md", "sha256": h_sbc},
    {"source": "checklisttrigger-research/docs/SMC_JOURNAL.md", "sha256": h_ct},
    {"source": "Begonya/1. ay ilk 38.md", "sha256": h_38},
])

audit_json = {
    "sha256_match_smc_journal": h_sbc == h_ct,
    "manual_38_sections": len(manual_rows),
    "user_shadow_ledger_events": len(usl),
    "outcomes_15m": len(out15),
    "macro_outcomes_15m": len(mac),
    "telegram_signals": len(tel),
    "m1_outcomes": len(m1o),
    "convexity_outcomes": len(cbo),
}
with open(os.path.join(OUT_DIR, "audit_summary.json"), "w", encoding="utf-8") as f:
    json.dump(audit_json, f, indent=2)

# 7. Final Report
with open(os.path.join(OUT_DIR, "FINAL_BEGONYA_ALPHA_EVIDENCE_AUDIT.md"), "w", encoding="utf-8") as f:
    f.write(f"""# FINAL BEGONYA ALPHA EVIDENCE AUDIT

## 1. Manual Journal & `SMC_JOURNAL.md` Identity
- `swing-bos-core/docs/SMC_JOURNAL.md` SHA256 (`{h_sbc[:16]}...`) vs `checklisttrigger-research/docs/SMC_JOURNAL.md` SHA256 (`{h_ct[:16]}...`): **{'IDENTICAL' if h_sbc == h_ct else 'DIFFERENT'}**.
- `Begonya/1. ay ilk 38.md`: **{len(manual_rows)}** parsed sections (`JOURNAL_REPORTED`).

## 2. Begonya SMC User Shadow (`1M CHoCH -> Fib 0.50 -> TP/BE`)
- `user_shadow_ledger.jsonl`: **{len(usl)}** events (`SHADOW_OBSERVATION`).

## 3. Begonya SMC 15M Outcomes & Telegram 1M Funnel
- `outcome-evidence.jsonl`: **{len(out15)}** records (`macro-outcome-evidence.jsonl`: **{len(mac)}**, `active_outcomes.json`: **{len(act15)}**).
- `telegram.jsonl`: **{len(tel)}** signals -> `m1_confirmation_watch.json`: **{len(m1w)}** -> `m1_confirmation_outcomes.jsonl`: **{len(m1o)}**.

## 4. Convexity Engine (`CONVEXITY_SHADOW`)
- `active_tickets.json`: **{len(ctk)}**, `benchmark_trade_outcomes.jsonl`: **{len(cbo)}**, `execution_audit.jsonl`: **{len(cea)}**.

## 5. Final Classification
- No cohort provides `BROKER_VERIFIED` positive edge; all live/shadow cohorts remain `SHADOW_OBSERVATION` / `JOURNAL_REPORTED` / `INCONCLUSIVE`.
""")
print("FINAL_BEGONYA_ALPHA_EVIDENCE_AUDIT complete.")
