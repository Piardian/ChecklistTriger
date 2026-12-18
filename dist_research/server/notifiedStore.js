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
exports.NotifiedStore = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const atomicFile_1 = require("./atomicFile");
class NotifiedStore {
    dataDir;
    pending = new Set();
    symbolCooldowns = new Map();
    constructor(dataDir = 'data') {
        this.dataDir = path.isAbsolute(dataDir) ? dataDir : path.resolve(process.cwd(), dataDir);
    }
    recordSymbolNotification(symbol, timestamp = Date.now()) {
        const s = symbol.toUpperCase();
        this.symbolCooldowns.set(s, timestamp);
        this.markAsNotified(`COOLDOWN:${s}:${timestamp}`);
    }
    isSymbolInCooldown(symbol, currentMarketTimeMs = Date.now(), cooldownMs) {
        if (process.env.ENABLE_SYMBOL_COOLDOWN === 'false')
            return false;
        const s = symbol.toUpperCase();
        const configuredHours = Number(process.env.SYMBOL_COOLDOWN_HOURS ?? '3');
        const effectiveCooldownMs = cooldownMs ?? ((Number.isFinite(configuredHours) ? configuredHours : 3) * 3600 * 1000);
        let lastTime = this.symbolCooldowns.get(s);
        if (lastTime === undefined) {
            const prefix = `COOLDOWN:${s}:`;
            const keys = this.readKeys();
            for (const k of keys) {
                if (k.startsWith(prefix)) {
                    const ts = Number(k.slice(prefix.length));
                    if (Number.isFinite(ts) && (lastTime === undefined || ts > lastTime)) {
                        lastTime = ts;
                    }
                }
            }
            if (lastTime !== undefined) {
                this.symbolCooldowns.set(s, lastTime);
            }
        }
        if (lastTime !== undefined && (currentMarketTimeMs - lastTime) < effectiveCooldownMs && (currentMarketTimeMs >= lastTime)) {
            return true;
        }
        return false;
    }
    getFilePath() {
        return path.join(this.dataDir, 'notified_pois.json');
    }
    hasBeenNotified(uniqueKey) {
        if (this.pending.has(uniqueKey) || this.pending.has(`INVALIDATED:${uniqueKey}`))
            return true;
        return this.hasDurablyBeenNotified(uniqueKey);
    }
    hasDurablyBeenNotified(uniqueKey) {
        const keys = this.readKeys();
        return keys.includes(uniqueKey) || keys.includes(`INVALIDATED:${uniqueKey}`);
    }
    /**
     * Prevents "peeling the onion" (falling back to older structural breaks) and backup FVG spam
     * from the same structural break once an impulse has been notified.
     */
    hasImpulseOrNewerBeenNotified(symbol, breakTimestamp, tradeDirection) {
        if (!Number.isFinite(breakTimestamp))
            return false;
        const prefix = `${symbol}_15m_`;
        const impulsePrefix = tradeDirection ? `IMPULSE:${symbol}:${tradeDirection}:` : `IMPULSE:${symbol}:`;
        const matchesImpulseOrNewer = (key) => {
            if (key.startsWith('INVALIDATED:'))
                return false;
            if (key.startsWith(impulsePrefix)) {
                const parts = key.split(':');
                const ts = Number(parts[parts.length - 1]);
                return Number.isFinite(ts) && ts >= breakTimestamp;
            }
            if (!key.startsWith(prefix))
                return false;
            const parts = key.split('_');
            if (parts.length < 5)
                return false;
            const notifiedBreakTs = Number(parts[4]);
            return Number.isFinite(notifiedBreakTs) && notifiedBreakTs >= breakTimestamp;
        };
        for (const key of this.pending) {
            if (matchesImpulseOrNewer(key))
                return true;
        }
        const keys = this.readKeys();
        return keys.some(matchesImpulseOrNewer);
    }
    markPending(uniqueKey) { this.pending.add(uniqueKey); }
    clearPending(uniqueKey) { this.pending.delete(uniqueKey); }
    reservePending(keys) {
        const uniqueKeys = [...new Set(keys.filter(Boolean))];
        if (uniqueKeys.some(key => this.hasBeenNotified(key)))
            return false;
        for (const key of uniqueKeys)
            this.pending.add(key);
        return true;
    }
    /**
     * Marks a zone as permanently invalidated (e.g. completed candle closed beyond invalidation side)
     * without marking its parent structural break as notified (so deeper unmitigated POIs from the same break remain valid).
     */
    markAsInvalidated(uniqueKey) {
        this.pending.delete(uniqueKey);
        if (uniqueKey.startsWith('POI:') || uniqueKey.startsWith('INVALIDATED:')) {
            this.markAsNotified(uniqueKey);
            return;
        }
        this.markAsNotified(`INVALIDATED:${uniqueKey}`);
    }
    markAsNotified(uniqueKey) {
        this.pending.delete(uniqueKey);
        if (!fs.existsSync(this.dataDir)) {
            fs.mkdirSync(this.dataDir, { recursive: true });
        }
        const filePath = this.getFilePath();
        let keys = this.readKeys();
        if (!keys.includes(uniqueKey)) {
            keys.push(uniqueKey);
        }
        // Limit to 1000 keys (prune oldest 500)
        if (keys.length > 1000) {
            keys = keys.slice(keys.length - 500);
        }
        try {
            (0, atomicFile_1.atomicWriteFileSync)(filePath, JSON.stringify(keys, null, 2), 'utf8');
        }
        catch (error) {
            throw new Error(`[NotifiedStore] Failed to persist ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    readKeys() {
        const filePath = this.getFilePath();
        if (!fs.existsSync(filePath))
            return [];
        try {
            const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            if (!Array.isArray(parsed) || !parsed.every(value => typeof value === 'string')) {
                throw new Error('file does not contain a valid string-array payload');
            }
            return parsed;
        }
        catch (error) {
            throw new Error(`[NotifiedStore] Failed to read ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
exports.NotifiedStore = NotifiedStore;
