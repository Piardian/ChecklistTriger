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
exports.NewsGuard = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
function resolveNewsConfigPath() {
    const localPath = path.resolve(process.cwd(), 'config/news_events.json');
    if (fs.existsSync(localPath)) {
        return localPath;
    }
    const siblingRepoPath = path.resolve(__dirname, '../../Begonya/config/news_events.json');
    if (fs.existsSync(siblingRepoPath)) {
        return siblingRepoPath;
    }
    return localPath;
}
/**
 * Guards signal emission and validation during high-impact economic news windows.
 */
class NewsGuard {
    static instance = null;
    configPath;
    sharedEventsPath;
    customEvents = [];
    cachedConfig = null;
    constructor() {
        this.configPath = resolveNewsConfigPath();
        this.sharedEventsPath = path.resolve(process.cwd(), 'shared/economic_events.json');
    }
    static getInstance() {
        if (!NewsGuard.instance) {
            NewsGuard.instance = new NewsGuard();
        }
        return NewsGuard.instance;
    }
    loadConfig() {
        if (this.cachedConfig)
            return this.cachedConfig;
        let config = {
            default_freeze_minutes_before: 15,
            default_freeze_minutes_after: 15,
            scheduled_events: [],
        };
        try {
            if (fs.existsSync(this.configPath)) {
                const raw = fs.readFileSync(this.configPath, 'utf-8').replace(/^\uFEFF/, '');
                config = JSON.parse(raw);
            }
        }
        catch (e) {
            console.warn(`[NewsGuard] news_events.json okunamadı: ${e}`);
        }
        this.cachedConfig = config;
        return config;
    }
    registerEvent(event) {
        this.customEvents.push(event);
    }
    clearCustomEvents() {
        this.customEvents = [];
    }
    reloadConfig() {
        this.cachedConfig = null;
        this.loadConfig();
    }
    getAllEvents() {
        if (process.env.NODE_ENV === 'test' && process.env.NEWS_GUARD_LOAD_DISK_IN_TEST !== 'true') {
            return [...this.customEvents];
        }
        const config = this.loadConfig();
        const all = [...(config.scheduled_events || []), ...this.customEvents];
        try {
            if (fs.existsSync(this.sharedEventsPath)) {
                const raw = fs.readFileSync(this.sharedEventsPath, 'utf-8').replace(/^\uFEFF/, '');
                const shared = JSON.parse(raw);
                if (Array.isArray(shared)) {
                    all.push(...shared);
                }
            }
        }
        catch {
            // ignore missing/malformed optional shared events
        }
        return all;
    }
    isSymbolAffected(event, cleanSym) {
        if (event.affects_all_symbols)
            return true;
        if (event.currency === 'ALL')
            return true;
        if (event.affects_symbols && event.affects_symbols.length > 0) {
            return event.affects_symbols.some(s => cleanSym.includes(s.toUpperCase()));
        }
        const cur = event.currency.toUpperCase();
        if (cur === 'USD') {
            return (cleanSym.includes('USD') ||
                cleanSym.includes('XAU') ||
                cleanSym.includes('GOLD') ||
                cleanSym.includes('BTC') ||
                cleanSym.includes('NAS') ||
                cleanSym.includes('SPX'));
        }
        if (cur === 'EUR') {
            return cleanSym.includes('EUR');
        }
        if (cur === 'GBP') {
            return cleanSym.includes('GBP');
        }
        return cleanSym.includes(cur);
    }
    checkNewsFreeze(symbol, checkTimeMs) {
        const config = this.loadConfig();
        const defaultBefore = config.default_freeze_minutes_before ?? 15;
        const defaultAfter = config.default_freeze_minutes_after ?? 15;
        const nowMs = checkTimeMs ?? Date.now();
        const cleanSym = (symbol || 'ALL').toUpperCase();
        const events = this.getAllEvents();
        for (const event of events) {
            if (!this.isSymbolAffected(event, cleanSym)) {
                continue;
            }
            const eventTimeMs = new Date(event.event_time_utc).getTime();
            if (isNaN(eventTimeMs))
                continue;
            const freezeBeforeMs = (event.freeze_minutes_before ?? defaultBefore) * 60 * 1000;
            const freezeAfterMs = (event.freeze_minutes_after ?? defaultAfter) * 60 * 1000;
            const windowStart = eventTimeMs - freezeBeforeMs;
            const windowEnd = eventTimeMs + freezeAfterMs;
            if (nowMs >= windowStart && nowMs <= windowEnd) {
                const diffMinutes = Math.round((nowMs - eventTimeMs) / (60 * 1000));
                let timingDesc = '';
                if (diffMinutes < 0) {
                    timingDesc = `habere ${Math.abs(diffMinutes)} dakika kaldı`;
                }
                else if (diffMinutes === 0) {
                    timingDesc = 'haber anı açıklandı!';
                }
                else {
                    timingDesc = `haberden ${diffMinutes} dakika geçti (sindirme periyodu)`;
                }
                const reason = `[${event.name}] açıklama penceresi aktif (${timingDesc}). Broker spread açılması ve slippage riski sebebiyle işlemler donduruldu.`;
                return {
                    isFrozen: true,
                    activeEvent: event,
                    minutesToEvent: diffMinutes,
                    reason,
                };
            }
        }
        return {
            isFrozen: false,
        };
    }
    getNearestUpcomingEvent(symbol, checkTimeMs) {
        const config = this.loadConfig();
        const defaultBefore = config.default_freeze_minutes_before ?? 15;
        const defaultAfter = config.default_freeze_minutes_after ?? 15;
        const nowMs = checkTimeMs ?? Date.now();
        const cleanSym = (symbol || 'ALL').toUpperCase();
        const events = this.getAllEvents();
        let bestEvent = null;
        let minMinutes = Number.POSITIVE_INFINITY;
        for (const event of events) {
            if (!this.isSymbolAffected(event, cleanSym))
                continue;
            const eventTimeMs = new Date(event.event_time_utc).getTime();
            if (isNaN(eventTimeMs))
                continue;
            const freezeBeforeMs = (event.freeze_minutes_before ?? defaultBefore) * 60 * 1000;
            const freezeAfterMs = (event.freeze_minutes_after ?? defaultAfter) * 60 * 1000;
            const inFreeze = nowMs >= (eventTimeMs - freezeBeforeMs) && nowMs <= (eventTimeMs + freezeAfterMs);
            const diffMinutes = Math.round((eventTimeMs - nowMs) / (60 * 1000));
            if (inFreeze) {
                return {
                    event,
                    minutesToEvent: diffMinutes,
                    isFrozen: true,
                };
            }
            if (diffMinutes > 0 && diffMinutes < minMinutes) {
                minMinutes = diffMinutes;
                bestEvent = event;
            }
        }
        if (bestEvent) {
            return {
                event: bestEvent,
                minutesToEvent: minMinutes,
                isFrozen: false,
            };
        }
        return null;
    }
}
exports.NewsGuard = NewsGuard;
