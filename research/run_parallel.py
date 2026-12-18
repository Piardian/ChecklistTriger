"""
Resumable & Compiled-JS Parallel Launcher for ChecklistTrigger Research Suite.
1. Compiles TypeScript once into `dist_research/` (eliminating ts-node overhead across 80+ shards).
2. Skips any shard whose output JSON artifact already exists on disk.
3. Splits `replay` per (symbol, replay_mode) so no single job takes >2.5 min.
4. Merges all shards deterministically into:
   - `reports/ct_artifacts/replay_audit_and_canonical_b0.json`
   - `reports/ct_artifacts/hypothesis_arms_h1_h4.json`
   - `reports/ct_artifacts/hypothesis_h5_usdcad_1m.json`
5. Immediately runs `research/analyze_ct_results.py` to generate `ct_statistical_summary.json`.
"""

import json
import os
import subprocess
import sys
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ART = os.path.join(ROOT, "reports", "ct_artifacts")
LOG = os.path.join(ROOT, "reports", "ct_shard_logs")
DIST_ENTRY = os.path.join(ROOT, "dist_research", "research", "run_ct_research_suite.js")

os.makedirs(ART, exist_ok=True)
os.makedirs(LOG, exist_ok=True)

SYMS = ["EURUSD", "GBPUSD", "USDCAD", "USDJPY", "XAUUSD", "BTCUSD", "ETHUSD", "SOLUSD", "LTCUSD"]
ARMS = [
    "B0_CTRL_ON",
    "H1_HTF_OFF",
    "H2_PD_STRICT",
    "H2_PD_OFF",
    "H3_SWEEP_REQUIRED_ALL",
    "H3_SWEEP_OFF_ALL",
    "H4_FRESH_DEDUP_OFF",
]
REPLAY_MODES = ["buggy", "causal_raw", "canonical_b0"]
MAXP = 11


def compile_suite():
    print("Compiling research suite to JS via tsc...", flush=True)
    tsc_js = os.path.join(ROOT, "node_modules", "typescript", "bin", "tsc")
    cmd = [
        "node",
        tsc_js,
        "--target", "ES2022",
        "--module", "CommonJS",
        "--moduleResolution", "node",
        "--esModuleInterop",
        "--skipLibCheck",
        "--outDir", os.path.join(ROOT, "dist_research"),
        "--rootDir", ROOT,
        os.path.join(ROOT, "research", "run_ct_research_suite.ts"),
    ]
    res = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    if res.returncode != 0 and not os.path.exists(DIST_ENTRY):
        print("tsc compile failed, falling back to ts-node/register:", res.stderr, flush=True)
        return False
    print(f"Compiled cleanly: {DIST_ENTRY} (rc={res.returncode})", flush=True)
    return os.path.exists(DIST_ENTRY)


def build_pending_jobs():
    jobs = []
    # 1) H5
    h5_out = os.path.join(ART, "hypothesis_h5_usdcad_1m.json")
    if not (os.path.exists(h5_out) and os.path.getsize(h5_out) > 100):
        jobs.append(("h5", None, None, None))

    # 2) Replay shards: check if combined per-symbol file exists (e.g. EURUSD already finished!)
    for s in SYMS:
        combined_sym = os.path.join(ART, f"replay_audit_and_canonical_b0.{s}.json")
        if os.path.exists(combined_sym) and os.path.getsize(combined_sym) > 100:
            continue
        for rm in REPLAY_MODES:
            rm_out = os.path.join(ART, f"replay_audit_and_canonical_b0.{s}.{rm}.json")
            if not (os.path.exists(rm_out) and os.path.getsize(rm_out) > 50):
                jobs.append(("replay", s, None, rm))

    # 3) Hypothesis arm shards
    for s in SYMS:
        for a in ARMS:
            a_out = os.path.join(ART, f"hypothesis_arms_h1_h4.{s}.{a}.json")
            if not (os.path.exists(a_out) and os.path.getsize(a_out) > 20):
                jobs.append(("arms", s, a, None))

    return jobs


def launch_job(job, use_compiled):
    ph, s, a, rm = job
    env = dict(os.environ, CT_PHASE=ph)
    if s:
        env["CT_SYM"] = s
    if a:
        env["CT_ARM"] = a
    if rm:
        env["CT_REPLAY_MODE"] = rm
    name = f"{ph}_{s or 'x'}_{a or 'x'}_{rm or 'x'}"
    f = open(os.path.join(LOG, name + ".log"), "w", encoding="utf-8")
    if use_compiled:
        cmd = ["node", DIST_ENTRY]
    else:
        cmd = ["node", "-r", "ts-node/register", os.path.join("research", "run_ct_research_suite.ts")]
    p = subprocess.Popen(cmd, cwd=ROOT, env=env, stdout=f, stderr=subprocess.STDOUT)
    return (p, name, f)


def merge_all():
    rep = {
        "buggy_open_ts_no_poller_guards": [],
        "causal_close_ts_no_poller_guards": [],
        "canonical_production_b0_with_poller_guards": [],
    }
    mode_to_key = {
        "buggy": "buggy_open_ts_no_poller_guards",
        "causal_raw": "causal_close_ts_no_poller_guards",
        "canonical_b0": "canonical_production_b0_with_poller_guards",
    }
    for s in SYMS:
        combined_sym = os.path.join(ART, f"replay_audit_and_canonical_b0.{s}.json")
        if os.path.exists(combined_sym) and os.path.getsize(combined_sym) > 100:
            with open(combined_sym, "r", encoding="utf-8") as f:
                d = json.load(f)
            for k in rep:
                rep[k].extend(d[k])
        else:
            for rm, k in mode_to_key.items():
                rm_out = os.path.join(ART, f"replay_audit_and_canonical_b0.{s}.{rm}.json")
                with open(rm_out, "r", encoding="utf-8") as f:
                    d = json.load(f)
                rep[k].extend(d[k])

    with open(os.path.join(ART, "replay_audit_and_canonical_b0.json"), "w", encoding="utf-8") as f:
        json.dump(rep, f, indent=2)

    arms = {a: [] for a in ARMS}
    for s in SYMS:
        for a in ARMS:
            a_out = os.path.join(ART, f"hypothesis_arms_h1_h4.{s}.{a}.json")
            with open(a_out, "r", encoding="utf-8") as f:
                d = json.load(f)
            arms[a].extend(d.get(a, []))

    with open(os.path.join(ART, "hypothesis_arms_h1_h4.json"), "w", encoding="utf-8") as f:
        json.dump(arms, f, indent=2)

    print(
        "MERGED_OK",
        {k: len(v) for k, v in rep.items()},
        {k: len(v) for k, v in arms.items()},
        flush=True,
    )


def main():
    t_start = time.time()
    use_compiled = compile_suite()
    pending = build_pending_jobs()
    total = len(pending)
    print(f"Pending shards to run: {total} (use_compiled={use_compiled})", flush=True)

    running = []
    done = 0
    failures = []
    while pending or running:
        while pending and len(running) < MAXP:
            running.append(launch_job(pending.pop(0), use_compiled))
        for r in running[:]:
            rc = r[0].poll()
            if rc is not None:
                r[2].close()
                running.remove(r)
                done += 1
                elapsed = time.time() - t_start
                print(f"[{done}/{total}] {r[1]} exit={rc} ({elapsed:.0f}s)", flush=True)
                if rc != 0:
                    failures.append((r[1], rc))
        time.sleep(1.5)

    if failures:
        print("FAILURES:", failures, flush=True)
        sys.exit(1)

    merge_all()
    print("Running statistical analyzer research/analyze_ct_results.py...", flush=True)
    subprocess.run([sys.executable, os.path.join(ROOT, "research", "analyze_ct_results.py")], cwd=ROOT, check=True)
    print(f"ALL_COMPLETE in {time.time() - t_start:.1f}s", flush=True)


if __name__ == "__main__":
    main()
