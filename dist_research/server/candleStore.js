"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.CandleStore = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const atomicFile_1 = require("./atomicFile");
class CandleStore {
    dataDir;
    constructor(dataDir) {
        const rawDir = dataDir ?? process.env.CANDLE_DATA_DIR ?? 'data';
        this.dataDir = path.isAbsolute(rawDir) ? rawDir : path.resolve(process.cwd(), rawDir);
    }
    getDataDir() {
        return this.dataDir;
    }
    getFilePath(symbol, timeframe) {
        return path.join(this.dataDir, `${symbol}_${timeframe}.json`);
    }
    getFileMtime(symbol, timeframe) {
        const filePath = this.getFilePath(symbol, timeframe);
        if (!fs.existsSync(filePath))
            return null;
        try {
            return fs.statSync(filePath).mtimeMs;
        }
        catch {
            return null;
        }
    }
    isFresh(symbol, timeframe, maxAgeMs, minCandles = 20) {
        if (maxAgeMs <= 0)
            return false;
        const mtime = this.getFileMtime(symbol, timeframe);
        if (!mtime)
            return false;
        const now = Date.now();
        const age = Math.max(0, now - mtime);
        if (age >= maxAgeMs)
            return false;
        const candles = this.getCandles(symbol, timeframe);
        const intervalMs = timeframe === '1m' ? 60_000 : timeframe === '15m' ? 900_000
            : timeframe === '1h' ? 3_600_000 : 14_400_000;
        const last = candles[candles.length - 1];
        const requiredClosedBar = Math.floor(now / intervalMs) * intervalMs - intervalMs;
        // A recently rewritten file can still contain yesterday's bars.
        return candles.length >= minCandles && Number.isFinite(last?.timestamp)
            && last.timestamp >= requiredClosedBar && last.timestamp <= now;
    }
    appendCandle(symbol, timeframe, candle) {
        if (!fs.existsSync(this.dataDir)) {
            fs.mkdirSync(this.dataDir, { recursive: true });
        }
        const filePath = this.getFilePath(symbol, timeframe);
        let candles = this.getCandles(symbol, timeframe);
        let appended = false;
        if (candles.length === 0) {
            candles.push(candle);
            appended = true;
        }
        else {
            const lastCandle = candles[candles.length - 1];
            if (candle.timestamp > lastCandle.timestamp) {
                candles.push(candle);
                appended = true;
            }
            else if (candle.timestamp === lastCandle.timestamp) {
                // Overwrite last candle. It may still be an updated market-data snapshot.
                candles[candles.length - 1] = candle;
                appended = true;
            }
            else {
                return;
            }
        }
        if (candles.length > 500) {
            candles = candles.slice(candles.length - 500);
        }
        try {
            (0, atomicFile_1.atomicWriteFileSync)(filePath, JSON.stringify(candles, null, 2), 'utf8');
        }
        catch (error) {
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
                    const { UserShadowPortfolioTracker } = await Promise.resolve().then(() => __importStar(require('./userShadowPortfolioTracker')));
                    UserShadowPortfolioTracker.getInstance().on1mCandles(symbol, candles);
                }
                catch (err) {
                    console.warn(`[UserShadowPortfolioTracker] on1mCandles failed for ${symbol}:`, err);
                }
            })();
        }
    }
    getCandles(symbol, timeframe) {
        const filePath = this.getFilePath(symbol, timeframe);
        if (!fs.existsSync(filePath))
            return [];
        let lastError = null;
        for (let attempt = 0; attempt < 5; attempt++) {
            try {
                const content = fs.readFileSync(filePath, 'utf8');
                const parsed = JSON.parse(content);
                if (!Array.isArray(parsed) || !parsed.every(isStoredCandle)) {
                    throw new Error('file does not contain a valid candle array');
                }
                return parsed;
            }
            catch (error) {
                lastError = error;
                // Pause briefly before retrying in case of concurrent file write/lock
                const start = Date.now();
                while (Date.now() - start < 50) { }
            }
        }
        throw new Error(`[CandleStore] Failed to read ${filePath}: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
    }
    async processOutcomeTracking(symbol, candles) {
        try {
            const { defaultMarketDataOutcomeTracker } = await Promise.resolve().then(() => __importStar(require('../src/signalOutcomeTracker')));
            const { appendCompletedSignalOutcomeEvidenceAsync } = await Promise.resolve().then(() => __importStar(require('./outcomeEvidenceRecorder')));
            const results = defaultMarketDataOutcomeTracker.process(symbol, candles);
            for (const result of results) {
                if (result.status !== 'COMPLETED' || !result.outcome)
                    continue;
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
                console.log(`[OutcomeTracker] ${signalId} -> ${result.outcome.outcomeType}` +
                    ` | RR=${result.rrAchieved ?? 'n/a'}` +
                    ` | exit=${new Date(result.outcome.timestamp).toISOString()}`);
            }
            try {
                const { ShadowCohortTracker } = await Promise.resolve().then(() => __importStar(require('./shadowCohortTracker')));
                ShadowCohortTracker.getInstance().process(symbol, candles);
            }
            catch (shadowErr) {
                console.warn(`[ShadowCohortTracker] Failed for ${symbol}:`, shadowErr);
            }
            try {
                const { UserShadowPortfolioTracker } = await Promise.resolve().then(() => __importStar(require('./userShadowPortfolioTracker')));
                UserShadowPortfolioTracker.getInstance().on15mCandles(symbol, candles);
            }
            catch (userShadowErr) {
                console.warn(`[UserShadowPortfolioTracker] on15mCandles failed for ${symbol}:`, userShadowErr);
            }
        }
        catch (error) {
            console.warn(`[OutcomeTracker] Processing failed for ${symbol}:`, error);
        }
    }
}
exports.CandleStore = CandleStore;
function normalizeOutcomeType(outcomeType) {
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
function isStoredCandle(value) {
    if (!value || typeof value !== 'object')
        return false;
    const candidate = value;
    return Number.isFinite(candidate.timestamp) &&
        Number.isFinite(candidate.open) &&
        Number.isFinite(candidate.high) &&
        Number.isFinite(candidate.low) &&
        Number.isFinite(candidate.close);
}
