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

TRT_TZ = datetime.timezone(datetime.timedelta(hours=3))


def find_clt_files():
    base_dirs = [
        os.path.dirname(os.path.abspath(__file__)),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."),
        os.getcwd(),
        r"c:\Users\piard\.gemini\antigravity\scratch\swing-bos-core",
    ]
    outcome_path = None
    active_path = None
    user_shadow_path = None

    for d in base_dirs:
        o = os.path.join(d, "evidence", "outcomes", "outcome-evidence.jsonl")
        a = os.path.join(d, "data", "active_outcomes.json")
        u = os.path.join(d, "data", "user_shadow_portfolio.json")
        if not outcome_path and os.path.exists(o) and os.path.getsize(o) > 0:
            outcome_path = os.path.abspath(o)
        if not active_path and os.path.exists(a) and os.path.getsize(a) > 0:
            active_path = os.path.abspath(a)
        if not user_shadow_path and os.path.exists(u) and os.path.getsize(u) > 0:
            user_shadow_path = os.path.abspath(u)

    return outcome_path, active_path, user_shadow_path


def _ms_to_trt_month(ms_val):
    if ms_val is None:
        return ""
    try:
        return datetime.datetime.fromtimestamp(float(ms_val) / 1000.0, tz=TRT_TZ).strftime("%Y-%m")
    except Exception:
        return ""


def _dt_to_trt_month(dt_str):
    dt = parse_iso_datetime(dt_str)
    if dt is None:
        return ""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=datetime.timezone.utc)
    return dt.astimezone(TRT_TZ).strftime("%Y-%m")


def analyze_user_shadow(user_shadow_path, target_month=None):
    """Kullanıcı Gölge Portföyü (user_shadow_portfolio.json) için aylık (ayın 1'inden bugüne) ve genel özet."""
    if target_month is None:
        target_month = datetime.datetime.now(TRT_TZ).strftime("%Y-%m")
    empty = {
        "month": target_month,
        "initial_capital": 10000.0,
        "active_watches": 0,
        "open_positions": 0,
        "month_closed": 0,
        "month_tp": 0,
        "month_sl": 0,
        "month_win_rate": 0.0,
        "month_net_r": 0.0,
        "month_net_pnl": 0.0,
        "all_closed": 0,
        "all_tp": 0,
        "all_sl": 0,
        "all_win_rate": 0.0,
        "all_net_r": 0.0,
        "all_net_pnl": 0.0,
        "current_balance": 10000.0,
    }
    if not user_shadow_path or not os.path.exists(user_shadow_path):
        return empty
    try:
        with open(user_shadow_path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception:
        return empty

    init_cap = float((data.get("accountConfig") or {}).get("initialCapitalUsd", 10000.0))
    signals = (data.get("signals") or {}).values()
    active_watches = open_pos = 0
    m_tp = m_sl = a_tp = a_sl = 0
    m_r = m_usd = a_r = a_usd = 0.0

    for entry in signals:
        snap = entry.get("snapshot") or {}
        phase = snap.get("phase")
        if phase in ("ARMED_WAITING_TOUCH", "MONITORING_1M_CHOCH", "FIB_50_LIMIT_ARMED"):
            active_watches += 1
        elif phase == "OPEN":
            open_pos += 1
        elif phase == "CLOSED":
            rr = float(snap.get("realizedR") or 0.0)
            usd = float(snap.get("realizedPnlUsd") or 0.0)
            outcome = snap.get("outcome")
            is_tp = outcome in ("TP1_BE", "TP2_TRAILED") or rr > 0
            a_r += rr
            a_usd += usd
            if is_tp:
                a_tp += 1
            else:
                a_sl += 1
            m_key = _ms_to_trt_month(snap.get("exitTimestamp") or snap.get("entryTimestamp") or entry.get("signalTimestamp"))
            if m_key == target_month:
                m_r += rr
                m_usd += usd
                if is_tp:
                    m_tp += 1
                else:
                    m_sl += 1

    m_closed = m_tp + m_sl
    a_closed = a_tp + a_sl
    return {
        "month": target_month,
        "initial_capital": init_cap,
        "active_watches": active_watches,
        "open_positions": open_pos,
        "month_closed": m_closed,
        "month_tp": m_tp,
        "month_sl": m_sl,
        "month_win_rate": round((m_tp / m_closed * 100.0), 1) if m_closed > 0 else 0.0,
        "month_net_r": round(m_r, 2),
        "month_net_pnl": round(m_usd, 2),
        "all_closed": a_closed,
        "all_tp": a_tp,
        "all_sl": a_sl,
        "all_win_rate": round((a_tp / a_closed * 100.0), 1) if a_closed > 0 else 0.0,
        "all_net_r": round(a_r, 2),
        "all_net_pnl": round(a_usd, 2),
        "current_balance": round(init_cap + a_usd, 2),
    }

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

def _estimate_cost_r(symbol, holding_ms=None):
    pragma_root = r"C:\Users\piard\Desktop\PragmaProject"
    if pragma_root not in sys.path:
        sys.path.insert(0, pragma_root)
    hold_days = (float(holding_ms) / 86_400_000.0) if holding_ms else 0.0
    try:
        from pragma.net_cost_model import estimate_trade_cost_r
        return estimate_trade_cost_r(symbol=symbol, hold_days=hold_days).total_cost_r
    except Exception:
        asset = classify_asset_class(symbol)
        base = {"CRYPTO": 0.10, "FOREX": 0.12, "COMMODITY": 0.17, "INDEX": 0.12}.get(asset, 0.12)
        return round(base + 0.01 * hold_days, 4)


_UNSET = object()


def analyze_clt(records, active_signals, days=None, target_month=_UNSET):
    now = datetime.datetime.now(TRT_TZ)
    cutoff = None
    if days is not None:
        cutoff = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=days)
        target_month = None
    elif target_month is _UNSET:
        target_month = now.strftime("%Y-%m")

    filtered = []
    for r in records:
        out_obj = r.get("outcome", {}) or {}
        if days is not None:
            dt = parse_iso_datetime(r.get("appendedAt"))
            if cutoff and dt and dt < cutoff:
                continue
        elif target_month is not None:
            m_key = _ms_to_trt_month(out_obj.get("exitTimestamp")) or _dt_to_trt_month(r.get("appendedAt"))
            if m_key != target_month:
                continue
        filtered.append(r)

    total_candidates = len(filtered)
    outcomes = {"TP": 0, "SL": 0, "BE": 0, "EXPIRED": 0, "UNKNOWN": 0}
    r_win = 0.0
    r_loss = 0.0
    r_gross = 0.0
    r_cost = 0.0
    r_net = 0.0

    by_symbol = {}
    by_asset = {
        "FOREX": {"tp": 0, "sl": 0, "be": 0, "exp": 0, "gross_r": 0.0, "cost_r": 0.0, "net_r": 0.0},
        "CRYPTO": {"tp": 0, "sl": 0, "be": 0, "exp": 0, "gross_r": 0.0, "cost_r": 0.0, "net_r": 0.0},
        "COMMODITY": {"tp": 0, "sl": 0, "be": 0, "exp": 0, "gross_r": 0.0, "cost_r": 0.0, "net_r": 0.0}
    }

    for r in filtered:
        o = r.get("outcome", {})
        t = o.get("type", "UNKNOWN")
        if t not in outcomes:
            outcomes[t] = 0
        outcomes[t] += 1

        sig_id = r.get("signalId", "")
        parts = sig_id.split("_")
        sym = parts[0].upper() if parts else "UNKNOWN"
        asset = classify_asset_class(sym)

        rr = float(o.get("rrAchieved") or 0.0)
        cost_r = _estimate_cost_r(sym, o.get("holdingTimeMs")) if t in ["TP", "SL", "BE"] else 0.0
        net_rr = rr - cost_r

        if t in ["TP", "SL", "BE"]:
            r_gross += rr
            r_cost += cost_r
            r_net += net_rr
            if net_rr > 0:
                r_win += net_rr
            else:
                r_loss += abs(net_rr)

        if sym not in by_symbol:
            by_symbol[sym] = {"fill": 0, "tp": 0, "sl": 0, "be": 0, "exp": 0, "gross_r": 0.0, "cost_r": 0.0, "net_r": 0.0}
        
        if t in ["TP", "SL", "BE"]:
            by_symbol[sym]["fill"] += 1
            by_symbol[sym]["gross_r"] += rr
            by_symbol[sym]["cost_r"] += cost_r
            by_symbol[sym]["net_r"] += net_rr
            if t == "TP": by_symbol[sym]["tp"] += 1
            elif t == "SL": by_symbol[sym]["sl"] += 1
            elif t == "BE": by_symbol[sym]["be"] += 1
        elif t == "EXPIRED":
            by_symbol[sym]["exp"] += 1

        if t in ["TP", "SL", "BE"]:
            by_asset[asset]["gross_r"] += rr
            by_asset[asset]["cost_r"] += cost_r
            by_asset[asset]["net_r"] += net_rr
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

    if days is not None:
        period_lbl = f"Son {days} Gün"
    elif target_month is not None:
        period_lbl = f"{target_month} (Ayın 1'inden Bugüne)"
    else:
        period_lbl = "Tüm Zamanlar"

    return {
        "period": period_lbl,
        "total_candidates": total_candidates,
        "filled_trades": filled_trades,
        "fill_rate_pct": round(fill_rate, 1),
        "outcomes": outcomes,
        "win_rate_pct": round(win_rate, 1),
        "gross_r": round(r_gross, 2),
        "cost_r": round(r_cost, 2),
        "gross_win_r": round(r_win, 2),
        "gross_loss_r": round(r_loss, 2),
        "net_r": round(r_net, 2),
        "profit_factor": round(profit_factor, 2),
        "active_tracking_count": len(active_list),
        "active_tracking_signals": active_list,
        "by_asset": by_asset,
        "by_symbol": by_symbol
    }

def format_telegram_message(stats, all_stats=None, user_stats=None):
    p = stats["period"]
    o = stats["outcomes"]
    nr = stats["net_r"]

    msg = f"<b>CLT (CHECKLISTTRIGGER) - PERFORMANS KARNESI ({p})</b>\n"
    msg += "<i>Kullanici Giris Portfoyu + Shadow Golge Motoru</i>\n"
    msg += "---------------------\n"

    if user_stats is not None:
        u = user_stats
        m_sign = "+" if u["month_net_r"] > 0 else ""
        a_sign = "+" if u["all_net_r"] > 0 else ""
        msg += "<b>1. KULLANICI KARNESI (1M Onayli Portfoy):</b>\n"
        msg += f"<b>Bu Ay ({u['month']} | 1'inden Bugune):</b>\n"
        msg += f" - TP: {u['month_tp']} | SL: {u['month_sl']} | Win: %{u['month_win_rate']} ({u['month_closed']} islem)\n"
        msg += f" - Aylik Net: <b>{m_sign}{u['month_net_r']} R</b> ({'+' if u['month_net_pnl'] >= 0 else '-'}${abs(u['month_net_pnl']):.2f})\n"
        msg += "<b>Genel Toplam (Tum Zamanlar):</b>\n"
        msg += f" - Genel TP: {u['all_tp']} | Genel SL: {u['all_sl']} | Win: %{u['all_win_rate']} ({u['all_closed']} islem)\n"
        msg += f" - Genel Net: <b>{a_sign}{u['all_net_r']} R</b> ({'+' if u['all_net_pnl'] >= 0 else '-'}${abs(u['all_net_pnl']):.2f} | Kasa: ${u['current_balance']:,.2f})\n"
        msg += f" - Acik: {u['open_positions']} | Izlenen Kurulum: {u['active_watches']}\n"
        msg += "---------------------\n"

    msg += "<b>2. SHADOW GOLGE MOTORU (Golge Giris Mekanizmasi):</b>\n"
    msg += f"<b>Bu Donem ({p}):</b>\n"
    msg += f" - Toplam Degerlendirilen: {stats['total_candidates']} | Fill: {stats['filled_trades']} (%{stats['fill_rate_pct']})\n"
    msg += f" - TP: {o.get('TP', 0)} | SL: {o.get('SL', 0)} | Exp: {o.get('EXPIRED', 0)} | Takipte: {stats['active_tracking_count']}\n"
    msg += f" - Kazanma Orani (WinRate): %{stats['win_rate_pct']}\n"
    msg += f" - Donem Net Getiri (Maliyet Sonrasi): <b>{'+' if nr > 0 else ''}{nr} R</b> (Brut: {'+' if stats['gross_r'] > 0 else ''}{stats['gross_r']} R / Maliyet: -{stats['cost_r']} R)\n"

    if all_stats is not None:
        ao = all_stats["outcomes"]
        anr = all_stats["net_r"]
        msg += "\n<b>Shadow Genel Toplam (Tum Zamanlar):</b>\n"
        msg += f" - Sinyal: {all_stats['total_candidates']} | Fill: {all_stats['filled_trades']}\n"
        msg += f" - Genel TP: {ao.get('TP', 0)} | Genel SL: {ao.get('SL', 0)} | Win: %{all_stats['win_rate_pct']}\n"
        msg += f" - Genel Net R: <b>{'+' if anr > 0 else ''}{anr} R</b> (PF: {all_stats['profit_factor']})\n"

    msg += "---------------------\n"
    msg += f"<b>Varlik Sinifi ({p}):</b>\n"
    for asset, data in stats["by_asset"].items():
        anr_a = round(data['net_r'], 2)
        msg += f" - <b>{asset}:</b> {data['tp']} TP, {data['sl']} SL | <b>{'+' if anr_a > 0 else ''}{anr_a} R</b>\n"

    sorted_syms = sorted([item for item in stats["by_symbol"].items() if item[1]["fill"] > 0], 
                         key=lambda x: x[1]["net_r"], reverse=True)
    winners = [f"{s} ({'+' if d['net_r']>0 else ''}{round(d['net_r'],1)}R)" for s, d in sorted_syms if d['net_r'] > 0][:3]
    losers = [f"{s} ({round(d['net_r'],1)}R)" for s, d in reversed(sorted_syms) if d['net_r'] < 0][:3]

    msg += "\n<b>Kazandiranlar:</b>\n"
    msg += f" {', '.join(winners) if winners else 'Henuz kar yazan yok'}\n"
    msg += "<b>Kaybettirenler:</b>\n"
    msg += f" {', '.join(losers) if losers else 'Stop yok'}\n"

    if stats["active_tracking_signals"]:
        active_names = [f"{s['symbol']} ({'Tetiklendi' if s['triggered'] else 'Beklemede'})" for s in stats["active_tracking_signals"][:5]]
        msg += f"\n<b>Canli Takip:</b> {', '.join(active_names)}\n"

    msg += "---------------------\n"
    msg += f"<i>Rapor Uretildi: {datetime.datetime.now(TRT_TZ).strftime('%Y-%m-%d %H:%M:%S')} TSI</i>"
    return msg

def format_markdown_table(stats):
    p = stats["period"]
    o = stats["outcomes"]
    nr = stats["net_r"]
    sign = "+" if nr > 0 else ""

    md = f"""# CLT (ChecklistTrigger) Golge Islem Karnesi ({p})

### Genel Performans Ozeti
| Metrik | Deger |
| :--- | :---: |
| **Toplam Degerlendirilen Sinyal** | **{stats['total_candidates']}** |
| **Tetiklenen / Isleme Giren** | **{stats['filled_trades']}** (%{stats['fill_rate_pct']} Dolum) |
| **Zaman Asimi / Pas (`EXPIRED`)** | **{o.get('EXPIRED', 0)}** |
| **Tam Kar Al (`TP`)** | **{o.get('TP', 0)}** |
| **Zarar Durdur (`SL`)** | **{o.get('SL', 0)}** |
| **Canli Takipte Olan (Aktif POI)** | **{stats['active_tracking_count']}** |
| **Kazanma Orani (WinRate)** | **%{stats['win_rate_pct']}** |
| **Brut Kar (TP'lerden)** | **+{stats['gross_win_r']} R** |
| **Brut Zarar (SL'lerden)** | **-{stats['gross_loss_r']} R** |
| **Net Realized Getiri** | **{sign}{nr} R** |
| **Profit Factor** | **{stats['profit_factor']}** |

---

### Varlik Sinifi Kirilimi
| Sinif | Islem (Fill) | TP | SL | Expired | Net Getiri (R) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **FOREX** | {stats['by_asset']['FOREX']['tp'] + stats['by_asset']['FOREX']['sl']} | {stats['by_asset']['FOREX']['tp']} | {stats['by_asset']['FOREX']['sl']} | {stats['by_asset']['FOREX']['exp']} | **{'+' if stats['by_asset']['FOREX']['net_r'] > 0 else ''}{round(stats['by_asset']['FOREX']['net_r'], 2)} R** |
| **CRYPTO** | {stats['by_asset']['CRYPTO']['tp'] + stats['by_asset']['CRYPTO']['sl']} | {stats['by_asset']['CRYPTO']['tp']} | {stats['by_asset']['CRYPTO']['sl']} | {stats['by_asset']['CRYPTO']['exp']} | **{'+' if stats['by_asset']['CRYPTO']['net_r'] > 0 else ''}{round(stats['by_asset']['CRYPTO']['net_r'], 2)} R** |
| **COMMODITY (Altin)** | {stats['by_asset']['COMMODITY']['tp'] + stats['by_asset']['COMMODITY']['sl']} | {stats['by_asset']['COMMODITY']['tp']} | {stats['by_asset']['COMMODITY']['sl']} | {stats['by_asset']['COMMODITY']['exp']} | **{'+' if stats['by_asset']['COMMODITY']['net_r'] > 0 else ''}{round(stats['by_asset']['COMMODITY']['net_r'], 2)} R** |

---

### One Cikan Sembol Performanslari
"""
    sorted_syms = sorted([item for item in stats["by_symbol"].items() if item[1]["fill"] > 0], 
                         key=lambda x: x[1]["net_r"], reverse=True)
    
    md += "| Sembol | Islem Sayisi | TP | SL | Expired | Net R |\n| :--- | :---: | :---: | :---: | :---: | :---: |\n"
    for sym, d in sorted_syms:
        r_str = f"{'+' if d['net_r'] > 0 else ''}{round(d['net_r'], 2)} R"
        md += f"| **{sym}** | {d['fill']} | {d['tp']} | {d['sl']} | {d['exp']} | **{r_str}** |\n"

    if stats["active_tracking_signals"]:
        md += "\n---\n\n### Canli Takipteki Aktif Sinyaller (Giris / Retest Bekleyenler)\n"
        md += "| No | Sembol | POI Turu | Tetiklenme Durumu | Giris Fiyati |\n| :---: | :--- | :---: | :---: | :---: |\n"
        for i, s in enumerate(stats["active_tracking_signals"], 1):
            st_text = "Tetiklendi (Pozisyonda)" if s["triggered"] else "Kutu Testi Bekleniyor"
            ep_text = str(s["entryPrice"]) if s["entryPrice"] else "-"
            md += f"| #{i} | **{s['symbol']}** | {s['poiType']} | {st_text} | {ep_text} |\n"

    return md

def send_telegram_alert(text):
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    chat_id = os.environ.get("TELEGRAM_CHAT_ID")
    if not token or not chat_id:
        print("[Telegram] UYARI: TELEGRAM_BOT_TOKEN veya TELEGRAM_CHAT_ID bulunamadi.")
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
                print("[Telegram] CLT Karne mesaji Telegram'a basariyla iletildi.")
                return True
            else:
                print(f"[Telegram] Telegram API hatasi: {data}")
                return False
    except Exception as e:
        print(f"[Telegram] Mesaj gonderilemedi: {e}")
        return False

def main():
    load_env()
    parser = argparse.ArgumentParser(description="CLT (ChecklistTrigger) Gölge İşlem Karnesi")
    parser.add_argument("--days", type=int, default=None, help="Özel gün penceresi (belirtilmezse ayın 1'inden bugüne)")
    parser.add_argument("--month", default=None, help="Ay filtresi YYYY-MM (varsayılan: bu ay TRT)")
    parser.add_argument("--all", action="store_true", help="Dönem olarak tüm zamanları seç")
    parser.add_argument("--telegram", action="store_true", help="Karneni Telegram'a mesaj olarak ilet")
    parser.add_argument("--json", action="store_true", help="JSON formatında çıktı")
    args = parser.parse_args()

    outcome_path, active_path, user_shadow_path = find_clt_files()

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

    target_month = args.month or datetime.datetime.now(TRT_TZ).strftime("%Y-%m")
    if args.all:
        stats = analyze_clt(records, active_signals, days=None, target_month=None)
    elif args.days is not None:
        stats = analyze_clt(records, active_signals, days=args.days, target_month=None)
    else:
        stats = analyze_clt(records, active_signals, days=None, target_month=target_month)
    all_stats = analyze_clt(records, active_signals, days=None, target_month=None)
    user_stats = analyze_user_shadow(user_shadow_path, target_month=target_month)

    if args.json:
        print(json.dumps({"monthly": stats, "all_time": all_stats, "user_shadow": user_stats}, indent=2, ensure_ascii=False))
    else:
        print(format_markdown_table(stats))

    if args.telegram:
        tg_text = format_telegram_message(stats, all_stats=all_stats, user_stats=user_stats)
        send_telegram_alert(tg_text)

if __name__ == "__main__":
    main()
