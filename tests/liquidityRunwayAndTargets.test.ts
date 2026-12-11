import { evaluateLiquidityRunway } from '../server/pipeline';
import { extractCandidateDisplay } from '../server/communicationLayer';
import { evaluateOutcome } from '../src/signalOutcomeTracker';
import type { NotificationCandidate } from '../server/pipeline';
import type { Candle } from '../src/types';
import { createSignalContext } from '../src/signalContext';

function makeDummyCandle(timestamp: number, open: number, high: number, low: number, close: number): Candle {
  return { timestamp, open, high, low, close };
}

function makeDummyCandidate(direction: 'long' | 'short' = 'long'): NotificationCandidate {
  const event = {
    type: 'BOS' as const,
    direction: direction === 'long' ? 'bullish' as const : 'bearish' as const,
    brokenSwing: {} as any,
    breakCandleIndex: 10,
    breakTimestamp: 10000,
    breakClosePrice: direction === 'long' ? 1.0870 : 1.0830,
  };
  const poi = {
    direction: direction === 'long' ? 'bullish' as const : 'bearish' as const,
    candleIndex: 10,
    low: 1.0850,
    high: 1.0860,
    formedAtIndex: 10,
    relatedEvent: event,
  };
  const signalContext = createSignalContext({
    signalId: `TEST_${direction}`,
    pair: 'EURUSD',
    direction,
    timeframe: '15m',
    grade: 'A+',
    score: 9,
    timestamp: 10000,
    lifecycleStates: ['DETECTED', 'GRADED'],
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
    currentPrice: direction === 'long' ? 1.0870 : 1.0830,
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

describe('Item 2: Minimum 2.0R Liquidity Runway Filter (1:2 R:R)', () => {
  test('allows trade when open sky exists (no obstacles or magnets ahead)', () => {
    const res = evaluateLiquidityRunway(
      'EURUSD',
      'long',
      { low: 1.0850, high: 1.0860 },
      null,
      null
    );
    expect(res.allowed).toBe(true);
    expect(res.runwayR).toBeNull();
  });

  test('blocks long trade when active liquidity magnet is closer than 2.0R', () => {
    // Entry midpoint: 1.0855. Stop: 1.0849 (low - 1 pip). Risk: 0.0006 (6 pips).
    // Magnet at 1.0863 (only 8 pips ahead = 1.33R).
    const magnet = {
      type: 'EQH' as const,
      priceLevel: 1.0863,
      pointsCount: 2,
      distancePips: 8,
      isActive: true,
      description: 'EQH test',
    };
    const res = evaluateLiquidityRunway(
      'EURUSD',
      'long',
      { low: 1.0850, high: 1.0860 },
      magnet,
      null
    );
    expect(res.allowed).toBe(false);
    expect(res.runwayR).toBeLessThan(2.0);
    expect(res.barrierType).toBe('EQH');
  });

  test('allows long trade when active liquidity magnet is at 2.5R ahead', () => {
    // Magnet at 1.0872 (17 pips ahead = ~2.83R)
    const magnet = {
      type: 'EQH' as const,
      priceLevel: 1.0872,
      pointsCount: 2,
      distancePips: 17,
      isActive: true,
      description: 'EQH far away',
    };
    const res = evaluateLiquidityRunway(
      'EURUSD',
      'long',
      { low: 1.0850, high: 1.0860 },
      magnet,
      null
    );
    expect(res.allowed).toBe(true);
    expect(res.runwayR).toBeGreaterThanOrEqual(2.0);
  });

  test('blocks short trade when opposing obstacle is closer than 2.0R', () => {
    // Entry midpoint: 1.0855. Stop: 1.0861 (high + 1 pip). Risk: 0.0006.
    // Opposing Bullish OB level: low=1.0845, high=1.0848 (distance to high = 7 pips = 1.16R).
    const obstacle = {
      hasObstacle: true,
      obstacleType: 'OB' as const,
      timeframe: '15m' as const,
      level: { low: 1.0845, high: 1.0848 },
      distancePips: 7,
      warningText: 'Opposing OB',
    };
    const res = evaluateLiquidityRunway(
      'EURUSD',
      'short',
      { low: 1.0850, high: 1.0860 },
      null,
      obstacle
    );
    expect(res.allowed).toBe(false);
    expect(res.runwayR).toBeLessThan(2.0);
  });
});

describe('Item 3: Numerical Targets and Break-Even Resolution', () => {
  test('extractCandidateDisplay calculates exact TP1, TP2, TP3 and Stop levels', () => {
    const candidate = makeDummyCandidate('long');
    const display = extractCandidateDisplay(candidate);

    expect(display.entryMidpoint).toBeCloseTo(1.0855);
    expect(display.tp1Price).toBeCloseTo(1.0862, 4); // +1.0R (7 pips with dynamic buffer)
    expect(display.tp2Price).toBeCloseTo(1.0869, 4); // +2.0R (14 pips with dynamic buffer)
    expect(display.tp1Text).toContain('+1.0R | Stop Maliyete / BE');
    expect(display.tp2Text).toContain('+2.0R | 1:2R Ana Hedef');
    expect(display.stopLossText).toContain('-1.0R');
  });

  test('evaluateOutcome triggers BREAK_EVEN when price hits +1.0R and then retraces', () => {
    const candidate = makeDummyCandidate('long');
    // Entry at midpoint 1.0855, stop at 1.0849 (risk: 0.0006).
    // Target (+2R) at 1.0867.
    // Future candles:
    // Candle 0: triggers entry (low: 1.0854, high: 1.0858)
    // Candle 1: reaches +1.1R (high: 1.0862, low: 1.0856) -> Arms Break-Even
    // Candle 2: retraces to entry (low: 1.0853, high: 1.0858) -> Hits Break-Even at 1.0855
    const future = [
      makeDummyCandle(20000, 1.0865, 1.0866, 1.0854, 1.0856), // Entry triggered
      makeDummyCandle(920000, 1.0856, 1.0862, 1.0856, 1.0860), // +1.16R favorable excursion -> Arms BE
      makeDummyCandle(1820000, 1.0860, 1.0860, 1.0852, 1.0853), // Retraces through entry price 1.0855
    ];

    const result = evaluateOutcome(candidate, future, {
      entryWindowBars: 4,
      maxHoldBars: 8,
      breakEvenTriggerR: 1.0,
    });

    expect(result.status).toBe('COMPLETED');
    expect(result.outcome?.outcomeType).toBe('BREAK_EVEN');
    expect(result.rrAchieved).toBe(0);
    expect(result.outcome?.reason.code).toBe('BREAK_EVEN_REACHED');
  });

  test('Tiered TP: locks 50% profit at +1.0R and exits at BE with +0.50R net realized', () => {
    const candidate = makeDummyCandidate('long');
    const future = [
      makeDummyCandle(20000, 1.0865, 1.0866, 1.0854, 1.0856), // Entry triggered
      makeDummyCandle(920000, 1.0856, 1.0862, 1.0856, 1.0860), // +1.16R favorable excursion -> Arms BE & locks 50%
      makeDummyCandle(1820000, 1.0860, 1.0860, 1.0852, 1.0853), // Retraces to BE (1.0855)
    ];

    const result = evaluateOutcome(candidate, future, {
      entryWindowBars: 4,
      maxHoldBars: 8,
      enableTieredTpTrailing: true,
    });

    expect(result.status).toBe('COMPLETED');
    expect(result.outcome?.outcomeType).toBe('BREAK_EVEN');
    expect(result.rrAchieved).toBe(0.5); // 50% * 1.0R = 0.50R
    expect(result.outcome?.reason.code).toBe('BREAK_EVEN_REACHED');
  });

  test('Tiered TP: reaches 2.0R, books 25% TP, and trails remaining 25% stop', () => {
    const candidate = makeDummyCandidate('long');
    // Risk = 0.0006. Entry = 1.0855.
    // +1.0R = 1.0861. +2.0R = 1.0867.
    // Candle 1: reaches 1.0867 (+2.0R) -> TP1 (50% at 1R) + TP2 (25% at 2R) + Trailing stop armed at min 1.5R (1.0864)
    // Candle 2: retraces to 1.0863 (hitting trailing stop at 1.0864)
    const future = [
      makeDummyCandle(20000, 1.0865, 1.0866, 1.0854, 1.0856), // Entry triggered
      makeDummyCandle(920000, 1.0856, 1.0867, 1.0856, 1.0866), // Exactly +2.0R -> arms trailing at 1.5R
      makeDummyCandle(1820000, 1.0866, 1.0866, 1.0863, 1.0864), // Hits trailing stop at 1.5R
    ];

    const result = evaluateOutcome(candidate, future, {
      entryWindowBars: 4,
      maxHoldBars: 8,
      enableTieredTpTrailing: true,
    });

    expect(result.status).toBe('COMPLETED');
    expect(result.outcome?.outcomeType).toBe('TAKE_PROFIT');
    // 0.50 * 1.0 + 0.25 * 2.0 + 0.25 * 1.5 = 0.50 + 0.50 + 0.375 = 1.375R
    expect(result.rrAchieved).toBeCloseTo(1.375, 3);
    expect(result.outcome?.reason.code).toBe('TAKE_PROFIT_REACHED');
  });

  test('SOLUSD regression: prevents micro-pip stop (1 cent TP1) and blocks <2.0R target magnet (69.06 vs 69.43)', () => {
    const solCandidate: NotificationCandidate = {
      symbol: 'SOLUSD',
      tradeDirection: 'short',
      poiType: 'OB',
      poi: {
        direction: 'bearish',
        candleIndex: 10,
        low: 69.42,
        high: 69.44,
        formedAtIndex: 10,
        relatedEvent: {
          type: 'BOS',
          direction: 'bearish',
          brokenSwing: {} as any,
          breakCandleIndex: 10,
          breakTimestamp: 10000,
          breakClosePrice: 69.40,
        },
      },
      gradeResult: {
        totalScore: 9,
        grade: 'A+',
        entryAllowed: true,
        blockReasons: [],
        breakdown: { htfBiasPD: 2, displacement: 2, structure: 2, sweep: 2, poiQuality: 1 },
      },
      uniqueKey: 'SOL_TEST',
      currentPrice: 69.43,
      marketDataTimestamp: 10000,
      validationCloseTimestamp: 10000,
      poiFormedTimestamp: 9000,
      bias4H: 'bearish',
      bias1H: 'bearish',
      poiTestCount: 0,
      pd4H: 'premium',
      pd1H: 'premium',
      liquidityMagnet: {
        type: 'EQL',
        priceLevel: 69.06,
        pointsCount: 2,
        distancePips: 37,
        isActive: true,
        description: 'EQL magnet at 69.06',
      },
    };

    // 1. evaluateLiquidityRunway check: 69.06 is only 0.37 USD away from 69.43.
    // Solana dynamic buffer is at least 0.40 USD (risk ~0.41 USD), so 0.37 USD is ~0.90R (< 2.0R).
    const runway = evaluateLiquidityRunway(
      'SOLUSD',
      'short',
      { low: 69.42, high: 69.44 },
      solCandidate.liquidityMagnet,
      null
    );
    expect(runway.allowed).toBe(false);
    expect(runway.runwayR).toBeLessThan(1.5); // ~0.9R, NOT 37R!

    // 2. extractCandidateDisplay check: TP1 must NOT be 69.42 (1 cent away)!
    const display = extractCandidateDisplay(solCandidate);
    expect(display.entryMidpoint).toBeCloseTo(69.43, 2);
    // Dynamic buffer is 0.40 USD, so risk distance is at least 0.40 USD.
    // Short entry: Stop >= 69.83, TP1 <= 69.03 (not 69.42!)
    expect(display.tp1Price).toBeLessThanOrEqual(69.05);
    expect(display.tp1Price).not.toBeCloseTo(69.42, 2);
    expect(display.tp2Price).toBeLessThanOrEqual(68.65);
  });
});
