import { isPoiHistoricallyInvalidated, isPoiInvalidated } from '../src/poiValidity';

describe('POI invalidation', () => {
  const pip = 0.0001;

  test('long POI is invalidated only when completed close breaks below the zone with tolerance', () => {
    expect(isPoiInvalidated('long', 1.1000, 1.1010, 1.0999, pip)).toBe(false);
    expect(isPoiInvalidated('long', 1.1000, 1.1010, 1.0998, pip)).toBe(true);
  });

  test('short POI is invalidated only when completed close breaks above the zone with tolerance', () => {
    expect(isPoiInvalidated('short', 1.1000, 1.1010, 1.1011, pip)).toBe(false);
    expect(isPoiInvalidated('short', 1.1000, 1.1010, 1.1012, pip)).toBe(true);
  });

  test('malformed zone or invalid inputs are rejected safely', () => {
    expect(isPoiInvalidated('long', 1.1010, 1.1000, 1.1005, pip)).toBe(true);
    expect(isPoiInvalidated('long', Number.NaN, 1.1000, 1.1005, pip)).toBe(true);
    expect(isPoiInvalidated('long', 1.1000, 1.1010, 1.1005, 0)).toBe(true);
  });

  test('historical invalidation stays true when a prior close breached the zone even if price later returns inside', () => {
    const longCandles = [
      { close: 1.1020 }, // break bar (ignored if fromIndex = 1)
      { close: 1.1005 }, // inside zone
      { close: 1.0995 }, // breaches long zoneLow (1.1000 - pip = 1.0999)
      { close: 1.1008 }, // rebounds back inside zone later (zombie recovery)
    ];
    expect(isPoiHistoricallyInvalidated('long', 1.1000, 1.1010, longCandles, 1, 3, pip)).toBe(true);

    const validLongCandles = [
      { close: 1.1020 },
      { close: 1.1002 },
      { close: 1.0999 }, // within 1 pip tolerance, not invalidated
      { close: 1.1009 },
    ];
    expect(isPoiHistoricallyInvalidated('long', 1.1000, 1.1010, validLongCandles, 1, 3, pip)).toBe(false);

    const shortCandles = [
      { close: 1.0980 },
      { close: 1.1015 }, // breaches short zoneHigh (1.1010 + pip = 1.1011)
      { close: 1.1005 }, // drops back inside zone later
    ];
    expect(isPoiHistoricallyInvalidated('short', 1.1000, 1.1010, shortCandles, 1, 2, pip)).toBe(true);
  });
});
