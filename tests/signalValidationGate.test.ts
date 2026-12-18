import { evaluateSignalValidationGate } from '../src/signalValidationGate';
import { NotificationCandidate } from '../server/pipeline';

describe('Signal Validation Gate', () => {
  function candidate(overrides: Partial<NotificationCandidate> = {}): NotificationCandidate {
    const base: NotificationCandidate = {
      symbol: 'EURUSD',
      tradeDirection: 'long',
      poiType: 'OB',
      poi: {
        direction: 'bullish',
        candleIndex: 10,
        high: 1.1010,
        low: 1.1000,
        formedAtIndex: 10,
        relatedEvent: {
          type: 'BOS',
          direction: 'bullish',
          brokenSwing: {} as any,
          breakCandleIndex: 12,
          breakTimestamp: 1717300000000,
          breakClosePrice: 1.1020,
        },
      } as any,
      gradeResult: {
        totalScore: 6,
        grade: 'A',
        entryAllowed: true,
        blockReasons: [],
        breakdown: {
          htfBiasPD: 2,
          displacement: 1,
          structure: 1,
          sweep: 2,
          poiQuality: 0,
        },
      },
      uniqueKey: 'signal',
      signalId: 'signal',
      signalContext: {
        signalId: 'signal',
        pair: 'EURUSD',
        direction: 'long',
        timeframe: '15m',
        grade: 'A',
        score: 6,
        timestamp: 1717300000000,
        lifecycle: {
          states: ['DETECTED', 'GRADED'],
          currentState: 'GRADED',
        },
      } as any,
      currentPrice: 1.1005,
      poiFormedTimestamp: 1717290000000,
      bias4H: 'bullish',
      bias1H: 'bullish',
      poiTestCount: 0,
      pd4H: 'discount',
      pd1H: 'discount',
      admissionProfile: 'PRODUCTION',
      ...overrides,
    };
    return base;
  }

  const execution = {
    decisionCalibration: {
      status: 'ELIGIBLE',
      reason: { code: 'OK', message: 'eligible' },
      checks: [],
    },
  } as any;

  test('passes a fresh actionable setup', () => {
    const result = evaluateSignalValidationGate(candidate(), execution);
    expect(result.version).toBe(2);
    expect(result.validationDecision).toBe('PASS');
    expect(result.entryValidation).toBe('PASS');
    expect(result.confirmationValidation).toBe('PASS');
    expect(result.htfConsistency).toBe('PASS');
  });

  test('allows setup even when price moved further from entry zone without invalidating', () => {
    const result = evaluateSignalValidationGate(candidate({ currentPrice: 1.1050 }), execution);
    expect(result.validationDecision).toBe('PASS');
    expect(result.entryValidation).toBe('PASS');
  });

  test('fails when HTF direction conflicts with trade direction', () => {
    const result = evaluateSignalValidationGate(candidate({ bias4H: 'bearish' }), execution);
    expect(result.validationDecision).toBe('FAIL');
    expect(result.htfConsistency).toBe('FAIL');
    expect(result.rejectionReason.join(' ')).toContain('HTF bias does not match');
  });

  test('fails stale market data before Telegram delivery', () => {
    const result = evaluateSignalValidationGate(candidate({
      marketDataTimestamp: Date.now() - 31 * 60 * 1000,
    }), execution);
    expect(result.entryValidation).toBe('FAIL');
    expect(result.rejectionReason).toContain('market data is stale or timestamp is invalid');
  });

  test('invalidates a BUY after price crosses below the zone', () => {
    const result = evaluateSignalValidationGate(candidate({ currentPrice: 1.0998 }), execution);
    expect(result.entryValidation).toBe('FAIL');
    expect(result.rejectionReason).toContain('completed candle close crossed the invalidation side of the entry zone');
  });

  test('invalidates a SELL after price crosses above the zone', () => {
    const setup = candidate({
      tradeDirection: 'short',
      currentPrice: 1.1012,
      bias4H: 'bearish',
      bias1H: 'bearish',
      pd4H: 'premium',
      pd1H: 'premium',
    });
    setup.poi.direction = 'bearish';
    setup.poi.relatedEvent.direction = 'bearish';
    const result = evaluateSignalValidationGate(setup, execution);
    expect(result.entryValidation).toBe('FAIL');
    expect(result.rejectionReason).toContain('completed candle close crossed the invalidation side of the entry zone');
  });

  test('does not invalidate a wick when the completed 15M close remains inside the zone', () => {
    const result = evaluateSignalValidationGate(candidate({
      currentPrice: 1.0995,
      validationClosePrice: 1.1001,
    }), execution);
    expect(result.entryValidation).toBe('PASS');
  });

  test('does not expire a valid POI solely based on calendar age window', () => {
    const now = Date.now();
    const result = evaluateSignalValidationGate(candidate({
      marketDataTimestamp: now,
      poiFormedTimestamp: now - (5 * 24 * 60 * 60 * 1000),
      poiTimeframe: '15m',
    }), execution);
    expect(result.entryValidation).toBe('PASS');
  });

  test('permits setups in 4H or 1H EQ context', () => {
    const result = evaluateSignalValidationGate(candidate({ pd4H: 'eq', pd1H: 'eq' }), execution);
    expect(result.validationDecision).toBe('PASS');
    expect(result.htfConsistency).toBe('PASS');
  });

  test('permits setups with 4H PD conflict when allowTrendContinuationPD is true', () => {
    const continuationCandidate = candidate({
      tradeDirection: 'short',
      bias4H: 'bearish',
      bias1H: 'bearish',
      pd4H: 'discount',
      allowTrendContinuationPD: true,
    });
    const result = evaluateSignalValidationGate(continuationCandidate, execution);
    expect(result.htfConsistency).toBe('PASS');
  });

  test('rejects setups with 4H PD conflict when allowTrendContinuationPD is not set', () => {
    const conflictingCandidate = candidate({
      tradeDirection: 'short',
      bias4H: 'bearish',
      bias1H: 'bearish',
      pd4H: 'discount',
    });
    const result = evaluateSignalValidationGate(conflictingCandidate, execution);
    expect(result.htfConsistency).toBe('FAIL');
    expect(result.rejectionReason).toContain('4H premium/discount context conflicts with the trade');
  });

  test('rejects POI and structure direction mismatches', () => {
    const poiMismatch = candidate();
    poiMismatch.poi.direction = 'bearish';
    expect(evaluateSignalValidationGate(poiMismatch, execution).rejectionReason)
      .toContain('POI direction conflicts with trade direction');

    const structureMismatch = candidate();
    structureMismatch.poi.relatedEvent.direction = 'bearish';
    expect(evaluateSignalValidationGate(structureMismatch, execution).rejectionReason)
      .toContain('structure direction conflicts with trade direction');
  });

  test('rejects adverse momentum marubozu candle into entry zone without rejection', () => {
    const c = candidate();
    c.tradeDirection = 'long';
    c.atr15mPips = 10;
    c.validationClosePrice = 1.1001;
    c.triggerCandle = {
      timestamp: Date.now(),
      open: 1.1020,
      high: 1.1020,
      low: 1.1000,
      close: 1.1001,
    };

    const result = evaluateSignalValidationGate(c, execution);
    expect(result.validationDecision).toBe('FAIL');
    expect(result.rejectionReason).toContain('adverse momentum marubozu candle into entry zone without rejection');
  });

  test('rejects exhaustion sweep with shallow FVG in HTF opposing territory', () => {
    const c = candidate();
    c.tradeDirection = 'long';
    c.poiType = 'FVG';
    c.poi = {
      direction: 'bullish',
      gapLow: 1.1000,
      gapHigh: 1.1010,
      relatedEvent: { ...c.poi.relatedEvent, direction: 'bullish' },
    } as any;
    c.pd4H = 'discount';
    c.pd1H = 'premium';
    c.pd15M = 'eq';
    c.triggerCandle = {
      timestamp: Date.now(),
      open: 1.1005,
      high: 1.1020,
      low: 1.1004,
      close: 1.1006,
    };

    const result = evaluateSignalValidationGate(c, execution);
    expect(result.validationDecision).toBe('FAIL');
    expect(result.rejectionReason).toContain(
      'exhaustion sweep with premature shallow FVG in HTF opposing territory; deep discount/OTE retracement required'
    );
  });

  test('rejects during active NewsGuard freeze window and recovers once cleared', () => {
    const { NewsGuard } = require('../server/newsGuard') as typeof import('../server/newsGuard');
    const guard = NewsGuard.getInstance();
    const eventTimeMs = Date.now();
    try {
      guard.registerEvent({
        id: 'TEST_CPI_FREEZE',
        name: 'Test US CPI Release',
        event_time_utc: new Date(eventTimeMs).toISOString(),
        currency: 'USD',
        impact: 'CRITICAL',
      });

      const frozenCandidate = candidate();
      frozenCandidate.symbol = 'EURUSD';
      frozenCandidate.marketDataTimestamp = eventTimeMs;

      const blocked = evaluateSignalValidationGate(frozenCandidate, execution);
      expect(blocked.validationDecision).toBe('FAIL');
      expect(blocked.rejectionReason.some(r => r.includes('high-impact economic news freeze window active'))).toBe(true);

      guard.clearCustomEvents();
      const recovered = evaluateSignalValidationGate(frozenCandidate, execution);
      expect(recovered.rejectionReason.some(r => r.includes('high-impact economic news freeze window active'))).toBe(false);
    } finally {
      guard.clearCustomEvents();
    }
  });

  test('rejects during midnight rollover spread window when ENABLE_ROLLOVER_SPREAD_GUARD is true', () => {
    const prevFlag = process.env.ENABLE_ROLLOVER_SPREAD_GUARD;
    jest.useFakeTimers().setSystemTime(Date.UTC(2026, 9, 15, 21, 15, 0));
    try {
      process.env.ENABLE_ROLLOVER_SPREAD_GUARD = 'true';
      const c = candidate();
      c.marketDataTimestamp = Date.UTC(2026, 9, 15, 21, 10, 0);

      const result = evaluateSignalValidationGate(c, execution);
      expect(result.validationDecision).toBe('FAIL');
      expect(result.rejectionReason.some(r => r.includes('prop firm midnight rollover spread spike window'))).toBe(true);
    } finally {
      jest.useRealTimers();
      if (prevFlag === undefined) {
        delete process.env.ENABLE_ROLLOVER_SPREAD_GUARD;
      } else {
        process.env.ENABLE_ROLLOVER_SPREAD_GUARD = prevFlag;
      }
    }
  });

  test('enforces proximity-bounded inducementMagnet (blocks near cluster, allows far cluster)', () => {
    const nearCandidate = candidate();
    nearCandidate.atr15mPips = 12;
    nearCandidate.inducementMagnet = {
      type: 'EQL',
      priceLevel: 1.0992,
      pointsCount: 2,
      distancePips: 8,
      isActive: true,
      description: 'Near EQL cluster within dynamic stop-sweep reach',
    };

    const nearResult = evaluateSignalValidationGate(nearCandidate, execution);
    expect(nearResult.validationDecision).toBe('FAIL');
    expect(nearResult.rejectionReason).toContain('active inducement liquidity cluster exists behind the stop loss');

    const farCandidate = candidate();
    farCandidate.atr15mPips = 12;
    farCandidate.inducementMagnet = {
      type: 'EQL',
      priceLevel: 1.0960,
      pointsCount: 2,
      distancePips: 40,
      isActive: true,
      description: 'Distant EQL cluster beyond dynamic max distance',
    };

    const farResult = evaluateSignalValidationGate(farCandidate, execution);
    expect(farResult.rejectionReason).not.toContain('active inducement liquidity cluster exists behind the stop loss');
  });
});
