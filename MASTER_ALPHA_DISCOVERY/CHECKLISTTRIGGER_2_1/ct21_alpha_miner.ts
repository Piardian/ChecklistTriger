/**
 * ChecklistTrigger 2.1 — Repaired Causal Alpha Miner
 *
 * Strictly isolated in MASTER_ALPHA_DISCOVERY/CHECKLISTTRIGGER_2_1/.
 * Repairs 4H, 1H, 15M Swing P/D extraction using causal swing highs/lows
 * instead of consolidation-only calculateRange().
 * Adds calendar D1, PrevDay, Rolling 24h, Structure-Event, and External Liquidity P/D anchors.
 */
process.env.ENABLE_TELEMETRY = 'false';
process.env.ENABLE_EVIDENCE_RECORDER = 'false';
process.env.NODE_ENV = 'test';

import * as fs from 'fs';
import * as path from 'path';
import { StoredCandle } from '../../server/candleStore';
import { Symbol } from '../../server/universe';
import { detectSwings } from '../../src/swingDetector';
import { detectStructure } from '../../src/structureDetector';
import { detectAllOrderBlocks } from '../../src/obDetector';
import { detectAllFVGs } from '../../src/fvgDetector';
import { detectSwingSweeps } from '../../src/sweepDetector';
import { getPipSize } from '../../src/assetMetrics';
import { isSliceThroughCandle } from '../../src/entryMechanics';
import { isPoiHistoricallyInvalidated } from '../../src/poiValidity';

const REPLAY_1Y_DIR = 'C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core/data/replay_1year';
const OUT_DIR = 'C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research/MASTER_ALPHA_DISCOVERY/CHECKLISTTRIGGER_2_1';
const SYMBOLS: Symbol[] = ['EURUSD', 'GBPUSD', 'USDCAD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD', 'SOLUSD', 'LTCUSD'];

const BASE_COST_PRICE: Record<string, number> = {
  EURUSD: 0.00012,
  GBPUSD: 0.00016,
  USDCAD: 0.00016,
  USDJPY: 0.016,
  XAUUSD: 0.45,
  BTCUSD: 0.0008,
  ETHUSD: 0.0008,
  SOLUSD: 0.0012,
  LTCUSD: 0.0012,
};

function getRoundTripCost(symbol: string, entryPrice: number): number {
  const c = BASE_COST_PRICE[symbol] ?? 0.0002;
  if (symbol === 'BTCUSD' || symbol === 'ETHUSD' || symbol === 'SOLUSD' || symbol === 'LTCUSD') {
    return entryPrice * c;
  }
  return c;
}

function loadCandles(symbol: string, tf: '15m' | '1h' | '4h'): StoredCandle[] {
  const p = path.join(REPLAY_1Y_DIR, `${symbol}_${tf}.json`);
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  const arr = Array.isArray(raw) ? raw : raw.candles || [];
  return arr.map((c: any) => ({
    timestamp: Number(c.timestamp ?? c.time ?? c.t),
    open: Number(c.open ?? c.o),
    high: Number(c.high ?? c.h),
    low: Number(c.low ?? c.l),
    close: Number(c.close ?? c.c),
    volume: Number(c.volume ?? c.v ?? 0),
  })).sort((a: StoredCandle, b: StoredCandle) => a.timestamp - b.timestamp);
}

function classifyPD(price: number, low: number, high: number): 'DISCOUNT' | 'EQUILIBRIUM' | 'PREMIUM' | 'UNKNOWN' {
  if (!Number.isFinite(low) || !Number.isFinite(high) || high <= low) return 'UNKNOWN';
  const pos = (price - low) / (high - low);
  if (pos < 0.40) return 'DISCOUNT';
  if (pos > 0.60) return 'PREMIUM';
  return 'EQUILIBRIUM';
}

function getSwingRange(swings: any[], fallbackCandles: StoredCandle[]): { low: number; high: number } {
  const highs = swings.filter((s) => s.type === 'high');
  const lows = swings.filter((s) => s.type === 'low');
  if (highs.length > 0 && lows.length > 0) {
    const h = highs[highs.length - 1].price;
    const l = lows[lows.length - 1].price;
    if (h > l) return { low: l, high: h };
  }
  const sl = fallbackCandles.slice(-20);
  return {
    low: Math.min(...sl.map((c) => c.low)),
    high: Math.max(...sl.map((c) => c.high)),
  };
}

function getSession(tsMs: number): string {
  const h = new Date(tsMs).getUTCHours();
  if (h >= 0 && h < 7) return 'ASIA';
  if (h >= 7 && h < 12) return 'LONDON';
  if (h >= 12 && h < 16) return 'NY_OVERLAP';
  if (h >= 16 && h < 21) return 'NY_PM';
  return 'ROLLOVER';
}

function getSplit(tsMs: number): 'TRAIN' | 'VAL' | 'OOS' {
  const iso = new Date(tsMs).toISOString().slice(0, 10);
  if (iso <= '2026-05-16') return 'TRAIN';
  if (iso <= '2026-07-28') return 'VAL';
  return 'OOS';
}

function computeATR(candles: StoredCandle[], idx: number, period = 14): number {
  const start = Math.max(1, idx - period + 1);
  let sum = 0;
  let cnt = 0;
  for (let i = start; i <= idx; i++) {
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)
    );
    sum += tr;
    cnt++;
  }
  return cnt > 0 ? sum / cnt : 0;
}

function countPoiTouches(candles: StoredCandle[], fromIdx: number, toIdx: number, low: number, high: number): number {
  let touches = 0;
  for (let i = fromIdx; i <= toIdx; i++) {
    if (candles[i].low <= high && candles[i].high >= low) touches++;
  }
  return touches;
}

interface SimOutcome {
  status: 'FILLED' | 'EXPIRED' | 'CANCELLED';
  grossR_planB: number;
  grossR_planA: number;
  grossR_1_5R: number;
  grossR_3_0R: number;
  costR: number;
  fillUncertain: boolean;
  barsToFill: number;
  barsHeld: number;
}

function simulateTrade(
  symbol: string,
  direction: 'BULLISH' | 'BEARISH',
  entryPrice: number,
  slPrice: number,
  poiLow: number,
  poiHigh: number,
  c15m: StoredCandle[],
  startIdx: number,
  isMarketEntry: boolean
): SimOutcome {
  const risk = Math.abs(entryPrice - slPrice);
  if (risk <= 0) {
    return { status: 'CANCELLED', grossR_planB: 0, grossR_planA: 0, grossR_1_5R: 0, grossR_3_0R: 0, costR: 0, fillUncertain: false, barsToFill: 0, barsHeld: 0 };
  }
  const costPrice = getRoundTripCost(symbol, entryPrice);
  const costR = costPrice / risk;
  const tp1 = direction === 'BULLISH' ? entryPrice + risk : entryPrice - risk;
  const tp1_5 = direction === 'BULLISH' ? entryPrice + 1.5 * risk : entryPrice - 1.5 * risk;
  const tp2 = direction === 'BULLISH' ? entryPrice + 2.0 * risk : entryPrice - 2.0 * risk;
  const tp3 = direction === 'BULLISH' ? entryPrice + 3.0 * risk : entryPrice - 3.0 * risk;
  const dirStr = direction === 'BULLISH' ? 'long' : 'short';

  let fillIdx = isMarketEntry ? startIdx : -1;
  let fillUncertain = false;

  if (!isMarketEntry) {
    const maxWait = Math.min(c15m.length - 1, startIdx + 48);
    for (let i = startIdx; i <= maxWait; i++) {
      const b = c15m[i];
      if (direction === 'BULLISH' && b.low <= slPrice) {
        return { status: 'CANCELLED', grossR_planB: 0, grossR_planA: 0, grossR_1_5R: 0, grossR_3_0R: 0, costR, fillUncertain: false, barsToFill: i - startIdx, barsHeld: 0 };
      }
      if (direction === 'BEARISH' && b.high >= slPrice) {
        return { status: 'CANCELLED', grossR_planB: 0, grossR_planA: 0, grossR_1_5R: 0, grossR_3_0R: 0, costR, fillUncertain: false, barsToFill: i - startIdx, barsHeld: 0 };
      }
      const touched = direction === 'BULLISH' ? b.low <= entryPrice : b.high >= entryPrice;
      if (touched) {
        if (isSliceThroughCandle(dirStr, b, poiLow, poiHigh)) {
          return { status: 'CANCELLED', grossR_planB: 0, grossR_planA: 0, grossR_1_5R: 0, grossR_3_0R: 0, costR, fillUncertain: false, barsToFill: i - startIdx, barsHeld: 0 };
        }
        const pen = direction === 'BULLISH' ? entryPrice - b.low : b.high - entryPrice;
        fillUncertain = pen < 0.5 * costPrice;
        fillIdx = i;
        break;
      }
    }
    if (fillIdx === -1) {
      return { status: 'EXPIRED', grossR_planB: 0, grossR_planA: 0, grossR_1_5R: 0, grossR_3_0R: 0, costR, fillUncertain: false, barsToFill: 48, barsHeld: 0 };
    }
  }

  const maxHold = Math.min(c15m.length - 1, fillIdx + 96);
  let hitTP1 = false;
  let hitTP1_5 = false;
  let hitTP2 = false;
  let hitTP3 = false;
  let hitSL = false;
  let exitBar = maxHold;

  for (let i = isMarketEntry ? fillIdx : fillIdx + 1; i <= maxHold; i++) {
    const b = c15m[i];
    const slHitNow = direction === 'BULLISH' ? b.low <= slPrice : b.high >= slPrice;
    const tp1Now = direction === 'BULLISH' ? b.high >= tp1 : b.low <= tp1;
    const tp1_5Now = direction === 'BULLISH' ? b.high >= tp1_5 : b.low <= tp1_5;
    const tp2Now = direction === 'BULLISH' ? b.high >= tp2 : b.low <= tp2;
    const tp3Now = direction === 'BULLISH' ? b.high >= tp3 : b.low <= tp3;

    if (!hitTP1 && slHitNow) {
      hitSL = true;
      exitBar = i;
      break;
    }
    if (tp1Now) hitTP1 = true;
    if (tp1_5Now) hitTP1_5 = true;
    if (tp2Now) hitTP2 = true;
    if (tp3Now) {
      hitTP3 = true;
      exitBar = i;
      break;
    }
    if (slHitNow) {
      hitSL = true;
      exitBar = i;
      break;
    }
  }

  const grossR_planB = hitTP2 ? 1.5 : hitTP1 ? 0.5 : hitSL ? -1.0 : 0.0;
  const grossR_planA = hitTP2 ? 2.0 : hitSL ? -1.0 : 0.0;
  const grossR_1_5R = hitTP1_5 ? 1.5 : hitSL ? -1.0 : 0.0;
  const grossR_3_0R = hitTP3 ? 3.0 : hitSL ? -1.0 : 0.0;

  return {
    status: 'FILLED',
    grossR_planB,
    grossR_planA,
    grossR_1_5R,
    grossR_3_0R,
    costR,
    fillUncertain,
    barsToFill: fillIdx - startIdx,
    barsHeld: exitBar - fillIdx,
  };
}

function main() {
  console.log('Starting ChecklistTrigger 2.1 Repaired Causal Alpha Miner...');
  const allSetups: any[] = [];
  const startTime = Date.now();

  for (const symbol of SYMBOLS) {
    const c15m = loadCandles(symbol, '15m');
    const c1h = loadCandles(symbol, '1h');
    const c4h = loadCandles(symbol, '4h');
    const pip = getPipSize(symbol);
    const seenFamilies = new Set<string>();

    let symCount = 0;
    for (let i = 200; i < c15m.length - 100; i++) {
      const curBar = c15m[i];
      const analysisCloseTs = curBar.timestamp + 15 * 60_000;

      const win15 = c15m.slice(Math.max(0, i - 199), i + 1);
      const win1h = c1h.filter((c) => c.timestamp + 3600_000 <= analysisCloseTs).slice(-120);
      const win4h = c4h.filter((c) => c.timestamp + 4 * 3600_000 <= analysisCloseTs).slice(-80);
      if (win15.length < 60 || win1h.length < 30 || win4h.length < 20) continue;

      const swings15 = detectSwings(win15);
      const struct15 = detectStructure(win15, swings15);
      const ev = struct15.lastEvent;
      if (!ev) continue;

      const evCandleTs = win15[ev.breakCandleIndex]?.timestamp;
      if (!evCandleTs) continue;

      const direction = ev.direction === 'bullish' ? 'BULLISH' : 'BEARISH';
      const dirRaw = ev.direction;
      const dirSide = direction === 'BULLISH' ? 'long' : 'short';
      const familyKey = `${symbol}_${direction}_${evCandleTs}`;
      if (seenFamilies.has(familyKey)) continue;
      seenFamilies.add(familyKey);

      const atr15 = computeATR(win15, win15.length - 1, 14);
      const atrPctRank = (() => {
        const atrs: number[] = [];
        for (let k = Math.max(14, win15.length - 96); k < win15.length; k++) {
          atrs.push(computeATR(win15, k, 14));
        }
        atrs.sort((a, b) => a - b);
        const pos = atrs.findIndex((x) => x >= atr15);
        return pos < 0 ? 1.0 : pos / Math.max(1, atrs.length - 1);
      })();

      const swings1h = detectSwings(win1h);
      const struct1h = detectStructure(win1h, swings1h);
      const swings4h = detectSwings(win4h);
      const struct4h = detectStructure(win4h, swings4h);

      const trend1h = struct1h.lastEvent?.direction ?? 'NEUTRAL';
      const trend4h = struct4h.lastEvent?.direction ?? 'NEUTRAL';

      const d1Now = win4h[win4h.length - 1].close;
      const d1Prev = win4h[Math.max(0, win4h.length - 7)].close;
      const trendD1 = d1Now > d1Prev ? 'BULLISH' : d1Now < d1Prev ? 'BEARISH' : 'NEUTRAL';

      // Repaired Swing P/D Ranges (4H, 1H, 15M)
      const r4h = getSwingRange(swings4h, win4h);
      const r1h = getSwingRange(swings1h, win1h);
      const r15m = getSwingRange(swings15, win15);

      // Additional Range Anchors
      const rollSlice = win15.slice(-96);
      const pdSlice = win15.slice(-192, -96);
      const w1Slice = win4h.slice(-42);
      const sessSlice = win15.slice(-20);

      const rollLow = Math.min(...rollSlice.map((c) => c.low));
      const rollHigh = Math.max(...rollSlice.map((c) => c.high));
      const pdLow = pdSlice.length ? Math.min(...pdSlice.map((c) => c.low)) : rollLow;
      const pdHigh = pdSlice.length ? Math.max(...pdSlice.map((c) => c.high)) : rollHigh;
      const w1Low = Math.min(...w1Slice.map((c) => c.low));
      const w1High = Math.max(...w1Slice.map((c) => c.high));
      const sessLow = Math.min(...sessSlice.map((c) => c.low));
      const sessHigh = Math.max(...sessSlice.map((c) => c.high));

      // Structure-event impulse range
      const structStart = Math.max(0, ev.breakCandleIndex - 15);
      const structSlice = win15.slice(structStart, ev.breakCandleIndex + 1);
      const structLow = Math.min(...structSlice.map((c) => c.low));
      const structHigh = Math.max(...structSlice.map((c) => c.high));

      const obs = detectAllOrderBlocks(win15, struct15.events);
      const fvgs = detectAllFVGs(win15, struct15.events, symbol, '15m');
      const validObs = obs.filter((o) => o.direction === dirRaw && !isPoiHistoricallyInvalidated(dirSide, o.low, o.high, win15, ev.breakCandleIndex + 1, win15.length - 1, pip * 0.5));
      const validFvgs = fvgs.filter((f: any) => f.direction === dirRaw && !isPoiHistoricallyInvalidated(dirSide, f.zoneLow ?? f.low ?? f.bottom, f.zoneHigh ?? f.high ?? f.top, win15, ev.breakCandleIndex + 1, win15.length - 1, pip * 0.5));

      const poiType = validObs.length > 0 && validFvgs.length > 0 ? 'OB_AND_FVG' : validObs.length > 0 ? 'OB_ONLY' : validFvgs.length > 0 ? 'FVG_ONLY' : 'NONE';
      if (poiType === 'NONE') continue;

      const fvg0: any = validFvgs[validFvgs.length - 1];
      const poiLow = validObs.length > 0 ? validObs[validObs.length - 1].low : (fvg0.zoneLow ?? fvg0.low ?? fvg0.bottom);
      const poiHigh = validObs.length > 0 ? validObs[validObs.length - 1].high : (fvg0.zoneHigh ?? fvg0.high ?? fvg0.top);
      const poiTests = countPoiTouches(win15, Math.max(0, ev.breakCandleIndex - 10), win15.length - 1, poiLow, poiHigh);

      const entryMid = (poiLow + poiHigh) / 2;
      const entryTouch = direction === 'BULLISH' ? poiHigh : poiLow;
      const entryMarket = curBar.close;
      const slBuffer = Math.max(pip * 2, atr15 * 0.25);
      const slPrice = direction === 'BULLISH' ? poiLow - slBuffer : poiHigh + slBuffer;

      const sweeps15 = detectSwingSweeps(win15, swings15, symbol, '15m');
      const hasRecentSweep = sweeps15.some((s: any) => (win15.length - 1 - s.candleIndex) <= 12);

      const breakCandle = win15[ev.breakCandleIndex];
      const isCloseBreak = direction === 'BULLISH' ? breakCandle.close > breakCandle.open : breakCandle.close < breakCandle.open;

      const simMid = simulateTrade(symbol, direction, entryMid, slPrice, poiLow, poiHigh, c15m, i + 1, false);
      const simTouch = simulateTrade(symbol, direction, entryTouch, slPrice, poiLow, poiHigh, c15m, i + 1, false);
      const simMarket = simulateTrade(symbol, direction, entryMarket, slPrice, poiLow, poiHigh, c15m, i + 1, true);

      const priceRef = entryMid;
      allSetups.push({
        id: familyKey,
        symbol,
        ts: analysisCloseTs,
        split: getSplit(analysisCloseTs),
        week: Math.floor((analysisCloseTs - 1760083200000) / (7 * 86400_000)),
        direction,
        structType: ev.type,
        isReversal: ev.type === 'CHoCH',
        isCloseBreak,
        poiType,
        poiTests,
        hasRecentSweep,
        trend4h,
        trend1h,
        trendD1,
        pd4h: classifyPD(priceRef, r4h.low, r4h.high),
        pd1h: classifyPD(priceRef, r1h.low, r1h.high),
        pd15m: classifyPD(priceRef, r15m.low, r15m.high),
        pdRolling24h: classifyPD(priceRef, rollLow, rollHigh),
        pdPrevDay: classifyPD(priceRef, pdLow, pdHigh),
        pdW1: classifyPD(priceRef, w1Low, w1High),
        pdSession: classifyPD(priceRef, sessLow, sessHigh),
        pdStructEvent: classifyPD(priceRef, structLow, structHigh),
        session: getSession(analysisCloseTs),
        volRegime: atrPctRank < 0.33 ? 'LOW' : atrPctRank > 0.67 ? 'HIGH' : 'MID',
        simMid,
        simTouch,
        simMarket,
      });
      symCount++;
    }
    console.log(`  ${symbol}: ${symCount} unique causal setups extracted`);
  }

  const outPath = path.join(OUT_DIR, 'ct21_all_setups.json');
  fs.writeFileSync(outPath, JSON.stringify(allSetups));
  console.log(`Done in ${((Date.now() - startTime) / 1000).toFixed(1)}s. Total setups: ${allSetups.length} -> ${outPath}`);
}

main();
