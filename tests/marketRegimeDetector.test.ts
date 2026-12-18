import { detectMarketRegime, findFresh4hExternalSweep } from '../src/marketRegimeDetector';
import { Candle } from '../src/types';
import { SweepEvent } from '../src/sweepDetector';

function make1hCandles(
  specs: Array<{ open: number; high: number; low: number; close: number }>,
  startTs = 1700000000000
): Candle[] {
  return specs.map((s, idx) => ({
    timestamp: startTs + idx * 3600_000,
    open: s.open,
    high: s.high,
    low: s.low,
    close: s.close,
    volume: 1000,
  }));
}

describe('marketRegimeDetector', () => {
  test('returns BALANCED_SWING when history is insufficient (<25 bars)', () => {
    const candles = make1hCandles(
      Array.from({ length: 10 }, () => ({ open: 1.1, high: 1.102, low: 1.098, close: 1.101 }))
    );
    const res = detectMarketRegime(candles);
    expect(res.regime).toBe('BALANCED_SWING');
    expect(res.reasons).toContain('insufficient_1h_history');
  });

  test('returns BALANCED_SWING on normal alternating 1H candles', () => {
    const specs = Array.from({ length: 30 }, (_, i) => {
      const bull = i % 2 === 0;
      return bull
        ? { open: 1.1000, high: 1.1020, low: 1.0990, close: 1.1015 }
        : { open: 1.1015, high: 1.1025, low: 1.0995, close: 1.1000 };
    });
    const res = detectMarketRegime(make1hCandles(specs));
    expect(res.regime).toBe('BALANCED_SWING');
    expect(res.expansionDirection).toBe('neutral');
  });

  test('detects EXPANSION_LIQUIDATION on ATR expansion with strong directional impulse', () => {
    // 25 baseline bars with ~0.0020 range
    const baseline = Array.from({ length: 25 }, (_, i) => ({
      open: 1.1000,
      high: 1.1010,
      low: 1.0990,
      close: i % 2 === 0 ? 1.1005 : 1.0995,
    }));
    // 4 strong bearish expansion bars
    const expansion = [
      { open: 1.1000, high: 1.1002, low: 1.0965, close: 1.0968 },
      { open: 1.0968, high: 1.0970, low: 1.0930, close: 1.0932 },
      { open: 1.0932, high: 1.0935, low: 1.0890, close: 1.0895 },
      { open: 1.0895, high: 1.0898, low: 1.0855, close: 1.0860 },
    ];
    const res = detectMarketRegime(make1hCandles([...baseline, ...expansion]));
    expect(res.regime).toBe('EXPANSION_LIQUIDATION');
    expect(res.expansionDirection).toBe('bearish');
    expect(res.atrExpansionRatio).toBeGreaterThanOrEqual(1.45);
    expect(res.netImpulseAtrMultiple).toBeGreaterThanOrEqual(2.2);
    expect(res.consecutiveImpulseBars).toBeGreaterThanOrEqual(4);
  });

  test('detects EXPANSION_LIQUIDATION on bullish extreme displacement', () => {
    const baseline = Array.from({ length: 26 }, () => ({
      open: 2000,
      high: 2002,
      low: 1998,
      close: 2000,
    }));
    // 4 bars net move +16 (4x baseline ATR of 4)
    const expansion = [
      { open: 2000, high: 2005, low: 1999.5, close: 2004 },
      { open: 2004, high: 2009, low: 2003.5, close: 2008 },
      { open: 2008, high: 2013, low: 2007.5, close: 2012 },
      { open: 2012, high: 2017, low: 2011.5, close: 2016 },
    ];
    const res = detectMarketRegime(make1hCandles([...baseline, ...expansion]));
    expect(res.regime).toBe('EXPANSION_LIQUIDATION');
    expect(res.expansionDirection).toBe('bullish');
    expect(res.netImpulseAtrMultiple).toBeGreaterThanOrEqual(3.2);
  });

  test('findFresh4hExternalSweep matches direction and respects 24h freshness', () => {
    const now = 1700100000000;
    const sweeps: SweepEvent[] = [
      {
        type: 'sweep_low',
        sweptLevel: 1.0800,
        penetrationDistance: 20,
        candleIndex: 10,
        timestamp: now - 30 * 3600_000, // stale (>24h)
        wickPrice: 1.0780,
      },
      {
        type: 'sweep_high',
        sweptLevel: 1.1050,
        penetrationDistance: 25,
        candleIndex: 14,
        timestamp: now - 4 * 3600_000, // fresh (4h ago)
        wickPrice: 1.1075,
      },
      {
        type: 'sweep_low',
        sweptLevel: 1.0850,
        penetrationDistance: 22,
        candleIndex: 15,
        timestamp: now + 3600_000, // future (must be ignored)
        wickPrice: 1.0828,
      },
    ];

    expect(findFresh4hExternalSweep(sweeps, 'long', now)).toBeNull();
    const shortSweep = findFresh4hExternalSweep(sweeps, 'short', now);
    expect(shortSweep).not.toBeNull();
    expect(shortSweep?.sweptLevel).toBe(1.1050);
  });
});
