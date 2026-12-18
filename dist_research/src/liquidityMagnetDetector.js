"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectLiquidityMagnet = detectLiquidityMagnet;
exports.resolveMaxInducementDistancePips = resolveMaxInducementDistancePips;
exports.detectInducementMagnet = detectInducementMagnet;
exports.resolveDisplayLiquidityMagnet = resolveDisplayLiquidityMagnet;
const assetMetrics_1 = require("./assetMetrics");
function getTolerance(symbol, refPrice) {
    const assetClass = (0, assetMetrics_1.detectAssetClass)(symbol);
    const pip = (0, assetMetrics_1.getPipSize)(symbol);
    switch (assetClass) {
        case 'FOREX':
            return 2.5 * pip;
        case 'FOREX_JPY':
            return 3.5 * pip;
        case 'CRYPTO':
        case 'INDEX':
        case 'COMMODITY':
            return refPrice * 0.002;
        default:
            return 3.0 * pip;
    }
}
function detectLiquidityMagnet(swings, currentPrice, tradeDirection, symbol, candles, currentIndex) {
    if (!swings || swings.length < 2)
        return null;
    const pip = (0, assetMetrics_1.getPipSize)(symbol);
    const tolerance = getTolerance(symbol, currentPrice);
    if (tradeDirection === 'long') {
        const highs = swings.filter(s => s.type === 'high' && s.price > currentPrice);
        if (highs.length < 2)
            return null;
        const candidates = [];
        for (let i = 0; i < highs.length; i++) {
            const cluster = [highs[i]];
            for (let j = i + 1; j < highs.length; j++) {
                if (Math.abs(highs[i].price - highs[j].price) <= tolerance) {
                    cluster.push(highs[j]);
                }
            }
            if (cluster.length >= 2) {
                const avgPrice = cluster.reduce((sum, s) => sum + s.price, 0) / cluster.length;
                const distancePips = Math.round(((avgPrice - currentPrice) / pip) * 10) / 10;
                const firstTakenAt = findTakenAt('EQH', avgPrice, cluster, candles, currentIndex);
                candidates.push({
                    type: 'EQH',
                    priceLevel: avgPrice,
                    pointsCount: cluster.length,
                    distancePips,
                    isActive: firstTakenAt === null,
                    status: firstTakenAt === null ? 'ACTIVE' : 'TAKEN',
                    firstTakenAt,
                    sourceSwingTimestamps: cluster.map(point => point.timestamp),
                    description: `EQH (Esit Tepeler - BSL Miknatisi): ${cluster.length} tepe @ ${avgPrice.toFixed(4)} (${distancePips} pip yukarida)`,
                });
            }
        }
        return selectBestMagnet(candidates);
    }
    else {
        const lows = swings.filter(s => s.type === 'low' && s.price < currentPrice);
        if (lows.length < 2)
            return null;
        const candidates = [];
        for (let i = 0; i < lows.length; i++) {
            const cluster = [lows[i]];
            for (let j = i + 1; j < lows.length; j++) {
                if (Math.abs(lows[i].price - lows[j].price) <= tolerance) {
                    cluster.push(lows[j]);
                }
            }
            if (cluster.length >= 2) {
                const avgPrice = cluster.reduce((sum, s) => sum + s.price, 0) / cluster.length;
                const distancePips = Math.round(((currentPrice - avgPrice) / pip) * 10) / 10;
                const firstTakenAt = findTakenAt('EQL', avgPrice, cluster, candles, currentIndex);
                candidates.push({
                    type: 'EQL',
                    priceLevel: avgPrice,
                    pointsCount: cluster.length,
                    distancePips,
                    isActive: firstTakenAt === null,
                    status: firstTakenAt === null ? 'ACTIVE' : 'TAKEN',
                    firstTakenAt,
                    sourceSwingTimestamps: cluster.map(point => point.timestamp),
                    description: `EQL (Esit Dipler - SSL Miknatisi): ${cluster.length} dip @ ${avgPrice.toFixed(4)} (${distancePips} pip asagida)`,
                });
            }
        }
        return selectBestMagnet(candidates);
    }
    return null;
}
function resolveMaxInducementDistancePips(symbol, zone, candles, currentIndex, options) {
    if (options?.maxDistancePips !== undefined && Number.isFinite(options.maxDistancePips) && options.maxDistancePips >= 0) {
        return options.maxDistancePips;
    }
    const pip = (0, assetMetrics_1.getPipSize)(symbol);
    const assetClass = (0, assetMetrics_1.detectAssetClass)(symbol);
    const midPrice = Math.max(pip, (zone.low + zone.high) / 2);
    const zoneHeightPips = Math.max(0, (zone.high - zone.low) / pip);
    let effectiveAtrPips;
    if (options?.atr15mPips !== undefined && options.atr15mPips !== null && Number.isFinite(options.atr15mPips) && options.atr15mPips > 0) {
        effectiveAtrPips = options.atr15mPips;
    }
    else {
        const endSlice = currentIndex !== undefined && currentIndex >= 0 ? currentIndex + 1 : (candles?.length ?? 0);
        const ranges = (candles ?? [])
            .slice(0, endSlice)
            .slice(-20)
            .map(c => (c.high - c.low) / pip)
            .filter(v => Number.isFinite(v) && v > 0)
            .sort((a, b) => a - b);
        if (ranges.length >= 5) {
            effectiveAtrPips = ranges[Math.floor(ranges.length / 2)];
        }
        else {
            switch (assetClass) {
                case 'FOREX':
                    effectiveAtrPips = 12.0;
                    break;
                case 'FOREX_JPY':
                    effectiveAtrPips = 18.0;
                    break;
                case 'COMMODITY':
                    effectiveAtrPips = (midPrice * 0.0018) / pip;
                    break;
                case 'INDEX':
                    effectiveAtrPips = (midPrice * 0.0020) / pip;
                    break;
                case 'CRYPTO':
                    effectiveAtrPips = (midPrice * 0.0038) / pip;
                    break;
                default:
                    effectiveAtrPips = 12.0;
            }
        }
    }
    const spreadPips = (0, assetMetrics_1.getEstimatedSpreadPips)(symbol);
    const smartStopBufferPips = Math.max(2, effectiveAtrPips * 0.35, spreadPips * 1.5 + 1);
    const stopSweepReachPips = Math.max(effectiveAtrPips * 0.90, zoneHeightPips * 0.75);
    const dynamicMaxPips = smartStopBufferPips + stopSweepReachPips;
    let floorPips;
    let ceilingPips;
    switch (assetClass) {
        case 'FOREX':
            floorPips = 10.0;
            ceilingPips = 25.0;
            break;
        case 'FOREX_JPY':
            floorPips = 12.0;
            ceilingPips = 35.0;
            break;
        case 'COMMODITY':
            floorPips = (midPrice * 0.0012) / pip;
            ceilingPips = (midPrice * 0.0040) / pip;
            break;
        case 'INDEX':
            floorPips = (midPrice * 0.0012) / pip;
            ceilingPips = (midPrice * 0.0045) / pip;
            break;
        case 'CRYPTO':
            floorPips = (midPrice * 0.0025) / pip;
            ceilingPips = (midPrice * 0.0085) / pip;
            break;
        default:
            floorPips = 10.0;
            ceilingPips = 25.0;
    }
    const clamped = Math.min(ceilingPips, Math.max(floorPips, dynamicMaxPips));
    return Math.round(clamped * 10) / 10;
}
function detectInducementMagnet(swings, zone, tradeDirection, symbol, candles, currentIndex, options) {
    if (!swings || swings.length < 2)
        return null;
    const pip = (0, assetMetrics_1.getPipSize)(symbol);
    const midPrice = (zone.low + zone.high) / 2;
    const tolerance = getTolerance(symbol, midPrice);
    const maxDistancePips = resolveMaxInducementDistancePips(symbol, zone, candles, currentIndex, options);
    if (tradeDirection === 'long') {
        // For LONG: Invalidation stop is below zone.low.
        // Inducement trap is an untaken EQL cluster situated right behind zone.low / stop loss (within maxDistancePips).
        const lows = swings.filter(s => s.type === 'low' && s.price < zone.low);
        if (lows.length < 2)
            return null;
        const candidates = [];
        for (let i = 0; i < lows.length; i++) {
            const cluster = [lows[i]];
            for (let j = i + 1; j < lows.length; j++) {
                if (Math.abs(lows[i].price - lows[j].price) <= tolerance) {
                    cluster.push(lows[j]);
                }
            }
            if (cluster.length >= 2) {
                const avgPrice = cluster.reduce((sum, s) => sum + s.price, 0) / cluster.length;
                const distancePips = Math.round(((zone.low - avgPrice) / pip) * 10) / 10;
                if (distancePips > maxDistancePips) {
                    continue;
                }
                const firstTakenAt = findTakenAt('EQL', avgPrice, cluster, candles, currentIndex);
                candidates.push({
                    type: 'EQL',
                    priceLevel: avgPrice,
                    pointsCount: cluster.length,
                    distancePips,
                    isActive: firstTakenAt === null,
                    status: firstTakenAt === null ? 'ACTIVE' : 'TAKEN',
                    firstTakenAt,
                    sourceSwingTimestamps: cluster.map(point => point.timestamp),
                    description: `EQL Inducement Tuzagi: ${cluster.length} dip @ ${avgPrice.toFixed(4)} (${distancePips} pip stop altinda)`,
                });
            }
        }
        return selectBestMagnet(candidates);
    }
    else {
        // For SHORT: Invalidation stop is above zone.high.
        // Inducement trap is an untaken EQH cluster situated above zone.high.
        const highs = swings.filter(s => s.type === 'high' && s.price > zone.high);
        if (highs.length < 2)
            return null;
        const candidates = [];
        for (let i = 0; i < highs.length; i++) {
            const cluster = [highs[i]];
            for (let j = i + 1; j < highs.length; j++) {
                if (Math.abs(highs[i].price - highs[j].price) <= tolerance) {
                    cluster.push(highs[j]);
                }
            }
            if (cluster.length >= 2) {
                const avgPrice = cluster.reduce((sum, s) => sum + s.price, 0) / cluster.length;
                const distancePips = Math.round(((avgPrice - zone.high) / pip) * 10) / 10;
                if (distancePips > maxDistancePips) {
                    continue;
                }
                const firstTakenAt = findTakenAt('EQH', avgPrice, cluster, candles, currentIndex);
                candidates.push({
                    type: 'EQH',
                    priceLevel: avgPrice,
                    pointsCount: cluster.length,
                    distancePips,
                    isActive: firstTakenAt === null,
                    status: firstTakenAt === null ? 'ACTIVE' : 'TAKEN',
                    firstTakenAt,
                    sourceSwingTimestamps: cluster.map(point => point.timestamp),
                    description: `EQH Inducement Tuzagi: ${cluster.length} tepe @ ${avgPrice.toFixed(4)} (${distancePips} pip stop ustunde)`,
                });
            }
        }
        return selectBestMagnet(candidates);
    }
}
function resolveDisplayLiquidityMagnet(swings15m, currentPrice, tradeDirection, symbol, candles15m, currentIndex15m, swings1h, candles1h, currentIndex1h) {
    const magnet15m = detectLiquidityMagnet(swings15m, currentPrice, tradeDirection, symbol, candles15m, currentIndex15m);
    if (magnet15m && magnet15m.isActive) {
        return magnet15m;
    }
    if (swings1h && swings1h.length >= 2) {
        const magnet1h = detectLiquidityMagnet(swings1h, currentPrice, tradeDirection, symbol, candles1h, currentIndex1h);
        if (magnet1h && magnet1h.isActive) {
            return {
                ...magnet1h,
                description: `${magnet1h.description} [1H]`,
            };
        }
    }
    const single15m = detectNearestActiveSwingMagnet(swings15m, currentPrice, tradeDirection, symbol, candles15m, currentIndex15m);
    if (single15m) {
        return single15m;
    }
    if (swings1h && swings1h.length > 0) {
        const single1h = detectNearestActiveSwingMagnet(swings1h, currentPrice, tradeDirection, symbol, candles1h, currentIndex1h, ' [1H]');
        if (single1h) {
            return single1h;
        }
    }
    return magnet15m;
}
function detectNearestActiveSwingMagnet(swings, currentPrice, tradeDirection, symbol, candles, currentIndex, tfSuffix = '') {
    if (!swings || swings.length === 0)
        return null;
    const pip = (0, assetMetrics_1.getPipSize)(symbol);
    if (tradeDirection === 'long') {
        const activeHighs = swings
            .filter(s => s.type === 'high' && s.price > currentPrice)
            .filter(s => findTakenAt('EQH', s.price, [s], candles, currentIndex) === null)
            .sort((a, b) => a.price - b.price);
        if (activeHighs.length === 0)
            return null;
        const nearest = activeHighs[0];
        const extreme = activeHighs[activeHighs.length - 1];
        const distancePips = Math.round(((nearest.price - currentPrice) / pip) * 10) / 10;
        const majorSuffix = extreme.price > nearest.price ? ` | Ana Tepe: ${extreme.price.toFixed(4)}` : '';
        return {
            type: 'EQH',
            priceLevel: nearest.price,
            pointsCount: 1,
            distancePips,
            isActive: true,
            status: 'ACTIVE',
            firstTakenAt: null,
            sourceSwingTimestamps: [nearest.timestamp],
            description: `BSL (Tekil Tepe Likiditesi - Hedef Miknatis): 1 tepe @ ${nearest.price.toFixed(4)} (${distancePips} pip yukarida)${majorSuffix}${tfSuffix}`,
        };
    }
    const activeLows = swings
        .filter(s => s.type === 'low' && s.price < currentPrice)
        .filter(s => findTakenAt('EQL', s.price, [s], candles, currentIndex) === null)
        .sort((a, b) => b.price - a.price);
    if (activeLows.length === 0)
        return null;
    const nearest = activeLows[0];
    const extreme = activeLows[activeLows.length - 1];
    const distancePips = Math.round(((currentPrice - nearest.price) / pip) * 10) / 10;
    const majorSuffix = extreme.price < nearest.price ? ` | Ana Dip: ${extreme.price.toFixed(4)}` : '';
    return {
        type: 'EQL',
        priceLevel: nearest.price,
        pointsCount: 1,
        distancePips,
        isActive: true,
        status: 'ACTIVE',
        firstTakenAt: null,
        sourceSwingTimestamps: [nearest.timestamp],
        description: `SSL (Tekil Dip Likiditesi - Hedef Miknatis): 1 dip @ ${nearest.price.toFixed(4)} (${distancePips} pip asagida)${majorSuffix}${tfSuffix}`,
    };
}
function selectBestMagnet(candidates) {
    if (candidates.length === 0)
        return null;
    return [...candidates].sort((a, b) => {
        // Active liquidity is actionable; taken liquidity remains fallback context.
        if (a.isActive !== b.isActive)
            return a.isActive ? -1 : 1;
        if (a.distancePips !== b.distancePips)
            return a.distancePips - b.distancePips;
        if (a.pointsCount !== b.pointsCount)
            return b.pointsCount - a.pointsCount;
        return a.priceLevel - b.priceLevel;
    })[0];
}
function findTakenAt(type, priceLevel, cluster, candles, currentIndex) {
    if (!candles || currentIndex === undefined)
        return null;
    // The cluster becomes structurally possible once all source swings have formed.
    // Use the latest formation index so a later confirmation cannot hide an earlier take.
    const startIndex = Math.max(...cluster.map(point => point.formedAtIndex));
    for (let index = startIndex + 1; index <= currentIndex && index < candles.length; index += 1) {
        if (type === 'EQH' && candles[index].high >= priceLevel)
            return candles[index].timestamp;
        if (type === 'EQL' && candles[index].low <= priceLevel)
            return candles[index].timestamp;
    }
    return null;
}
