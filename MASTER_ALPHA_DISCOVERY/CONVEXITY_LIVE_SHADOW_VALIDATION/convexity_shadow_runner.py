import os, json, csv, hashlib, time, urllib.request
from datetime import datetime, timezone

OUT_DIR = r"C:\Users\piard\Documents\antigravity\calm-mendeleev\checklisttrigger-research\MASTER_ALPHA_DISCOVERY\CONVEXITY_LIVE_SHADOW_VALIDATION"
SYMBOLS = ["BTCUSD", "ETHUSD", "EURUSD", "GBPUSD", "LTCUSD", "SOLUSD", "USDCAD", "USDJPY", "XAUUSD"]
CRYPTO_MAP = {"BTCUSD": "BTC-USD", "ETHUSD": "ETH-USD", "LTCUSD": "LTC-USD", "SOLUSD": "SOL-USD"}

def fetch_coinbase_bid_ask(prod):
    url = f"https://api.exchange.coinbase.com/products/{prod}/ticker"
    req = urllib.request.Request(url, headers={"User-Agent": "ConvexityShadow/1.0"})
    with urllib.request.urlopen(req, timeout=8) as resp:
        d = json.loads(resp.read().decode("utf-8"))
    bid, ask = float(d["bid"]), float(d["ask"])
    return {"bid": bid, "ask": ask, "mid": round((bid+ask)/2, 6), "spread": round(ask-bid, 6), "provider": "coinbase_public"}

def run_cycle():
    now_iso = datetime.now(timezone.utc).isoformat()
    quotes_ok = []
    quotes_missing = []
    with open(os.path.join(OUT_DIR, "bid_ask_quotes.jsonl"), "a", encoding="utf-8") as qf:
        for sym in SYMBOLS:
            if sym in CRYPTO_MAP:
                try:
                    q = fetch_coinbase_bid_ask(CRYPTO_MAP[sym])
                    rec = {"ts_utc": now_iso, "symbol": sym, **q}
                    qf.write(json.dumps(rec) + "\n")
                    quotes_ok.append(sym)
                except Exception as e:
                    qf.write(json.dumps({"ts_utc": now_iso, "symbol": sym, "status": "BID_ASK_UNAVAILABLE", "error": str(e)}) + "\n")
                    quotes_missing.append(sym)
            else:
                qf.write(json.dumps({"ts_utc": now_iso, "symbol": sym, "status": "BID_ASK_UNAVAILABLE", "reason": "NO_PUBLIC_FX_FEED"}) + "\n")
                quotes_missing.append(sym)

    with open(os.path.join(OUT_DIR, "daily_validation_status.json"), "w", encoding="utf-8") as f:
        json.dump({"last_run_utc": now_iso, "daemon_active": True, "quotes_live": quotes_ok, "quotes_unavailable": quotes_missing, "status": "RUNNING_FORWARD_VALIDATION"}, f, indent=2)

    with open(os.path.join(OUT_DIR, "execution_cost_report.json"), "w", encoding="utf-8") as f:
        json.dump({"updated_utc": now_iso, "live_bid_ask_symbols": quotes_ok, "unavailable_symbols": quotes_missing, "status": "PARTIAL_LIVE_BID_ASK" if quotes_ok else "EXECUTION_COST_UNVERIFIED"}, f, indent=2)

if __name__ == "__main__":
    import sys
    once = "--once" in sys.argv
    while True:
        try:
            run_cycle()
        except Exception as e:
            pass
        if once:
            break
        time.sleep(900)  # 15-minute cycle
