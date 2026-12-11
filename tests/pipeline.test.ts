import * as fs from 'fs';
import * as path from 'path';
import { CandleStore } from '../server/candleStore';
import { NotifiedStore } from '../server/notifiedStore';
import { isStaleWithReversed15mTrend, runPipeline, STALE_REVERSED_15M_TREND_MS } from '../server/pipeline';
import { Candle, SwingPoint } from '../src/types';
import * as scorerModule from '../src/displacementQualityScorer';
import * as structureModule from '../src/structureDetector';

describe('Pipeline Orchestrator', () => {
  const testDir = path.join(__dirname, 'temp_pipeline_test');
  let candleStore: CandleStore;
  let notifiedStore: NotifiedStore;

  beforeEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    delete process.env.ENABLE_SIGNAL_QUALITY_ENGINE;
    candleStore = new CandleStore(testDir);
    notifiedStore = new NotifiedStore(testDir);
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  test('should return empty list if candles are missing or length < 15', () => {
    const res = runPipeline('EURUSD', candleStore, notifiedStore);
    expect(res).toEqual([]);
  });

  test('should terminate and return empty list if bias4H is not directional (e.g. range)', () => {
    // Fill 15 dummy candles on 4h, 1h, 15m
    for (let i = 0; i < 20; i++) {
      candleStore.appendCandle('EURUSD', '4h', { timestamp: i * 1000, open: 100, high: 100, low: 100, close: 100 });
      candleStore.appendCandle('EURUSD', '1h', { timestamp: i * 1000, open: 100, high: 100, low: 100, close: 100 });
      candleStore.appendCandle('EURUSD', '15m', { timestamp: i * 1000, open: 100, high: 100, low: 100, close: 100 });
    }

    const res = runPipeline('EURUSD', candleStore, notifiedStore);
    // Since bias4H is undefined or range, it stops immediately.
    expect(res).toEqual([]);
  });

  test('should run entire pipeline end-to-end, trigger candidates on strong setups, deduplicate notifications, and skip weak setups', () => {
    const candles: Candle[] = [];
    for (let i = 0; i < 25; i++) {
      candles.push({
        timestamp: i * 1000,
        open: 100,
        high: 100,
        low: 100,
        close: 100,
      });
    }

    // Swing Low 1 at index 4
    candles[2].low = 60;
    candles[3].low = 55;
    candles[4].low = 50;
    candles[5].low = 70;
    candles[6].low = 75;

    // Swing High 1 at index 8
    candles[6].high = 110;
    candles[7].high = 120;
    candles[8].high = 150;
    candles[9].high = 130;
    candles[10].high = 125;

    // Swing Low 2 at index 12
    candles[10].low = 120;
    candles[11].low = 110;
    candles[12].low = 90;
    candles[13].low = 100;
    candles[14].low = 105;

    // Set close at index 13 to be in discount zone (relative to High 1 and Low 1)
    candles[13].close = 85;

    // Swing High 2 at index 16
    candles[14].high = 110;
    candles[15].high = 115;
    candles[16].high = 200;
    candles[17].high = 115;
    candles[17].low = 115;
    candles[17].open = 115;
    candles[17].close = 115; // doji

    // Displacement leg (indices 18, 19, 20)
    candles[18].open = 120;
    candles[18].close = 150;
    candles[18].high = 150;
    candles[18].low = 120;

    candles[19].open = 150;
    candles[19].close = 180;
    candles[19].high = 180;
    candles[19].low = 150;

    candles[20].open = 180;
    candles[20].close = 220; // breakout of High 2 (200)
    candles[20].high = 220;
    candles[20].low = 195;

    // Populate candleStore with separate 4H/1H context and 15M execution structure.
    appendPipelineCandles(candleStore, 'EURUSD', candles);

    // Use a deterministic observation time so the 48-hour POI TTL is evaluated against the fixture, not wall-clock time.
    const analysisTimestamp = Date.UTC(2026, 5, 1, 0, 0, 0);
    // First run should trigger notifications.
    const res1 = runPipeline('EURUSD', candleStore, notifiedStore, analysisTimestamp);
    expect(res1.length).toBeGreaterThan(0);
    expect(res1[0].gradeResult.entryAllowed).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(res1[0], 'signalQualityResult')).toBe(false);

    // Detection remains side-effect free until the delivery layer owns the candidate.
    const res2 = runPipeline('EURUSD', candleStore, notifiedStore, analysisTimestamp);
    expect(res2.map(candidate => candidate.uniqueKey)).toEqual(res1.map(candidate => candidate.uniqueKey));

    for (const candidate of res1) {
      notifiedStore.markAsNotified(candidate.uniqueKey);
      if (candidate.dedupeKey) notifiedStore.markAsNotified(candidate.dedupeKey);
    }
    expect(runPipeline('EURUSD', candleStore, notifiedStore, analysisTimestamp)).toEqual([]);
  });

  test('should attach SignalQualityResult only when observer feature flag is enabled', () => {
    process.env.ENABLE_SIGNAL_QUALITY_ENGINE = 'true';

    const candles: Candle[] = [];
    for (let i = 0; i < 25; i++) {
      candles.push({
        timestamp: Date.UTC(2024, 5, 3, 7, i, 0),
        open: 100,
        high: 100,
        low: 100,
        close: 100,
      });
    }

    candles[2].low = 60;
    candles[3].low = 55;
    candles[4].low = 50;
    candles[5].low = 70;
    candles[6].low = 75;
    candles[6].high = 110;
    candles[7].high = 120;
    candles[8].high = 150;
    candles[9].high = 130;
    candles[10].high = 125;
    candles[10].low = 120;
    candles[11].low = 110;
    candles[12].low = 90;
    candles[13].low = 100;
    candles[14].low = 105;
    candles[13].close = 85;
    candles[14].high = 110;
    candles[15].high = 115;
    candles[16].high = 200;
    candles[17].high = 115;
    candles[17].low = 115;
    candles[17].open = 115;
    candles[17].close = 115;
    candles[18].open = 120;
    candles[18].close = 150;
    candles[18].high = 150;
    candles[18].low = 120;
    candles[19].open = 150;
    candles[19].close = 180;
    candles[19].high = 180;
    candles[19].low = 150;
    candles[20].open = 180;
    candles[20].close = 110;
    candles[20].high = 110;
    candles[20].low = 97;

    appendPipelineCandles(candleStore, 'EURUSD', candles);

    const analysisTimestamp = Date.UTC(2024, 5, 3, 12, 0, 0);
    const res = runPipeline('EURUSD', candleStore, notifiedStore, analysisTimestamp);

    expect(res.length).toBeGreaterThan(0);
    expect(res[0].signalQualityResult?.version).toBe(1);
    expect(res[0].gradeResult.entryAllowed).toBe(true);
  });

  test('should completely skip candidates if displacement quality gradePoints is less than 1 or null', () => {
    const candles: Candle[] = [];
    for (let i = 0; i < 25; i++) {
      candles.push({ timestamp: i * 1000, open: 100, high: 100, low: 100, close: 100 });
    }
    candles[2].low = 60; candles[3].low = 55; candles[4].low = 50; candles[5].low = 70; candles[6].low = 75;
    candles[6].high = 110; candles[7].high = 120; candles[8].high = 150; candles[9].high = 130; candles[10].high = 125;
    candles[10].low = 120; candles[11].low = 110; candles[12].low = 90; candles[13].low = 100; candles[14].low = 105;
    candles[13].close = 85;
    candles[14].high = 110; candles[15].high = 115; candles[16].high = 200;
    candles[17].high = 115; candles[17].low = 115; candles[17].open = 115; candles[17].close = 115;

    candles[18].open = 120; candles[18].close = 150; candles[18].high = 150; candles[18].low = 120;
    candles[19].open = 150; candles[19].close = 180; candles[19].high = 180; candles[19].low = 150;
    candles[20].open = 180; candles[20].close = 220; candles[20].high = 220; candles[20].low = 180;

    candles.forEach(c => {
      candleStore.appendCandle('EURUSD', '4h', c);
      candleStore.appendCandle('EURUSD', '1h', c);
      candleStore.appendCandle('EURUSD', '15m', c);
    });

    // Mock displacement quality to return null (insufficient data) or gradePoints = 0
    const mockDq = jest.spyOn(scorerModule, 'scoreDisplacementQuality').mockReturnValue({
      legDirection: 'bullish',
      bodyRatioScore: 0,
      consecutiveScore: 0,
      fvgScore: 0,
      sizeScore: 0,
      totalScore: 0,
      quality: 'zayıf',
      gradePoints: 0,
    });

    const res = runPipeline('EURUSD', candleStore, notifiedStore);
    expect(res).toEqual([]); // Completely skipped

    mockDq.mockRestore();
  });

  test('should process normally and trigger candidates if displacement quality gradePoints is 1 or more', () => {
    const candles: Candle[] = [];
    for (let i = 0; i < 25; i++) {
      candles.push({ timestamp: i * 1000, open: 100, high: 100, low: 100, close: 100 });
    }
    candles[2].low = 60; candles[3].low = 55; candles[4].low = 50; candles[5].low = 70; candles[6].low = 75;
    candles[6].high = 110; candles[7].high = 120; candles[8].high = 150; candles[9].high = 130; candles[10].high = 125;
    candles[10].low = 120; candles[11].low = 110; candles[12].low = 90; candles[13].low = 100; candles[14].low = 105;
    candles[13].close = 85;
    candles[14].high = 110; candles[15].high = 115; candles[16].high = 200;
    candles[17].high = 115; candles[17].low = 115; candles[17].open = 115; candles[17].close = 115;

    candles[18].open = 120; candles[18].close = 150; candles[18].high = 150; candles[18].low = 120;
    candles[19].open = 150; candles[19].close = 180; candles[19].high = 180; candles[19].low = 150;
    candles[20].open = 180; candles[20].close = 110; candles[20].high = 110; candles[20].low = 97;

    appendPipelineCandles(candleStore, 'GBPUSD', candles);

    const mockDq = jest.spyOn(scorerModule, 'scoreDisplacementQuality').mockReturnValue({
      legDirection: 'bullish',
      bodyRatioScore: 1,
      consecutiveScore: 1,
      fvgScore: 1,
      sizeScore: 1,
      totalScore: 4,
      quality: 'güçlü',
      gradePoints: 2,
    });

    const analysisTimestamp = Date.UTC(2026, 5, 1, 0, 0, 0);
    const res = runPipeline('GBPUSD', candleStore, notifiedStore, analysisTimestamp);
    expect(res.length).toBeGreaterThan(0);

    mockDq.mockRestore();
  });

  test('isStaleWithReversed15mTrend enforces 9-hour boundary and allows normal pullbacks under 9h', () => {
    const breakTs = Date.UTC(2026, 5, 1, 0, 0, 0);
    // <= 9h with opposite 15m trend -> allowed (normal pullback window)
    expect(isStaleWithReversed15mTrend('long', 'bearish', breakTs, breakTs + STALE_REVERSED_15M_TREND_MS)).toBe(false);
    expect(isStaleWithReversed15mTrend('short', 'bullish', breakTs, breakTs + 4 * 3600_000)).toBe(false);

    // > 9h with opposite 15m trend -> rejected as stale + reversed
    expect(isStaleWithReversed15mTrend('long', 'bearish', breakTs, breakTs + STALE_REVERSED_15M_TREND_MS + 1)).toBe(true);
    expect(isStaleWithReversed15mTrend('short', 'bullish', breakTs, breakTs + 10.5 * 3600_000)).toBe(true);

    // > 9h with aligned 15m trend -> still allowed
    expect(isStaleWithReversed15mTrend('long', 'bullish', breakTs, breakTs + 24 * 3600_000)).toBe(false);
    expect(isStaleWithReversed15mTrend('short', 'bearish', breakTs, breakTs + 24 * 3600_000)).toBe(false);
  });

  test('rejects zombie POIs that were historically invalidated by an earlier close even after recovering', () => {
    const candles: Candle[] = Array.from({ length: 25 }, (_, i) => ({
      timestamp: i * 1000,
      open: 100,
      high: 100,
      low: 100,
      close: 100,
    }));
    appendPipelineCandles(candleStore, 'EURUSD', candles);

    // Simulate an earlier bearish close invalidating the long OB (low=82) followed by a rebound back inside
    candleStore.appendCandle('EURUSD', '15m', { timestamp: 25_000, open: 89, high: 90, low: 78, close: 80 });
    candleStore.appendCandle('EURUSD', '15m', { timestamp: 26_000, open: 80, high: 92, low: 80, close: 90 });

    const analysisTimestamp = Date.UTC(2026, 5, 1, 0, 0, 0);
    const res = runPipeline('EURUSD', candleStore, notifiedStore, analysisTimestamp);
    expect(res).toEqual([]);
  });

  test('rejects > 9h POIs when 15M trend has reversed, while allowing identical setup at <= 9h', () => {
    const T0 = Date.UTC(2026, 5, 1, 0, 0, 0);
    const realDetectStructure = structureModule.detectStructure;

    const runWithLastBarOffset = (offsetAfterBreakMs: number, symbol: 'EURUSD' | 'GBPUSD') => {
      const store = new CandleStore(path.join(testDir, `${symbol}_${offsetAfterBreakMs}`));
      const nStore = new NotifiedStore(path.join(testDir, `notified_${symbol}_${offsetAfterBreakMs}`));
      const baseCandles: Candle[] = Array.from({ length: 25 }, (_, i) => ({
        timestamp: T0 + i * 15 * 60_000,
        open: 100,
        high: 100,
        low: 100,
        close: 100,
      }));
      appendPipelineCandles(store, symbol, baseCandles);

      const breakTs = T0 + 20 * 15 * 60_000;
      const target15mTs = breakTs + offsetAfterBreakMs;
      store.appendCandle(symbol, '15m', {
        timestamp: target15mTs,
        open: 89,
        high: 91,
        low: 89,
        close: 90,
      });

      const spy = jest.spyOn(structureModule, 'detectStructure').mockImplementation((candlesArg, swingsArg) => {
        const res = realDetectStructure(candlesArg, swingsArg);
        if (candlesArg[candlesArg.length - 1]?.timestamp === target15mTs) {
          return {
            ...res,
            currentTrend: 'bearish',
          };
        }
        return res;
      });

      try {
        const analysisTimestamp = target15mTs + 10 * 3600_000;
        return runPipeline(symbol, store, nStore, analysisTimestamp);
      } finally {
        spy.mockRestore();
      }
    };

    const allowedWithin9h = runWithLastBarOffset(8 * 3600_000, 'EURUSD');
    expect(allowedWithin9h.length).toBeGreaterThan(0);

    const rejectedAfter9h = runWithLastBarOffset(10 * 3600_000, 'GBPUSD');
    expect(rejectedAfter9h).toEqual([]);
  });
});

function appendPipelineCandles(
  candleStore: CandleStore,
  symbol: 'EURUSD' | 'GBPUSD',
  candles15m: Candle[]
): void {
  // Clean 15M fixture: two rising swing highs/lows followed by a bullish BOS.
  for (let i = 0; i < 25; i += 1) {
    candles15m[i] = {
      timestamp: candles15m[i].timestamp,
      open: 100,
      high: 101,
      low: 99,
      close: 100,
    };
  }

  candles15m[2].low = 60;
  candles15m[3].low = 55;
  candles15m[4].low = 50;
  candles15m[5].low = 70;
  candles15m[6].low = 75;

  candles15m[6].high = 80;
  candles15m[6].low = 70;
  candles15m[7].high = 85;
  candles15m[7].low = 72;
  candles15m[8].high = 90;
  candles15m[8].low = 75;
  candles15m[9].high = 88;
  candles15m[9].low = 73;
  candles15m[10].high = 86;
  candles15m[10].low = 82;
  candles15m[11].high = 101;
  candles15m[11].low = 85;
  candles15m[12].high = 101;
  candles15m[12].low = 80;
  candles15m[13].high = 101;
  candles15m[13].low = 88;
  candles15m[14].high = 92;
  candles15m[14].low = 87;

  candles15m[15].high = 95;
  candles15m[15].low = 90;
  candles15m[16].high = 100;
  candles15m[16].low = 90;
  candles15m[17].high = 99;
  candles15m[17].low = 90;

  // Bearish OB candle immediately before the bullish displacement leg.
  candles15m[17] = {
    timestamp: candles15m[17].timestamp,
    open: 99,
    high: 99,
    low: 82,
    close: 92,
  };

  candles15m[18] = {
    timestamp: candles15m[18].timestamp,
    open: 91,
    high: 98.5,
    low: 90.5,
    close: 98,
  };
  candles15m[19] = {
    timestamp: candles15m[19].timestamp,
    open: 92,
    high: 99.5,
    low: 91.5,
    close: 99,
  };
  candles15m[20] = {
    timestamp: candles15m[20].timestamp,
    open: 99,
    high: 110,
    low: 99,
    close: 110,
  };
  // Keep the post-break observation window neutral and below the midpoint so
  // the latest closed price remains in 4H/1H Discount without creating a new swing.
  for (let i = 21; i < 25; i += 1) {
    candles15m[i] = {
      timestamp: candles15m[i].timestamp,
      open: 89,
      high: 91,
      low: 89,
      close: 90,
    };
  }

  // 4H/1H context: bullish structure with current price in Discount.
  const contextCandles = candles15m.map(candle => ({ ...candle }));
  contextCandles[8].high = 150;
  contextCandles[16].high = 200;
  contextCandles[20].close = 110;

  contextCandles.forEach(candle => {
    candleStore.appendCandle(symbol, '4h', candle);
    candleStore.appendCandle(symbol, '1h', candle);
  });
  candles15m.forEach(candle => candleStore.appendCandle(symbol, '15m', candle));
}
