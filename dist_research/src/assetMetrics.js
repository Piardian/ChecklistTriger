"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectAssetClass = detectAssetClass;
exports.getPipSize = getPipSize;
exports.getDecimalPrecision = getDecimalPrecision;
exports.formatPrice = formatPrice;
exports.calculateDistance = calculateDistance;
exports.getMinimumBoxSize = getMinimumBoxSize;
exports.isBoxTooNarrow = isBoxTooNarrow;
exports.getEstimatedSpreadPips = getEstimatedSpreadPips;
exports.isRolloverSpreadWindow = isRolloverSpreadWindow;
function detectAssetClass(symbol) {
    const upper = symbol.toUpperCase();
    if (upper.startsWith('BTC') ||
        upper.startsWith('ETH') ||
        upper.startsWith('LTC') ||
        upper.startsWith('SOL') ||
        upper.startsWith('AVAX') ||
        upper.startsWith('LINK') ||
        upper.startsWith('XRP') ||
        upper.startsWith('ADA') ||
        upper.startsWith('NEAR') ||
        upper.startsWith('SUI') ||
        upper.startsWith('DOGE') ||
        upper.startsWith('DOT')) {
        return 'CRYPTO';
    }
    if (upper.startsWith('XAU') || upper.startsWith('XAG') || upper.startsWith('OIL') || upper.startsWith('WTI') || upper.startsWith('BRENT')) {
        return 'COMMODITY';
    }
    if (upper === 'NAS100' || upper === 'US100' || upper === 'SPX500' || upper === 'US30' || upper === 'GER40') {
        return 'INDEX';
    }
    if (upper.includes('JPY')) {
        return 'FOREX_JPY';
    }
    return 'FOREX';
}
function getPipSize(symbol) {
    const assetClass = detectAssetClass(symbol);
    switch (assetClass) {
        case 'FOREX':
            return 0.0001;
        case 'FOREX_JPY':
            return 0.01;
        case 'CRYPTO':
            if (symbol.toUpperCase().startsWith('XRP') ||
                symbol.toUpperCase().startsWith('ADA') ||
                symbol.toUpperCase().startsWith('DOGE')) {
                return 0.0001;
            }
            if (symbol.toUpperCase().startsWith('LTC') ||
                symbol.toUpperCase().startsWith('SOL') ||
                symbol.toUpperCase().startsWith('AVAX') ||
                symbol.toUpperCase().startsWith('LINK') ||
                symbol.toUpperCase().startsWith('DOT') ||
                symbol.toUpperCase().startsWith('NEAR') ||
                symbol.toUpperCase().startsWith('SUI')) {
                return 0.01;
            }
            return 1.0;
        case 'COMMODITY':
            if (symbol.toUpperCase().startsWith('XAU')) {
                return 0.1;
            }
            return 0.01;
        case 'INDEX':
            return 1.0;
        default:
            return 0.0001;
    }
}
function getDecimalPrecision(symbol) {
    const assetClass = detectAssetClass(symbol);
    switch (assetClass) {
        case 'FOREX':
            return 5;
        case 'FOREX_JPY':
            return 3;
        case 'CRYPTO':
        case 'COMMODITY':
        case 'INDEX':
            return 2;
        default:
            return 5;
    }
}
function formatPrice(value, symbol) {
    const precision = getDecimalPrecision(symbol);
    return value.toFixed(precision);
}
function calculateDistance(symbol, currentPrice, zoneLow, zoneHigh) {
    const assetClass = detectAssetClass(symbol);
    const isInZone = currentPrice >= zoneLow && currentPrice <= zoneHigh;
    const pip = getPipSize(symbol);
    if (isInZone) {
        return Object.freeze({
            distanceRaw: 0,
            distanceUnits: 0,
            unitName: assetClass === 'CRYPTO' || assetClass === 'COMMODITY' ? 'USD' : (assetClass === 'FOREX_JPY' || assetClass === 'INDEX' ? 'point' : 'pip'),
            percentDistance: 0,
            relation: 'in_zone',
            relationText: 'giriş bölgesinde',
            displayText: 'giriş bölgesinde (aktif retest)',
            isInZone: true,
        });
    }
    const isAbove = currentPrice > zoneHigh;
    const nearestEdge = isAbove ? zoneHigh : zoneLow;
    const distanceRaw = Math.abs(currentPrice - nearestEdge);
    const relation = isAbove ? 'above' : 'below';
    const relationText = isAbove ? 'giriş bölgesinin üstünde' : 'giriş bölgesinin altında';
    const percentDistance = nearestEdge > 0 ? (distanceRaw / nearestEdge) * 100 : 0;
    if (assetClass === 'CRYPTO') {
        const unitName = 'USD';
        const distanceUnits = distanceRaw;
        const displayText = `${distanceUnits.toFixed(1)} USD (%${percentDistance.toFixed(2)}) ${relationText}`;
        return Object.freeze({
            distanceRaw,
            distanceUnits,
            unitName,
            percentDistance,
            relation,
            relationText,
            displayText,
            isInZone: false,
        });
    }
    if (assetClass === 'COMMODITY') {
        const unitName = 'USD';
        const distanceUnits = distanceRaw;
        const displayText = `${distanceUnits.toFixed(2)} USD (%${percentDistance.toFixed(2)}) ${relationText}`;
        return Object.freeze({
            distanceRaw,
            distanceUnits,
            unitName,
            percentDistance,
            relation,
            relationText,
            displayText,
            isInZone: false,
        });
    }
    if (assetClass === 'INDEX') {
        const unitName = 'point';
        const distanceUnits = distanceRaw;
        const displayText = `${distanceUnits.toFixed(1)} point (%${percentDistance.toFixed(2)}) ${relationText}`;
        return Object.freeze({
            distanceRaw,
            distanceUnits,
            unitName,
            percentDistance,
            relation,
            relationText,
            displayText,
            isInZone: false,
        });
    }
    if (assetClass === 'FOREX_JPY') {
        const unitName = 'point';
        const distanceUnits = distanceRaw / pip;
        const displayText = `${distanceUnits.toFixed(1)} point ${relationText}`;
        return Object.freeze({
            distanceRaw,
            distanceUnits,
            unitName,
            percentDistance,
            relation,
            relationText,
            displayText,
            isInZone: false,
        });
    }
    // Standard FOREX
    const unitName = 'pip';
    const distanceUnits = distanceRaw / pip;
    const displayText = `${distanceUnits.toFixed(1)} pip ${relationText}`;
    return Object.freeze({
        distanceRaw,
        distanceUnits,
        unitName,
        percentDistance,
        relation,
        relationText,
        displayText,
        isInZone: false,
    });
}
const smcAdmissionRulebook_1 = require("./smcAdmissionRulebook");
function getMinimumBoxSize(symbol) {
    const assetClass = detectAssetClass(symbol);
    const upper = symbol.toUpperCase();
    const rules = smcAdmissionRulebook_1.SMC_ADMISSION_RULES.box;
    if (assetClass === 'FOREX') {
        const isVolatileCross = rules.FOREX.volatileCrossSymbols.some(token => upper.includes(token));
        return Object.freeze({
            minUnits: isVolatileCross ? rules.FOREX.volatileCrossMinUnits : rules.FOREX.defaultMinUnits,
        });
    }
    if (assetClass === 'FOREX_JPY') {
        const isCross = rules.FOREX_JPY.crossPrefixes.some(prefix => upper.startsWith(prefix));
        return Object.freeze({
            minUnits: isCross ? rules.FOREX_JPY.crossMinUnits : rules.FOREX_JPY.defaultMinUnits,
        });
    }
    if (assetClass === 'COMMODITY') {
        if (upper.startsWith('XAU')) {
            return Object.freeze({ minUnits: rules.COMMODITY.xauMinUnits });
        }
        return Object.freeze({ minUnits: rules.COMMODITY.defaultMinUnits });
    }
    if (assetClass === 'CRYPTO') {
        if (upper.startsWith('BTC')) {
            return Object.freeze({ minUnits: rules.CRYPTO.btcMinUnits, minPercent: rules.CRYPTO.btcMinPercent });
        }
        return Object.freeze({ minUnits: 0, minPercent: rules.CRYPTO.altcoinMinPercent });
    }
    if (assetClass === 'INDEX') {
        return Object.freeze({ minUnits: rules.INDEX.minUnits, minPercent: rules.INDEX.minPercent });
    }
    return Object.freeze({ minUnits: rules.fallbackMinUnits });
}
function isBoxTooNarrow(symbol, zoneLow, zoneHigh, atrPips) {
    const zoneWidthRaw = Math.max(0, zoneHigh - zoneLow);
    const midPrice = (zoneHigh + zoneLow) / 2;
    if (midPrice <= 0 || zoneWidthRaw <= 0)
        return true;
    const pip = getPipSize(symbol);
    const zoneWidthUnits = zoneWidthRaw / pip;
    const zoneWidthPercent = (zoneWidthRaw / midPrice) * 100;
    const minSpec = getMinimumBoxSize(symbol);
    // 1. Minimum percent check (Crypto / Index)
    if (minSpec.minPercent !== undefined && zoneWidthPercent < minSpec.minPercent) {
        return true;
    }
    // 2. Minimum units check (Forex / Commodity pips)
    if (minSpec.minUnits > 0 && zoneWidthUnits < minSpec.minUnits) {
        return true;
    }
    // 3. Dynamic ATR check if ATR is provided (must be at least 25% of 15M ATR)
    if (atrPips !== undefined && atrPips !== null && atrPips > 0) {
        if (zoneWidthUnits < smcAdmissionRulebook_1.SMC_ADMISSION_RULES.box.dynamicAtrFraction * atrPips) {
            return true;
        }
    }
    // 4. Spread-to-Box Friction Check: Spread must not exceed 20% of box width
    const spreadPips = getEstimatedSpreadPips(symbol);
    if (zoneWidthUnits > 0 && (spreadPips / zoneWidthUnits) > 0.20) {
        return true;
    }
    return false;
}
function getEstimatedSpreadPips(symbol) {
    const upper = symbol.toUpperCase();
    if (upper === 'EURUSD' || upper === 'USDJPY')
        return 0.8;
    if (upper === 'GBPUSD' || upper === 'USDCHF' || upper === 'AUDUSD' || upper === 'NZDUSD' || upper === 'USDCAD')
        return 1.2;
    if (upper === 'GBPCHF')
        return 1.5;
    if (upper.includes('JPY'))
        return 1.5;
    if (upper.includes('CHF') || upper.includes('CAD') || upper.includes('AUD') || upper.includes('NZD') || upper === 'EURGBP')
        return 1.8;
    if (upper.startsWith('XAU'))
        return 2.0;
    if (upper.startsWith('NAS') || upper.startsWith('US100') || upper.startsWith('SPX'))
        return 1.5;
    if (upper.startsWith('BTC'))
        return 1.0;
    if (upper.startsWith('ETH') || upper.startsWith('SOL') || upper.startsWith('LTC'))
        return 0.2;
    return 1.2;
}
/**
 * Checks if the given timestamp falls into the midnight rollover spread spike window.
 * Window: 20:50 UTC to 22:15 UTC (23:50 to 01:15 TSİ / Turkey Time).
 */
function isRolloverSpreadWindow(timestampMs) {
    if (timestampMs === undefined || !Number.isFinite(timestampMs)) {
        return false;
    }
    const d = new Date(timestampMs);
    const totalUtcMinutes = d.getUTCHours() * 60 + d.getUTCMinutes();
    return totalUtcMinutes >= 1250 && totalUtcMinutes <= 1335;
}
