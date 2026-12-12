import { evaluateOutcome, buildResearchOutcomePlan, MarketDataOutcomeTracker } from '../src/signalOutcomeTracker';
import type { Candle } from '../src/types';
import type { NotificationCandidate } from '../server/pipeline';
import { createSignalContext } from '../src/signalContext';

function candle(timestamp: number, open: number, high: number, low: number, close: number): Candle {
  return { timestamp, open, high, low, close };
}

function buildCandidate(direction: 'long' | 'short' = 'long'): NotificationCandidate {
  const event = {
    type: 'BOS' as const,
    direction: direction === 'long' ? 'bullish' as const : 'bearish' as const,
    brokenSwing: {} as any,
    breakCandleIndex: 10,
    breakTimestamp: 10000,
    breakClosePrice: direction === 'long' ? 1.11 : 1.09,
  };
  const poi = direction === 'long'
    ? { direction: 'bullish' as const, candleIndex: 10, low: 1.10, high: 1.11, formedAtIndex: 10, relatedEvent: event }
    : { direction: 'bearish' as const, candleIndex: 10, low: 1.10, high: 1.11, formedAtIndex: 10, relatedEvent: event };
  const signalContext = createSignalContext({
    signalId: `TEST_${direction}`,
    pair: 'EURUSD',
    direction,
    timeframe: '15m',
    grade: 'A+',
    score: 9,
    timestamp: 10000,
    lifecycleStates: ['DETECTED', 'GRADED', 'EXECUTION_READY'],
  });

  return {
    symbol: 'EURUSD',
    tradeDirection: direction,
    poiType: 'OB',
    poi,
    gradeResult: {
      totalScore: 9,
      grade: 'A+',
      entryAllowed: true,
      blockReasons: [],
      breakdown: { htfBiasPD: 2, displacement: 2, structure: 2, sweep: 2, poiQuality: 1 },
    },
    uniqueKey: `TEST_${direction}`,
    signalId: `TEST_${direction}`,
    signalContext,
    currentPrice: direction === 'long' ? 1.115 : 1.095,
    marketDataTimestamp: 10000,
    validationCloseTimestamp: 10000,
    poiFormedTimestamp: 9000,
    bias4H: direction === 'long' ? 'bullish' : 'bearish',
    bias1H: direction === 'long' ? 'bullish' : 'bearish',
    poiTestCount: 0,
    pd4H: direction === 'long' ? 'discount' : 'premium',
    pd1H: direction === 'long' ? 'discount' : 'premium',
    pd15M: direction === 'long' ? 'discount' : 'premium',
  } as NotificationCandidate;
}

describe('Market data outcome tracker', () => {
  test('paper tracking and direct research evaluation agree on entry stops and later gaps', () => {
    const fs = require('fs');
    const path = require('path');
    const candidate = buildCandidate();
    const p = buildResearchOutcomePlan(candidate);
    const histories = [
      [candle(20000, p.entryPrice, p.entryPrice + .1 * p.riskDistance, p.stopPrice - .1 * p.riskDistance, p.entryPrice)],
      [candle(20000, p.entryPrice, p.entryPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.entryPrice),
       candle(920000, p.stopPrice - .5 * p.riskDistance, p.stopPrice - .4 * p.riskDistance, p.stopPrice - .6 * p.riskDistance, p.stopPrice - .5 * p.riskDistance)],
    ];
    histories.forEach((history, index) => {
      const stateFile = path.join(process.cwd(), 'data', `parity-test-${process.pid}-${Date.now()}-${index}.json`);
      try {
        const tracker = new MarketDataOutcomeTracker({stateFile});
        tracker.register(candidate);
        const direct = evaluateOutcome(candidate, history, {requireReaction: false});
        expect(tracker.process('EURUSD', history, {requireReaction: false})[0]).toEqual(direct);
      } finally {
        try {fs.unlinkSync(stateFile);} catch {}
      }
    });
  });
  test.each(['long', 'short'] as const)('entry-bar stop-first applies to %s without future candles', direction => {
    const candidate = buildCandidate(direction);
    const plan = buildResearchOutcomePlan(candidate);
    const lo = Math.min(plan.stopPrice, plan.targetPrice) - plan.riskDistance * .1;
    const hi = Math.max(plan.stopPrice, plan.targetPrice) + plan.riskDistance * .1;
    const result = evaluateOutcome(candidate, [candle(20000, plan.entryPrice, hi, lo, plan.entryPrice)], {requireReaction: false});
    expect(result.status).toBe('COMPLETED');
    expect(result.rrAchieved).toBeCloseTo(-1);
    expect(result.holdingBars).toBe(0);
  });

  test('does not credit a target extreme that may have occurred before the entry touch', () => {
    const candidate = buildCandidate();
    const p = buildResearchOutcomePlan(candidate);
    const result = evaluateOutcome(candidate, [candle(20000, p.entryPrice + .2 * p.riskDistance,
      p.targetPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.entryPrice)], {requireReaction: false});
    expect(result.status).toBe('OPEN');
  });

  test('credits an entry-bar target when entry is established at the open and stop is untouched', () => {
    const candidate = buildCandidate();
    const p = buildResearchOutcomePlan(candidate);
    const result = evaluateOutcome(candidate, [candle(20000, p.entryPrice,
      p.targetPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.targetPrice)], {requireReaction: false});
    expect(result.outcome?.outcomeType).toBe('TAKE_PROFIT');
    expect(result.rrAchieved).toBeCloseTo(2);
  });

  test.each(['long', 'short'] as const)('adverse %s gap cannot fill at an unavailable stop price', direction => {
    const candidate = buildCandidate(direction);
    const p = buildResearchOutcomePlan(candidate);
    const sign = direction === 'long' ? 1 : -1;
    const gapOpen = p.stopPrice - sign * .5 * p.riskDistance;
    const result = evaluateOutcome(candidate, [
      candle(20000, p.entryPrice, p.entryPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.entryPrice),
      candle(920000, gapOpen, gapOpen + .1 * p.riskDistance, gapOpen - .1 * p.riskDistance, gapOpen),
    ], {requireReaction: false});
    expect(result.exitPrice).toBeCloseTo(gapOpen);
    expect(result.rrAchieved).toBeCloseTo(-1.5);
    expect(result.outcome?.reason.code).toBe('GAP_STOP_LOSS');
  });

  test('explicit false disables tiered trailing even when the environment enables it', () => {
    const oldValue = process.env.ENABLE_TIERED_TP_TRAILING;
    process.env.ENABLE_TIERED_TP_TRAILING = 'true';
    try {
      const candidate = buildCandidate();
      const p = buildResearchOutcomePlan(candidate);
      const result = evaluateOutcome(candidate, [
        candle(20000, p.entryPrice, p.entryPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.entryPrice),
        candle(920000, p.entryPrice, p.entryPrice + 1.1 * p.riskDistance, p.entryPrice - .2 * p.riskDistance, p.entryPrice + .8 * p.riskDistance),
        candle(1820000, p.entryPrice, p.entryPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.entryPrice),
        candle(2720000, p.entryPrice, p.entryPrice + .1 * p.riskDistance, p.stopPrice - .1 * p.riskDistance, p.stopPrice),
      ], {
        enableTieredTpTrailing: false,
        enablePartialTp: false,
        requireReaction: false,
      });
      expect(result.outcome?.outcomeType).toBe('STOP_LOSS');
      expect(result.rrAchieved).toBeCloseTo(-1);
    } finally {
      if (oldValue === undefined) delete process.env.ENABLE_TIERED_TP_TRAILING;
      else process.env.ENABLE_TIERED_TP_TRAILING = oldValue;
    }
  });

  test('explicit false disables partial TP even when the environment enables it', () => {
    const oldPartial = process.env.ENABLE_PARTIAL_TP;
    const oldTiered = process.env.ENABLE_TIERED_TP_TRAILING;
    process.env.ENABLE_PARTIAL_TP = 'true';
    process.env.ENABLE_TIERED_TP_TRAILING = 'false';
    try {
      const candidate = buildCandidate();
      const p = buildResearchOutcomePlan(candidate);
      const result = evaluateOutcome(candidate, [
        candle(20000, p.entryPrice, p.entryPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.entryPrice),
        candle(920000, p.entryPrice, p.targetPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.targetPrice),
      ], {
        enableTieredTpTrailing: false,
        enablePartialTp: false,
        requireReaction: false,
      });
      expect(result.outcome?.outcomeType).toBe('TAKE_PROFIT');
      expect(result.rrAchieved).toBeCloseTo(2);
    } finally {
      if (oldPartial === undefined) delete process.env.ENABLE_PARTIAL_TP;
      else process.env.ENABLE_PARTIAL_TP = oldPartial;
      if (oldTiered === undefined) delete process.env.ENABLE_TIERED_TP_TRAILING;
      else process.env.ENABLE_TIERED_TP_TRAILING = oldTiered;
    }
  });

  test('armed breakeven can lose on a gap and is labelled a loss', () => {
    const candidate = buildCandidate();
    const p = buildResearchOutcomePlan(candidate);
    const result = evaluateOutcome(candidate, [
      candle(20000, p.entryPrice, p.entryPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.entryPrice),
      candle(920000, p.entryPrice + .2 * p.riskDistance, p.entryPrice + 1.1 * p.riskDistance, p.entryPrice + .1 * p.riskDistance, p.entryPrice + p.riskDistance),
      candle(1820000, p.entryPrice - .3 * p.riskDistance, p.entryPrice - .2 * p.riskDistance, p.entryPrice - .4 * p.riskDistance, p.entryPrice - .3 * p.riskDistance),
    ], {breakEvenTriggerR: 1, requireReaction: false});
    expect(result.rrAchieved).toBeCloseTo(-.3);
    expect(result.outcome?.outcomeType).toBe('STOP_LOSS');
  });

  test('entry-bar check preserves the subsequent-bar time-stop deadline', () => {
    const candidate = buildCandidate();
    const p = buildResearchOutcomePlan(candidate);
    const future = [20000, 920000, 1820000].map(t => candle(t, p.entryPrice,
      p.entryPrice + .1 * p.riskDistance, p.entryPrice - .1 * p.riskDistance, p.entryPrice));
    const result = evaluateOutcome(candidate, future, {entryWindowBars: 2, maxHoldBars: 2, requireReaction: false});
    expect(result.outcome?.reason.code).toBe('MAX_HOLD_EXPIRED');
    expect(result.holdingBars).toBe(2);
    expect(result.outcome?.timestamp).toBe(1820000);
  });
  test('builds an explicit research evaluation plan', () => {
    const plan = buildResearchOutcomePlan(buildCandidate(), {
      entryWindowBars: 4,
      maxHoldBars: 8,
      targetRMultiple: 2,
      invalidationBufferPips: 1,
    });

    expect(plan.entryPrice).toBeCloseTo(1.105);
    expect(plan.stopPrice).toBeCloseTo(1.0999);
    expect(plan.targetPrice).toBeCloseTo(1.1152, 4);
    expect(plan.riskDistance).toBeCloseTo(0.0051, 4);
    expect(plan.sameCandleResolution).toBe('STOP_LOSS_FIRST');
  });

  test('expires when entry is never reached inside the entry window', () => {
    const candidate = buildCandidate();
    const future = Array.from({ length: 4 }, (_, i) => candle(20000 + i * 900000, 1.12, 1.13, 1.119, 1.125));

    const result = evaluateOutcome(candidate, future, { entryWindowBars: 4, maxHoldBars: 8 });

    expect(result.status).toBe('COMPLETED');
    expect(result.outcome?.outcomeType).toBe('EXPIRED');
    expect(result.outcome?.reason.code).toBe('ENTRY_WINDOW_EXPIRED');
    expect(result.entryTriggeredAt).toBeNull();
  });

  test('records entry and take profit from subsequent candles only', () => {
    const candidate = buildCandidate();
    const future = [
      candle(20000, 1.12, 1.125, 1.104, 1.115),
      candle(920000, 1.115, 1.116, 1.11, 1.114),
      candle(1820000, 1.114, 1.116, 1.112, 1.115),
      candle(2720000, 1.115, 1.12, 1.114, 1.119),
    ];

    const result = evaluateOutcome(candidate, future, { entryWindowBars: 4, maxHoldBars: 8 });

    expect(result.status).toBe('COMPLETED');
    expect(result.outcome?.outcomeType).toBe('TAKE_PROFIT');
    expect(result.entryTriggeredAt).toBe(20000);
    expect(result.entryPrice).toBeCloseTo(1.105);
    expect(result.rrAchieved).toBeCloseTo(2, 5);
  });

  test('entry candle cannot hide a stop and target collision', () => {
    const candidate = buildCandidate();
    const future = [
      candle(20000, 1.105, 1.116, 1.099, 1.108),
      candle(920000, 1.108, 1.11, 1.106, 1.109),
    ];

    const result = evaluateOutcome(candidate, future, { entryWindowBars: 4, maxHoldBars: 8 });

    expect(result.status).toBe('COMPLETED');
    expect(result.outcome?.outcomeType).toBe('STOP_LOSS');
    expect(result.rrAchieved).toBeCloseTo(-1);
    expect(result.sameCandleConflict).toBe(true);
    expect(result.entryTriggeredAt).toBe(20000);
  });

  test('records stop loss before target when one post-entry OHLC candle touches both levels', () => {
    const candidate = buildCandidate();
    const future = [
      candle(20000, 1.105, 1.106, 1.104, 1.105),
      candle(920000, 1.105, 1.116, 1.099, 1.108),
    ];

    const result = evaluateOutcome(candidate, future, { entryWindowBars: 4, maxHoldBars: 8 });

    expect(result.status).toBe('COMPLETED');
    expect(result.outcome?.outcomeType).toBe('STOP_LOSS');
    expect(result.rrAchieved).toBe(-1);
  });

  test('keeps a completed signal until durable outcome evidence is acknowledged', () => {
    const fs = require('fs');
    const path = require('path');
    const stateFile = path.join(process.cwd(), 'data', `outcome-test-${Date.now()}.json`);
    try {
      const tracker = new MarketDataOutcomeTracker({ stateFile });
      const candidate = buildCandidate();
      tracker.register(candidate);
      expect(tracker.has(candidate.signalId!)).toBe(true);

      const future = [candle(20000, 1.105, 1.106, 1.104, 1.105), candle(920000, 1.105, 1.116, 1.104, 1.115)];
      const results = tracker.process('EURUSD', future, { entryWindowBars: 4, maxHoldBars: 8 });

      expect(results).toHaveLength(1);
      expect(results[0].status).toBe('COMPLETED');
      expect(tracker.has(candidate.signalId!)).toBe(true);
      expect(tracker.acknowledgeCompleted(candidate.signalId!)).toBe(true);
      expect(tracker.has(candidate.signalId!)).toBe(false);
    } finally {
      try { fs.unlinkSync(stateFile); } catch {}
    }
  });
});
