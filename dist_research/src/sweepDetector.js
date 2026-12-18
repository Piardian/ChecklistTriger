"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectSweeps = detectSweeps;
exports.detectSwingSweeps = detectSwingSweeps;
exports.mergeSweepEvents = mergeSweepEvents;
const assetMetrics_1 = require("./assetMetrics");
const MIN_SWEEP_PIPS = {
    'EURUSD': { '15m': 5, '1h': 10, '4h': 15 },
    'GBPUSD': { '15m': 7, '1h': 12, '4h': 18 },
    'AUDUSD': { '15m': 5, '1h': 10, '4h': 15 },
    'USDCAD': { '15m': 5, '1h': 10, '4h': 15 },
    'EURJPY': { '15m': 5, '1h': 10, '4h': 15 },
    'AUDCAD': { '15m': 5, '1h': 10, '4h': 15 },
    'EURGBP': { '15m': 5, '1h': 10, '4h': 15 },
    'GBPJPY': { '15m': 7, '1h': 12, '4h': 18 },
    'NAS100': { '15m': 10, '1h': 20, '4h': 40 },
    'US30': { '15m': 20, '1h': 40, '4h': 80 },
    'SPX500': { '15m': 5, '1h': 10, '4h': 20 },
    'GER40': { '15m': 15, '1h': 30, '4h': 60 },
    'XAUUSD': { '15m': 10, '1h': 20, '4h': 30 },
    'XAGUSD': { '15m': 5, '1h': 10, '4h': 20 },
    'BTCUSD': { '15m': 50, '1h': 100, '4h': 200 },
    'BTCEUR': { '15m': 50, '1h': 100, '4h': 200 },
    'ETHUSD': { '15m': 5, '1h': 10, '4h': 20 },
    'ETHEUR': { '15m': 5, '1h': 10, '4h': 20 },
    'LTCUSD': { '15m': 1, '1h': 2, '4h': 5 },
    'LTCEUR': { '15m': 1, '1h': 2, '4h': 5 },
    'SOLUSD': { '15m': 15, '1h': 30, '4h': 60 },
    'AVAXUSD': { '15m': 10, '1h': 20, '4h': 40 },
    'LINKUSD': { '15m': 5, '1h': 10, '4h': 20 },
    'DOTUSD': { '15m': 3, '1h': 6, '4h': 12 },
    'NEARUSD': { '15m': 3, '1h': 6, '4h': 12 },
    'SUIUSD': { '15m': 2, '1h': 4, '4h': 8 },
    'XRPUSD': { '15m': 20, '1h': 40, '4h': 80 },
    'ADAUSD': { '15m': 15, '1h': 30, '4h': 60 },
    'DOGEUSD': { '15m': 10, '1h': 20, '4h': 40 },
};
function getPipMultiplier(symbol) {
    return (0, assetMetrics_1.getPipSize)(symbol);
}
/**
 * Detects liquidity sweeps (wick penetrating beyond range boundaries by at least minPenetration).
 *
 * Rules:
 * 1. Sweep Low: candle.low < rangeLow - minPenetration (bullish reversal)
 * 2. Sweep High: candle.high > rangeHigh + minPenetration (bearish reversal)
 * 3. Duplicate prevention: A single rangeLow/rangeHigh value can trigger at most one sweep event.
 *    If rangeLow or rangeHigh updates, or a new range regime starts, sweeps can trigger again.
 */
function detectSweeps(candles, rangeStates, pair, timeframe) {
    const events = [];
    const minPenetrationPips = (MIN_SWEEP_PIPS[pair] ?? MIN_SWEEP_PIPS['EURUSD'])[timeframe];
    const pipMultiplier = getPipMultiplier(pair);
    const minPenetrationPrice = minPenetrationPips * pipMultiplier;
    let sweptLowLevel = null;
    let sweptHighLevel = null;
    let lastRegimeStartIndex = null;
    for (let idx = 0; idx < candles.length; idx++) {
        const rangeState = rangeStates[idx];
        if (!rangeState.isRange || rangeState.rangeHigh === null || rangeState.rangeLow === null) {
            // Out of range: reset active sweeps tracking
            sweptLowLevel = null;
            sweptHighLevel = null;
            lastRegimeStartIndex = null;
            continue;
        }
        // If we transitioned to a new range regime, reset tracking
        if (rangeState.regimeStartIndex !== lastRegimeStartIndex) {
            sweptLowLevel = null;
            sweptHighLevel = null;
            lastRegimeStartIndex = rangeState.regimeStartIndex;
        }
        const candle = candles[idx];
        // Check Sweep Low
        if (candle.low < rangeState.rangeLow - minPenetrationPrice) {
            // If we haven't swept this rangeLow level yet
            if (sweptLowLevel !== rangeState.rangeLow) {
                const penetrationDistance = (rangeState.rangeLow - candle.low) / pipMultiplier;
                if (candle.close > rangeState.rangeLow) {
                    events.push({
                        type: 'sweep_low',
                        sweptLevel: rangeState.rangeLow,
                        penetrationDistance,
                        candleIndex: idx,
                        timestamp: candle.timestamp,
                        wickPrice: candle.low,
                        closePrice: candle.close,
                        closeRelation: 'inside_range',
                    });
                    sweptLowLevel = rangeState.rangeLow;
                }
            }
        }
        // Check Sweep High
        if (candle.high > rangeState.rangeHigh + minPenetrationPrice) {
            // If we haven't swept this rangeHigh level yet
            if (sweptHighLevel !== rangeState.rangeHigh) {
                const penetrationDistance = (candle.high - rangeState.rangeHigh) / pipMultiplier;
                if (candle.close < rangeState.rangeHigh) {
                    events.push({
                        type: 'sweep_high',
                        sweptLevel: rangeState.rangeHigh,
                        penetrationDistance,
                        candleIndex: idx,
                        timestamp: candle.timestamp,
                        wickPrice: candle.high,
                        closePrice: candle.close,
                        closeRelation: 'inside_range',
                    });
                    sweptHighLevel = rangeState.rangeHigh;
                }
            }
        }
    }
    return events;
}
/**
 * Detects Swing High (BSL) and Swing Low (SSL) liquidity sweeps during directional trends
 * (where rangeState.isRange is false). Evaluates only confirmed swings prior to each candle
 * to maintain strict zero-lookahead safety.
 */
function detectSwingSweeps(candles, swings, pair, timeframe) {
    const events = [];
    const minPenetrationPips = (MIN_SWEEP_PIPS[pair] ?? MIN_SWEEP_PIPS['EURUSD'])[timeframe];
    const pipMultiplier = getPipMultiplier(pair);
    const minPenetrationPrice = minPenetrationPips * pipMultiplier;
    const sweptSwingKeys = new Set();
    const MAX_SWING_AGE_BARS = 80;
    for (let idx = 0; idx < candles.length; idx++) {
        const candle = candles[idx];
        const recentConfirmedLows = swings.filter(s => s.type === 'low' &&
            s.confirmedAtIndex < idx &&
            s.formedAtIndex < idx &&
            idx - s.formedAtIndex <= MAX_SWING_AGE_BARS).slice(-4);
        for (const swingLow of recentConfirmedLows) {
            const key = `low-${swingLow.formedAtIndex}`;
            if (sweptSwingKeys.has(key))
                continue;
            const penetratedByThreshold = candle.low < swingLow.price - minPenetrationPrice && candle.close > swingLow.price;
            const wickedAndClosedAbove = candle.low < swingLow.price && candle.close >= swingLow.price;
            if (penetratedByThreshold || wickedAndClosedAbove) {
                const penetrationDistance = (swingLow.price - candle.low) / pipMultiplier;
                events.push({
                    type: 'sweep_low',
                    sweptLevel: swingLow.price,
                    penetrationDistance,
                    candleIndex: idx,
                    timestamp: candle.timestamp,
                    wickPrice: candle.low,
                    closePrice: candle.close,
                    closeRelation: 'inside_range',
                });
                sweptSwingKeys.add(key);
                break;
            }
        }
        const recentConfirmedHighs = swings.filter(s => s.type === 'high' &&
            s.confirmedAtIndex < idx &&
            s.formedAtIndex < idx &&
            idx - s.formedAtIndex <= MAX_SWING_AGE_BARS).slice(-4);
        for (const swingHigh of recentConfirmedHighs) {
            const key = `high-${swingHigh.formedAtIndex}`;
            if (sweptSwingKeys.has(key))
                continue;
            const penetratedByThreshold = candle.high > swingHigh.price + minPenetrationPrice && candle.close < swingHigh.price;
            const wickedAndClosedBelow = candle.high > swingHigh.price && candle.close <= swingHigh.price;
            if (penetratedByThreshold || wickedAndClosedBelow) {
                const penetrationDistance = (candle.high - swingHigh.price) / pipMultiplier;
                events.push({
                    type: 'sweep_high',
                    sweptLevel: swingHigh.price,
                    penetrationDistance,
                    candleIndex: idx,
                    timestamp: candle.timestamp,
                    wickPrice: candle.high,
                    closePrice: candle.close,
                    closeRelation: 'inside_range',
                });
                sweptSwingKeys.add(key);
                break;
            }
        }
    }
    return events;
}
function mergeSweepEvents(rangeSweeps, swingSweeps) {
    const byCandleAndType = new Map();
    for (const s of [...rangeSweeps, ...swingSweeps]) {
        const key = `${s.candleIndex}-${s.type}`;
        if (!byCandleAndType.has(key)) {
            byCandleAndType.set(key, s);
        }
    }
    return [...byCandleAndType.values()].sort((a, b) => a.candleIndex - b.candleIndex);
}
