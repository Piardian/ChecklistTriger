import os
import json
import glob
from datetime import datetime, timezone

data_dir = r'C:\Users\piard\.gemini\antigravity\scratch\swing-bos-core\data\replay_1year'
evidence_file = r'C:\Users\piard\.gemini\antigravity\scratch\swing-bos-core\evidence\signals\signal-evidence.jsonl'

# 1. Load candles from replay_1year
candles_15m = {}
for f in glob.glob(os.path.join(data_dir, '*_15m.json')):
    sym = os.path.basename(f).split('_')[0]
    try:
        candles_15m[sym] = json.load(open(f, 'r', encoding='utf-8'))
    except Exception as e:
        pass

print(f"Loaded replay_1year 15M candles for: {list(candles_15m.keys())}")

# 2. Load unique signals
lines = open(evidence_file, 'r', encoding='utf-8', errors='ignore').readlines()
unique_signals = {}
for l in lines:
    try:
        d = json.loads(l)
        sid = d.get('metadata', {}).get('signalId')
        if sid and 'test_key' not in sid and sid not in unique_signals:
            unique_signals[sid] = d
    except:
        pass

print(f"Total Unique Live Signals: {len(unique_signals)}")

# Filter signals that belong to the available symbols in replay_1year
eval_signals = {k: v for k, v in unique_signals.items() if v['metadata']['symbol'] in candles_15m}
print(f"Signals matching available replay data ({list(candles_15m.keys())}): {len(eval_signals)}")

TAKER_FEE_R = 0.05
MAKER_FEE_R = 0.02

def evaluate_signals(entry_mode='midpoint'):
    results = []
    
    for sid, sig in eval_signals.items():
        sym = sig['metadata']['symbol']
        direction = sig['metadata']['direction']
        sig_ts = sig['metadata']['timestamp']
        poi = sig.get('poi', {})
        zone_high = poi.get('zoneHigh')
        zone_low = poi.get('zoneLow')
        
        c_list = candles_15m[sym]
        
        # Binary search or scan
        sig_idx = -1
        for i in range(len(c_list)):
            if c_list[i]['timestamp'] >= sig_ts:
                sig_idx = i
                break
                
        if sig_idx == -1 or sig_idx + 1 >= len(c_list):
            results.append({'sid': sid, 'sym': sym, 'outcome': 'NO_FUTURE_DATA', 'gross_r': 0, 'net_r': 0})
            continue
            
        zone_size = abs(zone_high - zone_low)
        if zone_size == 0:
            continue
            
        if direction == 'long':
            stop_price = zone_low
            entry_price = zone_high if entry_mode == 'zone_touch' else (zone_high + zone_low) / 2.0
            risk = entry_price - stop_price
            if risk <= 0:
                continue
            tp_price = entry_price + risk * 2.0
        else:
            stop_price = zone_high
            entry_price = zone_low if entry_mode == 'zone_touch' else (zone_high + zone_low) / 2.0
            risk = stop_price - entry_price
            if risk <= 0:
                continue
            tp_price = entry_price - risk * 2.0
            
        entry_window = c_list[sig_idx + 1 : min(len(c_list), sig_idx + 1 + 16)]
        fill_idx = -1
        for j, bar in enumerate(entry_window):
            if direction == 'long':
                if bar['low'] <= entry_price:
                    fill_idx = sig_idx + 1 + j
                    break
            else:
                if bar['high'] >= entry_price:
                    fill_idx = sig_idx + 1 + j
                    break
                    
        if fill_idx == -1:
            results.append({
                'sid': sid, 'sym': sym, 'ts': sig_ts, 'outcome': 'EXPIRED',
                'gross_r': 0.0, 'net_r': 0.0, 'date': sig['metadata']['recordedAt']
            })
            continue
            
        trade_bars = c_list[fill_idx + 1 : min(len(c_list), fill_idx + 1 + 48)]
        outcome = 'TIMEOUT'
        gross_r = 0.0
        
        for bar in trade_bars:
            hit_sl = bar['low'] <= stop_price if direction == 'long' else bar['high'] >= stop_price
            hit_tp = bar['high'] >= tp_price if direction == 'long' else bar['low'] <= tp_price
            
            # PESSIMISTIC INTRA-BAR: SL FIRST
            if hit_sl and hit_tp:
                outcome = 'STOP'
                gross_r = -1.0
                break
            elif hit_sl:
                outcome = 'STOP'
                gross_r = -1.0
                break
            elif hit_tp:
                outcome = 'TP'
                gross_r = 2.0
                break
                
        if outcome == 'TIMEOUT':
            if len(trade_bars) > 0:
                last_close = trade_bars[-1]['close']
                raw_diff = last_close - entry_price if direction == 'long' else entry_price - last_close
                gross_r = max(-1.0, min(2.0, raw_diff / risk))
            else:
                gross_r = 0.0
                
        net_r = gross_r - (TAKER_FEE_R if outcome == 'STOP' else MAKER_FEE_R)
        results.append({
            'sid': sid, 'sym': sym, 'ts': sig_ts, 'outcome': outcome,
            'gross_r': gross_r, 'net_r': net_r, 'date': sig['metadata']['recordedAt']
        })
        
    return results

print("\n" + "="*80)
print("1. RUNNING AUDIT: MIDPOINT LIMIT (50% Retracement) - PESSIMISTIC SL FIRST")
res_mid = evaluate_signals('midpoint')
filled_mid = [r for r in res_mid if r['outcome'] not in ('EXPIRED', 'NO_FUTURE_DATA')]
tp_mid = [r for r in filled_mid if r['outcome'] == 'TP']
sl_mid = [r for r in filled_mid if r['outcome'] == 'STOP']
to_mid = [r for r in filled_mid if r['outcome'] == 'TIMEOUT']
net_r_mid = sum(r['net_r'] for r in filled_mid)
wr_mid = len(tp_mid)/len(filled_mid)*100 if filled_mid else 0

print(f"Total Evaluated : {len(res_mid)}")
print(f"Filled Trades   : {len(filled_mid)} (Expired: {len([r for r in res_mid if r['outcome']=='EXPIRED'])})")
print(f"Take Profit (2R): {len(tp_mid)}")
print(f"Stop Loss (-1R) : {len(sl_mid)}")
print(f"Timeout Exit    : {len(to_mid)}")
print(f"Win Rate        : {wr_mid:.1f}%")
print(f"Net R Getirisi  : {net_r_mid:+.2f} R")
if filled_mid:
    print(f"Expectancy/Trade: {net_r_mid/len(filled_mid):+.2f} R")

print("\n" + "="*80)
print("2. RUNNING AUDIT: ZONE TOUCH LIMIT (POI Sınırı) - PESSIMISTIC SL FIRST")
res_edge = evaluate_signals('zone_touch')
filled_edge = [r for r in res_edge if r['outcome'] not in ('EXPIRED', 'NO_FUTURE_DATA')]
tp_edge = [r for r in filled_edge if r['outcome'] == 'TP']
sl_edge = [r for r in filled_edge if r['outcome'] == 'STOP']
to_edge = [r for r in filled_edge if r['outcome'] == 'TIMEOUT']
net_r_edge = sum(r['net_r'] for r in filled_edge)
wr_edge = len(tp_edge)/len(filled_edge)*100 if filled_edge else 0

print(f"Total Evaluated : {len(res_edge)}")
print(f"Filled Trades   : {len(filled_edge)} (Expired: {len([r for r in res_edge if r['outcome']=='EXPIRED'])})")
print(f"Take Profit (2R): {len(tp_edge)}")
print(f"Stop Loss (-1R) : {len(sl_edge)}")
print(f"Timeout Exit    : {len(to_edge)}")
print(f"Win Rate        : {wr_edge:.1f}%")
print(f"Net R Getirisi  : {net_r_edge:+.2f} R")
if filled_edge:
    print(f"Expectancy/Trade: {net_r_edge/len(filled_edge):+.2f} R")

def calc_max_dd(trade_results):
    peak = 0.0
    running = 0.0
    max_dd = 0.0
    for r in trade_results:
        running += r['net_r']
        if running > peak:
            peak = running
        dd = peak - running
        if dd > max_dd:
            max_dd = dd
    return max_dd

print("\n" + "="*80)
print(f"Max Drawdown (Midpoint)  : {calc_max_dd(filled_mid):.2f} R")
print(f"Max Drawdown (Zone Touch): {calc_max_dd(filled_edge):.2f} R")
print("="*80)
