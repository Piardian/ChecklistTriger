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
exports.BLACKLISTED_SYMBOLS = exports.UNIVERSE_VERSION = exports.ALL_SYMBOLS = exports.CRYPTO_UNIVERSE = exports.COMMODITIES_INDICES_UNIVERSE = exports.NEW_CROSS_UNIVERSE = exports.CORE_UNIVERSE = void 0;
exports.symbolQuarantinePath = symbolQuarantinePath;
exports.getQuarantinedSymbols = getQuarantinedSymbols;
exports.isSymbolQuarantined = isSymbolQuarantined;
exports.isSymbolBlacklisted = isSymbolBlacklisted;
exports.universeCohort = universeCohort;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
exports.CORE_UNIVERSE = [
    'EURUSD',
    'GBPUSD',
    'AUDUSD',
    'USDCAD',
    'USDJPY',
    'NZDUSD',
    'USDCHF',
];
exports.NEW_CROSS_UNIVERSE = [
    'AUDCAD',
    'EURGBP',
    'EURJPY',
    'GBPJPY',
    'CADJPY',
    'AUDJPY',
    'EURAUD',
    'NZDCAD',
    'EURCHF',
    'GBPCHF',
    'AUDCHF',
    'CADCHF',
    'NZDCHF',
    'CHFJPY',
];
exports.COMMODITIES_INDICES_UNIVERSE = [
    'NAS100',
    'US30',
    'SPX500',
    'GER40',
    'XAUUSD',
    'XAGUSD',
];
exports.CRYPTO_UNIVERSE = [
    'BTCUSD',
    'ETHUSD',
    'LTCUSD',
    'SOLUSD',
    'AVAXUSD',
    'LINKUSD',
    'XRPUSD',
    'ADAUSD',
    'NEARUSD',
    'SUIUSD',
    'DOGEUSD',
    'DOTUSD',
];
exports.ALL_SYMBOLS = [
    ...exports.CORE_UNIVERSE,
    ...exports.NEW_CROSS_UNIVERSE,
    ...exports.COMMODITIES_INDICES_UNIVERSE,
    ...exports.CRYPTO_UNIVERSE,
];
exports.UNIVERSE_VERSION = 'fx-metals-indices-crypto-v1';
exports.BLACKLISTED_SYMBOLS = ['GBPCHF'];
/**
 * Data-driven symbol quarantine (config/symbol_quarantine.json), generated from
 * outcome evidence. Quarantined symbols are skipped like blacklisted ones.
 * Disable with SYMBOL_QUARANTINE_ENABLED=false.
 */
let quarantineCache = null;
function symbolQuarantinePath() {
    return process.env.SYMBOL_QUARANTINE_PATH ?? path.join(process.cwd(), 'config', 'symbol_quarantine.json');
}
function getQuarantinedSymbols() {
    if (process.env.SYMBOL_QUARANTINE_ENABLED === 'false')
        return new Set();
    if (process.env.NODE_ENV === 'test' && !process.env.SYMBOL_QUARANTINE_PATH)
        return new Set();
    const filePath = symbolQuarantinePath();
    try {
        const stat = fs.statSync(filePath);
        if (quarantineCache && quarantineCache.path === filePath && quarantineCache.mtimeMs === stat.mtimeMs) {
            return quarantineCache.symbols;
        }
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
        const symbols = new Set((parsed.symbols ?? [])
            .map(entry => (typeof entry === 'string' ? entry : entry.symbol))
            .filter((s) => typeof s === 'string' && s.length > 0)
            .map(s => s.toUpperCase()));
        quarantineCache = { path: filePath, mtimeMs: stat.mtimeMs, symbols };
        return symbols;
    }
    catch {
        return quarantineCache?.path === filePath ? quarantineCache.symbols : new Set();
    }
}
function isSymbolQuarantined(symbol) {
    return getQuarantinedSymbols().has(symbol.toUpperCase());
}
function isSymbolBlacklisted(symbol) {
    return exports.BLACKLISTED_SYMBOLS.includes(symbol.toUpperCase()) || isSymbolQuarantined(symbol);
}
function universeCohort(symbol) {
    if (exports.CORE_UNIVERSE.includes(symbol))
        return 'CORE_UNIVERSE';
    if (exports.NEW_CROSS_UNIVERSE.includes(symbol))
        return 'NEW_CROSS_UNIVERSE';
    if (exports.COMMODITIES_INDICES_UNIVERSE.includes(symbol))
        return 'COMMODITIES_INDICES_UNIVERSE';
    if (exports.CRYPTO_UNIVERSE.includes(symbol))
        return 'CRYPTO_UNIVERSE';
    return 'CORE_UNIVERSE';
}
