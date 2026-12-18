/**
 * ChecklistTrigger Isolated Research & Controlled Hypothesis Engine (Offline Read-Only).
 *
 * Strictly does NOT modify production `src/` or `server/` modules and does NOT write
 * to `C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core`.
 *
 * Executes:
 *   1. Replay Timestamp Off-By-One Audit (`buggy_open_ts` vs `causal_close_ts`).
 *   2. Canonical Production Baseline (`B0`) across all 9 1-year symbols with separated
 *      execution cohorts (`MECHANICAL_15M_MIDPOINT`, `MECHANICAL_15M_ZONE_TOUCH`),
 *      honest partial-TP vs full-2R accounting, fill-uncertainty diagnostics, and
 *      asset-specific cost scenarios (`Base 1.0x`, `Conservative 1.25x`, `1.5x`, `2.0x`).
 *   3. Controlled Hypothesis Ablations (`H1` HTF Trend, `H2` P/D Alignment,
 *      `H3` Sweep Reversal vs Continuation, `H4` POI Freshness & SetupFamilyGuard)
 *      on the exact same 9-symbol 1-year universe and chronological Train/Val/OOS splits.
 *   4. `H5` 1M Entry Confirmation (`ONE_MINUTE_UNICORN_SNIPER` & `UserShadowStateMachine`)
 *      vs matched 15M Midpoint on `USDCAD` (95,000 real 1M candles, strict `t_1m >= t_close_15m`).
 */
process.env.ENABLE_TELEMETRY = 'false';
process.env.ENABLE_EVIDENCE_RECORDER = 'false';
process.env.NODE_ENV = 'test'; // Prevents disk writes in SetupFamilyGuard / Watchlist
process.env.ENABLE_DISTANCE_FILTER = 'true';
process.env.ENABLE_ROLLOVER_SPREAD_GUARD = 'true';

import * as fs from 'fs';
import * as path from 'path';
import { CandleStore, StoredCandle, Timeframe } from '../server/candleStore';
import { NotifiedStore } from '../server/notifiedStore';
import {
  NotificationCandidate,
  runPipeline,
  filterClosedCandles,
  shouldAllowTrendContinuationPD,
  evaluateLiquidityRunway,
  isDistanceExcessive,
  isStaleWithReversed15mTrend,
  MAX_POI_AGE_MS,
} from '../server/pipeline';
import { evaluateHardMarketWindow, evaluateKillzoneFilter } from '../server/killzone';
import { SetupFamilyGuard } from '../server/setupFamilyGuard';
import { Symbol } from '../server/universe';
import { detectSwings } from '../src/swingDetector';
import { detectStructure } from '../src/structureDetector';
import { calculatePremiumDiscount } from '../src/premiumDiscountCalculator';
import { detectAllOrderBlocks } from '../src/obDetector';
import { detectAllFVGs } from '../src/fvgDetector';
import { findDisplacementLeg } from '../src/displacementLeg';
import { scoreDisplacementQuality } from '../src/displacementQualityScorer';
import { calculateRange } from '../src/rangeCalculator';
import { detectSweeps, detectSwingSweeps, mergeSweepEvents } from '../src/sweepDetector';
import { determineModel } from '../src/modelDeterminer';
import { countOBTests, countFVGTests } from '../src/poiTestCounter';
import { calculateGrade, GradeInput } from '../src/gradeCalculator';
import { createSignalContext, createSignalId } from '../src/signalContext';
import { getPipSize, isBoxTooNarrow } from '../src/assetMetrics';
import {
  calculateCeEntry,
  isRiskBelowAtrNoiseFloor,
  isSliceThroughCandle,
  evaluate1mUnicornSniperEntry,
} from '../src/entryMechanics';
import { consolidateCandidates } from '../src/poiConsolidator';
import { resolveDisplayLiquidityMagnet, detectInducementMagnet } from '../src/liquidityMagnetDetector';
import { detectOpposingObstacle } from '../src/opposingObstacleDetector';
import { evaluateApproachVelocity } from '../src/approachVelocity';
import { detectMarketRegime, findFresh4hExternalSweep } from '../src/marketRegimeDetector';
import { isPoiInvalidated, isPoiHistoricallyInvalidated } from '../src/poiValidity';
import { getMinimumDisplacementGradePoints } from '../src/smcAdmissionRulebook';
import { evaluateSignalValidationGate } from '../src/signalValidationGate';
import { runRuntimeExecutionPipeline } from '../server/runtimeExecutionPipeline';
import { NoopSignalRepository } from '../src/signalRepository';
import { UserShadowStateMachine } from '../src/userShadowExecutionEngine';
import { Candle, FVG, OrderBlock } from '../src/types';

const SOURCE_DATA_ROOT = 'C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core/data';
const REPLAY_1Y_DIR = path.join(SOURCE_DATA_ROOT, 'replay_1year');
const OUT_DIR = path.resolve(__dirname, '..', 'reports', 'ct_artifacts');

const ALL_SYMBOLS_1Y: Symbol[] = [
  'EURUSD',
  'GBPUSD',
  'USDCAD',
  'USDJPY',
  'XAUUSD',
  'BTCUSD',
  'ETHUSD',
  'SOLUSD',
  'LTCUSD',
];
// Parallel sharding: CT_SYM (single symbol), CT_PHASE (replay|arms|h5), CT_ARM (arm id), CT_REPLAY_MODE (buggy|causal_raw|canonical_b0)
const CT_SYM = process.env.CT_SYM;
const CT_PHASE = process.env.CT_PHASE ?? 'all';
const CT_ARM = process.env.CT_ARM;
const CT_REPLAY_MODE = process.env.CT_REPLAY_MODE;
const SYMBOLS_1Y: Symbol[] = CT_SYM ? ([CT_SYM] as Symbol[]) : ALL_SYMBOLS_1Y;

const START_1Y_MS = Date.parse('2025-10-10T00:00:00.000Z');
const TRAIN_END_MS = Date.parse('2026-05-17T00:00:00.000Z');
const VAL_END_MS = Date.parse('2026-07-29T00:00:00.000Z');
const END_1Y_MS = Date.parse('2026-10-10T00:00:00.000Z');

const BAR_15M_MS = 15 * 60_000;
const BAR_1H_MS = 60 * 60_000;
const BAR_4H_MS = 4 * 60 * 60_000;

class BoundedResearchCandleStore extends CandleStore {
  private cutoffOpenTs = Number.POSITIVE_INFINITY;

  constructor(
    private readonly sym: Symbol,
    private readonly c15m: readonly StoredCandle[],
    private readonly c1h: readonly StoredCandle[],
    private readonly c4h: readonly StoredCandle[]
  ) {
    super();
  }

  setCutoffOpenTimestamp(ts: number): void {
    this.cutoffOpenTs = ts;
  }

  override getCandles(symbol: Symbol, timeframe: Timeframe): StoredCandle[] {
    if (symbol !== this.sym) return [];
    const arr =
      timeframe === '15m'
        ? this.c15m
        : timeframe === '1h'
          ? this.c1h
          : timeframe === '4h'
            ? this.c4h
            : [];
    if (arr.length === 0) return [];
    let lo = 0;
    let hi = arr.length - 1;
    let idx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].timestamp <= this.cutoffOpenTs) {
        idx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (idx < 0) return [];
    const start = Math.max(0, idx - 499);
    return arr.slice(start, idx + 1);
  }
}

class InMemoryNotifiedStore extends NotifiedStore {
  private readonly seen = new Set<string>();
  private readonly cooldowns = new Map<string, number>();

  constructor(private readonly enableCooldown = true, private readonly enableImpulseDedupe = true) {
    super();
  }

  override hasBeenNotified(uniqueKey: string): boolean {
    return this.seen.has(uniqueKey);
  }
  override hasDurablyBeenNotified(uniqueKey: string): boolean {
    return this.seen.has(uniqueKey);
  }
  override markAsNotified(uniqueKey: string): void {
    if (uniqueKey) this.seen.add(uniqueKey);
  }
  override reservePending(keys: readonly string[]): boolean {
    const clean = [...new Set(keys.filter(Boolean))];
    if (clean.some(k => this.seen.has(k))) return false;
    for (const k of clean) this.seen.add(k);
    return true;
  }
  override clearPending(uniqueKey: string): void {
    this.seen.delete(uniqueKey);
  }
  override recordSymbolNotification(symbol: string, timestamp: number): void {
    this.cooldowns.set(symbol.toUpperCase(), timestamp);
  }
  override isSymbolInCooldown(symbol: string, currentMarketTimeMs: number, cooldownMs = 3 * 3600_000): boolean {
    if (!this.enableCooldown) return false;
    const last = this.cooldowns.get(symbol.toUpperCase());
    return last !== undefined && currentMarketTimeMs >= last && currentMarketTimeMs - last < cooldownMs;
  }
  override hasImpulseOrNewerBeenNotified(symbol: string, breakTimestamp: number, tradeDirection?: 'long' | 'short'): boolean {
    if (!this.enableImpulseDedupe || !Number.isFinite(breakTimestamp)) return false;
    const prefix = `${symbol}_15m_`;
    const impPrefix = tradeDirection ? `IMPULSE:${symbol}:${tradeDirection}:` : `IMPULSE:${symbol}:`;
    for (const key of this.seen) {
      if (key.startsWith(impPrefix)) {
        const ts = Number(key.split(':').pop());
        if (Number.isFinite(ts) && ts >= breakTimestamp) return true;
      }
      if (key.startsWith(prefix)) {
        const parts = key.split('_');
        if (parts.length >= 5) {
          const nTs = Number(parts[4]);
          if (Number.isFinite(nTs) && nTs >= breakTimestamp) return true;
        }
      }
    }
    return false;
  }
}

/** Asset-class round-trip base cost in price units (spread + commission + slippage). */
function getBaseRoundTripCostPrice(symbol: string, refPrice: number): number {
  const u = symbol.toUpperCase();
  if (u === 'EURUSD') return 0.00012; // 1.2 pips
  if (u === 'GBPUSD' || u === 'USDCAD') return 0.00016; // 1.6 pips
  if (u === 'USDJPY') return 0.016; // 1.6 pips
  if (u === 'XAUUSD') return 0.45; // $0.45
  if (u === 'BTCUSD' || u === 'ETHUSD') return refPrice * 0.0008; // 8 bps round-trip
  if (u === 'SOLUSD' || u === 'LTCUSD') return refPrice * 0.0012; // 12 bps round-trip
  return getPipSize(symbol) * 1.8;
}

function isWeekend(ts: number): boolean {
  const d = new Date(ts).getUTCDay();
  return d === 0 || d === 6;
}

interface SimOutcome {
  status: 'TP2_FULL' | 'TP1_BE' | 'SL' | 'TIME_EXIT' | 'EXPIRED' | 'CANCELLED_PRIOR_SL' | 'CANCELLED_SLICE' | 'UNRESOLVED';
  filled: boolean;
  fillUncertainShallowTouch: boolean;
  sameCandleCollision: boolean;
  entryTimestamp: number | null;
  exitTimestamp: number | null;
  entryDelayBars: number | null;
  holdingBars: number | null;
  entryPrice: number;
  stopPrice: number;
  riskDistance: number;
  grossR_PlanB_PartialBE: number; // Weighted 50% TP1@1R + BE, 50% TP2@2R (+1.5R max, +0.5R BE, -1.0R SL)
  grossR_PlanA_Pure2R: number;    // Pure 100% 2R target (+2.0R TP, -1.0R SL, no BE)
  baseCostR: number;
  mfeR: number;
  maeR: number;
}

function simulate15mExecution(
  symbol: string,
  direction: 'long' | 'short',
  zoneLow: number,
  zoneHigh: number,
  decisionCloseTs: number,
  all15m: readonly StoredCandle[],
  entryMode: 'midpoint' | 'zone_touch',
  entryWindowBars = 48,
  maxHoldBars = 96,
  requireReaction = true
): SimOutcome {
  const isLong = direction === 'long';
  const plan = calculateCeEntry({
    symbol,
    direction,
    zoneLow,
    zoneHigh,
    entryModel: entryMode,
    targetRMultiple: 2.0,
    dynamicBuffer: true,
  });
  const entryPrice = plan.entryPrice;
  const stopPrice = plan.stopPrice;
  const tp1Price = plan.tp1Price; // 1.0R
  const tp2Price = plan.tp2Price; // 2.0R
  const risk = plan.riskDistance;
  const baseCostPrice = getBaseRoundTripCostPrice(symbol, entryPrice);
  const baseCostR = risk > 0 ? baseCostPrice / risk : 0;

  // Strictly causal future 15M bars: bar OPEN timestamp >= decisionCloseTs
  // (Since decisionCloseTs = signalBarOpenTs + 15m, the very next bar opens at decisionCloseTs!)
  let startIdx = 0;
  let lo = 0;
  let hi = all15m.length - 1;
  startIdx = all15m.length;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (all15m[mid].timestamp >= decisionCloseTs) {
      startIdx = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  let entryIdx = -1;
  let marketBars = 0;
  for (let i = startIdx; i < all15m.length; i++) {
    const c = all15m[i];
    if (isWeekend(c.timestamp)) continue;
    marketBars++;
    if (marketBars > entryWindowBars) {
      return {
        status: 'EXPIRED',
        filled: false,
        fillUncertainShallowTouch: false,
        sameCandleCollision: false,
        entryTimestamp: null,
        exitTimestamp: c.timestamp + BAR_15M_MS,
        entryDelayBars: null,
        holdingBars: null,
        entryPrice,
        stopPrice,
        riskDistance: risk,
        grossR_PlanB_PartialBE: 0,
        grossR_PlanA_Pure2R: 0,
        baseCostR: 0,
        mfeR: 0,
        maeR: 0,
      };
    }

    const stopPrior = isLong
      ? (c.open <= stopPrice || (c.low <= stopPrice && c.open < entryPrice))
      : (c.open >= stopPrice || (c.high >= stopPrice && c.open > entryPrice));
    if (stopPrior) {
      return {
        status: 'CANCELLED_PRIOR_SL',
        filled: false,
        fillUncertainShallowTouch: false,
        sameCandleCollision: false,
        entryTimestamp: null,
        exitTimestamp: c.timestamp + BAR_15M_MS,
        entryDelayBars: null,
        holdingBars: null,
        entryPrice,
        stopPrice,
        riskDistance: risk,
        grossR_PlanB_PartialBE: 0,
        grossR_PlanA_Pure2R: 0,
        baseCostR: 0,
        mfeR: 0,
        maeR: 0,
      };
    }

    if (c.low <= entryPrice && c.high >= entryPrice) {
      if (requireReaction && isSliceThroughCandle(direction, c, zoneLow, zoneHigh)) {
        return {
          status: 'CANCELLED_SLICE',
          filled: false,
          fillUncertainShallowTouch: false,
          sameCandleCollision: false,
          entryTimestamp: null,
          exitTimestamp: c.timestamp + BAR_15M_MS,
          entryDelayBars: null,
          holdingBars: null,
          entryPrice,
          stopPrice,
          riskDistance: risk,
          grossR_PlanB_PartialBE: 0,
          grossR_PlanA_Pure2R: 0,
          baseCostR: 0,
          mfeR: 0,
          maeR: 0,
        };
      }
      entryIdx = i;
      break;
    }
  }

  if (entryIdx < 0) {
    return {
      status: 'UNRESOLVED',
      filled: false,
      fillUncertainShallowTouch: false,
      sameCandleCollision: false,
      entryTimestamp: null,
      exitTimestamp: null,
      entryDelayBars: null,
      holdingBars: null,
      entryPrice,
      stopPrice,
      riskDistance: risk,
      grossR_PlanB_PartialBE: 0,
      grossR_PlanA_Pure2R: 0,
      baseCostR: 0,
      mfeR: 0,
      maeR: 0,
    };
  }

  const entryBar = all15m[entryIdx];
  const penetration = isLong ? entryPrice - entryBar.low : entryBar.high - entryPrice;
  const fillUncertainShallowTouch = penetration < 0.5 * baseCostPrice;
  const entryDelayBars = entryIdx - startIdx + 1;

  // Check entry candle stop-first collision
  const entrySlHit = isLong ? entryBar.low <= stopPrice : entryBar.high >= stopPrice;
  const entryTp2Hit = isLong ? entryBar.high >= tp2Price : entryBar.low <= tp2Price;
  if (entrySlHit) {
    return {
      status: 'SL',
      filled: true,
      fillUncertainShallowTouch,
      sameCandleCollision: entryTp2Hit,
      entryTimestamp: entryBar.timestamp,
      exitTimestamp: entryBar.timestamp + BAR_15M_MS,
      entryDelayBars,
      holdingBars: 0,
      entryPrice,
      stopPrice,
      riskDistance: risk,
      grossR_PlanB_PartialBE: -1.0,
      grossR_PlanA_Pure2R: -1.0,
      baseCostR,
      mfeR: 0,
      maeR: 1.0,
    };
  }

  let mfe = 0;
  let mae = 0;
  let tp1Armed = false;
  let pure2RDone: number | null = null;
  let partialBEDone: { status: 'TP2_FULL' | 'TP1_BE' | 'SL'; r: number; exitTs: number; holdBars: number; collision: boolean } | null = null;
  let anyCollision = false;

  const limitIdx = Math.min(all15m.length, entryIdx + 1 + maxHoldBars);
  for (let j = entryIdx + 1; j < limitIdx; j++) {
    const b = all15m[j];
    const fav = isLong ? Math.max(0, (b.high - entryPrice) / risk) : Math.max(0, (entryPrice - b.low) / risk);
    const adv = isLong ? Math.max(0, (entryPrice - b.low) / risk) : Math.max(0, (b.high - entryPrice) / risk);
    if (fav > mfe) mfe = fav;
    if (adv > mae) mae = adv;

    const hitOrigSl = isLong ? b.low <= stopPrice : b.high >= stopPrice;
    const hitTp1 = isLong ? b.high >= tp1Price : b.low <= tp1Price;
    const hitTp2 = isLong ? b.high >= tp2Price : b.low <= tp2Price;
    const hitBe = isLong ? b.low <= entryPrice : b.high >= entryPrice;

    // Pure 2R tracker (Plan A)
    if (pure2RDone === null) {
      if (hitOrigSl && hitTp2) anyCollision = true;
      if (hitOrigSl) pure2RDone = -1.0;
      else if (hitTp2) pure2RDone = 2.0;
    }

    // Weighted Partial 50% TP1@1R + BE, 50% TP2@2R tracker (Plan B, STOP_LOSS_FIRST)
    if (partialBEDone === null) {
      if (!tp1Armed) {
        if (hitOrigSl && (hitTp1 || hitTp2)) anyCollision = true;
        if (hitOrigSl) {
          partialBEDone = { status: 'SL', r: -1.0, exitTs: b.timestamp + BAR_15M_MS, holdBars: j - entryIdx, collision: hitTp1 || hitTp2 };
        } else if (hitTp2) {
          // Reached both +1R and +2R on same bar without hitting original SL -> 0.5*1R + 0.5*2R = +1.5R
          partialBEDone = { status: 'TP2_FULL', r: 1.5, exitTs: b.timestamp + BAR_15M_MS, holdBars: j - entryIdx, collision: false };
        } else if (hitTp1) {
          tp1Armed = true; // Next bar onwards stop is at entryPrice (BE)
        }
      } else {
        if (hitBe && hitTp2) anyCollision = true;
        // Stop-loss first -> BE triggers first on collision!
        if (hitBe) {
          partialBEDone = { status: 'TP1_BE', r: 0.5, exitTs: b.timestamp + BAR_15M_MS, holdBars: j - entryIdx, collision: hitTp2 };
        } else if (hitTp2) {
          partialBEDone = { status: 'TP2_FULL', r: 1.5, exitTs: b.timestamp + BAR_15M_MS, holdBars: j - entryIdx, collision: false };
        }
      }
    }

    if (pure2RDone !== null && partialBEDone !== null) break;
  }

  const lastBar = all15m[Math.max(entryIdx, limitIdx - 1)];
  const markR = Math.max(-1.0, Math.min(2.0, (isLong ? lastBar.close - entryPrice : entryPrice - lastBar.close) / risk));

  const finalPlanA = pure2RDone !== null ? pure2RDone : markR;
  const finalPlanB = partialBEDone !== null
    ? partialBEDone.r
    : (tp1Armed ? 0.5 + 0.5 * Math.max(0, markR) : markR);
  const finalStatus = partialBEDone !== null ? partialBEDone.status : 'TIME_EXIT';
  const exitTs = partialBEDone !== null ? partialBEDone.exitTs : lastBar.timestamp + BAR_15M_MS;
  const holdBars = partialBEDone !== null ? partialBEDone.holdBars : (limitIdx - 1 - entryIdx);

  return {
    status: finalStatus,
    filled: true,
    fillUncertainShallowTouch,
    sameCandleCollision: anyCollision,
    entryTimestamp: entryBar.timestamp,
    exitTimestamp: exitTs,
    entryDelayBars,
    holdingBars: holdBars,
    entryPrice,
    stopPrice,
    riskDistance: risk,
    grossR_PlanB_PartialBE: finalPlanB,
    grossR_PlanA_Pure2R: finalPlanA,
    baseCostR,
    mfeR: mfe,
    maeR: mae,
  };
}

/**
 * Controlled Ablation Candidate Evaluator:
 * Evaluates 15M POIs at `analysisCloseTs` using the exact same primitive detectors as `server/pipeline.ts`
 * while allowing single-factor toggling for H1, H2, H3, and H4!
 */
interface AblationFlags {
  id: string;
  requireHtfAlignment: boolean;         // H1: true (4H+1H aligned) vs false (15M event direction sets tradeDirection regardless of 4H/1H)
  pdMode: 'production' | 'strict_no_cont_override' | 'off'; // H2
  sweepMode: 'production' | 'require_on_both' | 'off_on_both'; // H3
  freshnessAndDedup: boolean;           // H4: true (48h TTL, <=1 test, impulse & family guard) vs false (no TTL, up to 5 tests, no family/impulse guard)
}

function evaluateControlledArmStep(
  symbol: Symbol,
  candleStore: BoundedResearchCandleStore,
  notifiedStore: InMemoryNotifiedStore,
  familyGuard: SetupFamilyGuard,
  analysisCloseTs: number,
  flags: AblationFlags
): Array<{
  signalId: string;
  familyId: string;
  symbol: Symbol;
  direction: 'long' | 'short';
  poiType: 'OB' | 'FVG';
  setupType: 'REVERSAL' | 'CONTINUATION';
  hasSweep: boolean;
  poiTestCount: number;
  poiAgeHours: number;
  grade: string;
  score: number;
  zoneLow: number;
  zoneHigh: number;
  decisionCloseTs: number;
  bias4H: string;
  bias1H: string;
  pd4H: string;
  pd1H: string;
  pd15M: string;
}> {
  const c4h = filterClosedCandles(candleStore.getCandles(symbol, '4h') as unknown as Candle[], BAR_4H_MS, analysisCloseTs);
  const c1h = filterClosedCandles(candleStore.getCandles(symbol, '1h') as unknown as Candle[], BAR_1H_MS, analysisCloseTs);
  const c15m = filterClosedCandles(candleStore.getCandles(symbol, '15m') as unknown as Candle[], BAR_15M_MS, analysisCloseTs);
  if (c4h.length < 15 || c1h.length < 15 || c15m.length < 15) return [];

  const swings4H = detectSwings(c4h);
  const struct4H = detectStructure(c4h, swings4H);
  const bias4H = struct4H.currentTrend;
  const pd4H = calculatePremiumDiscount(c4h, swings4H, c4h.length - 1);

  const swings1H = detectSwings(c1h);
  const struct1H = detectStructure(c1h, swings1H);
  const bias1H = struct1H.currentTrend;
  const pd1H = calculatePremiumDiscount(c1h, swings1H, c1h.length - 1);

  if (flags.requireHtfAlignment && bias4H !== 'bullish' && bias4H !== 'bearish') {
    return [];
  }

  const swings15m = detectSwings(c15m);
  const struct15m = detectStructure(c15m, swings15m);
  const lastIdx15 = c15m.length - 1;
  const pd15M = calculatePremiumDiscount(c15m, swings15m, lastIdx15);
  const valCandle = c15m[lastIdx15];
  const curMarketOpenTs = valCandle.timestamp;

  const obs = detectAllOrderBlocks(c15m, struct15m.events);
  const fvgs = detectAllFVGs(c15m, struct15m.events, symbol, '15m');
  const obs1H = detectAllOrderBlocks(c1h, struct1H.events);
  const fvgs1H = detectAllFVGs(c1h, struct1H.events, symbol, '1h');

  const rangeStates = c15m.map((_, idx) => calculateRange(c15m, swings15m, struct15m, idx));
  const sweeps = mergeSweepEvents(
    detectSweeps(c15m, rangeStates, symbol, '15m'),
    detectSwingSweeps(c15m, swings15m, symbol, '15m')
  );
  const marketRegime = detectMarketRegime(c1h);
  const sweeps4H = detectSwingSweeps(c4h, swings4H, symbol, '4h');

  // Compute ATR14 in pips
  let atrPips: number | null = null;
  if (lastIdx15 >= 1) {
    const st = Math.max(1, lastIdx15 - 13);
    let s = 0;
    let cnt = 0;
    for (let k = st; k <= lastIdx15; k++) {
      const pc = c15m[k - 1].close;
      s += Math.max(c15m[k].high - c15m[k].low, Math.abs(c15m[k].high - pc), Math.abs(c15m[k].low - pc));
      cnt++;
    }
    if (cnt > 0) atrPips = s / cnt / getPipSize(symbol);
  }

  type RawItem = { poiType: 'OB' | 'FVG'; poi: OrderBlock | FVG; low: number; high: number; formedTs: number };
  const rawItems: RawItem[] = [
    ...obs.map(ob => ({ poiType: 'OB' as const, poi: ob, low: ob.low, high: ob.high, formedTs: c15m[ob.formedAtIndex].timestamp })),
    ...fvgs.map(f => ({ poiType: 'FVG' as const, poi: f, low: f.gapLow, high: f.gapHigh, formedTs: c15m[f.middleCandleIndex].timestamp })),
  ];

  const rawCandidates: NotificationCandidate[] = [];

  for (const item of rawItems) {
    const ev = item.poi.relatedEvent;
    const tradeDirection: 'long' | 'short' = ev.direction === 'bullish' ? 'long' : 'short';

    if (flags.requireHtfAlignment) {
      const htfDir = bias4H === 'bullish' ? 'long' : 'short';
      if (tradeDirection !== htfDir) continue;
    }

    // H4: POI TTL
    if (flags.freshnessAndDedup && curMarketOpenTs - item.formedTs > MAX_POI_AGE_MS) {
      continue;
    }

    const uniqueKey = createSignalId({
      pair: symbol,
      timeframe: '15m',
      poiType: item.poiType,
      formedTimestamp: item.formedTs,
      eventTimestamp: ev.breakTimestamp,
    });
    const pip = symbol.includes('JPY') ? 0.01 : 0.0001;
    const dedupeKey = `POI:${symbol}:${tradeDirection}:${item.poiType}:${item.formedTs}:${Math.round(item.low / pip)}-${Math.round(item.high / pip)}`;

    if (notifiedStore.hasBeenNotified(uniqueKey) || notifiedStore.hasBeenNotified(dedupeKey)) continue;
    if (flags.freshnessAndDedup && notifiedStore.hasImpulseOrNewerBeenNotified(symbol, ev.breakTimestamp, tradeDirection)) continue;
    if (flags.freshnessAndDedup && notifiedStore.isSymbolInCooldown(symbol, curMarketOpenTs)) continue;

    // Displacement
    const leg = findDisplacementLeg(c15m, ev);
    const dq = scoreDisplacementQuality(c15m, leg, symbol, '15m');
    if (dq === null || dq.gradePoints < getMinimumDisplacementGradePoints()) continue;

    // Distance & Box Noise Guards (shared across all arms)
    if (isDistanceExcessive(symbol, valCandle.close, item.low, item.high)) continue;
    if (isBoxTooNarrow(symbol, item.low, item.high, atrPips)) continue;
    if (isRiskBelowAtrNoiseFloor(symbol, tradeDirection, item.low, item.high, atrPips)) continue;

    // Invalidation (broken POIs must always be rejected unless testing zombie bug; keep broken-zone check active, toggle stale reversed-15m in H4)
    const tol = getPipSize(symbol);
    if (
      isPoiInvalidated(tradeDirection, item.low, item.high, valCandle.close, tol) ||
      isPoiHistoricallyInvalidated(tradeDirection, item.low, item.high, c15m, ev.breakCandleIndex + 1, lastIdx15, tol)
    ) {
      continue;
    }
    if (flags.freshnessAndDedup && isStaleWithReversed15mTrend(tradeDirection, struct15m.currentTrend, ev.breakTimestamp, curMarketOpenTs)) {
      continue;
    }

    let modelState = determineModel(struct15m, sweeps, lastIdx15, ev);
    const hasActualSweep = modelState.triggeringSweep !== null;

    // H3: Sweep control
    if (flags.sweepMode === 'require_on_both') {
      if (!hasActualSweep) continue;
    } else if (flags.sweepMode === 'off_on_both') {
      if (modelState.model === 'none' && ev.type === 'CHoCH') {
        // Allow CHoCH without sweep in H3_OFF arm!
        modelState = {
          model: 'model1_reversal',
          regime: struct15m.currentTrend,
          triggeringSweep: sweeps[0] ?? ({ type: tradeDirection === 'long' ? 'sweep_low' : 'sweep_high', candleIndex: ev.breakCandleIndex, timestamp: ev.breakTimestamp, sweptLevel: item.low } as any),
          triggeringBOS: null,
        };
      }
    }

    const poiTestRes = item.poiType === 'OB'
      ? countOBTests(c15m, item.poi as OrderBlock, lastIdx15)
      : countFVGTests(c15m, item.poi as FVG, lastIdx15);

    const effectiveTestCountForGrade = flags.freshnessAndDedup ? poiTestRes.testCount : Math.min(poiTestRes.testCount, 1);

    const liquidityMagnet = resolveDisplayLiquidityMagnet(swings15m, valCandle.close, tradeDirection, symbol, c15m, lastIdx15, swings1H, c1h, c1h.length - 1);
    const opposingObstacle = detectOpposingObstacle({
      symbol,
      tradeDirection,
      entryZone: { low: item.low, high: item.high },
      activeOrderBlocks15m: obs,
      activeFVGs15m: fvgs,
      activeOrderBlocks1h: obs1H,
      activeFVGs1h: fvgs1H,
      candles15m: c15m,
      candles1h: c1h,
      currentIndex15m: lastIdx15,
      currentIndex1h: c1h.length - 1,
    });

    const fresh4hSweep = findFresh4hExternalSweep(sweeps4H, tradeDirection, curMarketOpenTs);
    const approachVel = evaluateApproachVelocity(c15m, lastIdx15, tradeDirection, item.low, item.high, symbol, atrPips);
    if (approachVel.isHighKineticEnergy && !fresh4hSweep) continue;
    if (marketRegime.regime === 'EXPANSION_LIQUIDATION' && !fresh4hSweep) continue;

    const runway = evaluateLiquidityRunway(symbol, tradeDirection, { low: item.low, high: item.high }, liquidityMagnet, opposingObstacle, { atr15mPips: atrPips });
    if (!runway.allowed) continue;

    const inducement = detectInducementMagnet(swings15m, { low: item.low, high: item.high }, tradeDirection, symbol, c15m, lastIdx15, { atr15mPips: atrPips });
    if (inducement && inducement.isActive) continue;

    // Effective HTF & PD inputs for calculateGrade depending on H1 / H2 ablation flags
    const alignedBias: 'bullish' | 'bearish' = tradeDirection === 'long' ? 'bullish' : 'bearish';
    const idealPdStatus: 'discount' | 'premium' = tradeDirection === 'long' ? 'discount' : 'premium';

    const effBias4H = flags.requireHtfAlignment ? bias4H : alignedBias;
    const effBias1H = flags.requireHtfAlignment ? bias1H : alignedBias;

    let effPd4H = pd4H;
    let effPd1H = pd1H;
    let effPd15M = pd15M;
    let allowContPD = shouldAllowTrendContinuationPD(symbol, tradeDirection, effBias4H, effBias1H, pd15M, modelState, dq, pd1H, {
      structureEvents4H: struct4H.events,
      structureEvents1H: struct1H.events,
      currentTrend15m: struct15m.currentTrend,
      poiStructureEventType: ev.type,
      opposingObstacle,
    });

    if (flags.pdMode === 'strict_no_cont_override') {
      allowContPD = false;
      // Also enforce strict ideal/eq on 1H & 15M (no buying in 1H or 15M premium)
      const opp1H = (tradeDirection === 'long' && pd1H.status === 'premium') || (tradeDirection === 'short' && pd1H.status === 'discount');
      const opp15M = (tradeDirection === 'long' && pd15M.status === 'premium') || (tradeDirection === 'short' && pd15M.status === 'discount');
      if (opp1H || opp15M) continue;
    } else if (flags.pdMode === 'off') {
      effPd4H = { ...pd4H, status: idealPdStatus };
      effPd1H = { ...pd1H, status: idealPdStatus };
      effPd15M = { ...pd15M, status: idealPdStatus };
      allowContPD = true;
    }

    const gradeInput: GradeInput = {
      tradeDirection,
      bias4H: effBias4H,
      pd4H: effPd4H,
      bias1H: effBias1H,
      has15mEvent: ev.breakCandleIndex >= 0 && ev.breakCandleIndex <= lastIdx15,
      displacementQuality15m: dq,
      modelState,
      poiTestResultForSweep: modelState.model === 'model1_reversal'
        ? (modelState.triggeringSweep ? { ...poiTestRes, testCount: Math.max(1, poiTestRes.testCount) } : poiTestRes)
        : null,
      poiTimeframe: '15m',
      poiTestCount: effectiveTestCountForGrade,
      pd1H: effPd1H,
      pd15M: effPd15M,
      liquidityMagnet,
      opposingObstacle,
      allowTrendContinuationPD: allowContPD,
    };

    const gradeRes = calculateGrade(gradeInput);
    if (!gradeRes.entryAllowed) continue;
    if (item.poiType === 'FVG' && gradeRes.totalScore < 7) continue;

    // Replicate SetupQualityRules V2 check on effective context
    if (flags.requireHtfAlignment && effBias4H !== effBias1H) {
      // V2 HTF_ALIGNMENT_MIXED caps grade at B+, blocking V2 admission!
      continue;
    }
    if (flags.pdMode !== 'off') {
      const both1h15mOpp =
        (tradeDirection === 'long' && pd1H.status === 'premium' && pd15M.status === 'premium') ||
        (tradeDirection === 'short' && pd1H.status === 'discount' && pd15M.status === 'discount');
      if (both1h15mOpp) continue;
      const single15mOppWithout1hIdeal =
        (tradeDirection === 'long' && pd15M.status === 'premium' && pd1H.status !== 'discount') ||
        (tradeDirection === 'short' && pd15M.status === 'discount' && pd1H.status !== 'premium');
      if (single15mOppWithout1hIdeal) continue;
    }
    if (flags.sweepMode !== 'off_on_both' && ev.type === 'CHoCH' && !hasActualSweep) {
      continue;
    }

    rawCandidates.push({
      symbol,
      tradeDirection,
      poiType: item.poiType,
      poi: item.poi,
      gradeResult: gradeRes,
      uniqueKey,
      dedupeKey,
      signalId: uniqueKey,
      signalContext: createSignalContext({
        signalId: uniqueKey,
        pair: symbol,
        direction: tradeDirection,
        timeframe: '15m',
        grade: gradeRes.grade,
        score: gradeRes.totalScore,
        timestamp: ev.breakTimestamp,
        lifecycleStates: ['DETECTED', 'GRADED'],
      }),
      currentPrice: valCandle.close,
      marketDataTimestamp: curMarketOpenTs,
      poiFormedTimestamp: item.formedTs,
      poiTimeframe: '15m',
      validationClosePrice: valCandle.close,
      validationCloseTimestamp: curMarketOpenTs,
      bias4H: effBias4H,
      bias1H: effBias1H,
      poiTestCount: poiTestRes.testCount,
      pd4H: (pd4H.status === 'premium' || pd4H.status === 'discount') ? pd4H.status : 'eq',
      pd1H: (pd1H.status === 'premium' || pd1H.status === 'discount') ? pd1H.status : 'eq',
      pd15M: (pd15M.status === 'premium' || pd15M.status === 'discount') ? pd15M.status : 'eq',
      liquidityMagnet,
      opposingObstacle,
      inducementMagnet: inducement,
      modelState,
      approachVelocity: approachVel,
      allowTrendContinuationPD: allowContPD,
      triggerCandle: valCandle,
      atr15mPips: atrPips,
    });
  }

  const consolidated = flags.freshnessAndDedup ? consolidateCandidates(rawCandidates) : rawCandidates;
  const accepted: Array<any> = [];

  for (const cand of consolidated) {
    const keys = [cand.uniqueKey, cand.dedupeKey].filter((k): k is string => Boolean(k));
    if (!notifiedStore.reservePending(keys)) continue;

    if (flags.freshnessAndDedup) {
      const fam = familyGuard.shouldAllow(cand, analysisCloseTs);
      if (!fam.allowed) continue;
    }

    // For strict production parity on B0, also run SignalValidationGate (with marketDataTimestamp aligned to Date.now() to avoid wall-clock staleness check!)
    if (flags.id === 'B0_PRODUCTION') {
      const candForGate: NotificationCandidate = { ...cand, marketDataTimestamp: Date.now() - 60_000 };
      const execPipe = runRuntimeExecutionPipeline(candForGate, new NoopSignalRepository());
      const gate = evaluateSignalValidationGate(candForGate, execPipe);
      if (gate.validationDecision === 'FAIL') {
        for (const k of keys) notifiedStore.clearPending(k);
        continue;
      }
    }

    if (flags.freshnessAndDedup) {
      familyGuard.recordNotification(cand, analysisCloseTs);
      notifiedStore.recordSymbolNotification(symbol, cand.marketDataTimestamp ?? analysisCloseTs);
    }

    const zLow = cand.poiType === 'OB' ? (cand.poi as OrderBlock).low : (cand.poi as FVG).gapLow;
    const zHigh = cand.poiType === 'OB' ? (cand.poi as OrderBlock).high : (cand.poi as FVG).gapHigh;

    accepted.push({
      signalId: cand.uniqueKey,
      familyId: `${symbol}:${cand.tradeDirection}:${cand.poi.relatedEvent.breakTimestamp}`,
      symbol,
      direction: cand.tradeDirection,
      poiType: cand.poiType,
      setupType: cand.poi.relatedEvent.type === 'CHoCH' ? 'REVERSAL' : 'CONTINUATION',
      hasSweep: Boolean(cand.modelState?.triggeringSweep),
      poiTestCount: cand.poiTestCount,
      poiAgeHours: Number(((analysisCloseTs - cand.poiFormedTimestamp) / 3600_000).toFixed(2)),
      grade: cand.gradeResult.grade,
      score: cand.gradeResult.totalScore,
      zoneLow: zLow,
      zoneHigh: zHigh,
      decisionCloseTs: analysisCloseTs,
      bias4H: String(bias4H),
      bias1H: String(bias1H),
      pd4H: String(pd4H.status),
      pd1H: String(pd1H.status),
      pd15M: String(pd15M.status),
    });
  }

  return accepted;
}

/**
 * Exact unmodified `runPipeline` runner for:
 *  - Mode 1: `BUGGY_OPEN_TS` (`replayTimestamp = candle.timestamp`, matching existing `HistoricalMarketReplay`)
 *  - Mode 2: `CAUSAL_CLOSE_TS` (`replayTimestamp = candle.timestamp + 15m` + `SetupFamilyGuard` + `SignalValidationGate`)
 */
function runExactProductionPipelineAudit(
  datasets: Record<string, { c15m: StoredCandle[]; c1h: StoredCandle[]; c4h: StoredCandle[] }>,
  useCausalCloseTs: boolean,
  applyPollerGuards: boolean
) {
  const records: any[] = [];
  for (const sym of SYMBOLS_1Y) {
    const ds = datasets[sym];
    const store = new BoundedResearchCandleStore(sym, ds.c15m, ds.c1h, ds.c4h);
    const notified = new InMemoryNotifiedStore(true, true);
    const familyGuard = new SetupFamilyGuard({ dataDir: undefined });

    for (const bar of ds.c15m) {
      if (bar.timestamp < START_1Y_MS || bar.timestamp > END_1Y_MS) continue;
      store.setCutoffOpenTimestamp(bar.timestamp);
      const decisionTs = useCausalCloseTs ? bar.timestamp + BAR_15M_MS : bar.timestamp;

      const mw = evaluateHardMarketWindow(new Date(bar.timestamp), sym);
      if (!mw.active) continue;
      const kz = evaluateKillzoneFilter(new Date(bar.timestamp), sym);
      if (!kz.active) continue;

      const cands = runPipeline(sym, store, notified, decisionTs);
      for (const cand of cands) {
        const keys = [cand.uniqueKey, cand.dedupeKey].filter((k): k is string => Boolean(k));
        if (!notified.reservePending(keys)) continue;

        if (applyPollerGuards) {
          const fam = familyGuard.shouldAllow(cand, decisionTs);
          if (!fam.allowed) continue;

          const candForGate: NotificationCandidate = { ...cand, marketDataTimestamp: Date.now() - 60_000 };
          const execPipe = runRuntimeExecutionPipeline(candForGate, new NoopSignalRepository());
          const gate = evaluateSignalValidationGate(candForGate, execPipe);
          if (gate.validationDecision === 'FAIL') {
            for (const k of keys) notified.clearPending(k);
            continue;
          }
          familyGuard.recordNotification(cand, decisionTs);
          notified.recordSymbolNotification(sym, bar.timestamp);
        }

        const zLow = cand.poiType === 'OB' ? (cand.poi as OrderBlock).low : (cand.poi as FVG).gapLow;
        const zHigh = cand.poiType === 'OB' ? (cand.poi as OrderBlock).high : (cand.poi as FVG).gapHigh;
        const causalClose = bar.timestamp + BAR_15M_MS;

        const simMid = simulate15mExecution(sym, cand.tradeDirection, zLow, zHigh, causalClose, ds.c15m, 'midpoint');
        const simTouch = simulate15mExecution(sym, cand.tradeDirection, zLow, zHigh, causalClose, ds.c15m, 'zone_touch');

        records.push({
          signalId: cand.uniqueKey,
          familyId: `${sym}:${cand.tradeDirection}:${cand.poi.relatedEvent.breakTimestamp}`,
          symbol: sym,
          direction: cand.tradeDirection,
          poiType: cand.poiType,
          setupType: cand.poi.relatedEvent.type === 'CHoCH' ? 'REVERSAL' : 'CONTINUATION',
          hasSweep: Boolean(cand.modelState?.triggeringSweep),
          poiTestCount: cand.poiTestCount,
          poiAgeHours: Number(((causalClose - cand.poiFormedTimestamp) / 3600_000).toFixed(2)),
          grade: cand.gradeResult.grade,
          score: cand.gradeResult.totalScore,
          barOpenTs: bar.timestamp,
          decisionCloseTs: causalClose,
          split: causalClose < TRAIN_END_MS ? 'TRAIN' : causalClose < VAL_END_MS ? 'VAL' : 'OOS',
          bias4H: cand.bias4H,
          bias1H: cand.bias1H,
          pd4H: cand.pd4H,
          pd1H: cand.pd1H,
          pd15M: cand.pd15M ?? 'eq',
          midpoint: simMid,
          zoneTouch: simTouch,
        });
      }
    }
  }
  return records;
}

function runUsdcad1mHypothesisH5(
  dsUsdcad: { c15m: StoredCandle[]; c1h: StoredCandle[]; c4h: StoredCandle[] },
  candles1m: StoredCandle[]
) {
  const first1m = candles1m[0].timestamp;
  const last1m = candles1m[candles1m.length - 1].timestamp;
  const sym: Symbol = 'USDCAD';

  // Run both production B0 and relaxed-candidate pool on USDCAD in the 1M coverage window [2026-07-13 .. 2026-10-13]
  const modes: Array<{ name: string; flags: AblationFlags }> = [
    {
      name: 'PRODUCTION_CANDIDATES',
      flags: { id: 'B0_PRODUCTION', requireHtfAlignment: true, pdMode: 'production', sweepMode: 'production', freshnessAndDedup: true },
    },
    {
      name: 'BROAD_15M_STRUCTURAL_CANDIDATES',
      flags: { id: 'BROAD_H5', requireHtfAlignment: false, pdMode: 'off', sweepMode: 'off_on_both', freshnessAndDedup: true },
    },
  ];

  const out: Record<string, any[]> = {};

  for (const m of modes) {
    const store = new BoundedResearchCandleStore(sym, dsUsdcad.c15m, dsUsdcad.c1h, dsUsdcad.c4h);
    const notified = new InMemoryNotifiedStore(true, true);
    const familyGuard = new SetupFamilyGuard({ dataDir: undefined });
    const rows: any[] = [];

    for (const bar of dsUsdcad.c15m) {
      const closeTs = bar.timestamp + BAR_15M_MS;
      if (closeTs < first1m || closeTs > last1m - 24 * 3600_000) continue;
      store.setCutoffOpenTimestamp(bar.timestamp);
      const mw = evaluateHardMarketWindow(new Date(bar.timestamp), sym);
      if (!mw.active) continue;
      const kz = evaluateKillzoneFilter(new Date(bar.timestamp), sym);
      if (!kz.active) continue;

      const cands = evaluateControlledArmStep(sym, store, notified, familyGuard, closeTs, m.flags);
      for (const c of cands) {
        const sim15Mid = simulate15mExecution(sym, c.direction, c.zoneLow, c.zoneHigh, closeTs, dsUsdcad.c15m, 'midpoint');

        // Strictly causal 1M slice: ONLY 1M bars opening AT OR AFTER `closeTs` (never inside the 15M signal candle!)
        let idx1m = candles1m.findIndex(x => x.timestamp >= closeTs);
        const future1m = idx1m >= 0 ? candles1m.slice(idx1m, idx1m + 24 * 60) : [];

        // 1. Evaluate 1M Unicorn Sniper (cohort `ONE_MINUTE_UNICORN_SNIPER`)
        const uni = evaluate1mUnicornSniperEntry({
          direction: c.direction,
          zoneLow: c.zoneLow,
          zoneHigh: c.zoneHigh,
          symbol: sym,
          candles1m: future1m,
          maxWait1mBars: 180,
          requireFullUnicorn: false,
        });

        let uniStatus = uni.reason;
        let uniFilled = false;
        let uniGrossR_PlanB = 0;
        let uniBaseCostR = 0;
        if (uni.confirmed && uni.filledBarIndex !== null && uni.entryPrice && uni.stopLoss && uni.riskDistance) {
          uniFilled = true;
          const isLong = c.direction === 'long';
          const entry = uni.entryPrice;
          const sl = uni.stopLoss;
          const risk = uni.riskDistance;
          const tp1 = isLong ? entry + risk * 1.0 : entry - risk * 1.0;
          const tp2 = isLong ? entry + risk * 2.0 : entry - risk * 2.0; // Matched 2R target for fair comparison!
          uniBaseCostR = getBaseRoundTripCostPrice(sym, entry) / risk;

          let tp1Hit = false;
          let done = false;
          for (let k = uni.filledBarIndex + 1; k < future1m.length; k++) {
            const b = future1m[k];
            if (!tp1Hit) {
              const hitSl = isLong ? b.low <= sl : b.high >= sl;
              const hit1 = isLong ? b.high >= tp1 : b.low <= tp1;
              const hit2 = isLong ? b.high >= tp2 : b.low <= tp2;
              if (hitSl) { uniStatus = 'SL'; uniGrossR_PlanB = -1.0; done = true; break; }
              if (hit2) { uniStatus = 'TP2_FULL'; uniGrossR_PlanB = 1.5; done = true; break; }
              if (hit1) tp1Hit = true;
            } else {
              const hitBe = isLong ? b.low <= entry : b.high >= entry;
              const hit2 = isLong ? b.high >= tp2 : b.low <= tp2;
              if (hitBe) { uniStatus = 'TP1_BE'; uniGrossR_PlanB = 0.5; done = true; break; }
              if (hit2) { uniStatus = 'TP2_FULL'; uniGrossR_PlanB = 1.5; done = true; break; }
            }
          }
          if (!done) {
            const lastC = future1m[future1m.length - 1]?.close ?? entry;
            const mr = Math.max(-1, Math.min(2, (isLong ? lastC - entry : entry - lastC) / risk));
            uniStatus = tp1Hit ? 'TP1_BE' : 'TIME_EXIT';
            uniGrossR_PlanB = tp1Hit ? 0.5 : mr;
          }
        }

        // 2. Evaluate UserShadowStateMachine (1M CHoCH + Displacement + Fib 0.50 + RR>=2 guard)
        const pipSz = getPipSize(sym);
        const mid = (c.zoneLow + c.zoneHigh) / 2;
        const defaultTarget = c.direction === 'long' ? mid + Math.max((c.zoneHigh - c.zoneLow) * 3, 25 * pipSz) : mid - Math.max((c.zoneHigh - c.zoneLow) * 3, 25 * pipSz);
        const sm = new UserShadowStateMachine({
          signalId: c.signalId,
          symbol: sym,
          direction: c.direction,
          poiType: c.poiType,
          zoneLow: c.zoneLow,
          zoneHigh: c.zoneHigh,
          targetLiquidityPrice: defaultTarget,
          pipSize: pipSz,
          createdAtMs: closeTs,
        });
        // Interleave causal 15m and 1m bars after closeTs
        const fut15 = dsUsdcad.c15m.filter(x => x.timestamp >= closeTs && x.timestamp < closeTs + 24 * 3600_000);
        let p15 = 0;
        for (const m1 of future1m) {
          while (p15 < fut15.length && fut15[p15].timestamp + BAR_15M_MS <= m1.timestamp + 60_000) {
            sm.notify15mCandle(fut15[p15]);
            p15++;
          }
          sm.processCandle(m1);
          if (sm.isTerminal()) break;
        }
        const snap = sm.getSnapshot();
        const smFilled = snap.entryPrice !== null && (snap.phase === 'CLOSED' || snap.phase === 'OPEN');
        const smBaseCostR = (smFilled && snap.entryPrice && snap.riskDistance)
          ? getBaseRoundTripCostPrice(sym, snap.entryPrice) / snap.riskDistance
          : 0;

        rows.push({
          signalId: c.signalId,
          decisionCloseTs: closeTs,
          direction: c.direction,
          poiType: c.poiType,
          midpoint15m: sim15Mid,
          unicorn1m: {
            filled: uniFilled,
            status: uniStatus,
            grossR_PlanB: uniGrossR_PlanB,
            baseCostR: uniBaseCostR,
          },
          userShadow1m: {
            filled: smFilled,
            phase: snap.phase,
            outcome: snap.outcome,
            grossR: snap.realizedR,
            baseCostR: smBaseCostR,
          },
        });
      }
    }
    out[m.name] = rows;
  }
  return out;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  console.log('Loading 9-symbol 1-year OHLC datasets from read-only source...');
  const datasets: Record<string, { c15m: StoredCandle[]; c1h: StoredCandle[]; c4h: StoredCandle[] }> = {};
  for (const sym of SYMBOLS_1Y) {
    datasets[sym] = {
      c15m: JSON.parse(fs.readFileSync(path.join(REPLAY_1Y_DIR, `${sym}_15m.json`), 'utf8')),
      c1h: JSON.parse(fs.readFileSync(path.join(REPLAY_1Y_DIR, `${sym}_1h.json`), 'utf8')),
      c4h: JSON.parse(fs.readFileSync(path.join(REPLAY_1Y_DIR, `${sym}_4h.json`), 'utf8')),
    };
  }

  if (CT_PHASE === 'all' || CT_PHASE === 'replay') {
  console.log('1/4 Running Replay Off-By-One Timestamp Audit (buggy_open_ts vs causal_close_ts)...');
  const buggyReplayRaw = (!CT_REPLAY_MODE || CT_REPLAY_MODE === 'buggy')
    ? runExactProductionPipelineAudit(datasets, false, false)
    : [];
  const causalRawNoPollerGuards = (!CT_REPLAY_MODE || CT_REPLAY_MODE === 'causal_raw')
    ? runExactProductionPipelineAudit(datasets, true, false)
    : [];
  const canonicalProductionB0 = (!CT_REPLAY_MODE || CT_REPLAY_MODE === 'canonical_b0')
    ? runExactProductionPipelineAudit(datasets, true, true)
    : [];

  fs.writeFileSync(
    path.join(OUT_DIR, `replay_audit_and_canonical_b0${CT_SYM ? '.' + CT_SYM : ''}${CT_REPLAY_MODE ? '.' + CT_REPLAY_MODE : ''}.json`),
    JSON.stringify(
      {
        buggy_open_ts_no_poller_guards: buggyReplayRaw,
        causal_close_ts_no_poller_guards: causalRawNoPollerGuards,
        canonical_production_b0_with_poller_guards: canonicalProductionB0,
      },
      null,
      2
    ),
    'utf8'
  );
  console.log(
    `   buggy_open_ts=${buggyReplayRaw.length} signals | causal_no_poller=${causalRawNoPollerGuards.length} | canonical_B0=${canonicalProductionB0.length}`
  );
  }

  if (CT_PHASE === 'all' || CT_PHASE === 'arms') {

  console.log('2/4 Running Controlled Hypothesis Arms (B0_CTRL, H1..H4)...');
  const arms: AblationFlags[] = [
    { id: 'B0_CTRL_ON', requireHtfAlignment: true, pdMode: 'production', sweepMode: 'production', freshnessAndDedup: true },
    { id: 'H1_HTF_OFF', requireHtfAlignment: false, pdMode: 'production', sweepMode: 'production', freshnessAndDedup: true },
    { id: 'H2_PD_STRICT', requireHtfAlignment: true, pdMode: 'strict_no_cont_override', sweepMode: 'production', freshnessAndDedup: true },
    { id: 'H2_PD_OFF', requireHtfAlignment: true, pdMode: 'off', sweepMode: 'production', freshnessAndDedup: true },
    { id: 'H3_SWEEP_REQUIRED_ALL', requireHtfAlignment: true, pdMode: 'production', sweepMode: 'require_on_both', freshnessAndDedup: true },
    { id: 'H3_SWEEP_OFF_ALL', requireHtfAlignment: true, pdMode: 'production', sweepMode: 'off_on_both', freshnessAndDedup: true },
    { id: 'H4_FRESH_DEDUP_OFF', requireHtfAlignment: true, pdMode: 'production', sweepMode: 'production', freshnessAndDedup: false },
  ];

  const armResults: Record<string, any[]> = {};
  for (const arm of arms) {
    if (CT_ARM && arm.id !== CT_ARM) continue;
    const t0 = Date.now();
    const rows: any[] = [];
    for (const sym of SYMBOLS_1Y) {
      const ds = datasets[sym];
      const store = new BoundedResearchCandleStore(sym, ds.c15m, ds.c1h, ds.c4h);
      const notified = new InMemoryNotifiedStore(arm.freshnessAndDedup, arm.freshnessAndDedup);
      const familyGuard = new SetupFamilyGuard({ dataDir: undefined });

      for (const bar of ds.c15m) {
        if (bar.timestamp < START_1Y_MS || bar.timestamp > END_1Y_MS) continue;
        store.setCutoffOpenTimestamp(bar.timestamp);
        const closeTs = bar.timestamp + BAR_15M_MS;

        const mw = evaluateHardMarketWindow(new Date(bar.timestamp), sym);
        if (!mw.active) continue;
        const kz = evaluateKillzoneFilter(new Date(bar.timestamp), sym);
        if (!kz.active) continue;

        const cands = evaluateControlledArmStep(sym, store, notified, familyGuard, closeTs, arm);
        for (const c of cands) {
          const simMid = simulate15mExecution(sym, c.direction, c.zoneLow, c.zoneHigh, closeTs, ds.c15m, 'midpoint');
          rows.push({
            ...c,
            split: closeTs < TRAIN_END_MS ? 'TRAIN' : closeTs < VAL_END_MS ? 'VAL' : 'OOS',
            midpoint: simMid,
          });
        }
      }
    }
    armResults[arm.id] = rows;
    console.log(`   [${arm.id}] signals=${rows.length} filled=${rows.filter(r => r.midpoint.filled).length} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }

  fs.writeFileSync(
    path.join(OUT_DIR, `hypothesis_arms_h1_h4${CT_SYM ? '.' + CT_SYM : ''}${CT_ARM ? '.' + CT_ARM : ''}.json`),
    JSON.stringify(armResults, null, 2),
    'utf8'
  );
  }

  if (CT_PHASE === 'all' || CT_PHASE === 'h5') {
  console.log('3/4 Running H5 1M Entry Confirmation on USDCAD (95,000 real 1M bars)...');
  const usdcad1m: StoredCandle[] = JSON.parse(fs.readFileSync(path.join(SOURCE_DATA_ROOT, 'USDCAD_1m.json'), 'utf8'));
  const h5Results = runUsdcad1mHypothesisH5(datasets['USDCAD'], usdcad1m);
  fs.writeFileSync(path.join(OUT_DIR, 'hypothesis_h5_usdcad_1m.json'), JSON.stringify(h5Results, null, 2), 'utf8');
  console.log(
    `   [H5 USDCAD] prod_cands=${h5Results.PRODUCTION_CANDIDATES.length}, broad_cands=${h5Results.BROAD_15M_STRUCTURAL_CANDIDATES.length}`
  );
  }
  console.log('4/4 Research engine completed cleanly.');
}

main();
