import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { shouldAllowTrendContinuationPD } from '../server/pipeline';
import { isSymbolBlacklisted, isSymbolQuarantined } from '../server/universe';
import { NewsGuard } from '../server/newsGuard';
import { SetupFamilyGuard } from '../server/setupFamilyGuard';
import type { DisplacementQuality, PremiumDiscountState } from '../src/types';
import type { ModelState } from '../src/modelDeterminer';
import type { NotificationCandidate } from '../server/pipeline';

function makePd(status: 'premium' | 'discount' | 'eq'): PremiumDiscountState {
  return {
    status,
    fibValue: status === 'premium' ? 0.8 : status === 'discount' ? 0.2 : 0.5,
    rangeHigh: 1.1100,
    rangeLow: 1.0900,
  };
}

function makeDq(gradePoints: 2 | 1 | 0 | -2, quality: DisplacementQuality['quality']): DisplacementQuality {
  return {
    legDirection: 'bullish',
    bodyRatioScore: 1,
    consecutiveScore: 1,
    fvgScore: 1,
    sizeScore: 1,
    volumeScore: 0.5,
    volumeRatio: 1.6,
    totalScore: 4.5,
    quality,
    gradePoints,
  };
}

const strongModel2: ModelState = {
  model: 'model2_continuation',
  regime: 'bullish',
  triggeringSweep: null,
  triggeringBOS: null,
};

describe('Begonya parity shields (without Macro Gate)', () => {
  test('shouldAllowTrendContinuationPD enforces strict 6-layer continuation rules without Macro Gate', () => {
    const pdDiscount = makePd('discount');
    const pdPremium = makePd('premium');
    const pdEq = makePd('eq');
    const strongDq = makeDq(2, 'güçlü');

    // Baseline valid continuation setup passes without requiring macroEvaluation
    expect(
      shouldAllowTrendContinuationPD(
        'EURUSD',
        'long',
        'bullish',
        'bullish',
        pdDiscount,
        strongModel2,
        strongDq,
        pdEq,
        {
          currentTrend15m: 'bullish',
          poiStructureEventType: 'BOS',
          structureEvents4H: [{ type: 'BOS', direction: 'bullish' }],
          structureEvents1H: [{ type: 'BOS', direction: 'bullish' }],
          opposingObstacle: {
            hasObstacle: true,
            obstacleType: 'OB',
            timeframe: '15m',
            distancePips: 25,
            level: { high: 1.1150, low: 1.1140 },
            warningText: 'Distant OB',
          },
          isExhaustionSweep: false,
        }
      )
    ).toBe(true);

    // 1. Exhaustion sweep veto
    expect(
      shouldAllowTrendContinuationPD(
        'EURUSD',
        'long',
        'bullish',
        'bullish',
        pdDiscount,
        strongModel2,
        strongDq,
        pdEq,
        { isExhaustionSweep: true }
      )
    ).toBe(false);

    // 2. Opposing obstacle <= 15 pips veto
    expect(
      shouldAllowTrendContinuationPD(
        'EURUSD',
        'long',
        'bullish',
        'bullish',
        pdDiscount,
        strongModel2,
        strongDq,
        pdEq,
        {
          opposingObstacle: {
            hasObstacle: true,
            obstacleType: 'OB',
            timeframe: '15m',
            distancePips: 12,
            level: { high: 1.1025, low: 1.1018 },
            warningText: 'Close opposing OB wall',
          },
        }
      )
    ).toBe(false);

    // 3. Opposite 15M trend blocks continuation
    expect(
      shouldAllowTrendContinuationPD(
        'EURUSD',
        'long',
        'bullish',
        'bullish',
        pdDiscount,
        strongModel2,
        strongDq,
        pdEq,
        { currentTrend15m: 'bearish' }
      )
    ).toBe(false);

    // 4. Bare CHoCH on 1H + 4H without BOS stair-stepping is rejected
    expect(
      shouldAllowTrendContinuationPD(
        'EURUSD',
        'long',
        'bullish',
        'bullish',
        pdDiscount,
        strongModel2,
        strongDq,
        pdEq,
        {
          currentTrend15m: 'bullish',
          poiStructureEventType: 'CHoCH',
          structureEvents4H: [{ type: 'CHoCH', direction: 'bullish' }],
          structureEvents1H: [{ type: 'CHoCH', direction: 'bullish' }],
        }
      )
    ).toBe(false);

    // 5. Anti-FOMO double premium is rejected even with strong displacement
    expect(
      shouldAllowTrendContinuationPD(
        'EURUSD',
        'long',
        'bullish',
        'bullish',
        pdPremium,
        strongModel2,
        strongDq,
        pdPremium,
        {
          currentTrend15m: 'bullish',
          poiStructureEventType: 'BOS',
          structureEvents1H: [{ type: 'BOS', direction: 'bullish' }],
        }
      )
    ).toBe(false);
  });

  test('quarantines toxic symbols from config/symbol_quarantine.json when enabled', () => {
    const prevPath = process.env.SYMBOL_QUARANTINE_PATH;
    const prevEnabled = process.env.SYMBOL_QUARANTINE_ENABLED;
    try {
      process.env.SYMBOL_QUARANTINE_PATH = path.resolve(process.cwd(), 'config', 'symbol_quarantine.json');
      delete process.env.SYMBOL_QUARANTINE_ENABLED;

      expect(isSymbolQuarantined('NAS100')).toBe(true);
      expect(isSymbolQuarantined('EURGBP')).toBe(true);
      expect(isSymbolBlacklisted('NAS100')).toBe(true);
      expect(isSymbolQuarantined('EURUSD')).toBe(false);

      process.env.SYMBOL_QUARANTINE_ENABLED = 'false';
      expect(isSymbolQuarantined('NAS100')).toBe(false);
    } finally {
      if (prevPath === undefined) delete process.env.SYMBOL_QUARANTINE_PATH;
      else process.env.SYMBOL_QUARANTINE_PATH = prevPath;
      if (prevEnabled === undefined) delete process.env.SYMBOL_QUARANTINE_ENABLED;
      else process.env.SYMBOL_QUARANTINE_ENABLED = prevEnabled;
    }
  });

  test('NewsGuard enforces scheduled freeze windows from config/news_events.json', () => {
    const prevLoad = process.env.NEWS_GUARD_LOAD_DISK_IN_TEST;
    try {
      process.env.NEWS_GUARD_LOAD_DISK_IN_TEST = 'true';
      const guard = NewsGuard.getInstance();
      guard.reloadConfig();

      // Scheduled FOMC_2026_09_16 is at 2026-09-16T18:00:00Z
      const duringFomcMs = Date.parse('2026-09-16T18:05:00Z');
      const frozen = guard.checkNewsFreeze('EURUSD', duringFomcMs);
      expect(frozen.isFrozen).toBe(true);
      expect(frozen.activeEvent?.id).toBe('FOMC_2026_09_16');

      const outsideFomcMs = Date.parse('2026-09-16T19:00:00Z');
      expect(guard.checkNewsFreeze('EURUSD', outsideFomcMs).isFrozen).toBe(false);
    } finally {
      if (prevLoad === undefined) delete process.env.NEWS_GUARD_LOAD_DISK_IN_TEST;
      else process.env.NEWS_GUARD_LOAD_DISK_IN_TEST = prevLoad;
    }
  });

  test('SetupFamilyGuard persists notification history to disk across restarts', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfg-persist-'));
    const now = Date.now();
    try {
      const guard1 = new SetupFamilyGuard({ dataDir: tempDir });
      const cand = {
        symbol: 'EURUSD',
        tradeDirection: 'long',
        poiType: 'OB',
        poi: {
          direction: 'bullish',
          low: 1.1000,
          high: 1.1010,
          candleIndex: 10,
          formedAtIndex: 10,
          mitigated: false,
          relatedEvent: {
            type: 'BOS',
            direction: 'bullish',
            level: 1.1020,
            breakCandleIndex: 11,
            breakTimestamp: now - 5000,
            breakClosePrice: 1.1025,
            brokenSwing: { index: 5, timestamp: now - 50_000, price: 1.1020, type: 'high' },
          },
        },
        gradeResult: {
          totalScore: 9,
          grade: 'A+',
          entryAllowed: true,
          blockReasons: [],
          breakdown: { htfBiasPD: 2, displacement: 2, structure: 2, sweep: 2, poiQuality: 1 },
        },
      } as unknown as NotificationCandidate;

      guard1.recordNotification(cand, now);
      expect(fs.existsSync(path.join(tempDir, 'setup_family_guard.json'))).toBe(true);

      const guard2 = new SetupFamilyGuard({ dataDir: tempDir });
      const check = guard2.shouldAllow(cand, now + 30 * 60 * 1000);
      expect(check.allowed).toBe(false);
      expect(check.reason).toContain('Duplicate setup family');
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
