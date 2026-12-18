"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SMC_ADMISSION_RULES = exports.SMC_ADMISSION_RULEBOOK_VERSION = void 0;
exports.getSmcAdmissionRulebookSnapshot = getSmcAdmissionRulebookSnapshot;
exports.getPoiTtlMs = getPoiTtlMs;
exports.getMinimumDisplacementGradePoints = getMinimumDisplacementGradePoints;
exports.getDistanceRule = getDistanceRule;
exports.SMC_ADMISSION_RULEBOOK_VERSION = 'SmcAdmissionRulebook.v1';
exports.SMC_ADMISSION_RULES = Object.freeze({
    poiTtlHours: 48,
    minimumDisplacementGradePoints: 1,
    distance: Object.freeze({
        FOREX: Object.freeze({ maxUnits: 35 }),
        FOREX_JPY: Object.freeze({ maxUnits: 50 }),
        XAU: Object.freeze({ maxUnits: 25, maxPercent: 0.60 }),
        COMMODITY: Object.freeze({ maxPercent: 1.0 }),
        CRYPTO_INDEX: Object.freeze({ maxPercent: 1.5 }),
    }),
    box: Object.freeze({
        FOREX: Object.freeze({
            defaultMinUnits: 7.0,
            volatileCrossMinUnits: 7.0,
            volatileCrossSymbols: Object.freeze(['CHF', 'CAD']),
        }),
        FOREX_JPY: Object.freeze({
            defaultMinUnits: 7.0,
            crossMinUnits: 7.0,
            crossPrefixes: Object.freeze(['GBP', 'CHF', 'EUR']),
        }),
        COMMODITY: Object.freeze({
            xauMinUnits: 25.0,
            defaultMinUnits: 15.0,
        }),
        CRYPTO: Object.freeze({
            btcMinUnits: 50.0,
            btcMinPercent: 0.06,
            altcoinMinPercent: 0.35,
        }),
        INDEX: Object.freeze({
            minUnits: 2.0,
            minPercent: 0.15,
        }),
        fallbackMinUnits: 7.0,
        dynamicAtrFraction: 0.40,
    }),
});
function getSmcAdmissionRulebookSnapshot() {
    return Object.freeze({
        version: exports.SMC_ADMISSION_RULEBOOK_VERSION,
        ...exports.SMC_ADMISSION_RULES,
    });
}
function getPoiTtlMs() {
    return exports.SMC_ADMISSION_RULES.poiTtlHours * 60 * 60 * 1000;
}
function getMinimumDisplacementGradePoints() {
    return exports.SMC_ADMISSION_RULES.minimumDisplacementGradePoints;
}
function getDistanceRule(symbol, assetClass) {
    const upper = symbol.toUpperCase();
    if (assetClass === 'FOREX') {
        return { maxUnits: exports.SMC_ADMISSION_RULES.distance.FOREX.maxUnits, maxPercent: null };
    }
    if (assetClass === 'FOREX_JPY') {
        return { maxUnits: exports.SMC_ADMISSION_RULES.distance.FOREX_JPY.maxUnits, maxPercent: null };
    }
    if (assetClass === 'COMMODITY' && upper.startsWith('XAU')) {
        return {
            maxUnits: exports.SMC_ADMISSION_RULES.distance.XAU.maxUnits,
            maxPercent: exports.SMC_ADMISSION_RULES.distance.XAU.maxPercent,
        };
    }
    if (assetClass === 'COMMODITY') {
        return { maxPercent: exports.SMC_ADMISSION_RULES.distance.COMMODITY.maxPercent };
    }
    return { maxPercent: exports.SMC_ADMISSION_RULES.distance.CRYPTO_INDEX.maxPercent };
}
