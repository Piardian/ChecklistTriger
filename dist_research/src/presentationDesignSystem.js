"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRESENTATION_DESIGN_TOKENS = exports.PRESENTATION_DESIGN_SYSTEM_VERSION = void 0;
exports.buildPresentationDesignValidation = buildPresentationDesignValidation;
exports.PRESENTATION_DESIGN_SYSTEM_VERSION = 'PresentationDesignSystem.v1';
exports.PRESENTATION_DESIGN_TOKENS = Object.freeze({
    colors: Object.freeze({
        primaryStructure: '#42a5f5',
        marketShift: '#f1c40f',
        supplyDemand: '#26a69a',
        liquidity: '#66bb6a',
        imbalance: '#ce93d8',
        historicalMuted: '#78909c',
        price: '#d1d4dc',
        premium: '#ef9a9a',
        discount: '#80cbc4',
        entry: '#42a5f5',
        entryAccent: '#90caf9',
        badge: '#1e293b',
        badgeText: '#f8fafc',
        labelBackground: '#131722',
        labelText: '#ffffff',
        labelMuted: '#d1d4dc',
    }),
    typography: Object.freeze({
        fontFamily: 'sans-serif',
        fontSizeSmall: 11,
        fontSizeMedium: 13,
        fontSizeLarge: 15,
        fontWeightBold: 700,
        letterSpacing: 0.2,
        capitalization: 'UPPERCASE',
    }),
    spacing: Object.freeze({
        labelPaddingX: 6,
        labelPaddingY: 4,
        boxInset: 0,
        labelOffset: 6,
        arrowOffset: 10,
        badgePaddingX: 10,
        badgePaddingY: 5,
    }),
    opacity: Object.freeze({
        boxFill: 0.22,
        boxBorder: 0.95,
        labelBackground: 0.82,
        premiumDiscount: 0.02,
        badgeBackground: 0.78,
        badgeShadow: 0.3,
    }),
    strokeWidth: Object.freeze({
        thin: 1,
        medium: 2,
        thick: 3,
    }),
    borderRadius: Object.freeze({
        small: 4,
        medium: 8,
    }),
    layerOrder: Object.freeze([
        'Price',
        'Current Structure',
        'Current POI',
        'Active Order Blocks',
        'Current Labels',
        'Historical Objects',
        'Historical Labels',
    ]),
    appliedTokens: Object.freeze([
        'ColorPaletteV1',
        'TypographyV1',
        'ShapeV1',
        'LayerOrderingV1',
        'SpacingV1',
    ]),
});
function buildPresentationDesignValidation(input) {
    const normalized = {
        colorConsistency: clamp01(input.colorConsistency),
        typographyConsistency: clamp01(input.typographyConsistency),
        layoutConsistency: clamp01(input.layoutConsistency),
        spacingConsistency: clamp01(input.spacingConsistency),
    };
    return Object.freeze({
        version: exports.PRESENTATION_DESIGN_SYSTEM_VERSION,
        ...normalized,
        designConsistencyScore: Math.round(((normalized.colorConsistency + normalized.typographyConsistency + normalized.layoutConsistency + normalized.spacingConsistency) / 4) * 100),
        appliedTokens: exports.PRESENTATION_DESIGN_TOKENS.appliedTokens,
    });
}
function clamp01(value) {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
