"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createStructureSnapshot = createStructureSnapshot;
exports.formatStructureDebugEvent = formatStructureDebugEvent;
exports.formatStructureDebugLog = formatStructureDebugLog;
const premiumDiscountCalculator_1 = require("./premiumDiscountCalculator");
const rangeCalculator_1 = require("./rangeCalculator");
const obDetector_1 = require("./obDetector");
const structureDetector_1 = require("./structureDetector");
const sweepDetector_1 = require("./sweepDetector");
const swingDetector_1 = require("./swingDetector");
function createStructureSnapshot(candles, symbol, timeframe, currentIndex = candles.length - 1) {
    const safeCurrentIndex = normalizeCurrentIndex(candles, currentIndex);
    const candleSlice = safeCurrentIndex >= 0 ? candles.slice(0, safeCurrentIndex + 1) : [];
    const swings = (0, swingDetector_1.detectSwings)([...candleSlice]);
    const structureState = (0, structureDetector_1.detectStructure)([...candleSlice], swings);
    const rangeStates = candleSlice.map((_, idx) => (0, rangeCalculator_1.calculateRange)([...candleSlice], swings, structureState, idx));
    const sweeps = (0, sweepDetector_1.detectSweeps)([...candleSlice], rangeStates, symbol, timeframe);
    const orderBlocks = (0, obDetector_1.detectAllOrderBlocks)([...candleSlice], structureState.events);
    const premiumDiscount = (0, premiumDiscountCalculator_1.calculatePremiumDiscount)([...candleSlice], swings, safeCurrentIndex);
    const snapshot = {
        symbol,
        timeframe,
        currentIndex: safeCurrentIndex,
        currentTimestamp: candleSlice[safeCurrentIndex]?.timestamp ?? null,
        currentTrend: structureState.currentTrend,
        currentSwing: latestByConfirmedIndex(swings),
        lastBos: latestEvent(structureState.events, 'BOS'),
        lastChoch: latestEvent(structureState.events, 'CHoCH'),
        activeOrderBlock: latestActiveOrderBlock(orderBlocks, candleSlice, safeCurrentIndex),
        activeSweep: sweeps[sweeps.length - 1] ?? null,
        premiumDiscount,
        structureState: Object.freeze({
            eventCount: structureState.events.length,
            swingCount: swings.length,
            orderBlockCount: orderBlocks.length,
            sweepCount: sweeps.length,
        }),
        debugEvents: Object.freeze([
            ...swingDebugEvents(swings),
            ...structureDebugEvents(structureState.events),
            ...sweepDebugEvents(sweeps),
            ...orderBlockDebugEvents(orderBlocks, candleSlice, safeCurrentIndex),
            premiumDiscountDebugEvent(premiumDiscount, candleSlice[safeCurrentIndex]?.timestamp ?? null, safeCurrentIndex),
        ]),
    };
    return deepFreezeSnapshot(snapshot);
}
function formatStructureDebugEvent(event) {
    return `${event.tag} timestamp=${event.timestamp ?? 'N/A'} sourceIndex=${event.sourceIndex ?? 'N/A'} reason=${event.reason}`;
}
function formatStructureDebugLog(snapshot) {
    return snapshot.debugEvents.map(formatStructureDebugEvent).join('\n');
}
function normalizeCurrentIndex(candles, currentIndex) {
    if (candles.length === 0)
        return -1;
    if (currentIndex < 0)
        return 0;
    if (currentIndex >= candles.length)
        return candles.length - 1;
    return currentIndex;
}
function latestByConfirmedIndex(swings) {
    return swings.length > 0 ? swings[swings.length - 1] : null;
}
function latestEvent(events, type) {
    for (let idx = events.length - 1; idx >= 0; idx--) {
        if (events[idx].type === type)
            return events[idx];
    }
    return null;
}
function latestActiveOrderBlock(orderBlocks, candles, currentIndex) {
    for (let idx = orderBlocks.length - 1; idx >= 0; idx--) {
        if (!isOrderBlockInvalidated(orderBlocks[idx], candles, currentIndex)) {
            return orderBlocks[idx];
        }
    }
    return null;
}
function isOrderBlockInvalidated(ob, candles, currentIndex) {
    for (let idx = ob.formedAtIndex + 1; idx <= currentIndex; idx++) {
        const close = candles[idx]?.close;
        if (close === undefined)
            continue;
        if (ob.direction === 'bullish' && close < ob.low)
            return true;
        if (ob.direction === 'bearish' && close > ob.high)
            return true;
    }
    return false;
}
function swingDebugEvents(swings) {
    return swings.map(swing => Object.freeze({
        tag: '[SWING]',
        timestamp: swing.timestamp,
        sourceIndex: swing.formedAtIndex,
        reason: `${swing.type.toUpperCase()} confirmed at candle ${swing.confirmedAtIndex} from strict five-candle fractal.`,
    }));
}
function structureDebugEvents(events) {
    return events.map(event => Object.freeze({
        tag: event.type === 'BOS' ? '[BOS]' : '[CHOCH]',
        timestamp: event.breakTimestamp,
        sourceIndex: event.breakCandleIndex,
        reason: `${event.direction.toUpperCase()} ${event.type} close ${event.breakClosePrice} broke ${event.brokenSwing.type} swing ${event.brokenSwing.price} from index ${event.brokenSwing.formedAtIndex}.`,
    }));
}
function sweepDebugEvents(sweeps) {
    return sweeps.map(sweep => Object.freeze({
        tag: '[SWEEP]',
        timestamp: sweep.timestamp,
        sourceIndex: sweep.candleIndex,
        reason: `${sweep.type} swept ${sweep.sweptLevel} by ${round(sweep.penetrationDistance)} pips with wick ${sweep.wickPrice}.`,
    }));
}
function orderBlockDebugEvents(orderBlocks, candles, currentIndex) {
    return orderBlocks.map(ob => Object.freeze({
        tag: '[OB]',
        timestamp: candles[ob.formedAtIndex]?.timestamp ?? null,
        sourceIndex: ob.formedAtIndex,
        reason: `${ob.direction.toUpperCase()} OB origin candle ${ob.formedAtIndex} high=${ob.high} low=${ob.low} related to ${ob.relatedEvent.type}; invalidated=${isOrderBlockInvalidated(ob, candles, currentIndex)}.`,
    }));
}
function premiumDiscountDebugEvent(pd, timestamp, sourceIndex) {
    return Object.freeze({
        tag: '[PD]',
        timestamp,
        sourceIndex,
        reason: `Premium/Discount status=${pd.status} fib=${pd.fibValue === null ? 'N/A' : round(pd.fibValue)} rangeHigh=${pd.rangeHigh ?? 'N/A'} rangeLow=${pd.rangeLow ?? 'N/A'}.`,
    });
}
function round(value) {
    return Math.round(value * 10000) / 10000;
}
function deepFreezeSnapshot(snapshot) {
    return Object.freeze({
        ...snapshot,
        currentSwing: snapshot.currentSwing ? Object.freeze({ ...snapshot.currentSwing }) : null,
        lastBos: snapshot.lastBos ? Object.freeze({ ...snapshot.lastBos }) : null,
        lastChoch: snapshot.lastChoch ? Object.freeze({ ...snapshot.lastChoch }) : null,
        activeOrderBlock: snapshot.activeOrderBlock ? Object.freeze({ ...snapshot.activeOrderBlock }) : null,
        activeSweep: snapshot.activeSweep ? Object.freeze({ ...snapshot.activeSweep }) : null,
        premiumDiscount: Object.freeze({ ...snapshot.premiumDiscount }),
        structureState: Object.freeze({ ...snapshot.structureState }),
        debugEvents: Object.freeze(snapshot.debugEvents.map(event => Object.freeze({ ...event }))),
    });
}
