import { Candle, StructureEvent } from '../src/types';
import { findDisplacementLeg } from '../src/displacementLeg';
import { detectOrderBlock } from '../src/obDetector';

describe('Order Block Detector', () => {
  const dummyEvent = (idx: number, direction: 'bullish' | 'bearish'): StructureEvent => ({
    type: 'BOS',
    direction,
    brokenSwing: { type: 'high', price: 10, formedAtIndex: 0, confirmedAtIndex: 2, timestamp: 0 },
    breakCandleIndex: idx,
    breakTimestamp: 1000 * idx,
    breakClosePrice: 15,
  });

  test('should detect valid OB for bullish leg', () => {
    const candles: Candle[] = [
      { timestamp: 0, open: 12, high: 13, low: 9, close: 10 }, // Red/Bearish OB candle
      { timestamp: 1000, open: 10, high: 16, low: 10, close: 15 }, // Green/Bullish displacement
    ];

    const event = dummyEvent(1, 'bullish');
    const leg = findDisplacementLeg(candles, event);
    const ob = detectOrderBlock(candles, leg, event);

    expect(ob).not.toBeNull();
    expect(ob!.formedAtIndex).toBe(0);
    expect(ob!.high).toBe(13);
    expect(ob!.low).toBe(9);
    expect(ob!.direction).toBe('bullish');
  });

  test('should return null if leg startIndex has no preceding candle', () => {
    const candles: Candle[] = [
      { timestamp: 0, open: 10, high: 16, low: 10, close: 15 },
    ];

    const event = dummyEvent(0, 'bullish');
    const leg = findDisplacementLeg(candles, event);
    const ob = detectOrderBlock(candles, leg, event);

    expect(ob).toBeNull();
  });

  test('should return null if preceding candle is a doji', () => {
    const candles: Candle[] = [
      { timestamp: 0, open: 12, high: 12, low: 12, close: 12 }, // Doji at index 0
      { timestamp: 1000, open: 12, high: 16, low: 12, close: 15 }, // Bullish Y candle at index 1
      { timestamp: 2000, open: 15, high: 18, low: 14, close: 17 }, // Bullish break candle at index 2
    ];

    const event = dummyEvent(2, 'bullish');
    const leg = findDisplacementLeg(candles, event); // leg startIndex will be 1 (Y)
    const ob = detectOrderBlock(candles, leg, event); // obIndex is Y.index - 1 = 0 (doji)

    expect(ob).toBeNull();
  });

  test('expands OB distal bound to protect adjacent sweep wick on displacement start candle', () => {
    const bearishCandles: Candle[] = [
      { timestamp: 0, open: 107.48, high: 107.52, low: 107.43, close: 107.51 }, // Bullish OB
      { timestamp: 1000, open: 107.51, high: 107.57, low: 107.44, close: 107.46 }, // Bearish displacement sweeping higher (107.57)
    ];
    const bearEvent = dummyEvent(1, 'bearish');
    const bearLeg = findDisplacementLeg(bearishCandles, bearEvent);
    const bearOb = detectOrderBlock(bearishCandles, bearLeg, bearEvent);
    expect(bearOb).not.toBeNull();
    expect(bearOb!.high).toBe(107.57);
    expect(bearOb!.low).toBe(107.43);

    const bullishCandles: Candle[] = [
      { timestamp: 0, open: 100.5, high: 100.6, low: 100.2, close: 100.3 }, // Bearish OB
      { timestamp: 1000, open: 100.3, high: 100.9, low: 100.0, close: 100.8 }, // Bullish displacement sweeping lower (100.0)
    ];
    const bullEvent = dummyEvent(1, 'bullish');
    const bullLeg = findDisplacementLeg(bullishCandles, bullEvent);
    const bullOb = detectOrderBlock(bullishCandles, bullLeg, bullEvent);
    expect(bullOb).not.toBeNull();
    expect(bullOb!.low).toBe(100.0);
    expect(bullOb!.high).toBe(100.6);
  });

  test('trims proximal 25% lip on bloated OB (> 2.2x 14-bar avg range) while keeping protected extreme', () => {
    const candles: Candle[] = [];
    for (let i = 0; i < 14; i += 1) {
      candles.push({ timestamp: i * 1000, open: 100, high: 101, low: 100, close: 100.5 }); // range = 1.0
    }
    // Index 14: oversized bullish candle for bearish leg, range = 4.0 (> 2.2 * 1.0)
    candles.push({ timestamp: 14_000, open: 100.2, high: 104.0, low: 100.0, close: 103.8 });
    // Index 15: bearish displacement candle
    candles.push({ timestamp: 15_000, open: 103.8, high: 103.9, low: 98.0, close: 98.5 });

    const bearEvent = dummyEvent(15, 'bearish');
    const bearLeg = findDisplacementLeg(candles, bearEvent);
    const bearOb = detectOrderBlock(candles, bearLeg, bearEvent);
    expect(bearOb).not.toBeNull();
    // Protected extreme stays 104.0, proximal low trimmed by 25% of 4.0 (1.0) -> 101.0
    expect(bearOb!.high).toBe(104.0);
    expect(bearOb!.low).toBeCloseTo(101.0, 5);

    // Also verify bullish bloated OB
    const bullCandles: Candle[] = [];
    for (let i = 0; i < 14; i += 1) {
      bullCandles.push({ timestamp: i * 1000, open: 100, high: 101, low: 100, close: 100.5 }); // range = 1.0
    }
    bullCandles.push({ timestamp: 14_000, open: 103.8, high: 104.0, low: 100.0, close: 100.2 }); // range = 4.0
    bullCandles.push({ timestamp: 15_000, open: 100.2, high: 106.0, low: 100.1, close: 105.5 });

    const bullEvent = dummyEvent(15, 'bullish');
    const bullLeg = findDisplacementLeg(bullCandles, bullEvent);
    const bullOb = detectOrderBlock(bullCandles, bullLeg, bullEvent);
    expect(bullOb).not.toBeNull();
    // Protected low stays 100.0, proximal high trimmed by 25% of 4.0 -> 103.0
    expect(bullOb!.low).toBe(100.0);
    expect(bullOb!.high).toBeCloseTo(103.0, 5);
  });
});
