"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIGNAL_QUALITY_REASON_SOURCE = exports.SIGNAL_QUALITY_RESULT_VERSION = void 0;
exports.evaluateSignalQuality = evaluateSignalQuality;
const assetMetrics_1 = require("./assetMetrics");
const marketSession_1 = require("./marketSession");
exports.SIGNAL_QUALITY_RESULT_VERSION = 1;
exports.SIGNAL_QUALITY_REASON_SOURCE = 'SignalQualityEngine';
const FRESH_BARS_LIMIT = 24;
const STALE_BARS_LIMIT = 72;
const NEAR_POI_PIPS = 15;
const FAR_POI_PIPS = 50;
function evaluateSignalQuality(input) {
    const zone = resolvePoiZone(input.poiType, input.poi);
    const barsSinceFormation = Math.max(0, input.currentIndex - zone.formedAtIndex);
    const barsSinceBreak = Math.max(0, input.currentIndex - zone.breakCandleIndex);
    const distanceToPoiPips = roundToOneDecimal(calculateDistanceToZonePips(input.currentPrice, zone.high, zone.low, (0, assetMetrics_1.getPipSize)(input.symbol)));
    const poiRelation = resolvePoiRelation(input.currentPrice, zone.high, zone.low);
    const isFresh = barsSinceFormation <= FRESH_BARS_LIMIT;
    const isNearPoi = distanceToPoiPips <= NEAR_POI_PIPS;
    const invalidationRisk = resolveInvalidationRisk(input.poiTestCount, barsSinceFormation, distanceToPoiPips);
    const marketContext = resolveMarketContext(input.currentTimestamp);
    const reasons = [];
    const warnings = [];
    if (isFresh) {
        reasons.push(reason('FRESH_POI', 'info', 'POI is fresh.', barsSinceFormation));
    }
    else if (barsSinceFormation > STALE_BARS_LIMIT) {
        warnings.push(reason('STALE_POI', 'warning', 'POI is old and should be monitored carefully.', barsSinceFormation));
    }
    if (poiRelation === 'inside') {
        reasons.push(reason('PRICE_INSIDE_POI', 'info', 'Current price is inside the POI zone.', true));
    }
    else if (isNearPoi) {
        reasons.push(reason('PRICE_NEAR_POI', 'info', 'Current price is near the POI zone.', distanceToPoiPips));
    }
    else if (distanceToPoiPips >= FAR_POI_PIPS) {
        warnings.push(reason('PRICE_FAR_FROM_POI', 'warning', 'Current price is far from the POI zone.', distanceToPoiPips));
    }
    if (input.poiTestCount === 0) {
        reasons.push(reason('UNTESTED_POI', 'info', 'POI has not been retested yet.', 0));
    }
    else if (input.poiTestCount >= 3) {
        warnings.push(reason('OVERTESTED_POI', 'critical', 'POI has been tested three or more times.', input.poiTestCount));
    }
    else {
        warnings.push(reason('RETESTED_POI', 'warning', 'POI has already been retested.', input.poiTestCount));
    }
    if (marketContext.killzone) {
        reasons.push(reason('KILLZONE_ACTIVE', 'info', 'Signal is inside a configured trading killzone.', marketContext.session));
    }
    else {
        warnings.push(reason('OUTSIDE_KILLZONE', 'warning', 'Signal is outside configured trading killzones.', marketContext.session));
    }
    const score = clampScore(50 +
        (isFresh ? 15 : barsSinceFormation > STALE_BARS_LIMIT ? -20 : 0) +
        (isNearPoi ? 10 : distanceToPoiPips >= FAR_POI_PIPS ? -10 : 0) +
        (input.poiTestCount === 0 ? 10 : input.poiTestCount === 1 ? 0 : input.poiTestCount === 2 ? -10 : -25) +
        (marketContext.killzone ? 10 : -5));
    const confidence = clampScore(60 +
        (input.currentIndex >= 100 ? 10 : input.currentIndex >= 30 ? 5 : -10) +
        (barsSinceBreak >= 0 ? 5 : -10) +
        (marketContext.session === 'off_session' ? -10 : 5) -
        warnings.filter(w => w.severity === 'critical').length * 20);
    const status = resolveStatus(score, warnings);
    return {
        version: exports.SIGNAL_QUALITY_RESULT_VERSION,
        score,
        confidence,
        status,
        metrics: {
            barsSinceFormation,
            barsSinceBreak,
            distanceToPoiPips,
            poiRelation,
            poiTestCount: input.poiTestCount,
            isFresh,
            isNearPoi,
            invalidationRisk,
        },
        marketContext,
        reasons,
        warnings,
    };
}
function resolvePoiZone(poiType, poi) {
    if (poiType === 'OB') {
        const ob = poi;
        return {
            high: ob.high,
            low: ob.low,
            formedAtIndex: ob.formedAtIndex,
            breakCandleIndex: ob.relatedEvent.breakCandleIndex,
        };
    }
    const fvg = poi;
    return {
        high: fvg.gapHigh,
        low: fvg.gapLow,
        formedAtIndex: fvg.middleCandleIndex,
        breakCandleIndex: fvg.relatedEvent.breakCandleIndex,
    };
}
function calculateDistanceToZonePips(price, zoneHigh, zoneLow, pipSize) {
    if (price >= zoneLow && price <= zoneHigh)
        return 0;
    if (pipSize <= 0)
        return 0;
    if (price > zoneHigh)
        return (price - zoneHigh) / pipSize;
    return (zoneLow - price) / pipSize;
}
function resolvePoiRelation(price, zoneHigh, zoneLow) {
    if (price >= zoneLow && price <= zoneHigh)
        return 'inside';
    return price > zoneHigh ? 'above' : 'below';
}
function resolveInvalidationRisk(poiTestCount, barsSinceFormation, distanceToPoiPips) {
    if (poiTestCount >= 3 || barsSinceFormation > STALE_BARS_LIMIT)
        return 'high';
    if (poiTestCount === 2 || distanceToPoiPips >= FAR_POI_PIPS || barsSinceFormation > FRESH_BARS_LIMIT)
        return 'medium';
    return 'low';
}
function resolveMarketContext(timestamp) {
    const context = (0, marketSession_1.resolveMarketSession)(timestamp);
    const killzone = process.env.DISABLE_KILLZONE_7_24 === 'true' || process.env.ENABLE_KILLZONE !== 'true'
        ? true
        : (context.dayOfWeek >= 1 && context.dayOfWeek <= 5 &&
            ((context.hourLocal >= 10 && context.hourLocal < 13) || (context.hourLocal >= 15 && context.hourLocal < 19)));
    return {
        session: context.session,
        killzone,
        dayOfWeek: context.dayOfWeek,
        hourTR: context.hourLocal,
    };
}
function resolveStatus(score, warnings) {
    if (warnings.some(w => w.severity === 'critical'))
        return 'invalid';
    if (score >= 80)
        return 'excellent';
    if (score >= 60)
        return 'good';
    return 'risky';
}
function reason(code, severity, message, value) {
    return {
        code,
        severity,
        source: exports.SIGNAL_QUALITY_REASON_SOURCE,
        message,
        value,
    };
}
function clampScore(value) {
    return Math.max(0, Math.min(100, Math.round(value)));
}
function roundToOneDecimal(value) {
    return Math.round(value * 10) / 10;
}
