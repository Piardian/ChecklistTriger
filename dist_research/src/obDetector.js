"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectOrderBlock = detectOrderBlock;
exports.detectAllOrderBlocks = detectAllOrderBlocks;
const displacementLeg_1 = require("./displacementLeg");
/**
 * Detects the Order Block associated with a displacement leg.
 *
 * Rules:
 * - The OB candle is at startIndex - 1 of the leg.
 * - For a bullish leg: the OB candle must be bearish (close < open).
 * - For a bearish leg: the OB candle must be bullish (close > open).
 * - If the candle is not of opposite color (or is a doji), return null.
 */
function detectOrderBlock(candles, leg, relatedEvent) {
    const obIndex = leg.startIndex - 1;
    if (obIndex < 0) {
        return null;
    }
    const obCandle = candles[obIndex];
    const isObBullish = obCandle.close > obCandle.open;
    const isObBearish = obCandle.close < obCandle.open;
    if (leg.direction === 'bullish') {
        if (!isObBearish) {
            return null;
        }
    }
    else {
        if (!isObBullish) {
            return null;
        }
    }
    const firstLegCandle = candles[leg.startIndex];
    let high = obCandle.high;
    let low = obCandle.low;
    // Include the adjacent displacement-start sweep wick on the distal (stop) side
    if (firstLegCandle) {
        if (leg.direction === 'bullish') {
            low = Math.min(low, firstLegCandle.low);
        }
        else {
            high = Math.max(high, firstLegCandle.high);
        }
    }
    // Refine oversized (bloated) OBs by trimming the proximal 25% lip to avoid shallow inducement triggers
    if (obIndex >= 14) {
        let rangeSum = 0;
        for (let i = obIndex - 14; i < obIndex; i += 1) {
            rangeSum += Math.max(0, candles[i].high - candles[i].low);
        }
        const priorAvgRange = rangeSum / 14;
        const zoneRange = high - low;
        if (priorAvgRange > 0 && zoneRange > 2.2 * priorAvgRange) {
            if (leg.direction === 'bullish') {
                high = low + zoneRange * 0.75;
            }
            else {
                low = low + zoneRange * 0.25;
            }
        }
    }
    return {
        direction: leg.direction,
        candleIndex: obIndex,
        high,
        low,
        formedAtIndex: obIndex,
        relatedEvent,
    };
}
/**
 * Detects all Order Blocks associated with a list of structure events.
 */
function detectAllOrderBlocks(candles, structureEvents) {
    const obs = [];
    for (const event of structureEvents) {
        const leg = (0, displacementLeg_1.findDisplacementLeg)(candles, event);
        const ob = detectOrderBlock(candles, leg, event);
        if (ob !== null) {
            obs.push(ob);
        }
    }
    return obs;
}
