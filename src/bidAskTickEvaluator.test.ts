import { evaluateBidAskTicks, BidAskTickEvaluationInput } from './bidAskTickEvaluator';

const plan = { entryPrice: 100, stopPrice: 98, targetPrice: 104, riskDistance: 2, entryWindowBars: 4, maxHoldBars: 4 };
const candle = { timestamp: 900_000, open: 101, high: 103, low: 99, close: 101 };
const base = (direction: 'long' | 'short', quotes: BidAskTickEvaluationInput['quotes']): BidAskTickEvaluationInput => ({
  direction, zoneLow: 99, zoneHigh: 101, startTimestamp: 0, plan,
  candles15m: [candle], quotes, requireReaction: false, targetFillPolicy: 'touch_at_limit',
});

describe('evaluateBidAskTicks', () => {
  test('long entry requires ASK touch, not BID-only touch', () => {
    const noFill = evaluateBidAskTicks(base('long', [{ timestampMs: 1_000_000, bid: 99.9, ask: 100.1 }]));
    expect(noFill.status).toBe('WAITING_ENTRY');
    const fill = evaluateBidAskTicks(base('long', [{ timestampMs: 1_000_000, bid: 99.8, ask: 100 }]));
    expect(fill.entryPrice).toBe(100);
  });

  test('short entry requires BID touch, not ASK-only touch', () => {
    const noFill = evaluateBidAskTicks(base('short', [{ timestampMs: 1_000_000, bid: 99.9, ask: 100.1 }]));
    expect(noFill.status).toBe('WAITING_ENTRY');
    const fill = evaluateBidAskTicks(base('short', [{ timestampMs: 1_000_000, bid: 100, ask: 100.2 }]));
    expect(fill.entryPrice).toBe(100);
  });

  test('long stop monitors BID and fills at observed adverse quote', () => {
    const result = evaluateBidAskTicks(base('long', [
      { timestampMs: 1_000_000, bid: 100, ask: 100.1 },
      { timestampMs: 1_001_000, bid: 97.8, ask: 98.0 },
    ]));
    expect(result.reason).toBe('STOP_MARKET_FIRST_EXECUTABLE_QUOTE');
    expect(result.exitPrice).toBe(97.8);
  });

  test('short stop monitors ASK', () => {
    const result = evaluateBidAskTicks(base('short', [
      { timestampMs: 1_000_000, bid: 100, ask: 100.1 },
      { timestampMs: 1_001_000, bid: 101.8, ask: 102.2 },
    ]));
    expect(result.exitPrice).toBe(102.2);
  });

  test('long target monitors BID and uses explicit touch-limit proxy', () => {
    const result = evaluateBidAskTicks(base('long', [
      { timestampMs: 1_000_000, bid: 100, ask: 100.1 },
      { timestampMs: 1_001_000, bid: 104, ask: 104.1 },
    ]));
    expect(result.reason).toBe('TARGET_TOUCH_LIMIT_PROXY');
    expect(result.exitPrice).toBe(104);
    expect(result.rr).toBe(2);
  });

  test('short target monitors ASK', () => {
    const result = evaluateBidAskTicks(base('short', [
      { timestampMs: 1_000_000, bid: 100, ask: 100.1 },
      { timestampMs: 1_001_000, bid: 95.9, ask: 96 },
    ]));
    expect(result.exitPrice).toBe(96);
  });

  test('rejects out-of-order and crossed quotes', () => {
    expect(() => evaluateBidAskTicks(base('long', [
      { timestampMs: 1_001_000, bid: 100, ask: 100.1 },
      { timestampMs: 1_000_000, bid: 100, ask: 100.1 },
    ]))).toThrow('Out-of-order');
    expect(() => evaluateBidAskTicks(base('long', [
      { timestampMs: 1_000_000, bid: 101, ask: 100.1 },
    ]))).toThrow('Invalid BID/ASK');
  });
});
