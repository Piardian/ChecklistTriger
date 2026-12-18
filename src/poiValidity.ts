export function isPoiInvalidated(
  tradeDirection: 'long' | 'short',
  zoneLow: number,
  zoneHigh: number,
  validationClose: number,
  pipSize: number
): boolean {
  if (![zoneLow, zoneHigh, validationClose, pipSize].every(Number.isFinite)) {
    return true;
  }
  if (zoneHigh <= zoneLow || pipSize <= 0) {
    return true;
  }

  return tradeDirection === 'long'
    ? validationClose < zoneLow - pipSize
    : validationClose > zoneHigh + pipSize;
}

/**
 * Checks whether any historical candle close in `[fromIndex, toIndex]` invalidated the POI zone,
 * preventing zombie POIs from resurrecting after an earlier breach.
 */
export function isPoiHistoricallyInvalidated(
  tradeDirection: 'long' | 'short',
  zoneLow: number,
  zoneHigh: number,
  candles: readonly { readonly close: number }[],
  fromIndex: number,
  toIndex: number,
  pipSize: number
): boolean {
  if (!Array.isArray(candles) || candles.length === 0) {
    return false;
  }
  const start = Math.max(0, fromIndex);
  const end = Math.min(candles.length - 1, toIndex);
  for (let i = start; i <= end; i += 1) {
    if (isPoiInvalidated(tradeDirection, zoneLow, zoneHigh, candles[i].close, pipSize)) {
      return true;
    }
  }
  return false;
}
