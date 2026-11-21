#!/usr/bin/env python3
"""
CLT (ChecklistTrigger / swing-bos-core) Gölge İşlem Karnesi
===========================================================
ChecklistTrigger (CLT) motoru için gölge işlem sonuçlarını
(outcome-evidence.jsonl, active_outcomes.json) analiz eder ve
net bir performans karnesi çıkarır.

Kullanım:
  python scripts/get_scorecard.py             # Son 30 günün karnesi (Varsayılan)
  python scripts/get_scorecard.py --days 7   # Son 7 gün
  python scripts/get_scorecard.py --all      # Tüm zamanlar (1047+ sinyal)
  python scripts/get_scorecard.py --telegram # Telegram'a mesaj olarak gönderir
  python scripts/get_scorecard.py --json     # JSON formatında çıktı verir
"""

import os
import sys
import json
import argparse
import datetime
import urllib.request
import urllib.parse

if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass
if sys.stderr.encoding != 'utf-8':
    try:
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass

def load_env():
    search_dirs = [
        os.path.dirname(os.path.abspath(__file__)),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."),
        os.getcwd(),
        r"c:\Users\piard\.gemini\antigravity\scratch\swing-bos-core",
        r"c:\Users\piard\.gemini\antigravity\scratch\Begonya",
    ]
    for d in search_dirs:
        env_file = os.path.join(d, ".env")
        if os.path.exists(env_file):
            try:
                with open(env_file, "r", encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if line and not line.startswith("#") and "=" in line:
                            k, v = line.split("=", 1)
                            k = k.strip()
                            v = v.strip().strip('"').strip("'")
                            if k not in os.environ:
                                os.environ[k] = v
            except Exception:
                pass

def find_clt_files():
    base_dirs = [
        os.path.dirname(os.path.abspath(__file__)),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."),
        os.getcwd(),
        r"c:\Users\piard\.gemini\antigravity\scratch\swing-bos-core",
    ]
    outcome_path = None
    active_path = None

    for d in base_dirs:
        o = os.path.join(d, "evidence", "outcomes", "outcome-evidence.jsonl")
        a = os.path.join(d, "data", "active_outcomes.json")
        if not outcome_path and os.path.exists(o) and os.path.getsize(o) > 0:
            outcome_path = os.path.abspath(o)
        if not active_path and os.path.exists(a) and os.path.getsize(a) > 0:
            active_path = os.path.abspath(a)

    return outcome_path, active_path

def parse_iso_datetime(dt_str):
    if not dt_str:
        return None
    try:
        dt_clean = dt_str.replace("Z", "+00:00")
        return datetime.datetime.fromisoformat(dt_clean)
    except Exception:
        return None

def classify_asset_class(symbol):
    sym = symbol.upper()
    if sym in ["XAUUSD", "XAGUSD", "GOLD", "SILVER", "BRENT", "WTI"]:
        return "COMMODITY"
    crypto_bases = ["BTC", "ETH", "SOL", "LTC", "XRP", "ADA", "DOGE", "AVAX", "LINK", "UNI", "ARB", "OP", "NEAR", "SUI", "PEPE", "WIF", "FET", "IO", "SEI", "WLD", "SAND", "AAVE", "ARKM", "APT", "TAO", "VIRTUAL"]
    for c in crypto_bases:
        if sym.startswith(c) and (sym.endswith("USD") or sym.endswith("USDT")):
            return "CRYPTO"
    return "FOREX"

def analyze_clt(records, active_signals, days=None):
    now = datetime.datetime.now(datetime.timezone.utc)
    cutoff = None
    if days is not None:
        cutoff = now - datetime.timedelta(days=days)

    filtered = []
    for r in records:
        dt = parse_iso_datetime(r.get("appendedAt"))
        if cutoff and dt and dt < cutoff:
            continue
        filtered.append(r)

    total_candidates = len(filtered)
    outcomes = {"TP": 0, "SL": 0, "BE": 0, "EXPIRED": 0, "UNKNOWN": 0}
    r_win = 0.0
    r_loss = 0.0
    r_net = 0.0

    by_symbol = {}
    by_asset = {
        "FOREX": {"tp": 0, "sl": 0, "be": 0, "exp": 0, "net_r": 0.0},
        "CRYPTO": {"tp": 0, "sl": 0, "be": 0, "exp": 0, "net_r": 0.0},
        "COMMODITY": {"tp": 0, "sl": 0, "be": 0, "exp": 0, "net_r": 0.0}
    }

    for r in filtered:
        o = r.get("outcome", {})
        t = o.get("type", "UNKNOWN")
        if t not in outcomes:
            outcomes[t] = 0
        outcomes[t] += 1

        rr = float(o.get("rrAchieved") or 0.0)
        if t in ["TP", "SL", "BE"]:
            r_net += rr
            if rr > 0:
                r_win += rr
            else:
                r_loss += abs(rr)

        sig_id = r.get("signalId", "")
        parts = sig_id.split("_")
        sym = parts[0].upper() if parts else "UNKNOWN"
        asset = classify_asset_class(sym)

        if sym not in by_symbol:
            by_symbol[sym] = {"fill": 0, "tp": 0, "sl": 0, "be": 0, "exp": 0, "net_r": 0.0}
        
        if t in ["TP", "SL", "BE"]:
            by_symbol[sym]["fill"] += 1
            by_symbol[sym]["net_r"] += rr
            if t == "TP": by_symbol[sym]["tp"] += 1
            elif t == "SL": by_symbol[sym]["sl"] += 1
            elif t == "BE": by_symbol[sym]["be"] += 1
        elif t == "EXPIRED":
            by_symbol[sym]["exp"] += 1

        if t in ["TP", "SL", "BE"]:
            by_asset[asset]["net_r"] += rr
            if t == "TP": by_asset[asset]["tp"] += 1
            elif t == "SL": by_asset[asset]["sl"] += 1
            elif t == "BE": by_asset[asset]["be"] += 1
        elif t == "EXPIRED":
            by_asset[asset]["exp"] += 1

    filled_trades = outcomes["TP"] + outcomes["SL"] + outcomes["BE"]
    fill_rate = (filled_trades / total_candidates * 100) if total_candidates > 0 else 0.0
    decisive = outcomes["TP"] + outcomes["SL"]
    win_rate = (outcomes["TP"] / decisive * 100) if decisive > 0 else 0.0
    profit_factor = (r_win / r_loss) if r_loss > 0 else (99.0 if r_win > 0 else 0.0)

    # Active signals
    active_list = []
    if isinstance(active_signals, list):
        for item in active_signals:
            c = item.get("candidate", {})
            sym = c.get("symbol")
            dir_ = c.get("direction")
            poi = c.get("poiType")
            trig = item.get("entryTriggeredAt") is not None
            ep = item.get("entryPrice")
            active_list.append({
                "symbol": sym,
                "direction": dir_,
                "poiType": poi,
                "triggered": trig,
                "entryPrice": ep
            })

    return {
        "period": f"Son {days} Gün" if days else "Tüm Zamanlar",
        "total_candidates": total_candidates,
        "filled_trades": filled_trades,
        "fill_rate_pct": round(fill_rate, 1),
        "outcomes": outcomes,
        "win_rate_pct": round(win_rate, 1),
        "gross_win_r": round(r_win, 2),
        "gross_loss_r": round(r_loss, 2),
        "net_r": round(r_net, 2),
        "profit_factor": round(profit_factor, 2),
        "active_tracking_count": len(active_list),
        "active_tracking_signals": active_list,
        "by_asset": by_asset,
        "by_symbol": by_symbol
    }

def format_telegram_message(stats):
    p = stats["period"]
    o = stats["outcomes"]
    nr = stats["net_r"]
    r_emoji = "🟢" if nr > 0 else ("🔴" if nr < 0 else "⚪")

    msg = f"<b>⚡ CLT (CHECKLISTTRIGGER) GÖLGE İŞLEM KARNESİ ({p})</b>\n"
    msg += f"<i>swing-bos-core Bağımsız İcra ve Teyit Raporu</i>\n"
    msg += "━━━━━━━━━━━━━━━━━━━━━\n"
    msg += f"📊 <b>Toplam Değerlendirilen:</b> {stats['total_candidates']}\n"
    msg += f"⚡ <b>İşleme Giren (Fill):</b> {stats['filled_trades']} (%%{stats['fill_rate_pct']})\n"
    msg += f"⏳ <b>Zaman Aşımı (Expired):</b> {o.get('EXPIRED', 0)}\n"
    msg += f"🔄 <b>Canlı Takipte (Açık POI):</b> {stats['active_tracking_count']} adet\n\n"

    msg += f"🎯 <b>TP (Kâr Al):</b> {o.get('TP', 0)}\n"
    msg += f"🛑 <b>SL (Zarar Durdur):</b> {o.get('SL', 0)}\n"
    msg += f"📈 <b>Kazanma Oranı (WinRate):</b> %{stats['win_rate_pct']}\n\n"

    msg += f"{r_emoji} <b>Net Realized Getiri:</b> <b>{'+' if nr > 0 else ''}{nr} R</b>\n"
    msg += f"💰 <b>Brüt Kâr:</b> +{stats['gross_win_r']} R | <b>Brüt Zarar:</b> -{stats['gross_loss_r']} R\n"
    msg += f"⚖️ <b>Profit Factor:</b> {stats['profit_factor']}\n"
    msg += "━━━━━━━━━━━━━━━━━━━━━\n"

    msg += "<b>🏛️ Varlık Sınıfı Kırılımı:</b>\n"
    for asset, data in stats["by_asset"].items():
        anr = round(data['net_r'], 2)
        msg += f" • <b>{asset}:</b> {data['tp']} TP, {data['sl']} SL | <b>{'+' if anr > 0 else ''}{anr} R</b>\n"

    sorted_syms = sorted([item for item in stats["by_symbol"].items() if item[1]["fill"] > 0], 
                         key=lambda x: x[1]["net_r"], reverse=True)
    winners = [f"{s} ({'+' if d['net_r']>0 else ''}{round(d['net_r'],1)}R)" for s, d in sorted_syms if d['net_r'] > 0][:3]
    losers = [f"{s} ({round(d['net_r'],1)}R)" for s, d in reversed(sorted_syms) if d['net_r'] < 0][:3]

    msg += "\n<b>🏆 En Çok Kazandıranlar:</b>\n"
    msg += f" {', '.join(winners) if winners else 'Henüz kâr yazan yok'}\n"
    msg += "<b>⚠️ En Çok Kaybettirenler:</b>\n"
    msg += f" {', '.join(losers) if losers else 'Stop yok'}\n"

    if stats["active_tracking_signals"]:
        active_names = [f"{s['symbol']} ({'Tetiklendi' if s['triggered'] else 'Beklemede'})" for s in stats["active_tracking_signals"][:5]]
        msg += f"\n👁️ <b>Canlı Takip:</b> {', '.join(active_names)}\n"

    msg += "━━━━━━━━━━━━━━━━━━━━━\n"
    msg += f"⏱️ <i>Rapor Üretildi: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')} TSİ</i>"
    return msg

def format_markdown_table(stats):
    p = stats["period"]
    o = stats["outcomes"]
    nr = stats["net_r"]
    sign = "+" if nr > 0 else ""

    md = f"""# ⚡ CLT (ChecklistTrigger) Gölge İşlem Karnesi ({p})

### 📌 Genel Performans Özeti
| Metrik | Değer |
| :--- | :---: |
| **Toplam Değerlendirilen Sinyal** | **{stats['total_candidates']}** |
| **Tetiklenen / İşleme Giren** | **{stats['filled_trades']}** (%{stats['fill_rate_pct']} Dolum) |
| **Zaman Aşımı / Pas (`EXPIRED`)** | **{o.get('EXPIRED', 0)}** |
| **Tam Kâr Al (`TP`)** | **{o.get('TP', 0)}** |
| **Zarar Durdur (`SL`)** | **{o.get('SL', 0)}** |
| **Canlı Takipte Olan (Aktif POI)** | **{stats['active_tracking_count']}** |
| **Kazanma Oranı (WinRate)** | **%{stats['win_rate_pct']}** |
| **Brüt Kâr (TP'lerden)** | **+{stats['gross_win_r']} R** |
| **Brüt Zarar (SL'lerden)** | **-{stats['gross_loss_r']} R** |
| **Net Realized Getiri** | **{sign}{nr} R** |
| **Profit Factor** | **{stats['profit_factor']}** |

---

### 🏛️ Varlık Sınıfı Kırılımı
| Sınıf | İşlem (Fill) | TP | SL | Expired | Net Getiri (R) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **FOREX** | {stats['by_asset']['FOREX']['tp'] + stats['by_asset']['FOREX']['sl']} | {stats['by_asset']['FOREX']['tp']} | {stats['by_asset']['FOREX']['sl']} | {stats['by_asset']['FOREX']['exp']} | **{'+' if stats['by_asset']['FOREX']['net_r'] > 0 else ''}{round(stats['by_asset']['FOREX']['net_r'], 2)} R** |
| **CRYPTO** | {stats['by_asset']['CRYPTO']['tp'] + stats['by_asset']['CRYPTO']['sl']} | {stats['by_asset']['CRYPTO']['tp']} | {stats['by_asset']['CRYPTO']['sl']} | {stats['by_asset']['CRYPTO']['exp']} | **{'+' if stats['by_asset']['CRYPTO']['net_r'] > 0 else ''}{round(stats['by_asset']['CRYPTO']['net_r'], 2)} R** |
| **COMMODITY (Altın)** | {stats['by_asset']['COMMODITY']['tp'] + stats['by_asset']['COMMODITY']['sl']} | {stats['by_asset']['COMMODITY']['tp']} | {stats['by_asset']['COMMODITY']['sl']} | {stats['by_asset']['COMMODITY']['exp']} | **{'+' if stats['by_asset']['COMMODITY']['net_r'] > 0 else ''}{round(stats['by_asset']['COMMODITY']['net_r'], 2)} R** |

---

### 🏆 Öne Çıkan Sembol Performansları
"""
    sorted_syms = sorted([item for item in stats["by_symbol"].items() if item[1]["fill"] > 0], 
                         key=lambda x: x[1]["net_r"], reverse=True)
    
    md += "| Sembol | İşlem Sayısı | TP | SL | Expired | Net R |\n| :--- | :---: | :---: | :---: | :---: | :---: |\n"
    for sym, d in sorted_syms:
        r_str = f"{'+' if d['net_r'] > 0 else ''}{round(d['net_r'], 2)} R"
        md += f"| **{sym}** | {d['fill']} | {d['tp']} | {d['sl']} | {d['exp']} | **{r_str}** |\n"

    if stats["active_tracking_signals"]:
        md += "\n---\n\n### 🔄 Canlı Takipteki Aktif Sinyaller (Giriş / Retest Bekleyenler)\n"
        md += "| No | Sembol | POI Türü | Tetiklenme Durumu | Giriş Fiyatı |\n| :---: | :--- | :---: | :---: | :---: |\n"
        for i, s in enumerate(stats["active_tracking_signals"], 1):
            st_text = "🟢 Tetiklendi (Pozisyonda)" if s["triggered"] else "⏳ Kutu Testi Bekleniyor"
            ep_text = str(s["entryPrice"]) if s["entryPrice"] else "-"
            md += f"| #{i} | **{s['symbol']}** | {s['poiType']} | {st_text} | {ep_text} |\n"

    return md

def send_telegram_alert(text):
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    chat_id = os.environ.get("TELEGRAM_CHAT_ID")
    if not token or not chat_id:
        print("[Telegram] UYARI: TELEGRAM_BOT_TOKEN veya TELEGRAM_CHAT_ID bulunamadı.")
        return False

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = {
        "chat_id": chat_id,
        "text": text,
        "parse_mode": "HTML",
        "disable_web_page_preview": True
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode())
            if data.get("ok"):
                print("[Telegram] ✅ CLT Karne mesajı Telegram'a başarıyla iletildi.")
                return True
            else:
                print(f"[Telegram] ⚠️ Telegram API hatası: {data}")
                return False
    except Exception as e:
        print(f"[Telegram] ❌ Mesaj gönderilemedi: {e}")
        return False

def main():
    load_env()
    parser = argparse.ArgumentParser(description="CLT (ChecklistTrigger) Gölge İşlem Karnesi")
    parser.add_argument("--days", type=int, default=30, help="Kaç günlük veri filtrelensin (varsayılan: 30)")
    parser.add_argument("--all", action="store_true", help="Tüm zamanları kapsasın")
    parser.add_argument("--telegram", action="store_true", help="Karneni Telegram'a mesaj olarak ilet")
    parser.add_argument("--json", action="store_true", help="JSON formatında çıktı")
    args = parser.parse_args()

    outcome_path, active_path = find_clt_files()

    if not outcome_path:
        print("[HATA] CLT kanıt kütüğü (outcome-evidence.jsonl) bulunamadı.")
        sys.exit(1)

    records = []
    with open(outcome_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                try:
                    records.append(json.loads(line))
                except Exception:
                    pass

    active_signals = []
    if active_path and os.path.exists(active_path):
        try:
            with open(active_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list):
                    active_signals = data
                elif isinstance(data, dict):
                    active_signals = list(data.get("signals", {}).values())
        except Exception:
            pass

    days = None if args.all else args.days
    stats = analyze_clt(records, active_signals, days=days)

    if args.json:
        print(json.dumps(stats, indent=2, ensure_ascii=False))
    else:
        print(format_markdown_table(stats))

    if args.telegram:
        tg_text = format_telegram_message(stats)
        send_telegram_alert(tg_text)

if __name__ == "__main__":
    main()
