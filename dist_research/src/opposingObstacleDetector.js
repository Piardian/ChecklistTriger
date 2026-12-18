"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectOpposingObstacle = detectOpposingObstacle;
const assetMetrics_1 = require("./assetMetrics");
function getDefaultClearancePips(symbol) {
    const assetClass = (0, assetMetrics_1.detectAssetClass)(symbol);
    switch (assetClass) {
        case 'FOREX':
            return 25;
        case 'FOREX_JPY':
            return 35;
        case 'CRYPTO':
            return 500;
        default:
            return 30;
    }
}
function detectOpposingObstacle(input) {
    const pip = (0, assetMetrics_1.getPipSize)(input.symbol);
    const clearancePips = input.minClearancePips ?? getDefaultClearancePips(input.symbol);
    const clearanceUnits = clearancePips * pip;
    const noObstacle = {
        hasObstacle: false,
        obstacleType: null,
        timeframe: '15m',
        level: null,
        distancePips: 0,
        lifecycle: 'NONE',
        firstMitigationAt: null,
        invalidatedAt: null,
        warningText: '',
    };
    if (input.tradeDirection === 'long') {
        const entryBoundary = input.entryZone.high;
        const maxPrice = entryBoundary + clearanceUnits;
        const obstacle15m = selectNearestActiveObstacle(collect15mLongCandidates(input, entryBoundary, maxPrice, pip), input);
        if (obstacle15m)
            return obstacle15m;
        return find1hLongObstacle(input, entryBoundary, maxPrice, pip) ?? noObstacle;
    }
    const entryBoundary = input.entryZone.low;
    const minPrice = entryBoundary - clearanceUnits;
    const obstacle15m = selectNearestActiveObstacle(collect15mShortCandidates(input, entryBoundary, minPrice, pip), input);
    if (obstacle15m)
        return obstacle15m;
    return find1hShortObstacle(input, entryBoundary, minPrice, pip) ?? noObstacle;
}
function collect15mLongCandidates(input, entryTop, maxObstaclePrice, pip) {
    const candidates = [];
    for (const ob of input.activeOrderBlocks15m) {
        if (ob.direction !== 'bearish' || ob.low <= entryTop || ob.low > maxObstaclePrice)
            continue;
        const lifecycle = getLifecycle(ob.formedAtIndex, ob.low, ob.high, input.candles15m, input.currentIndex15m, 'bearish');
        if (lifecycle.lifecycle !== 'ACTIVE')
            continue;
        candidates.push({
            obstacleType: 'OB',
            timeframe: '15m',
            level: { low: ob.low, high: ob.high },
            distancePips: roundPips((ob.low - entryTop) / pip),
            formedAtIndex: ob.formedAtIndex,
            direction: 'bearish',
            lifecycle,
        });
    }
    for (const fvg of input.activeFVGs15m) {
        if (fvg.direction !== 'bearish' || fvg.gapLow <= entryTop || fvg.gapLow > maxObstaclePrice)
            continue;
        const lifecycle = getLifecycle(fvg.middleCandleIndex, fvg.gapLow, fvg.gapHigh, input.candles15m, input.currentIndex15m, 'bearish');
        if (lifecycle.lifecycle !== 'ACTIVE')
            continue;
        candidates.push({
            obstacleType: 'FVG',
            timeframe: '15m',
            level: { low: fvg.gapLow, high: fvg.gapHigh },
            distancePips: roundPips((fvg.gapLow - entryTop) / pip),
            formedAtIndex: fvg.middleCandleIndex,
            direction: 'bearish',
            lifecycle,
        });
    }
    return candidates;
}
function collect15mShortCandidates(input, entryBottom, minObstaclePrice, pip) {
    const candidates = [];
    for (const ob of input.activeOrderBlocks15m) {
        if (ob.direction !== 'bullish' || ob.high >= entryBottom || ob.high < minObstaclePrice)
            continue;
        const lifecycle = getLifecycle(ob.formedAtIndex, ob.low, ob.high, input.candles15m, input.currentIndex15m, 'bullish');
        if (lifecycle.lifecycle !== 'ACTIVE')
            continue;
        candidates.push({
            obstacleType: 'OB',
            timeframe: '15m',
            level: { low: ob.low, high: ob.high },
            distancePips: roundPips((entryBottom - ob.high) / pip),
            formedAtIndex: ob.formedAtIndex,
            direction: 'bullish',
            lifecycle,
        });
    }
    for (const fvg of input.activeFVGs15m) {
        if (fvg.direction !== 'bullish' || fvg.gapHigh >= entryBottom || fvg.gapHigh < minObstaclePrice)
            continue;
        const lifecycle = getLifecycle(fvg.middleCandleIndex, fvg.gapLow, fvg.gapHigh, input.candles15m, input.currentIndex15m, 'bullish');
        if (lifecycle.lifecycle !== 'ACTIVE')
            continue;
        candidates.push({
            obstacleType: 'FVG',
            timeframe: '15m',
            level: { low: fvg.gapLow, high: fvg.gapHigh },
            distancePips: roundPips((entryBottom - fvg.gapHigh) / pip),
            formedAtIndex: fvg.middleCandleIndex,
            direction: 'bullish',
            lifecycle,
        });
    }
    return candidates;
}
function selectNearestActiveObstacle(candidates, input) {
    if (candidates.length === 0)
        return null;
    const rankType = (type) => type === 'OB' ? 0 : 1;
    const selected = [...candidates].sort((a, b) => a.distancePips - b.distancePips ||
        rankType(a.obstacleType) - rankType(b.obstacleType) ||
        a.formedAtIndex - b.formedAtIndex ||
        a.level.low - b.level.low ||
        a.level.high - b.level.high)[0];
    const timeframeText = selected.timeframe === '15m' ? '15M' : '1H';
    const directionText = selected.direction === 'bearish' ? 'Bearish' : 'Bullish';
    const sideText = input.tradeDirection === 'long' ? 'yukarida' : 'asagida';
    const priceText = selected.level.low.toFixed(4) + ' - ' + selected.level.high.toFixed(4);
    return {
        hasObstacle: true,
        obstacleType: selected.obstacleType,
        timeframe: selected.timeframe,
        level: selected.level,
        distancePips: selected.distancePips,
        ...selected.lifecycle,
        warningText: 'Karsi Engel: ' + selected.distancePips + ' pip ' + sideText + ' ' +
            timeframeText + ' ' + directionText + ' ' + selected.obstacleType +
            ' mevcut (' + priceText + ')',
    };
}
function find1hLongObstacle(input, entryTop, maxObstaclePrice, pip) {
    const candidates = [];
    for (const ob of input.activeOrderBlocks1h ?? []) {
        if (ob.direction !== 'bearish' || ob.low <= entryTop || ob.low > maxObstaclePrice)
            continue;
        const lifecycle = getLifecycle(ob.formedAtIndex, ob.low, ob.high, input.candles1h, input.currentIndex1h, 'bearish');
        if (lifecycle.lifecycle !== 'ACTIVE')
            continue;
        candidates.push({
            obstacleType: 'OB',
            timeframe: '1h',
            level: { low: ob.low, high: ob.high },
            distancePips: roundPips((ob.low - entryTop) / pip),
            formedAtIndex: ob.formedAtIndex,
            direction: 'bearish',
            lifecycle,
        });
    }
    for (const fvg of input.activeFVGs1h ?? []) {
        if (fvg.direction !== 'bearish' || fvg.gapLow <= entryTop || fvg.gapLow > maxObstaclePrice)
            continue;
        const lifecycle = getLifecycle(fvg.middleCandleIndex, fvg.gapLow, fvg.gapHigh, input.candles1h, input.currentIndex1h, 'bearish');
        if (lifecycle.lifecycle !== 'ACTIVE')
            continue;
        candidates.push({
            obstacleType: 'FVG',
            timeframe: '1h',
            level: { low: fvg.gapLow, high: fvg.gapHigh },
            distancePips: roundPips((fvg.gapLow - entryTop) / pip),
            formedAtIndex: fvg.middleCandleIndex,
            direction: 'bearish',
            lifecycle,
        });
    }
    return selectNearestActiveObstacle(candidates, input);
}
function find1hShortObstacle(input, entryBottom, minObstaclePrice, pip) {
    const candidates = [];
    for (const ob of input.activeOrderBlocks1h ?? []) {
        if (ob.direction !== 'bullish' || ob.high >= entryBottom || ob.high < minObstaclePrice)
            continue;
        const lifecycle = getLifecycle(ob.formedAtIndex, ob.low, ob.high, input.candles1h, input.currentIndex1h, 'bullish');
        if (lifecycle.lifecycle !== 'ACTIVE')
            continue;
        candidates.push({
            obstacleType: 'OB',
            timeframe: '1h',
            level: { low: ob.low, high: ob.high },
            distancePips: roundPips((entryBottom - ob.high) / pip),
            formedAtIndex: ob.formedAtIndex,
            direction: 'bullish',
            lifecycle,
        });
    }
    for (const fvg of input.activeFVGs1h ?? []) {
        if (fvg.direction !== 'bullish' || fvg.gapHigh >= entryBottom || fvg.gapHigh < minObstaclePrice)
            continue;
        const lifecycle = getLifecycle(fvg.middleCandleIndex, fvg.gapLow, fvg.gapHigh, input.candles1h, input.currentIndex1h, 'bullish');
        if (lifecycle.lifecycle !== 'ACTIVE')
            continue;
        candidates.push({
            obstacleType: 'FVG',
            timeframe: '1h',
            level: { low: fvg.gapLow, high: fvg.gapHigh },
            distancePips: roundPips((entryBottom - fvg.gapHigh) / pip),
            formedAtIndex: fvg.middleCandleIndex,
            direction: 'bullish',
            lifecycle,
        });
    }
    return selectNearestActiveObstacle(candidates, input);
}
function getLifecycle(formedAtIndex, low, high, candles, currentIndex, direction) {
    if (!candles || currentIndex === undefined) {
        return { lifecycle: 'ACTIVE', firstMitigationAt: null, invalidatedAt: null };
    }
    let firstMitigationAt = null;
    let invalidatedAt = null;
    const startIndex = Math.max(formedAtIndex + 1, 0);
    const endIndex = Math.min(currentIndex, candles.length - 1);
    for (let index = startIndex; index <= endIndex; index += 1) {
        const candle = candles[index];
        const invalidated = direction === 'bearish'
            ? candle.close > high
            : candle.close < low;
        if (invalidated) {
            invalidatedAt = candle.timestamp;
            break;
        }
        const touched = candle.low <= high && candle.high >= low;
        if (touched && firstMitigationAt === null) {
            firstMitigationAt = candle.timestamp;
        }
    }
    return {
        lifecycle: invalidatedAt !== null
            ? 'INVALIDATED'
            : firstMitigationAt !== null
                ? 'MITIGATED'
                : 'ACTIVE',
        firstMitigationAt,
        invalidatedAt,
    };
}
function roundPips(value) {
    return Math.round(value * 10) / 10;
}
