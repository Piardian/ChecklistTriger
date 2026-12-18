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
exports.defaultMarketDataOutcomeTracker = exports.MarketDataOutcomeTracker = exports.calculateCeEntry = exports.evaluateEntryCandleReaction = exports.isSliceThroughCandle = exports.calculateDynamicStopBuffer = void 0;
exports.buildResearchOutcomePlan = buildResearchOutcomePlan;
exports.evaluateOutcome = evaluateOutcome;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const signalOutcome_1 = require("./signalOutcome");
const assetMetrics_1 = require("./assetMetrics");
const entryMechanics_1 = require("./entryMechanics");
Object.defineProperty(exports, "calculateDynamicStopBuffer", { enumerable: true, get: function () { return entryMechanics_1.calculateDynamicStopBuffer; } });
Object.defineProperty(exports, "isSliceThroughCandle", { enumerable: true, get: function () { return entryMechanics_1.isSliceThroughCandle; } });
Object.defineProperty(exports, "evaluateEntryCandleReaction", { enumerable: true, get: function () { return entryMechanics_1.evaluateEntryCandleReaction; } });
Object.defineProperty(exports, "calculateCeEntry", { enumerable: true, get: function () { return entryMechanics_1.calculateCeEntry; } });
const DEFAULT_ENTRY_WINDOW_BARS = 288; // 72 hours of 15M market time (excluding weekends)
const DEFAULT_MAX_HOLD_BARS = 288;
function isWeekendTimestamp(ts) {
    const d = new Date(ts);
    const day = d.getUTCDay();
    return day === 0 || day === 6; // Sunday=0, Saturday=6
}
const DEFAULT_INVALIDATION_BUFFER_PIPS = 1;
const DEFAULT_TARGET_R_MULTIPLE = 2;
function buildResearchOutcomePlan(candidate, options = {}) {
    const entryWindowBars = positiveInteger(options.entryWindowBars, DEFAULT_ENTRY_WINDOW_BARS);
    const maxHoldBars = Math.max(entryWindowBars, positiveInteger(options.maxHoldBars, DEFAULT_MAX_HOLD_BARS));
    const invalidationBufferPips = positiveNumber(options.invalidationBufferPips, DEFAULT_INVALIDATION_BUFFER_PIPS);
    const targetRMultiple = positiveNumber(options.targetRMultiple, DEFAULT_TARGET_R_MULTIPLE);
    const zone = resolveZone(candidate);
    const entryMode = options.entryMode ?? 'midpoint';
    const pipSize = (0, assetMetrics_1.getPipSize)(candidate.symbol);
    const useDynamicBuffer = options.dynamicBuffer === true;
    const invalidationBuffer = useDynamicBuffer
        ? (0, entryMechanics_1.calculateDynamicStopBuffer)(candidate.symbol, zone.low, zone.high)
        : invalidationBufferPips * pipSize;
    const entryPrice = entryMode === 'zone_touch'
        ? (candidate.tradeDirection === 'long' ? zone.high : zone.low)
        : (zone.low + zone.high) / 2;
    const zoneWidth = Math.abs(zone.high - zone.low);
    const minRisk = Math.max(pipSize * 3.0, zoneWidth * 0.20);
    if (candidate.tradeDirection === 'long') {
        let stopPrice = zone.low - invalidationBuffer;
        let riskDistance = Math.abs(entryPrice - stopPrice);
        if (riskDistance < minRisk) {
            riskDistance = minRisk;
            stopPrice = entryPrice - riskDistance;
        }
        return Object.freeze({
            entryPrice,
            stopPrice,
            targetPrice: entryPrice + riskDistance * targetRMultiple,
            riskDistance,
            entryWindowBars,
            maxHoldBars,
            sameCandleResolution: 'STOP_LOSS_FIRST',
            entryMode,
            targetRMultiple,
            dynamicBuffer: useDynamicBuffer,
        });
    }
    let stopPrice = zone.high + invalidationBuffer;
    let riskDistance = Math.abs(stopPrice - entryPrice);
    if (riskDistance < minRisk) {
        riskDistance = minRisk;
        stopPrice = entryPrice + riskDistance;
    }
    return Object.freeze({
        entryPrice,
        stopPrice,
        targetPrice: entryPrice - riskDistance * targetRMultiple,
        riskDistance,
        entryWindowBars,
        maxHoldBars,
        sameCandleResolution: 'STOP_LOSS_FIRST',
        entryMode,
        targetRMultiple,
        dynamicBuffer: useDynamicBuffer,
    });
}
function evaluateOutcome(candidate, candles, options = {}) {
    const plan = buildResearchOutcomePlan(candidate, options);
    const startTimestamp = candidate.validationCloseTimestamp ?? candidate.marketDataTimestamp ?? candidate.poi.relatedEvent.breakTimestamp;
    const future = normalizeFutureCandles(candles, startTimestamp);
    const includePricePath = options.includePricePath === true;
    const isLong = candidate.tradeDirection === 'long';
    const requireReaction = options.requireReaction ?? (process.env.REQUIRE_ENTRY_REACTION === 'true');
    const zone = resolveZone(candidate);
    let entryIndex = -1;
    let marketBarsCounted = 0;
    let expiredIndex = -1;
    for (let index = 0; index < future.length; index += 1) {
        if (isWeekendTimestamp(future[index].timestamp))
            continue;
        marketBarsCounted += 1;
        if (marketBarsCounted > plan.entryWindowBars) {
            expiredIndex = Math.max(0, index - 1);
            break;
        }
        const candle = future[index];
        // Pre-fill Stop Invalidation Check:
        // If candle opened beyond stop loss or plunged through stop before reaching entry,
        // cancel pending limit due to zone invalidation
        const stopBreachedPrior = isLong
            ? (candle.open <= plan.stopPrice || (candle.low <= plan.stopPrice && candle.open < plan.entryPrice))
            : (candle.open >= plan.stopPrice || (candle.high >= plan.stopPrice && candle.open > plan.entryPrice));
        if (stopBreachedPrior) {
            break;
        }
        if (candle.low <= plan.entryPrice && candle.high >= plan.entryPrice) {
            // Reached entry level. If requireReaction is true, check slice-through momentum guard
            if (requireReaction) {
                const sliced = (0, entryMechanics_1.isSliceThroughCandle)(candidate.tradeDirection, candle, zone.low, zone.high);
                if (sliced) {
                    break; // Cancel limit due to high-momentum breach without reaction
                }
            }
            entryIndex = index;
            break;
        }
    }
    if (entryIndex < 0) {
        if (marketBarsCounted >= plan.entryWindowBars) {
            const exitIndex = expiredIndex >= 0 ? expiredIndex : Math.max(0, future.length - 1);
            const exitCandle = future[exitIndex];
            const evaluatedCandles = exitIndex + 1;
            const pricePath = includePricePath
                ? buildEvaluatedPricePath(future.slice(0, evaluatedCandles), plan, candidate.tradeDirection, -1)
                : undefined;
            return completedResult(plan, startTimestamp, plan, (0, signalOutcome_1.createSignalOutcome)({
                signalContext: requireSignalContext(candidate),
                outcomeType: 'EXPIRED',
                timestamp: exitCandle.timestamp,
                reason: {
                    code: 'ENTRY_WINDOW_EXPIRED',
                    message: `Entry was not triggered within 72 market hours (${plan.entryWindowBars} completed 15M candles, excluding weekends).`,
                },
            }), null, null, null, null, null, null, evaluatedCandles, undefined, undefined, pricePath);
        }
        return waitingResult(plan);
    }
    const entryCandle = future[entryIndex];
    // A touched limit followed by a breached stop cannot be treated as an
    // unharmed open trade just because both happened on its entry candle.
    // Target-only extremes may precede the touch; credit them on this candle
    // only when entry is already established at its open. Stop wins collisions.
    const entryStopHit = isLong ? entryCandle.low <= plan.stopPrice : entryCandle.high >= plan.stopPrice;
    const entryTargetHit = isLong ? entryCandle.high >= plan.targetPrice : entryCandle.low <= plan.targetPrice;
    const entryAtOpen = entryCandle.open === plan.entryPrice;
    if (entryStopHit || (entryAtOpen && entryTargetHit)) {
        const outcomeType = entryStopHit ? 'STOP_LOSS' : 'TAKE_PROFIT';
        const exitPrice = entryStopHit ? plan.stopPrice : plan.targetPrice;
        const rr = (isLong ? exitPrice - plan.entryPrice : plan.entryPrice - exitPrice) / plan.riskDistance;
        const evaluatedCandles = entryIndex + 1;
        const pricePath = includePricePath
            ? buildEvaluatedPricePath(future.slice(0, evaluatedCandles), plan, candidate.tradeDirection, entryIndex)
            : undefined;
        return completedResult(plan, startTimestamp, plan, (0, signalOutcome_1.createSignalOutcome)({
            signalContext: requireSignalContext(candidate), outcomeType,
            timestamp: entryCandle.timestamp,
            reason: {
                code: entryStopHit ? 'ENTRY_CANDLE_STOP_LOSS' : 'ENTRY_OPEN_TAKE_PROFIT',
                message: 'Entry-candle stop-first OHLC resolution; target-only credit requires entry at candle open.',
            },
        }), entryCandle.timestamp, plan.entryPrice, exitPrice, rr, null, null, evaluatedCandles, entryIndex, entryIndex, pricePath, entryStopHit && entryTargetHit);
    }
    let mfe = 0;
    let mae = 0;
    let breakEvenArmed = false;
    let tp2Armed = false;
    let trailingArmed = false;
    let trailingStopR = 0;
    const isTieredTrailing = options.enableTieredTpTrailing || process.env.ENABLE_TIERED_TP_TRAILING === 'true';
    const breakEvenTriggerR = options.breakEvenTriggerR ?? (isTieredTrailing ? 1.0 : undefined);
    const tp1Ratio = options.partialProfitRatio ?? 0.50;
    const tp2TriggerR = options.tp2TriggerR ?? 2.0;
    const tp2Ratio = options.tp2Ratio ?? 0.25;
    const trailingRatio = options.trailingStopRatio ?? 0.25;
    // Remaining target-only entry-candle extremes have ambiguous ordering.
    // Do not credit those, or alter the original subsequent-bar hold deadline.
    const barsAfterEntry = future.slice(entryIndex + 1);
    for (let offset = 0; offset < Math.min(plan.maxHoldBars, barsAfterEntry.length); offset += 1) {
        const candle = barsAfterEntry[offset];
        const favorable = candidate.tradeDirection === 'long'
            ? Math.max(0, candle.high - plan.entryPrice)
            : Math.max(0, plan.entryPrice - candle.low);
        const adverse = candidate.tradeDirection === 'long'
            ? Math.max(0, plan.entryPrice - candle.low)
            : Math.max(0, candle.high - plan.entryPrice);
        mfe = Math.max(mfe, favorable);
        mae = Math.max(mae, adverse);
        let effectiveStopPrice;
        if (trailingArmed) {
            effectiveStopPrice = isLong
                ? plan.entryPrice + (trailingStopR * plan.riskDistance)
                : plan.entryPrice - (trailingStopR * plan.riskDistance);
        }
        else if (breakEvenArmed) {
            effectiveStopPrice = plan.entryPrice;
        }
        else {
            effectiveStopPrice = plan.stopPrice;
        }
        const hitStop = candidate.tradeDirection === 'long'
            ? candle.low <= effectiveStopPrice
            : candle.high >= effectiveStopPrice;
        const hitTarget = candidate.tradeDirection === 'long'
            ? candle.high >= plan.targetPrice
            : candle.low <= plan.targetPrice;
        const sameCandleConflict = hitStop && hitTarget;
        // OHLC cannot reveal which level was hit first inside a single post-entry candle.
        // Resolve this ambiguity deterministically and conservatively as STOP_LOSS_FIRST.
        if (hitStop) {
            const evaluatedCandles = entryIndex + 1 + offset + 1;
            const exitIndex = entryIndex + 1 + offset;
            const pricePath = includePricePath
                ? buildEvaluatedPricePath(future.slice(0, exitIndex + 1), plan, candidate.tradeDirection, entryIndex)
                : undefined;
            const exitPrice = isLong ? Math.min(effectiveStopPrice, candle.open) : Math.max(effectiveStopPrice, candle.open);
            const gapStop = exitPrice !== effectiveStopPrice;
            const rawRr = (isLong ? exitPrice - plan.entryPrice : plan.entryPrice - exitPrice) / plan.riskDistance;
            let outcomeType;
            let rrAchieved;
            let reasonCode;
            let reasonMessage;
            if (trailingArmed) {
                outcomeType = 'TAKE_PROFIT';
                rrAchieved = (tp1Ratio * (options.partialTpTriggerR ?? breakEvenTriggerR ?? 1.0))
                    + (tp2Ratio * tp2TriggerR)
                    + (trailingRatio * (gapStop ? rawRr : trailingStopR));
                reasonCode = 'TAKE_PROFIT_REACHED';
                reasonMessage = `Trade reached +2.0R (TP1 50% at 1.0R, TP2 25% at 2.0R) and remaining 25% stopped out by trailing stop at +${trailingStopR.toFixed(2)}R.`;
            }
            else if (breakEvenArmed) {
                outcomeType = gapStop ? 'STOP_LOSS' : 'BREAK_EVEN';
                const partialRatio = (isTieredTrailing || options.enablePartialTp || process.env.ENABLE_PARTIAL_TP === 'true')
                    ? tp1Ratio
                    : 0;
                rrAchieved = partialRatio > 0
                    ? (partialRatio * (options.partialTpTriggerR ?? breakEvenTriggerR ?? 1.0)) + ((1 - partialRatio) * rawRr)
                    : rawRr;
                reasonCode = gapStop ? 'GAP_STOP_LOSS' : 'BREAK_EVEN_REACHED';
                reasonMessage = gapStop
                    ? 'Candle opened beyond the active stop; adverse open is used instead of an unavailable stop-price fill.'
                    : partialRatio > 0
                        ? 'Trade reached +1.0R (50% partial profit taken) and stop was moved to break-even before price retraced.'
                        : 'Trade reached +1.0R and stop was moved to break-even before price retraced.';
            }
            else {
                outcomeType = 'STOP_LOSS';
                rrAchieved = rawRr;
                reasonCode = gapStop ? 'GAP_STOP_LOSS' : 'STOP_LOSS_REACHED';
                reasonMessage = gapStop
                    ? 'Candle opened beyond the active stop; adverse open is used instead of an unavailable stop-price fill.'
                    : 'Stop level was reached by subsequent market data. Same-candle conflicts resolve to STOP_LOSS_FIRST.';
            }
            return completedResult(plan, startTimestamp, plan, (0, signalOutcome_1.createSignalOutcome)({
                signalContext: requireSignalContext(candidate),
                outcomeType,
                timestamp: candle.timestamp,
                reason: {
                    code: reasonCode,
                    message: reasonMessage,
                },
            }), entryCandle.timestamp, plan.entryPrice, exitPrice, rrAchieved, mfe, mae, evaluatedCandles, entryIndex, exitIndex, pricePath, sameCandleConflict);
        }
        // Arm break-even and tiered trailing stop for subsequent candles if favorable excursion progressed
        if (plan.riskDistance > 0) {
            const favorableR = favorable / plan.riskDistance;
            const beThreshold = breakEvenTriggerR ?? (isTieredTrailing ? 1.0 : undefined);
            if (beThreshold !== undefined && favorableR >= (beThreshold - 1e-6)) {
                breakEvenArmed = true;
            }
            if (isTieredTrailing && favorableR >= (tp2TriggerR - 1e-6)) {
                tp2Armed = true;
                trailingArmed = true;
                const currentTrailingR = Math.max(1.5, favorableR - 0.5);
                trailingStopR = Math.max(trailingStopR, currentTrailingR);
            }
            else if (trailingArmed) {
                const currentTrailingR = favorableR - 0.5;
                trailingStopR = Math.max(trailingStopR, currentTrailingR);
            }
        }
        if (!isTieredTrailing && hitTarget) {
            const evaluatedCandles = entryIndex + 1 + offset + 1;
            const exitIndex = entryIndex + 1 + offset;
            const pricePath = includePricePath
                ? buildEvaluatedPricePath(future.slice(0, exitIndex + 1), plan, candidate.tradeDirection, entryIndex)
                : undefined;
            return completedResult(plan, startTimestamp, plan, (0, signalOutcome_1.createSignalOutcome)({
                signalContext: requireSignalContext(candidate),
                outcomeType: 'TAKE_PROFIT',
                timestamp: candle.timestamp,
                reason: {
                    code: 'TAKE_PROFIT_REACHED',
                    message: 'Target level was reached by subsequent market data.',
                },
            }), entryCandle.timestamp, plan.entryPrice, plan.targetPrice, (() => {
                const rawTargetR = Math.abs(plan.targetPrice - plan.entryPrice) / plan.riskDistance;
                const pRatio = (options.enablePartialTp || process.env.ENABLE_PARTIAL_TP === 'true') ? (options.partialProfitRatio ?? 0.5) : 0;
                return pRatio > 0 ? (pRatio * (options.partialTpTriggerR ?? breakEvenTriggerR ?? 1.0)) + ((1 - pRatio) * rawTargetR) : rawTargetR;
            })(), mfe, mae, evaluatedCandles, entryIndex, exitIndex, pricePath);
        }
    }
    if (barsAfterEntry.length >= plan.maxHoldBars) {
        const exitOffset = plan.maxHoldBars - 1;
        const exitCandle = barsAfterEntry[exitOffset];
        const directionalMove = candidate.tradeDirection === 'long'
            ? exitCandle.close - plan.entryPrice
            : plan.entryPrice - exitCandle.close;
        const evaluatedCandles = entryIndex + 1 + plan.maxHoldBars;
        const exitIndex = entryIndex + 1 + exitOffset;
        const pricePath = includePricePath
            ? buildEvaluatedPricePath(future.slice(0, exitIndex + 1), plan, candidate.tradeDirection, entryIndex)
            : undefined;
        return completedResult(plan, startTimestamp, plan, (0, signalOutcome_1.createSignalOutcome)({
            signalContext: requireSignalContext(candidate),
            outcomeType: 'EXPIRED',
            timestamp: exitCandle.timestamp,
            reason: {
                code: 'MAX_HOLD_EXPIRED',
                message: `Maximum holding window of ${plan.maxHoldBars} completed 15M candles elapsed without TP or SL.`,
            },
        }), entryCandle.timestamp, plan.entryPrice, exitCandle.close, (() => {
            const rawExpiredR = directionalMove / plan.riskDistance;
            if (trailingArmed) {
                return (tp1Ratio * 1.0) + (tp2Ratio * 2.0) + (trailingRatio * Math.max(trailingStopR, rawExpiredR));
            }
            const pRatio = (breakEvenArmed && (options.enablePartialTp || process.env.ENABLE_PARTIAL_TP === 'true' || isTieredTrailing)) ? tp1Ratio : 0;
            return pRatio > 0 ? (pRatio * (options.partialTpTriggerR ?? breakEvenTriggerR ?? 1.0)) + ((1 - pRatio) * rawExpiredR) : rawExpiredR;
        })(), mfe, mae, evaluatedCandles, entryIndex, exitIndex, pricePath);
    }
    return {
        status: 'OPEN',
        outcome: null,
        plan,
        entryTriggeredAt: entryCandle.timestamp,
        entryPrice: plan.entryPrice,
        exitPrice: null,
        rrAchieved: null,
        maximumFavorableExcursion: mfe,
        maximumAdverseExcursion: mae,
        sameCandleConflict: false,
        holdingBars: barsAfterEntry.length,
        calendarDurationMs: barsAfterEntry.length > 0
            ? barsAfterEntry[barsAfterEntry.length - 1].timestamp - entryCandle.timestamp
            : 0,
        evaluation: null,
    };
}
class MarketDataOutcomeTracker {
    records = new Map();
    stateFile;
    constructor(options = {}) {
        this.stateFile = path.resolve(options.stateFile ?? process.env.OUTCOME_TRACKER_STATE_FILE ?? 'data/active_outcomes.json');
        this.load();
    }
    register(candidate, options = {}) {
        const signalId = candidate.signalId ?? candidate.uniqueKey;
        if (this.records.has(signalId))
            return;
        const plan = buildResearchOutcomePlan(candidate, options);
        const trackingStartTimestamp = candidate.validationCloseTimestamp ?? candidate.marketDataTimestamp ?? candidate.poi.relatedEvent.breakTimestamp;
        this.records.set(signalId, {
            candidate,
            plan,
            trackingStartTimestamp,
            entryTriggeredAt: null,
            entryPrice: null,
            mfe: 0,
            mae: 0,
        });
        this.persist();
    }
    process(symbol, candles, options = {}) {
        const results = [];
        for (const [signalId, record] of [...this.records.entries()]) {
            if (record.candidate.symbol !== symbol)
                continue;
            const result = evaluateOutcome(record.candidate, candles, {
                ...options,
                entryWindowBars: options.entryWindowBars ?? record.plan.entryWindowBars,
                maxHoldBars: options.maxHoldBars ?? record.plan.maxHoldBars,
            });
            results.push(result);
            if (result.status !== 'COMPLETED') {
                this.records.set(signalId, {
                    ...record,
                    entryTriggeredAt: result.entryTriggeredAt,
                    entryPrice: result.entryPrice,
                    mfe: result.maximumFavorableExcursion ?? record.mfe,
                    mae: result.maximumAdverseExcursion ?? record.mae,
                });
            }
        }
        this.persist();
        return results;
    }
    acknowledgeCompleted(signalId) {
        if (!this.records.has(signalId))
            return false;
        this.records.delete(signalId);
        this.persist();
        return true;
    }
    has(signalId) {
        return this.records.has(signalId);
    }
    size() {
        return this.records.size;
    }
    load() {
        if (!fs.existsSync(this.stateFile))
            return;
        try {
            const raw = fs.readFileSync(this.stateFile, 'utf8');
            const records = JSON.parse(raw);
            if (!Array.isArray(records))
                return;
            for (const record of records) {
                const signalId = record.candidate.signalId ?? record.candidate.uniqueKey;
                if (signalId)
                    this.records.set(signalId, record);
            }
        }
        catch {
            // Corrupt tracker state must not crash the polling process. Start empty.
        }
    }
    persist() {
        const temp = `${this.stateFile}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
        try {
            fs.mkdirSync(path.dirname(this.stateFile), { recursive: true });
            fs.writeFileSync(temp, JSON.stringify([...this.records.values()], null, 2), 'utf8');
            const retryDelays = [10, 25, 50, 100];
            for (let attempt = 0;; attempt += 1) {
                try {
                    fs.renameSync(temp, this.stateFile);
                    break;
                }
                catch (error) {
                    const code = error?.code;
                    const retryable = code === 'EBUSY' || code === 'EPERM' || code === 'EACCES';
                    if (!retryable || attempt >= retryDelays.length) {
                        throw error;
                    }
                    const view = new Int32Array(new SharedArrayBuffer(4));
                    Atomics.wait(view, 0, 0, retryDelays[attempt]);
                }
            }
        }
        catch {
            // Outcome tracking is best-effort persistence; market evaluation remains in-memory.
        }
        finally {
            try {
                if (fs.existsSync(temp))
                    fs.unlinkSync(temp);
            }
            catch {
                // Ignore best-effort temp cleanup errors.
            }
        }
    }
}
exports.MarketDataOutcomeTracker = MarketDataOutcomeTracker;
exports.defaultMarketDataOutcomeTracker = new MarketDataOutcomeTracker();
function normalizeFutureCandles(candles, startTimestamp) {
    return [...candles]
        .filter(candle => Number.isFinite(candle.timestamp) && candle.timestamp > startTimestamp)
        .sort((a, b) => a.timestamp - b.timestamp);
}
function buildEvaluatedPricePath(candles, plan, tradeDirection, entryIndex) {
    let runningMfe = 0;
    let runningMae = 0;
    return candles.map((candle, index) => {
        let barsSinceEntry = null;
        if (entryIndex >= 0 && index >= entryIndex) {
            barsSinceEntry = index - entryIndex;
            if (index > entryIndex) {
                const favorable = tradeDirection === 'long'
                    ? Math.max(0, candle.high - plan.entryPrice)
                    : Math.max(0, plan.entryPrice - candle.low);
                const adverse = tradeDirection === 'long'
                    ? Math.max(0, plan.entryPrice - candle.low)
                    : Math.max(0, candle.high - plan.entryPrice);
                runningMfe = Math.max(runningMfe, favorable);
                runningMae = Math.max(runningMae, adverse);
            }
        }
        return Object.freeze({
            timestamp: candle.timestamp,
            open: candle.open,
            high: candle.high,
            low: candle.low,
            close: candle.close,
            barsSinceObservation: index + 1,
            barsSinceEntry,
            distanceToEntry: Math.abs(candle.close - plan.entryPrice),
            distanceToStop: Math.abs(candle.close - plan.stopPrice),
            distanceToTarget: Math.abs(candle.close - plan.targetPrice),
            mfe: runningMfe,
            mae: runningMae,
        });
    });
}
function waitingResult(plan) {
    return {
        status: 'WAITING_ENTRY',
        outcome: null,
        plan,
        entryTriggeredAt: null,
        entryPrice: null,
        exitPrice: null,
        rrAchieved: null,
        maximumFavorableExcursion: null,
        maximumAdverseExcursion: null,
        sameCandleConflict: false,
        holdingBars: null,
        calendarDurationMs: null,
        evaluation: null,
    };
}
function completedResult(plan, evaluationStartTimestamp, evaluationPlan, outcome, entryTriggeredAt, entryPrice, exitPrice, rrAchieved, mfe, mae, evaluatedCandles, entryIndex, exitIndex, pricePath, sameCandleConflict = false) {
    const holdingBars = entryTriggeredAt !== null && exitIndex !== undefined && entryIndex !== undefined
        ? Math.max(0, exitIndex - entryIndex)
        : null;
    const calendarDurationMs = outcome.timestamp && entryTriggeredAt !== null
        ? Math.max(0, outcome.timestamp - entryTriggeredAt)
        : (outcome.timestamp && evaluationStartTimestamp ? Math.max(0, outcome.timestamp - evaluationStartTimestamp) : null);
    const evaluation = {
        version: 2,
        outcomeEngineVersion: 1,
        entryPrice: evaluationPlan.entryPrice,
        stopPrice: evaluationPlan.stopPrice,
        targetPrice: evaluationPlan.targetPrice,
        riskDistance: evaluationPlan.riskDistance,
        targetRMultiple: evaluationPlan.targetRMultiple,
        entryMode: evaluationPlan.entryMode,
        entryWindowBars: evaluationPlan.entryWindowBars,
        maxHoldBars: evaluationPlan.maxHoldBars,
        sameCandleResolution: evaluationPlan.sameCandleResolution,
        sameCandleConflict,
        entryTriggeredAt,
        evaluatedCandles,
        evaluationStartTimestamp,
        evaluationEndTimestamp: outcome.timestamp,
        holdingBars,
        calendarDurationMs,
    };
    return {
        status: 'COMPLETED',
        outcome,
        plan,
        entryTriggeredAt,
        entryPrice,
        exitPrice,
        rrAchieved,
        maximumFavorableExcursion: mfe,
        maximumAdverseExcursion: mae,
        sameCandleConflict,
        holdingBars,
        calendarDurationMs,
        evaluation,
        ...(pricePath ? { pricePath } : {}),
    };
}
function requireSignalContext(candidate) {
    if (!candidate.signalContext) {
        throw new Error(`Outcome tracking requires signalContext for ${candidate.signalId ?? candidate.uniqueKey}.`);
    }
    return candidate.signalContext;
}
function resolveZone(candidate) {
    if (candidate.poiType === 'OB') {
        const ob = candidate.poi;
        return { low: ob.low, high: ob.high };
    }
    const fvg = candidate.poi;
    return { low: fvg.gapLow, high: fvg.gapHigh };
}
function positiveInteger(value, fallback) {
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}
function positiveNumber(value, fallback) {
    return Number.isFinite(value) && value > 0 ? value : fallback;
}
