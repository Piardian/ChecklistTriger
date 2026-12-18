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
exports.buildMegalordEntryIntent = buildMegalordEntryIntent;
exports.publishMegalordEntryIntent = publishMegalordEntryIntent;
/** Append native admitted entry intents. No fills, outcomes, broker calls or alerts. */
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const signalOutcomeTracker_1 = require("../src/signalOutcomeTracker");
function buildMegalordEntryIntent(candidate, observedAt) {
    if (!Number.isFinite(observedAt) || observedAt < Date.UTC(2000, 0, 1)) {
        throw new Error('Explicit epoch-ms observation time required');
    }
    const plan = (0, signalOutcomeTracker_1.buildResearchOutcomePlan)(candidate);
    const direction = candidate.tradeDirection === 'long' ? 'LONG' : 'SHORT';
    const sign = direction === 'LONG' ? 1 : -1;
    if (!(plan.entryPrice > 0 && plan.stopPrice > 0 && sign * (plan.entryPrice - plan.stopPrice) > 0)) {
        throw new Error('Native original entry/stop geometry required');
    }
    return {
        schema_version: 1, source_kind: 'NATIVE_ENTRY_INTENT',
        signal_id: `CLT_NATIVE_${candidate.signalId ?? candidate.uniqueKey}`,
        symbol: candidate.symbol, direction,
        entry_time: new Date(observedAt).toISOString(), available_at: new Date(observedAt).toISOString(),
        entry_price: plan.entryPrice, sl_price: plan.stopPrice,
        // Root Megalord's existing default builds TP1; native target is preserved.
        tp1_price: 0, tp2_price: plan.targetPrice,
        status: 'PENDING_LIMIT', grade: candidate.gradeResult.grade, poi_type: candidate.poiType,
    };
}
function publishMegalordEntryIntent(candidate, observedAt = Date.now()) {
    if (process.env.IS_REPLAY === 'true' || process.env.NODE_ENV === 'test')
        return false;
    try {
        const row = buildMegalordEntryIntent(candidate, observedAt);
        const file = process.env.MEGALORD_ENTRY_INTENTS_PATH ?? path.join('evidence', 'megalord_entry_intents.jsonl');
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.appendFileSync(file, JSON.stringify(row) + '\n', 'utf8');
        return true;
    }
    catch (error) {
        // Passive publication failure must not alter native admission/tracking.
        console.warn('[MegalordEntryBridge] intent could not be archived');
        return false;
    }
}
