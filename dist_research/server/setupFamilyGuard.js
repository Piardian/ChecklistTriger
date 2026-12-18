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
exports.SetupFamilyGuard = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const DEFAULT_COOLDOWN_MS = 45 * 60 * 1000;
const DEFAULT_ZONE_OVERLAP_COOLDOWN_MS = 3 * 60 * 60 * 1000; // 3 hours (blocks intra-session churn while allowing London -> NY transitions)
const DEFAULT_OVERLAP_THRESHOLD = 0.4;
class SetupFamilyGuard {
    history = [];
    cooldownMs;
    zoneOverlapCooldownMs;
    overlapThreshold;
    dataDir;
    constructor(options = {}) {
        this.cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
        this.zoneOverlapCooldownMs =
            options.zoneOverlapCooldownMs ??
                (options.cooldownMs !== undefined ? options.cooldownMs : DEFAULT_ZONE_OVERLAP_COOLDOWN_MS);
        this.overlapThreshold = options.overlapThreshold ?? DEFAULT_OVERLAP_THRESHOLD;
        this.dataDir = options.dataDir ?? (process.env.NODE_ENV === 'test' ? undefined : 'data');
        this.loadFromDisk();
    }
    /**
     * Evaluates if a candidate is an unwanted duplicate/spam from an already notified family or depleted zone.
     */
    shouldAllow(candidate, nowMs = Date.now()) {
        this.pruneOld(nowMs);
        const zone = resolveZone(candidate);
        const breakTimestamp = candidate.poi.relatedEvent.breakTimestamp;
        const grade = candidate.gradeResult.grade;
        const score = candidate.gradeResult.totalScore;
        // 1. Same or older impulse origin event is permanently blocked (unless genuine tier upgrade of the same POI type within cooldown)
        const allSymbolDirectionHistory = this.history.filter(r => r.symbol === candidate.symbol && r.direction === candidate.tradeDirection);
        for (const recorded of allSymbolDirectionHistory) {
            if (breakTimestamp <= recorded.breakTimestamp) {
                const withinCooldown = nowMs - recorded.notifiedAt <= this.cooldownMs;
                const isSamePoiType = !recorded.poiType || recorded.poiType === candidate.poiType;
                const isGenuineTierUpgrade = withinCooldown &&
                    isSamePoiType &&
                    breakTimestamp === recorded.breakTimestamp &&
                    recorded.grade !== 'A+' &&
                    grade === 'A+' &&
                    score > recorded.score;
                if (!isGenuineTierUpgrade) {
                    return {
                        allowed: false,
                        reason: `Duplicate setup family: Impulse (${recorded.breakTimestamp}) was already notified (${recorded.grade}, score ${recorded.score}).`,
                    };
                }
            }
        }
        // 2. Overlapping price zone within zone overlap cooldown window (Stale / Depleted POI Guard)
        const recentMatching = allSymbolDirectionHistory.filter(r => nowMs - r.notifiedAt <= this.zoneOverlapCooldownMs);
        for (const recent of recentMatching) {
            const overlap = calculateOverlapRatio(zone, { low: recent.zoneLow, high: recent.zoneHigh });
            if (overlap >= this.overlapThreshold) {
                const isSamePoiType = !recent.poiType || recent.poiType === candidate.poiType;
                const isGenuineTierUpgrade = nowMs - recent.notifiedAt <= this.cooldownMs &&
                    isSamePoiType &&
                    recent.grade !== 'A+' &&
                    grade === 'A+' &&
                    score > recent.score;
                if (!isGenuineTierUpgrade) {
                    const hoursAgo = ((nowMs - recent.notifiedAt) / (60 * 60 * 1000)).toFixed(1);
                    return {
                        allowed: false,
                        reason: `Duplicate/depleted zone overlap: Similar zone (%${Math.round(overlap * 100)} overlap) was already notified ${hoursAgo}h ago (${recent.grade}, score ${recent.score}). Institutional orders depleted.`,
                    };
                }
            }
        }
        return { allowed: true, reason: 'PASS_FAMILY_GUARD' };
    }
    /**
     * Records that a notification was sent for this candidate.
     */
    recordNotification(candidate, nowMs = Date.now()) {
        const zone = resolveZone(candidate);
        this.history.push({
            symbol: candidate.symbol,
            direction: candidate.tradeDirection,
            poiType: candidate.poiType,
            breakTimestamp: candidate.poi.relatedEvent.breakTimestamp,
            zoneLow: zone.low,
            zoneHigh: zone.high,
            grade: candidate.gradeResult.grade,
            score: candidate.gradeResult.totalScore,
            notifiedAt: nowMs,
        });
        this.saveToDisk();
    }
    /**
     * Clears all recorded history (useful for test resets).
     */
    clear() {
        this.history.length = 0;
        if (this.dataDir) {
            const filePath = path.join(this.dataDir, 'setup_family_guard.json');
            try {
                if (fs.existsSync(filePath)) {
                    fs.unlinkSync(filePath);
                }
            }
            catch { }
        }
    }
    pruneOld(nowMs) {
        const cutoff = nowMs - (48 * 60 * 60 * 1000);
        while (this.history.length > 0 && this.history[0].notifiedAt < cutoff) {
            this.history.shift();
        }
    }
    loadFromDisk() {
        if (!this.dataDir)
            return;
        const filePath = path.join(this.dataDir, 'setup_family_guard.json');
        if (!fs.existsSync(filePath))
            return;
        try {
            const raw = fs.readFileSync(filePath, 'utf8');
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                this.history.push(...parsed);
                this.pruneOld(Date.now());
            }
        }
        catch { }
    }
    saveToDisk() {
        if (!this.dataDir)
            return;
        try {
            if (!fs.existsSync(this.dataDir)) {
                fs.mkdirSync(this.dataDir, { recursive: true });
            }
            const filePath = path.join(this.dataDir, 'setup_family_guard.json');
            fs.writeFileSync(filePath, JSON.stringify(this.history, null, 2), 'utf8');
        }
        catch { }
    }
}
exports.SetupFamilyGuard = SetupFamilyGuard;
function resolveZone(candidate) {
    if (candidate.poiType === 'OB') {
        const ob = candidate.poi;
        return { low: ob.low, high: ob.high };
    }
    const fvg = candidate.poi;
    return { low: fvg.gapLow, high: fvg.gapHigh };
}
function calculateOverlapRatio(zoneA, zoneB) {
    const overlapLow = Math.max(zoneA.low, zoneB.low);
    const overlapHigh = Math.min(zoneA.high, zoneB.high);
    if (overlapLow >= overlapHigh)
        return 0;
    const overlapHeight = overlapHigh - overlapLow;
    const heightA = zoneA.high - zoneA.low;
    const heightB = zoneB.high - zoneB.low;
    const minHeight = Math.min(heightA, heightB);
    if (minHeight <= 0)
        return 0;
    return overlapHeight / minHeight;
}
