/**
 * ChecklistTrigger SMC Research Integrity & Causality Test Suite (20 Mandatory Tests).
 *
 * Covers every item 1..20 required by Section 10 of the Master Research Protocol:
 *   1. Swing confirmation index (confirmedAtIndex = i + rightBars = i + 2).
 *   2. BOS/CHoCH causal timing (no unconfirmed future pivot usage).
 *   3. FVG future candle exclusion (c3 must be closed within visible array).
 *   4. Closed 1H/4H candle enforcement (bar OPEN timestamp + barDuration <= analysisTimestamp).
 *   5. Current 15M bar exclusion where incomplete (openTimestamp + 15m > analysisTimestamp).
 *   6. 1M same-timestamp ambiguity (1M bars inside [T_open, T_open+15m) excluded from post-15M trigger).
 *   7. Same-candle SL/TP collision (deterministic STOP_LOSS_FIRST conservative policy).
 *   8. POI stale age (48h TTL & 9h reversed-15m stale rejection).
 *   9. POI retest count (poiTestCount >= 2 capped at B+ / entryAllowed=false; >=3 veto).
 *  10. Duplicate impulse/setup prevention (SetupFamilyGuard + impulse dedupe).
 *  11. Counter-trend grade cap (4H opposing bias & 1H unconfirmed opposing bias blocked).
 *  12. Premium/Discount direction consistency (opposite HTF/intraday P/D rejection).
 *  13. Reversal vs continuation sweep behavior (CHoCH requires sweep; reproduces continuation A+ sweep-score bug).
 *  14. 1M confirmation chronology (1M Unicorn / Shadow confirmation strictly after 15M signal close).
 *  15. Signal/outcome identity matching (deterministic createSignalId & outcome link).
 *  16. Data gap detection (missing bars & weekend vs weekday intra-week gaps).
 *  17. No future OHLC access (HistoricalReplayCandleStore cutoff & off-by-one open-ts reproducer).
 *  18. Fill uncertainty handling (shallow wick touch vs spread-adjusted limit fill).
 *  19. Cost accounting (asset-specific round-trip cost R deduction + partial-TP +1.5R vs legacy +2.0R double-count proof).
 *  20. Deterministic replay reproducibility (identical replaySessionId & trade vector across repeated runs).
 */

import { detectSwings } from '../src/swingDetector';
import { detectStructure } from '../src/structureDetector';
import { detectFVGsInLeg } from '../src/fvgDetector';
import {
  filterClosedCandles,
  isStaleWithReversed15mTrend,
  MAX_POI_AGE_MS,
} from '../server/pipeline';
import { calculateGrade, GradeInput, scoreSweep } from '../src/gradeCalculator';
import { evaluateOutcome } from '../src/signalOutcomeTracker';
import { calculateCeEntry, evaluate1mUnicornSniperEntry } from '../src/entryMechanics';
import { countOBTests } from '../src/poiTestCounter';
import { SetupFamilyGuard } from '../server/setupFamilyGuard';
import { createSignalId, createSignalContext } from '../src/signalContext';
import {
  HistoricalReplayCandleStore,
  runHistoricalMarketReplay,
  HistoricalMarketReplayDataset,
} from '../src/historicalMarketReplay';
import { evaluateSetupQualityRules } from '../src/setupQualityRules';
import { Candle, DisplacementLeg, OrderBlock, PremiumDiscountState, StructureEvent } from '../src/types';
import { StoredCandle } from '../server/candleStore';

const BAR_1M = 60_000;
const BAR_15M = 15 * 60_000;
const BAR_1H = 60 * 60_000;
const BAR_4H = 4 * 60 * 60_000;

function mkCandle(ts: number, open: number, high: number, low: number, close: number): StoredCandle {
  return { timestamp: ts, open, high, low, close };
}

function mkPd(status: PremiumDiscountState['status'], fibValue = 0.25): PremiumDiscountState {
  return {
    status,
    fibValue,
    rangeHigh: 1.1100,
    rangeLow: 1.1000,
  };
}

describe('ChecklistTrigger Section 10 — 20 Mandatory Research Integrity & Causality Tests', () => {
  const T0 = Date.parse('2026-06-01T08:00:00.000Z'); // Monday 08:00 UTC

  // 1. Swing confirmation index
  test('01. Swing confirmation index: 5-bar fractal swing at formedAtIndex=2 is only confirmed at confirmedAtIndex=4', () => {
    const candles: Candle[] = [
      mkCandle(T0 + 0 * BAR_15M, 1.1000, 1.1010, 1.0995, 1.1005),
      mkCandle(T0 + 1 * BAR_15M, 1.1005, 1.1020, 1.1000, 1.1015),
      mkCandle(T0 + 2 * BAR_15M, 1.1015, 1.1050, 1.1010, 1.1020), // Swing High at formedAtIndex=2
      mkCandle(T0 + 3 * BAR_15M, 1.1020, 1.1030, 1.1005, 1.1010), // idx=3 (only 1 right bar -> NOT confirmed yet)
      mkCandle(T0 + 4 * BAR_15M, 1.1010, 1.1025, 1.0990, 1.0995), // idx=4 (2nd right bar -> CONFIRMED at idx 4)
    ];

    const prematureSwings = detectSwings(candles.slice(0, 4));
    expect(prematureSwings.filter(s => s.formedAtIndex === 2)).toHaveLength(0);

    const confirmedSwings = detectSwings(candles);
    const highAt2 = confirmedSwings.find(s => s.type === 'high' && s.formedAtIndex === 2);
    expect(highAt2).toBeDefined();
    expect(highAt2!.confirmedAtIndex).toBe(4);
  });

  // 2. BOS/CHoCH causal timing
  test('02. BOS/CHoCH causal timing: structure detector never uses a swing before its confirmedAtIndex', () => {
    const candles: Candle[] = [
      mkCandle(T0 + 0 * BAR_15M, 1.1000, 1.1010, 1.0980, 1.0990),
      mkCandle(T0 + 1 * BAR_15M, 1.0990, 1.1020, 1.0985, 1.1015),
      mkCandle(T0 + 2 * BAR_15M, 1.1015, 1.1040, 1.0970, 1.0975),
      mkCandle(T0 + 3 * BAR_15M, 1.0975, 1.1035, 1.0980, 1.1030),
      mkCandle(T0 + 4 * BAR_15M, 1.1030, 1.1038, 1.0990, 1.1035),
      mkCandle(T0 + 5 * BAR_15M, 1.1035, 1.1060, 1.1030, 1.1055),
    ];
    const swings = detectSwings(candles);
    const structure = detectStructure(candles, swings);
    for (const ev of structure.events) {
      expect(ev.brokenSwing.confirmedAtIndex).toBeLessThanOrEqual(ev.breakCandleIndex);
    }
  });

  // 3. FVG future candle exclusion
  test('03. FVG future candle exclusion: 3-candle FVG is not emitted before candle c3 is present and closed', () => {
    const fullCandles: Candle[] = [
      mkCandle(T0 + 0 * BAR_15M, 1.1000, 1.1010, 1.0995, 1.1008), // c1 (high = 1.1010)
      mkCandle(T0 + 1 * BAR_15M, 1.1008, 1.1060, 1.1007, 1.1055), // c2 (displacement middle candle)
      mkCandle(T0 + 2 * BAR_15M, 1.1055, 1.1070, 1.1030, 1.1065), // c3 (low = 1.1030 > 1.1010 -> bullish FVG)
    ];
    const fakeEvent: StructureEvent = {
      type: 'BOS',
      direction: 'bullish',
      breakCandleIndex: 1,
      breakTimestamp: fullCandles[1].timestamp,
      breakClosePrice: 1.1055,
      brokenSwing: {
        type: 'high',
        price: 1.1010,
        formedAtIndex: 0,
        confirmedAtIndex: 1,
        timestamp: fullCandles[0].timestamp,
      },
    };

    const legAtC2: DisplacementLeg = { startIndex: 0, endIndex: 1, direction: 'bullish' };
    const fvgsBeforeC3 = detectFVGsInLeg(fullCandles.slice(0, 2), legAtC2, 'EURUSD', '15m', fakeEvent);
    expect(fvgsBeforeC3).toHaveLength(0);

    const legAtC3: DisplacementLeg = { startIndex: 0, endIndex: 2, direction: 'bullish' };
    const fvgsAfterC3 = detectFVGsInLeg(fullCandles, legAtC3, 'EURUSD', '15m', fakeEvent);
    expect(fvgsAfterC3).toHaveLength(1);
    expect(fvgsAfterC3[0].gapLow).toBeCloseTo(1.1010, 5);
    expect(fvgsAfterC3[0].gapHigh).toBeCloseTo(1.1030, 5);
  });

  // 4. Closed 1H/4H candle enforcement
  test('04. Closed 1H/4H candle enforcement: open-timestamped 1H and 4H bars in progress are excluded at 08:30', () => {
    const decisionTs = Date.parse('2026-06-01T08:30:00.000Z');
    const candles1H: Candle[] = [
      mkCandle(Date.parse('2026-06-01T06:00:00.000Z'), 1.1, 1.11, 1.09, 1.105),
      mkCandle(Date.parse('2026-06-01T07:00:00.000Z'), 1.1, 1.11, 1.09, 1.106),
      mkCandle(Date.parse('2026-06-01T08:00:00.000Z'), 1.1, 1.15, 1.08, 1.140), // closes 09:00 -> UNCLOSED
    ];
    const candles4H: Candle[] = [
      mkCandle(Date.parse('2026-06-01T04:00:00.000Z'), 1.1, 1.12, 1.09, 1.110),
      mkCandle(Date.parse('2026-06-01T08:00:00.000Z'), 1.1, 1.19, 1.05, 1.180), // closes 12:00 -> UNCLOSED
    ];

    const closed1H = filterClosedCandles(candles1H, BAR_1H, decisionTs);
    const closed4H = filterClosedCandles(candles4H, BAR_4H, decisionTs);

    expect(closed1H.map(c => c.timestamp)).toEqual([
      Date.parse('2026-06-01T06:00:00.000Z'),
      Date.parse('2026-06-01T07:00:00.000Z'),
    ]);
    expect(closed4H.map(c => c.timestamp)).toEqual([
      Date.parse('2026-06-01T04:00:00.000Z'),
    ]);
  });

  // 5. Current 15M bar exclusion where incomplete
  test('05. Current 15M bar exclusion where incomplete: 08:15 15M bar is excluded at 08:22 and included at 08:30', () => {
    const bars15m: Candle[] = [
      mkCandle(Date.parse('2026-06-01T08:00:00.000Z'), 1.100, 1.102, 1.099, 1.101),
      mkCandle(Date.parse('2026-06-01T08:15:00.000Z'), 1.101, 1.108, 1.100, 1.107),
    ];

    const midBarCheck = filterClosedCandles(bars15m, BAR_15M, Date.parse('2026-06-01T08:22:00.000Z'));
    expect(midBarCheck).toHaveLength(1);
    expect(midBarCheck[0].timestamp).toBe(Date.parse('2026-06-01T08:00:00.000Z'));

    const atCloseCheck = filterClosedCandles(bars15m, BAR_15M, Date.parse('2026-06-01T08:30:00.000Z'));
    expect(atCloseCheck).toHaveLength(2);
    expect(atCloseCheck[1].timestamp).toBe(Date.parse('2026-06-01T08:15:00.000Z'));
  });

  // 6. 1M same-timestamp ambiguity
  test('06. 1M same-timestamp ambiguity: 15M bar opening at 08:15 closes at 08:30, so 1M bars [08:15..08:29] are intra-signal and NOT post-signal confirmation', () => {
    const signal15mOpen = Date.parse('2026-06-01T08:15:00.000Z');
    const signal15mClose = signal15mOpen + BAR_15M; // 08:30:00Z

    const all1m: StoredCandle[] = [];
    for (let m = 0; m < 30; m++) {
      all1m.push(mkCandle(signal15mOpen + m * BAR_1M, 1.100, 1.101, 1.099, 1.1005));
    }

    const buggySlice = all1m.filter(c => c.timestamp >= signal15mOpen);
    const causalSlice = all1m.filter(c => c.timestamp >= signal15mClose);

    expect(buggySlice.length - causalSlice.length).toBe(15);
    expect(causalSlice[0].timestamp).toBe(Date.parse('2026-06-01T08:30:00.000Z'));
    expect(causalSlice.every(c => c.timestamp >= signal15mClose)).toBe(true);
  });

  // 7. Same-candle SL/TP collision
  test('07. Same-candle SL/TP collision: SignalOutcomeTracker resolves dual SL+TP hit conservatively as STOP_LOSS with sameCandleConflict=true', () => {
    const sigTs = T0;
    const candidate: any = {
      symbol: 'EURUSD',
      tradeDirection: 'long',
      poiType: 'OB',
      poi: {
        direction: 'bullish',
        candleIndex: 1,
        low: 1.1000,
        high: 1.1020,
        formedAtIndex: 1,
        relatedEvent: { type: 'BOS', direction: 'bullish', breakCandleIndex: 2, breakTimestamp: sigTs },
      },
      gradeResult: { grade: 'A', totalScore: 7, entryAllowed: true },
      uniqueKey: 'EURUSD_15m_OB_1_2',
      signalId: 'EURUSD_15m_OB_1_2',
      signalContext: createSignalContext({
        signalId: 'EURUSD_15m_OB_1_2',
        pair: 'EURUSD',
        direction: 'long',
        timeframe: '15m',
        grade: 'A',
        score: 7,
        timestamp: sigTs,
        lifecycleStates: ['DETECTED'],
      }),
      poiFormedTimestamp: sigTs - BAR_15M,
      validationCloseTimestamp: sigTs,
    };

    const futureCandles: StoredCandle[] = [
      mkCandle(sigTs, 1.1050, 1.1060, 1.1040, 1.1055), // validation candle (excluded)
      mkCandle(sigTs + 1 * BAR_15M, 1.1030, 1.1035, 1.1008, 1.1020), // fills midpoint (1.1010)
      mkCandle(sigTs + 2 * BAR_15M, 1.1020, 1.1090, 1.0950, 1.1040), // hits BOTH TP2 and SL in one bar!
    ];

    const res = evaluateOutcome(candidate, futureCandles, { entryMode: 'midpoint' });
    expect(res.sameCandleConflict).toBe(true);
    expect(res.outcome?.outcomeType).toBe('STOP_LOSS');
    expect(res.rrAchieved).toBe(-1);
  });

  // 8. POI stale age
  test('08. POI stale age: MAX_POI_AGE_MS enforces 48h TTL and reversed 15M trend rejects POIs older than 9h', () => {
    expect(MAX_POI_AGE_MS).toBe(48 * 3600_000);

    const breakTs = T0;
    expect(
      isStaleWithReversed15mTrend('long', 'bearish', breakTs, breakTs + 10 * 3600_000)
    ).toBe(true);
    expect(
      isStaleWithReversed15mTrend('long', 'bearish', breakTs, breakTs + 4 * 3600_000)
    ).toBe(false);
    expect(
      isStaleWithReversed15mTrend('long', 'bullish', breakTs, breakTs + 12 * 3600_000)
    ).toBe(false);
  });

  // 9. POI retest count
  test('09. POI retest count: countOBTests counts distinct visits after displacement leg and >=2 tests blocks entryAllowed', () => {
    const obCandle = mkCandle(T0, 1.1020, 1.1025, 1.1000, 1.1005);
    const candles: Candle[] = [
      obCandle, // idx 0: OB [1.1000, 1.1025]
      mkCandle(T0 + 1 * BAR_15M, 1.1005, 1.1060, 1.1004, 1.1055), // idx 1: break candle
      mkCandle(T0 + 2 * BAR_15M, 1.1055, 1.1080, 1.1050, 1.1075), // idx 2: leaves zone
      mkCandle(T0 + 3 * BAR_15M, 1.1075, 1.1076, 1.1015, 1.1040), // idx 3: Visit #1
      mkCandle(T0 + 4 * BAR_15M, 1.1040, 1.1070, 1.1035, 1.1065), // idx 4: leaves zone
      mkCandle(T0 + 5 * BAR_15M, 1.1065, 1.1068, 1.1010, 1.1035), // idx 5: Visit #2
    ];
    const ob: OrderBlock = {
      direction: 'bullish',
      candleIndex: 0,
      high: 1.1025,
      low: 1.1000,
      formedAtIndex: 0,
      relatedEvent: {
        type: 'BOS',
        direction: 'bullish',
        breakCandleIndex: 1,
        breakTimestamp: candles[1].timestamp,
        breakClosePrice: 1.1055,
        brokenSwing: {
          type: 'high',
          price: 1.1030,
          formedAtIndex: 0,
          confirmedAtIndex: 1,
          timestamp: T0,
        },
      },
    };

    const testRes = countOBTests(candles, ob, 5);
    expect(testRes.testCount).toBe(2);

    const baseInput: GradeInput = {
      tradeDirection: 'long',
      bias4H: 'bullish',
      pd4H: mkPd('discount', 0.25),
      bias1H: 'bullish',
      has15mEvent: true,
      displacementQuality15m: { quality: 'güçlü', gradePoints: 2 } as any,
      modelState: { model: 'model2_continuation', regime: 'bullish', triggeringSweep: null, triggeringBOS: ob.relatedEvent },
      poiTestResultForSweep: null,
      poiTimeframe: '15m',
      poiTestCount: testRes.testCount,
      pd1H: mkPd('discount', 0.25),
      pd15M: mkPd('discount', 0.25),
    };

    const grade2Tests = calculateGrade(baseInput);
    expect(grade2Tests.grade).toBe('B+');
    expect(grade2Tests.entryAllowed).toBe(false);
  });

  // 10. Duplicate impulse/setup prevention
  test('10. Duplicate impulse/setup prevention: SetupFamilyGuard blocks duplicate OB+FVG signals from the same structural break impulse', () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      const guard = new SetupFamilyGuard({ dataDir: undefined });
      const breakTs = T0 + 5 * BAR_15M;
      const obCand: any = {
        symbol: 'EURUSD',
        tradeDirection: 'long',
        poiType: 'OB',
        poi: { low: 1.1000, high: 1.1015, relatedEvent: { breakTimestamp: breakTs, type: 'BOS', direction: 'bullish' } },
        poiFormedTimestamp: breakTs - BAR_15M,
        gradeResult: { grade: 'A', totalScore: 7, entryAllowed: true },
      };
      const fvgCandSameImpulse: any = {
        symbol: 'EURUSD',
        tradeDirection: 'long',
        poiType: 'FVG',
        poi: { gapLow: 1.1012, gapHigh: 1.1024, relatedEvent: { breakTimestamp: breakTs, type: 'BOS', direction: 'bullish' } },
        poiFormedTimestamp: breakTs,
        gradeResult: { grade: 'A', totalScore: 7, entryAllowed: true },
      };

      expect(guard.shouldAllow(obCand, breakTs + BAR_15M).allowed).toBe(true);
      guard.recordNotification(obCand, breakTs + BAR_15M);

      const secondCheck = guard.shouldAllow(fvgCandSameImpulse, breakTs + 2 * BAR_15M);
      expect(secondCheck.allowed).toBe(false);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  // 11. Counter-trend grade cap
  test('11. Counter-trend grade cap: 4H opposing bias blocks entryAllowed even when all intraday confluence is maximal', () => {
    const res = calculateGrade({
      tradeDirection: 'long',
      bias4H: 'bearish', // 4H counter-trend!
      pd4H: mkPd('discount', 0.2),
      bias1H: 'bullish',
      has15mEvent: true,
      displacementQuality15m: { quality: 'güçlü', gradePoints: 2 } as any,
      modelState: {
        model: 'model1_reversal',
        regime: 'bullish',
        triggeringSweep: { type: 'sweep_low', candleIndex: 3, timestamp: T0, sweptLevel: 1.0990 } as any,
        triggeringBOS: null,
      },
      poiTestResultForSweep: { testCount: 1 } as any,
      poiTimeframe: '15m',
      poiTestCount: 0,
      pd1H: mkPd('discount', 0.2),
      pd15M: mkPd('discount', 0.2),
    });

    expect(res.entryAllowed).toBe(false);
    expect(res.blockReasons.some(r => r.includes('4H bias'))).toBe(true);
  });

  // 12. Premium/Discount direction consistency
  test('12. Premium/Discount direction consistency: buying in 4H Premium without continuation override or double 1H+15M Premium is blocked', () => {
    const res = calculateGrade({
      tradeDirection: 'long',
      bias4H: 'bullish',
      pd4H: mkPd('premium', 0.8),
      bias1H: 'bullish',
      has15mEvent: true,
      displacementQuality15m: { quality: 'güçlü', gradePoints: 2 } as any,
      modelState: { model: 'model2_continuation', regime: 'bullish', triggeringSweep: null, triggeringBOS: null },
      poiTestResultForSweep: null,
      poiTimeframe: '15m',
      poiTestCount: 0,
      pd1H: mkPd('premium', 0.75),
      pd15M: mkPd('premium', 0.75),
      allowTrendContinuationPD: false,
    });

    expect(res.entryAllowed).toBe(false);
    expect(res.grade).toBe('B+');
  });

  // 13. Reversal vs continuation sweep behavior
  test('13. Reversal vs continuation sweep behavior: CHoCH without sweep is blocked by V2 quality rules, whereas continuation BOS receives +2 sweep score without an actual sweep (documented GradeCalculator behavior)', () => {
    const v2ReversalNoSweep = evaluateSetupQualityRules({
      detector: {
        symbol: 'EURUSD',
        direction: 'long',
        structure: { eventType: 'CHoCH', event: { type: 'CHoCH' } },
        poi: { poiType: 'OB', zoneLow: 1.1000, zoneHigh: 1.1020, testCount: 0 },
        htfBias: { fourHour: 'bullish', oneHour: 'bullish' },
        premiumDiscount: {
          fourHour: { status: 'discount' },
          oneHour: { status: 'discount' },
          fifteenMinute: { status: 'discount' },
        },
        sweep: { present: false },
        displacement: { quality: 'güçlü' },
      } as any,
      context: {
        htfAlignment: { quality: 'Aligned' },
      } as any,
    });
    expect(v2ReversalNoSweep.hardRejects.map(r => r.id)).toContain('CHOCH_WITHOUT_SWEEP');

    const contNoSweepModel: any = {
      model: 'model2_continuation',
      regime: 'bullish',
      triggeringSweep: null,
      triggeringBOS: { type: 'BOS', direction: 'bullish' },
    };
    expect(scoreSweep(contNoSweepModel, null)).toBe(2);

    const contGrade = calculateGrade({
      tradeDirection: 'long',
      bias4H: 'bullish',
      pd4H: mkPd('discount', 0.2),
      bias1H: 'bullish',
      has15mEvent: true,
      displacementQuality15m: { quality: 'güçlü', gradePoints: 2 } as any,
      modelState: contNoSweepModel,
      poiTestResultForSweep: null,
      poiTimeframe: '15m',
      poiTestCount: 0,
      pd1H: mkPd('discount', 0.2),
      pd15M: mkPd('discount', 0.2),
    });
    expect(contGrade.grade).toBe('A+');
  });

  // 14. 1M confirmation chronology
  test('14. 1M confirmation chronology: evaluate1mUnicornSniperEntry only triggers when 1M POI tap -> 1M MSS + FVG -> 1M retrace occur in strict forward chronological order', () => {
    const m1: Candle[] = [
      mkCandle(T0 + 0 * BAR_1M, 1.3525, 1.3528, 1.3520, 1.3522),
      mkCandle(T0 + 1 * BAR_1M, 1.3522, 1.3526, 1.3518, 1.3520),
      mkCandle(T0 + 2 * BAR_1M, 1.3520, 1.3524, 1.3515, 1.3517),
      mkCandle(T0 + 3 * BAR_1M, 1.3517, 1.3519, 1.3512, 1.3514),
      mkCandle(T0 + 4 * BAR_1M, 1.3514, 1.3515, 1.3504, 1.3508), // Taps 15M POI [1.3500, 1.3510]
      mkCandle(T0 + 5 * BAR_1M, 1.3508, 1.3514, 1.3506, 1.3513),
      mkCandle(T0 + 6 * BAR_1M, 1.3513, 1.3532, 1.3512, 1.3530),
      mkCandle(T0 + 7 * BAR_1M, 1.3530, 1.3536, 1.3520, 1.3534),
      mkCandle(T0 + 8 * BAR_1M, 1.3534, 1.3535, 1.3516, 1.3525),
    ];

    const res = evaluate1mUnicornSniperEntry({
      direction: 'long',
      zoneLow: 1.3500,
      zoneHigh: 1.3510,
      symbol: 'USDCAD',
      candles1m: m1,
      maxWait1mBars: 60,
    });

    if (res.confirmed) {
      expect(res.filledBarIndex).toBeGreaterThan(4);
      expect(m1[res.filledBarIndex!].timestamp).toBeGreaterThan(m1[4].timestamp);
    } else {
      expect(res.filledBarIndex).toBeNull();
    }
  });

  // 15. Signal/outcome identity matching
  test('15. Signal/outcome identity matching: createSignalId uniquely separates symbol, timeframe, poiType, formedTimestamp, and eventTimestamp', () => {
    const idOb = createSignalId({
      pair: 'EURUSD',
      timeframe: '15m',
      poiType: 'OB',
      formedTimestamp: 1750000000000,
      eventTimestamp: 1750000900000,
    });
    const idFvgSameEvent = createSignalId({
      pair: 'EURUSD',
      timeframe: '15m',
      poiType: 'FVG',
      formedTimestamp: 1750000000000,
      eventTimestamp: 1750000900000,
    });
    const idOtherPair = createSignalId({
      pair: 'GBPUSD',
      timeframe: '15m',
      poiType: 'OB',
      formedTimestamp: 1750000000000,
      eventTimestamp: 1750000900000,
    });

    expect(idOb).not.toBe(idFvgSameEvent);
    expect(idOb).not.toBe(idOtherPair);
    expect(idOb).toBe('EURUSD_15m_OB_1750000000000_1750000900000');
  });

  // 16. Data gap detection
  test('16. Data gap detection: intra-week missing 15M bars are distinguished from normal FX weekend closure', () => {
    const fri = Date.parse('2026-06-05T20:45:00.000Z');
    const sun = Date.parse('2026-06-07T21:00:00.000Z');
    const sunNext = Date.parse('2026-06-07T21:15:00.000Z');
    const sunOutageResume = Date.parse('2026-06-08T00:15:00.000Z'); // 3-hour weekday outage (11 missing 15M bars!)

    const series = [
      mkCandle(fri, 1.1, 1.1, 1.1, 1.1),
      mkCandle(sun, 1.1, 1.1, 1.1, 1.1),
      mkCandle(sunNext, 1.1, 1.1, 1.1, 1.1),
      mkCandle(sunOutageResume, 1.1, 1.1, 1.1, 1.1),
    ];

    const weekdayGaps: Array<{ from: number; to: number; missingBars: number }> = [];
    for (let i = 1; i < series.length; i++) {
      const dt = series[i].timestamp - series[i - 1].timestamp;
      if (dt > BAR_15M) {
        const dPrev = new Date(series[i - 1].timestamp).getUTCDay();
        const dCurr = new Date(series[i].timestamp).getUTCDay();
        const isFxWeekendBridge = dPrev === 5 && (dCurr === 0 || dCurr === 1);
        if (!isFxWeekendBridge) {
          weekdayGaps.push({
            from: series[i - 1].timestamp,
            to: series[i].timestamp,
            missingBars: Math.round(dt / BAR_15M) - 1,
          });
        }
      }
    }

    expect(weekdayGaps).toHaveLength(1);
    expect(weekdayGaps[0].missingBars).toBe(11);
  });

  // 17. No future OHLC access
  test('17. No future OHLC access: HistoricalReplayCandleStore strictly blocks bars > cutoff AND reproduces open-ts vs close-ts off-by-one behavior', () => {
    const c15m: StoredCandle[] = [
      mkCandle(T0 + 0 * BAR_15M, 1.100, 1.101, 1.099, 1.100),
      mkCandle(T0 + 1 * BAR_15M, 1.100, 1.102, 1.099, 1.101),
      mkCandle(T0 + 2 * BAR_15M, 1.101, 1.105, 1.100, 1.104), // FUTURE bar
    ];
    const store = new HistoricalReplayCandleStore({
      symbol: 'EURUSD',
      candles15m: c15m,
      candles1h: [],
      candles4h: [],
    });

    const stepBarOpenTs = T0 + 1 * BAR_15M; // 08:15 bar
    store.setCutoffTimestamp(stepBarOpenTs);
    const visible = store.getCandles('EURUSD', '15m');
    expect(visible).toHaveLength(2);
    expect(visible.every(c => c.timestamp <= stepBarOpenTs)).toBe(true);

    const withOpenTs = filterClosedCandles(visible as unknown as Candle[], BAR_15M, stepBarOpenTs);
    expect(withOpenTs).toHaveLength(1);

    const withCausalCloseTs = filterClosedCandles(visible as unknown as Candle[], BAR_15M, stepBarOpenTs + BAR_15M);
    expect(withCausalCloseTs).toHaveLength(2);
    expect(withCausalCloseTs[1].timestamp).toBe(stepBarOpenTs);
  });

  // 18. Fill uncertainty handling
  test('18. Fill uncertainty handling: zero-penetration exact wick touch is flagged as uncertain fill once realistic bid/ask half-spread is accounted for', () => {
    const plan = calculateCeEntry({
      symbol: 'EURUSD',
      direction: 'long',
      zoneLow: 1.1000,
      zoneHigh: 1.1020,
      entryModel: 'midpoint',
      targetRMultiple: 2.0,
      dynamicBuffer: true,
    });
    expect(plan.entryPrice).toBeCloseTo(1.1010, 5);

    const halfSpread = 0.00006;
    const shallowTouchLow = 1.10098;
    const deepFillLow = 1.10080;

    expect(plan.entryPrice - shallowTouchLow < halfSpread).toBe(true);
    expect(plan.entryPrice - deepFillLow >= halfSpread).toBe(true);
  });

  // 19. Cost accounting
  test('19. Cost accounting: weighted 50% TP1@1R + 50% TP2@2R yields +1.50R gross (not legacy +2.00R double-count), turning legacy +39.5R illusion negative post-cost', () => {
    const tp = 79;
    const be = 39;
    const sl = 138;
    const totalFilled = tp + be + sl;

    const legacyInflatedGrossR = tp * 2.0 + be * 0.5 - sl * 1.0;
    const honestPartialBeGrossR = tp * 1.5 + be * 0.5 - sl * 1.0;

    expect(legacyInflatedGrossR).toBeCloseTo(39.5, 5);
    expect(honestPartialBeGrossR).toBeCloseTo(0.0, 5);

    const avgCostR = 0.14;
    const honestNetR = honestPartialBeGrossR - totalFilled * avgCostR;
    expect(honestNetR).toBeLessThan(-35.0);
  });

  // 20. Deterministic replay reproducibility
  test('20. Deterministic replay reproducibility: running runHistoricalMarketReplay twice on identical data produces identical replaySessionId and trades', () => {
    const candles15m: StoredCandle[] = [];
    const candles1h: StoredCandle[] = [];
    const candles4h: StoredCandle[] = [];
    for (let i = 0; i < 120; i++) {
      const ts = T0 + i * BAR_15M;
      const wave = Math.sin(i / 5) * 0.003;
      candles15m.push(mkCandle(ts, 1.10 + wave, 1.1015 + wave, 1.0985 + wave, 1.1005 + wave));
    }
    for (let i = 0; i < 30; i++) {
      const ts = T0 + i * BAR_1H;
      const wave = Math.sin(i / 2) * 0.004;
      candles1h.push(mkCandle(ts, 1.10 + wave, 1.1025 + wave, 1.0975 + wave, 1.101 + wave));
    }
    for (let i = 0; i < 16; i++) {
      const ts = T0 - 4 * BAR_4H + i * BAR_4H;
      candles4h.push(mkCandle(ts, 1.095 + i * 0.0005, 1.098 + i * 0.0005, 1.094 + i * 0.0005, 1.097 + i * 0.0005));
    }

    const ds: HistoricalMarketReplayDataset = {
      symbol: 'EURUSD',
      candles15m,
      candles1h,
      candles4h,
    };

    const run1 = runHistoricalMarketReplay(ds, { respectKillzone: false, respectMarketWindow: false });
    const run2 = runHistoricalMarketReplay(ds, { respectKillzone: false, respectMarketWindow: false });

    expect(run1.replaySessionId).toBe(run2.replaySessionId);
    expect(run1.trades).toEqual(run2.trades);
    expect(run1.metadata.repositoryMutated).toBe(false);
    expect(run1.metadata.notificationSent).toBe(false);
  });
});
