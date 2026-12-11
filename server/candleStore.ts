import * as fs from 'fs';
import * as path from 'path';
import { Symbol } from './universe';
export type { Symbol } from './universe';
import type { SignalOutcomeType } from '../src/signalOutcome';
import { atomicWriteFileSync } from './atomicFile';

export type Timeframe = '1m' | '15m' | '1h' | '4h';

export interface StoredCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export class CandleStore {
  private dataDir: string;

  constructor(dataDir?: string) {
    const rawDir = dataDir ?? process.env.CANDLE_DATA_DIR ?? 'data';
    this.dataDir = path.isAbsolute(rawDir) ? rawDir : path.resolve(process.cwd(), rawDir);
  }

  getDataDir(): string {
    return this.dataDir;
  }

  getFilePath(symbol: Symbol, timeframe: Timeframe): string {
    return path.join(this.dataDir, `${symbol}_${timeframe}.json`);
  }

  getFileMtime(symbol: Symbol, timeframe: Timeframe): number | null {
    const filePath = this.getFilePath(symbol, timeframe);
    if (!fs.existsSync(filePath)) return null;
    try {
      return fs.statSync(filePath).mtimeMs;
    } catch {
      return null;
    }
  }

  isFresh(symbol: Symbol, timeframe: Timeframe, maxAgeMs: number, minCandles = 20): boolean {
    if (maxAgeMs <= 0) return false;
    const mtime = this.getFileMtime(symbol, timeframe);
    if (!mtime) return false;
    const now = Date.now();
    const age = Math.max(0, now - mtime);
    if (age >= maxAgeMs) return false;

    const candles = this.getCandles(symbol, timeframe);
    const intervalMs = timeframe === '1m' ? 60_000 : timeframe === '15m' ? 900_000
      : timeframe === '1h' ? 3_600_000 : 14_400_000;
    const last = candles[candles.length - 1];
    const requiredClosedBar = Math.floor(now / intervalMs) * intervalMs - intervalMs;
    // A recently rewritten file can still contain yesterday's bars.
    return candles.length >= minCandles && Number.isFinite(last?.timestamp)
      && last.timestamp >= requiredClosedBar && last.timestamp <= now;
  }

  appendCandle(symbol: Symbol, timeframe: Timeframe, candle: StoredCandle): void {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }

    const filePath = this.getFilePath(symbol, timeframe);
    let candles = this.getCandles(symbol, timeframe);
    let appended = false;

    if (candles.length === 0) {
      candles.push(candle);
      appended = true;
    } else {
      const lastCandle = candles[candles.length - 1];
      if (candle.timestamp > lastCandle.timestamp) {
        candles.push(candle);
        appended = true;
      } else if (candle.timestamp === lastCandle.timestamp) {
        // Overwrite last candle. It may still be an updated market-data snapshot.
        candles[candles.length - 1] = candle;
        appended = true;
      } else {
        return;
      }
    }

    if (candles.length > 500) {
      candles = candles.slice(candles.length - 500);
    }

    try {
      atomicWriteFileSync(filePath, JSON.stringify(candles, null, 2), 'utf8');
    } catch (error) {
      throw new Error(`[CandleStore] Failed to persist ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Dynamic import avoids a module cycle: outcomeTracker depends on pipeline types,
    // while CandleStore is imported by the live pipeline itself.
    if (appended && timeframe === '15m') {
      void this.processOutcomeTracking(symbol, candles);
    }

    if (appended && timeframe === '1m') {
      void (async () => {
        try {
          const { UserShadowPortfolioTracker } = await import('./userShadowPortfolioTracker');
          UserShadowPortfolioTracker.getInstance().on1mCandles(symbol, candles as unknown as import('../src/types').Candle[]);
        } catch (err) {
          console.warn(`[UserShadowPortfolioTracker] on1mCandles failed for ${symbol}:`, err);
        }
      })();
    }
  }

  getCandles(symbol: Symbol, timeframe: Timeframe): StoredCandle[] {
    const filePath = this.getFilePath(symbol, timeframe);
    if (!fs.existsSync(filePath)) return [];

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const parsed: unknown = JSON.parse(content);
        if (!Array.isArray(parsed) || !parsed.every(isStoredCandle)) {
          throw new Error('file does not contain a valid candle array');
        }
        return parsed;
      } catch (error) {
        lastError = error;
        // Pause briefly before retrying in case of concurrent file write/lock
        const start = Date.now();
        while (Date.now() - start < 50) {}
      }
    }
    throw new Error(`[CandleStore] Failed to read ${filePath}: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
  }

  private async processOutcomeTracking(symbol: string, candles: readonly StoredCandle[]): Promise<void> {
    try {
      const { defaultMarketDataOutcomeTracker } = await import('../src/signalOutcomeTracker');
      const { appendCompletedSignalOutcomeEvidenceAsync } = await import('./outcomeEvidenceRecorder');
      const results = defaultMarketDataOutcomeTracker.process(symbol, candles);

      for (const result of results) {
        if (result.status !== 'COMPLETED' || !result.outcome) continue;

        const signalId = result.outcome.signalId;
        await appendCompletedSignalOutcomeEvidenceAsync({
          signalId,
          outcomeType: normalizeOutcomeType(result.outcome.outcomeType),
          holdingTimeMs: result.entryTriggeredAt === null
            ? null
            : Math.max(0, result.outcome.timestamp - result.entryTriggeredAt),
          rrAchieved: result.rrAchieved,
          maximumFavorableExcursion: result.maximumFavorableExcursion,
          maximumAdverseExcursion: result.maximumAdverseExcursion,
          exitTimestamp: result.outcome.timestamp,
          exitReason: result.outcome.reason.message,
          evaluation: result.evaluation,
        });

        defaultMarketDataOutcomeTracker.acknowledgeCompleted(signalId);
        console.log(
          `[OutcomeTracker] ${signalId} -> ${result.outcome.outcomeType}` +
          ` | RR=${result.rrAchieved ?? 'n/a'}` +
          ` | exit=${new Date(result.outcome.timestamp).toISOString()}`
        );
      }

      try {
        const { ShadowCohortTracker } = await import('./shadowCohortTracker');
        ShadowCohortTracker.getInstance().process(symbol, candles as unknown as import('../src/types').Candle[]);
      } catch (shadowErr) {
        console.warn(`[ShadowCohortTracker] Failed for ${symbol}:`, shadowErr);
      }

      try {
        const { UserShadowPortfolioTracker } = await import('./userShadowPortfolioTracker');
        UserShadowPortfolioTracker.getInstance().on15mCandles(symbol, candles);
      } catch (userShadowErr) {
        console.warn(`[UserShadowPortfolioTracker] on15mCandles failed for ${symbol}:`, userShadowErr);
      }
    } catch (error) {
      console.warn(`[OutcomeTracker] Processing failed for ${symbol}:`, error);
    }
  }
}

function normalizeOutcomeType(
  outcomeType: SignalOutcomeType
): 'TP' | 'SL' | 'BE' | 'MANUAL' | 'EXPIRED' | 'CANCELLED' | 'UNKNOWN' {
  switch (outcomeType) {
    case 'TAKE_PROFIT': return 'TP';
    case 'STOP_LOSS': return 'SL';
    case 'BREAK_EVEN': return 'BE';
    case 'EXPIRED': return 'EXPIRED';
    case 'CANCELLED': return 'CANCELLED';
    case 'MANUAL_CANCELLED': return 'MANUAL';
    case 'UNKNOWN': return 'UNKNOWN';
    default: return 'UNKNOWN';
  }
}

function isStoredCandle(value: unknown): value is StoredCandle {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return Number.isFinite(candidate.timestamp) &&
    Number.isFinite(candidate.open) &&
    Number.isFinite(candidate.high) &&
    Number.isFinite(candidate.low) &&
    Number.isFinite(candidate.close);
}
