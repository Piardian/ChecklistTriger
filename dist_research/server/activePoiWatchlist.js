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
exports.ActivePoiWatchlist = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
class ActivePoiWatchlist {
    static instance = null;
    dataDir;
    records = new Map();
    loaded = false;
    saveTimeout = null;
    /**
     * Intraday / Swing POI Watchlist TTL (24 Hours).
     * After 24 hours without retest, short-horizon watchlist priority decays.
     */
    static DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
    constructor(dataDir = 'data') {
        this.dataDir = dataDir;
        this.load();
    }
    static getInstance(dataDir = 'data') {
        if (!ActivePoiWatchlist.instance) {
            ActivePoiWatchlist.instance = new ActivePoiWatchlist(dataDir);
        }
        return ActivePoiWatchlist.instance;
    }
    static resetInstance() {
        ActivePoiWatchlist.instance = null;
    }
    getFilePath() {
        return path.join(this.dataDir, 'active_poi_watchlist.json');
    }
    static generatePoiId(symbol, timeframe, poiType, direction, formedTimestamp, low, high) {
        return `POI:${symbol}:${timeframe}:${direction}:${poiType}:${formedTimestamp}:${low.toFixed(6)}:${high.toFixed(6)}`;
    }
    registerOrUpdatePoi(params) {
        const id = ActivePoiWatchlist.generatePoiId(params.symbol, params.timeframe, params.poiType, params.direction, params.formedTimestamp, params.low, params.high);
        const now = Date.now();
        const existing = this.records.get(id);
        let status = 'ACTIVE';
        if (params.isInvalidated) {
            status = 'INVALIDATED';
        }
        else if (params.isNotified) {
            status = 'TESTED';
        }
        else if (existing && (existing.status === 'TESTED' || existing.status === 'INVALIDATED')) {
            status = existing.status;
        }
        else if (now - params.formedTimestamp > ActivePoiWatchlist.DEFAULT_TTL_MS) {
            status = 'EXPIRED';
        }
        const record = {
            id,
            symbol: params.symbol,
            timeframe: params.timeframe,
            poiType: params.poiType,
            direction: params.direction,
            low: params.low,
            high: params.high,
            formedTimestamp: params.formedTimestamp,
            breakTimestamp: params.breakTimestamp,
            createdAt: existing ? existing.createdAt : now,
            lastCheckedAt: now,
            testCount: params.testCount ?? existing?.testCount ?? 0,
            status,
        };
        this.records.set(id, record);
        if (process.env.NODE_ENV === 'test') {
            this.save();
        }
        else {
            this.saveDebounced();
        }
        return record;
    }
    markPoiTested(symbol, poiIdOrSubstring) {
        let changed = false;
        for (const [id, record] of this.records.entries()) {
            if (record.symbol === symbol) {
                if (!poiIdOrSubstring || id.includes(poiIdOrSubstring) || (poiIdOrSubstring && poiIdOrSubstring.includes(record.poiType))) {
                    if (record.status === 'ACTIVE') {
                        record.status = 'TESTED';
                        record.lastCheckedAt = Date.now();
                        changed = true;
                    }
                }
            }
        }
        if (changed) {
            this.save();
        }
    }
    markPoiInvalidated(symbol, poiIdOrSubstring) {
        let changed = false;
        for (const [id, record] of this.records.entries()) {
            if (record.symbol === symbol) {
                if (!poiIdOrSubstring || id.includes(poiIdOrSubstring)) {
                    if (record.status === 'ACTIVE') {
                        record.status = 'INVALIDATED';
                        record.lastCheckedAt = Date.now();
                        changed = true;
                    }
                }
            }
        }
        if (changed) {
            this.save();
        }
    }
    getActiveSymbols() {
        const now = Date.now();
        const activeSymbols = new Set();
        let stateChanged = false;
        for (const record of this.records.values()) {
            if (record.status === 'ACTIVE') {
                // Expiration check
                if (now - record.formedTimestamp > ActivePoiWatchlist.DEFAULT_TTL_MS) {
                    record.status = 'EXPIRED';
                    record.lastCheckedAt = now;
                    stateChanged = true;
                    continue;
                }
                activeSymbols.add(record.symbol);
            }
        }
        if (stateChanged) {
            this.save();
        }
        return Array.from(activeSymbols);
    }
    getActivePois() {
        const now = Date.now();
        return Array.from(this.records.values()).filter(r => r.status === 'ACTIVE' && now - r.formedTimestamp <= ActivePoiWatchlist.DEFAULT_TTL_MS);
    }
    getActivePoisForSymbol(symbol) {
        const now = Date.now();
        return Array.from(this.records.values()).filter(r => r.symbol === symbol && r.status === 'ACTIVE' && now - r.formedTimestamp <= ActivePoiWatchlist.DEFAULT_TTL_MS);
    }
    getAllRecords() {
        return Array.from(this.records.values());
    }
    prune(maxAgeMs = ActivePoiWatchlist.DEFAULT_TTL_MS) {
        const now = Date.now();
        let changed = false;
        for (const [id, record] of this.records.entries()) {
            const age = now - record.formedTimestamp;
            if (record.status === 'EXPIRED' || record.status === 'INVALIDATED' || record.status === 'TESTED') {
                // Retain inactive records for 6 hours for deduplication/telemetry, then purge
                if (now - record.lastCheckedAt > 6 * 60 * 60 * 1000) {
                    this.records.delete(id);
                    changed = true;
                }
            }
            else if (age > maxAgeMs) {
                record.status = 'EXPIRED';
                record.lastCheckedAt = now;
                changed = true;
            }
        }
        if (changed) {
            this.save();
        }
    }
    clear() {
        this.records.clear();
        this.save();
    }
    load() {
        try {
            const filePath = this.getFilePath();
            if (!fs.existsSync(filePath)) {
                this.loaded = true;
                return;
            }
            const raw = fs.readFileSync(filePath, 'utf8');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                this.records.clear();
                const now = Date.now();
                const maxRetentionMs = ActivePoiWatchlist.DEFAULT_TTL_MS + 6 * 60 * 60 * 1000;
                for (const item of parsed) {
                    if (item && item.id) {
                        if (now - item.formedTimestamp > maxRetentionMs) {
                            continue;
                        }
                        this.records.set(item.id, item);
                    }
                }
            }
            this.loaded = true;
        }
        catch (err) {
            console.warn('[ActivePoiWatchlist] Failed to read active_poi_watchlist.json, initializing empty:', err);
            this.records.clear();
            this.loaded = true;
        }
    }
    saveDebounced(delayMs = 1500) {
        if (process.env.ENABLE_TELEMETRY === 'false' || process.env.IS_REPLAY === 'true') {
            return;
        }
        if (this.saveTimeout) {
            return;
        }
        this.saveTimeout = setTimeout(() => {
            this.saveTimeout = null;
            this.save();
        }, delayMs);
        this.saveTimeout.unref?.();
    }
    save() {
        if (this.saveTimeout) {
            clearTimeout(this.saveTimeout);
            this.saveTimeout = null;
        }
        if (process.env.ENABLE_TELEMETRY === 'false' || process.env.IS_REPLAY === 'true') {
            return;
        }
        try {
            if (!fs.existsSync(this.dataDir)) {
                fs.mkdirSync(this.dataDir, { recursive: true });
            }
            const filePath = this.getFilePath();
            const data = JSON.stringify(Array.from(this.records.values()), null, 2);
            fs.writeFileSync(filePath, data, 'utf8');
        }
        catch (err) {
            console.warn('[ActivePoiWatchlist] Failed to save active_poi_watchlist.json:', err);
        }
    }
}
exports.ActivePoiWatchlist = ActivePoiWatchlist;
