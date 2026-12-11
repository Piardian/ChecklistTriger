import * as fs from 'fs';
import * as path from 'path';

export const CORE_UNIVERSE = [
  'EURUSD',
  'GBPUSD',
  'AUDUSD',
  'USDCAD',
  'USDJPY',
  'NZDUSD',
  'USDCHF',
] as const;
export const NEW_CROSS_UNIVERSE = [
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
] as const;
export const COMMODITIES_INDICES_UNIVERSE = [
  'NAS100',
  'US30',
  'SPX500',
  'GER40',
  'XAUUSD',
  'XAGUSD',
] as const;
export const CRYPTO_UNIVERSE = [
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
] as const;

export const ALL_SYMBOLS = [
  ...CORE_UNIVERSE,
  ...NEW_CROSS_UNIVERSE,
  ...COMMODITIES_INDICES_UNIVERSE,
  ...CRYPTO_UNIVERSE,
] as const;

export type Symbol =
  | (typeof ALL_SYMBOLS)[number]
  | 'BTCEUR'
  | 'ETHEUR'
  | 'LTCEUR';



export type UniverseCohort =
  | 'CORE_UNIVERSE'
  | 'NEW_CROSS_UNIVERSE'
  | 'COMMODITIES_INDICES_UNIVERSE'
  | 'CRYPTO_UNIVERSE';

export const UNIVERSE_VERSION = 'fx-metals-indices-crypto-v1' as const;

export const BLACKLISTED_SYMBOLS: readonly string[] = ['GBPCHF'];

/**
 * Data-driven symbol quarantine (config/symbol_quarantine.json), generated from
 * outcome evidence. Quarantined symbols are skipped like blacklisted ones.
 * Disable with SYMBOL_QUARANTINE_ENABLED=false.
 */
let quarantineCache: { path: string; mtimeMs: number; symbols: Set<string> } | null = null;

export function symbolQuarantinePath(): string {
  return process.env.SYMBOL_QUARANTINE_PATH ?? path.join(process.cwd(), 'config', 'symbol_quarantine.json');
}

export function getQuarantinedSymbols(): ReadonlySet<string> {
  if (process.env.SYMBOL_QUARANTINE_ENABLED === 'false') return new Set();
  if (process.env.NODE_ENV === 'test' && !process.env.SYMBOL_QUARANTINE_PATH) return new Set();
  const filePath = symbolQuarantinePath();
  try {
    const stat = fs.statSync(filePath);
    if (quarantineCache && quarantineCache.path === filePath && quarantineCache.mtimeMs === stat.mtimeMs) {
      return quarantineCache.symbols;
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '')) as {
      symbols?: Array<string | { symbol: string }>;
    };
    const symbols = new Set(
      (parsed.symbols ?? [])
        .map(entry => (typeof entry === 'string' ? entry : entry.symbol))
        .filter((s): s is string => typeof s === 'string' && s.length > 0)
        .map(s => s.toUpperCase())
    );
    quarantineCache = { path: filePath, mtimeMs: stat.mtimeMs, symbols };
    return symbols;
  } catch {
    return quarantineCache?.path === filePath ? quarantineCache.symbols : new Set();
  }
}

export function isSymbolQuarantined(symbol: string): boolean {
  return getQuarantinedSymbols().has(symbol.toUpperCase());
}

export function isSymbolBlacklisted(symbol: string): boolean {
  return BLACKLISTED_SYMBOLS.includes(symbol.toUpperCase()) || isSymbolQuarantined(symbol);
}

export function universeCohort(symbol: Symbol): UniverseCohort {
  if ((CORE_UNIVERSE as readonly string[]).includes(symbol)) return 'CORE_UNIVERSE';
  if ((NEW_CROSS_UNIVERSE as readonly string[]).includes(symbol)) return 'NEW_CROSS_UNIVERSE';
  if ((COMMODITIES_INDICES_UNIVERSE as readonly string[]).includes(symbol)) return 'COMMODITIES_INDICES_UNIVERSE';
  if ((CRYPTO_UNIVERSE as readonly string[]).includes(symbol)) return 'CRYPTO_UNIVERSE';
  return 'CORE_UNIVERSE';
}


