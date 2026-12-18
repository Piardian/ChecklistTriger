"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.countPOITests = countPOITests;
exports.countOBTests = countOBTests;
exports.countFVGTests = countFVGTests;
/**
 * Tracks the number of independent test events (touches) on a POI zone.
 *
 * Rules:
 * - A touch is registered when a candle overlaps the zone: low <= zoneHigh && high >= zoneLow.
 * - Touches are counted starting from zoneAvailableFromIndex up to currentIndex.
 * - Consecutive candles inside the zone are counted as a single test (deduplication).
 * - Exiting the zone and re-entering increments the test count.
 */
function countPOITests(candles, zoneHigh, zoneLow, zoneAvailableFromIndex, currentIndex) {
    if (currentIndex < zoneAvailableFromIndex || currentIndex < 0 || currentIndex >= candles.length) {
        return {
            testCount: 0,
            isCurrentlyTouching: false,
        };
    }
    let testCount = 0;
    let wasTouchingBefore = false;
    let isCurrentlyTouching = false;
    for (let i = zoneAvailableFromIndex; i <= currentIndex; i++) {
        const candle = candles[i];
        isCurrentlyTouching = candle.low <= zoneHigh && candle.high >= zoneLow;
        if (isCurrentlyTouching) {
            if (!wasTouchingBefore) {
                testCount++;
            }
        }
        wasTouchingBefore = isCurrentlyTouching;
    }
    return {
        testCount,
        isCurrentlyTouching,
    };
}
/**
 * Wrapper for OrderBlock test counting.
 */
function countOBTests(candles, ob, currentIndex) {
    return countPOITests(candles, ob.high, ob.low, ob.relatedEvent.breakCandleIndex + 1, currentIndex);
}
/**
 * Wrapper for FVG test counting.
 */
function countFVGTests(candles, fvg, currentIndex) {
    return countPOITests(candles, fvg.gapHigh, fvg.gapLow, fvg.relatedEvent.breakCandleIndex + 1, currentIndex);
}
