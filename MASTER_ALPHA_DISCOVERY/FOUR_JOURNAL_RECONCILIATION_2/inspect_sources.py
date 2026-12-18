import json, sqlite3, os
from collections import Counter

p_shad = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\data\shadow_cohort_ledger.json"
d = json.load(open(p_shad, encoding="utf-8"))
print("CT shadow_cohort_ledger.json len:", len(d))
if d:
    print("  keys:", list(d[0].keys()))
    print("  status counts:", dict(Counter(x.get("status") for x in d)))
    print("  cohort counts:", dict(Counter(x.get("cohort") for x in d)))
    print("  unique recordIds:", len(set(x.get("recordId") or x.get("id") or i for i, x in enumerate(d))))

db_path = r"C:\Users\piard\Desktop\Begonya00\data\execution_observations.sqlite3"
conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
cur = conn.cursor()
tables = cur.execute("SELECT name, type FROM sqlite_master WHERE type IN ('table','view')").fetchall()
print("Begonya SQLite tables:", tables)
for t, _ in tables:
    cnt = cur.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    cols = [c[1] for c in cur.execute(f'PRAGMA table_info("{t}")').fetchall()]
    print(f"  Table {t}: rows={cnt}, cols={cols}")
conn.close()
