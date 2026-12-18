"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STALE_REVERSED_15M_TREND_MS = exports.MAX_POI_AGE_MS = void 0;
exports.evaluateLiquidityRunway = evaluateLiquidityRunway;
exports.validateCandleData = validateCandleData;
exports.runPipeline = runPipeline;
exports.shouldAllowTrendContinuationPD = shouldAllowTrendContinuationPD;
exports.filterClosedCandles = filterClosedCandles;
exports.isStaleWithReversed15mTrend = isStaleWithReversed15mTrend;
exports.isDistanceExcessive = isDistanceExcessive;
exports.evaluateIsExhaustionSweepShallowFvg = evaluateIsExhaustionSweepShallowFvg;
const swingDetector_1 = require("../src/swingDetector");
const structureDetector_1 = require("../src/structureDetector");
const premiumDiscountCalculator_1 = require("../src/premiumDiscountCalculator");
const obDetector_1 = require("../src/obDetector");
const fvgDetector_1 = require("../src/fvgDetector");
const displacementLeg_1 = require("../src/displacementLeg");
const displacementQualityScorer_1 = require("../src/displacementQualityScorer");
const rangeCalculator_1 = require("../src/rangeCalculator");
const sweepDetector_1 = require("../src/sweepDetector");
const modelDeterminer_1 = require("../src/modelDeterminer");
const poiTestCounter_1 = require("../src/poiTestCounter");
const gradeCalculator_1 = require("../src/gradeCalculator");
const signalQualityEngine_1 = require("../src/signalQualityEngine");
const signalContext_1 = require("../src/signalContext");
const structureSnapshot_1 = require("../src/structureSnapshot");
const setupIntelligenceEvaluator_1 = require("../src/setupIntelligenceEvaluator");
const setupAssessmentComparison_1 = require("../src/setupAssessmentComparison");
const telemetry_1 = require("./telemetry");
const universe_1 = require("./universe");
const assetMetrics_1 = require("../src/assetMetrics");
const entryMechanics_1 = require("../src/entryMechanics");
const poiConsolidator_1 = require("../src/poiConsolidator");
const liquidityMagnetDetector_1 = require("../src/liquidityMagnetDetector");
const opposingObstacleDetector_1 = require("../src/opposingObstacleDetector");
const approachVelocity_1 = require("../src/approachVelocity");
const marketRegimeDetector_1 = require("../src/marketRegimeDetector");
const poiValidity_1 = require("../src/poiValidity");
const smcAdmissionRulebook_1 = require("../src/smcAdmissionRulebook");
const researchLedger_1 = require("./researchLedger");
const activePoiWatchlist_1 = require("./activePoiWatchlist");
const shadowCohortTracker_1 = require("./shadowCohortTracker");
function evaluateLiquidityRunway(symbol, tradeDirection, zone, liquidityMagnet, opposingObstacle, options) {
    const plan = (0, entryMechanics_1.calculateCeEntry)({
        symbol,
        direction: tradeDirection,
        zoneLow: zone.low,
        zoneHigh: zone.high,
        entryModel: 'midpoint',
        dynamicBuffer: true,
        atr15mPips: options?.atr15mPips,
    });
    const entryMidpoint = plan.entryPrice;
    const riskDistance = plan.riskDistance;
    if (riskDistance <= 0) {
        return { allowed: true, runwayR: null, barrierType: null };
    }
    let nearestBarrierDistance = null;
    let barrierType = null;
    // 1. Check Opposing Obstacle (e.g. Opposing Order Block or FVG)
    if (opposingObstacle && opposingObstacle.hasObstacle && opposingObstacle.level) {
        const obstacleBoundary = tradeDirection === 'long'
            ? opposingObstacle.level.low
            : opposingObstacle.level.high;
        const isAhead = tradeDirection === 'long'
            ? obstacleBoundary > entryMidpoint
            : obstacleBoundary < entryMidpoint;
        if (isAhead) {
            const dist = Math.abs(obstacleBoundary - entryMidpoint);
            nearestBarrierDistance = dist;
            barrierType = opposingObstacle.obstacleType ?? 'OPPOSING_OBSTACLE';
        }
    }
    // 2. Check Liquidity Magnet (e.g. EQH or EQL cluster)
    if (liquidityMagnet && liquidityMagnet.isActive) {
        const isAhead = tradeDirection === 'long'
            ? liquidityMagnet.priceLevel > entryMidpoint
            : liquidityMagnet.priceLevel < entryMidpoint;
        if (isAhead) {
            const dist = Math.abs(liquidityMagnet.priceLevel - entryMidpoint);
            if (nearestBarrierDistance === null || dist < nearestBarrierDistance) {
                nearestBarrierDistance = dist;
                barrierType = liquidityMagnet.type;
            }
        }
    }
    if (nearestBarrierDistance !== null) {
        const runwayR = nearestBarrierDistance / riskDistance;
        // Minimum 2.0R (1:2) threshold: entering when nearest obstacle/magnet is < 2.0R is a mathematical trap
        if (runwayR < 2.0) {
            return { allowed: false, runwayR, barrierType };
        }
        return { allowed: true, runwayR, barrierType };
    }
    return { allowed: true, runwayR: null, barrierType: null };
}
function validateCandleData(symbol, candleStore, analysisTimestamp = Date.now()) {
    const candles4H = filterClosedCandles(candleStore.getCandles(symbol, '4h'), 4 * 60 * 60 * 1000, analysisTimestamp);
    const candles1H = filterClosedCandles(candleStore.getCandles(symbol, '1h'), 60 * 60 * 1000, analysisTimestamp);
    const candles15m = filterClosedCandles(candleStore.getCandles(symbol, '15m'), 15 * 60 * 1000, analysisTimestamp);
    if (candles4H.length < 15) {
        return { valid: false, status: 'INSUFFICIENT_DATA', reason: 'insufficient_4h_candles', details: { count: candles4H.length, minRequired: 15 } };
    }
    if (candles1H.length < 15) {
        return { valid: false, status: 'INSUFFICIENT_DATA', reason: 'insufficient_1h_candles', details: { count: candles1H.length, minRequired: 15 } };
    }
    if (candles15m.length < 15) {
        return { valid: false, status: 'INSUFFICIENT_DATA', reason: 'insufficient_15m_candles', details: { count: candles15m.length, minRequired: 15 } };
    }
    // Validate price integrity on recent candles (last 15 of 15m)
    for (let i = Math.max(0, candles15m.length - 15); i < candles15m.length; i++) {
        const c = candles15m[i];
        if (c.open <= 0 || c.high <= 0 || c.low <= 0 || c.close <= 0 || isNaN(c.open) || isNaN(c.close)) {
            return { valid: false, status: 'INSUFFICIENT_DATA', reason: 'corrupted_price_values', details: { candleIndex: i, candle: c } };
        }
        if (process.env.NODE_ENV !== 'test' && c.high < c.low) {
            return { valid: false, status: 'INSUFFICIENT_DATA', reason: 'high_less_than_low', details: { candleIndex: i, candle: c } };
        }
    }
    return { valid: true, status: 'OK' };
}
function runPipeline(symbol, candleStore, notifiedStore, analysisTimestamp = Date.now()) {
    const filterMetrics = {
        evaluatedPois: 0,
        rejectionCounts: {},
        directionConflictCounts: {},
        gradeBlockOverlap: {},
        gradeBlockCombinations: {},
        singleRuleAblationCandidates: {},
        gradeBlockFamilyCombinations: {},
        gradeBlockRuleCounts: {},
        gradeBlockPairCounts: {},
        groupAblationCandidates: {},
    };
    const reject = (reason) => {
        filterMetrics.rejectionCounts[reason] = (filterMetrics.rejectionCounts[reason] ?? 0) + 1;
    };
    const recordDirectionConflict = (reasons) => {
        for (const reason of reasons) {
            filterMetrics.directionConflictCounts[reason] = (filterMetrics.directionConflictCounts[reason] ?? 0) + 1;
        }
    };
    const recordGradeBlockOverlap = (blockReasons) => {
        const bucket = blockReasons.length === 0 ? '0' : blockReasons.length === 1 ? '1' : blockReasons.length === 2 ? '2' : '3_plus';
        filterMetrics.gradeBlockOverlap[bucket] = (filterMetrics.gradeBlockOverlap[bucket] ?? 0) + 1;
        if (blockReasons.length === 0)
            return;
        const normalized = blockReasons.map(normalizeGradeBlockReason).sort();
        const combination = normalized.join(' + ');
        filterMetrics.gradeBlockCombinations[combination] = (filterMetrics.gradeBlockCombinations[combination] ?? 0) + 1;
        const families = [...new Set(normalized.map(gradeBlockFamily))].sort();
        const familyCombination = families.join(' + ');
        filterMetrics.gradeBlockFamilyCombinations[familyCombination] = (filterMetrics.gradeBlockFamilyCombinations[familyCombination] ?? 0) + 1;
        for (const rule of normalized) {
            filterMetrics.gradeBlockRuleCounts[rule] = (filterMetrics.gradeBlockRuleCounts[rule] ?? 0) + 1;
        }
        for (let index = 0; index < normalized.length; index += 1) {
            for (let other = index + 1; other < normalized.length; other += 1) {
                const pair = `${normalized[index]} + ${normalized[other]}`;
                filterMetrics.gradeBlockPairCounts[pair] = (filterMetrics.gradeBlockPairCounts[pair] ?? 0) + 1;
            }
        }
    };
    const recordSingleRuleAblation = (gradeResult) => {
        if ((gradeResult.grade !== 'A' && gradeResult.grade !== 'A+') || gradeResult.blockReasons.length !== 1)
            return;
        const rule = normalizeGradeBlockReason(gradeResult.blockReasons[0]);
        filterMetrics.singleRuleAblationCandidates[rule] = (filterMetrics.singleRuleAblationCandidates[rule] ?? 0) + 1;
    };
    const recordGroupAblation = (gradeResult) => {
        if (gradeResult.grade !== 'A' && gradeResult.grade !== 'A+')
            return;
        const rules = gradeResult.blockReasons.map(normalizeGradeBlockReason);
        if (rules.length === 0)
            return;
        const groups = {
            remove_htf_context: new Set(['4h_bias_conflict', '1h_bias_conflict', '4h_pd_conflict', '4h_equilibrium']),
            remove_poi_integrity: new Set(['poi_quality_insufficient', 'poi_over_tested']),
            remove_htf_context_plus_poi_integrity: new Set(['4h_bias_conflict', '1h_bias_conflict', '4h_pd_conflict', '4h_equilibrium', 'poi_quality_insufficient', 'poi_over_tested']),
            remove_liquidity: new Set(['liquidity_model_missing']),
        };
        for (const [name, allowedRules] of Object.entries(groups)) {
            if (rules.every(rule => allowedRules.has(rule))) {
                filterMetrics.groupAblationCandidates[name] = (filterMetrics.groupAblationCandidates[name] ?? 0) + 1;
            }
        }
    };
    const finish = (candidates) => {
        (0, telemetry_1.recordPipelineFilterTelemetry)({
            type: 'pipeline_filter',
            symbol,
            timeframe: '15m',
            evaluatedPois: filterMetrics.evaluatedPois,
            candidatesCreated: candidates.length,
            rejectionCounts: filterMetrics.rejectionCounts,
            directionConflictCounts: filterMetrics.directionConflictCounts,
            gradeBlockOverlap: filterMetrics.gradeBlockOverlap,
            gradeBlockCombinations: filterMetrics.gradeBlockCombinations,
            singleRuleAblationCandidates: filterMetrics.singleRuleAblationCandidates,
            gradeBlockFamilyCombinations: filterMetrics.gradeBlockFamilyCombinations,
            gradeBlockRuleCounts: filterMetrics.gradeBlockRuleCounts,
            gradeBlockPairCounts: filterMetrics.gradeBlockPairCounts,
            groupAblationCandidates: filterMetrics.groupAblationCandidates,
        });
        return candidates;
    };
    // 0. Blacklist Guard: Skip permanently blacklisted toxic pairs (e.g. GBPCHF)
    if ((0, universe_1.isSymbolBlacklisted)(symbol)) {
        reject('symbol_blacklisted');
        return finish([]);
    }
    // 1. Pull 4h, 1h, 15m candles and validate data sufficiency
    const dataValidation = validateCandleData(symbol, candleStore, analysisTimestamp);
    if (!dataValidation.valid) {
        reject('INSUFFICIENT_DATA');
        reject(dataValidation.reason || 'insufficient_candles');
        return finish([]);
    }
    const candles4H = filterClosedCandles(candleStore.getCandles(symbol, '4h'), 4 * 60 * 60 * 1000, analysisTimestamp);
    const candles1H = filterClosedCandles(candleStore.getCandles(symbol, '1h'), 60 * 60 * 1000, analysisTimestamp);
    const candles15m = filterClosedCandles(candleStore.getCandles(symbol, '15m'), 15 * 60 * 1000, analysisTimestamp);
    // Helper typecasts
    const candles4HCast = candles4H;
    const candles1HCast = candles1H;
    const candles15mCast = candles15m;
    // 2. Evaluate 4H Bias
    const swings4H = (0, swingDetector_1.detectSwings)(candles4HCast);
    const structureState4H = (0, structureDetector_1.detectStructure)(candles4HCast, swings4H);
    const bias4H = structureState4H.currentTrend;
    const lastIndex4H = candles4HCast.length - 1;
    const pd4H = (0, premiumDiscountCalculator_1.calculatePremiumDiscount)(candles4HCast, swings4H, lastIndex4H);
    // 3. Evaluate 1H Bias
    const swings1H = (0, swingDetector_1.detectSwings)(candles1HCast);
    const structureState1H = (0, structureDetector_1.detectStructure)(candles1HCast, swings1H);
    const bias1H = structureState1H.currentTrend;
    const lastIndex1H = candles1HCast.length - 1;
    const pd1H = (0, premiumDiscountCalculator_1.calculatePremiumDiscount)(candles1HCast, swings1H, lastIndex1H);
    // 4. Trade direction
    let tradeDirection;
    if (bias4H === 'bullish') {
        tradeDirection = 'long';
    }
    else if (bias4H === 'bearish') {
        tradeDirection = 'short';
    }
    else {
        // Range or undefined -> terminate pipeline
        reject('4h_bias_not_directional');
        return finish([]);
    }
    // 5. Evaluate 15m Structure
    const swings15m = (0, swingDetector_1.detectSwings)(candles15mCast);
    const structureState15m = (0, structureDetector_1.detectStructure)(candles15mCast, swings15m);
    maybeLogStructureDebug(candles15mCast, symbol);
    const lastIndex15m = candles15mCast.length - 1;
    const pd15M = (0, premiumDiscountCalculator_1.calculatePremiumDiscount)(candles15mCast, swings15m, lastIndex15m);
    const validationCandle = candles15mCast[lastIndex15m];
    const obs = (0, obDetector_1.detectAllOrderBlocks)(candles15mCast, structureState15m.events);
    const fvgs = (0, fvgDetector_1.detectAllFVGs)(candles15mCast, structureState15m.events, symbol, '15m');
    const obs1H = (0, obDetector_1.detectAllOrderBlocks)(candles1HCast, structureState1H.events);
    const fvgs1H = (0, fvgDetector_1.detectAllFVGs)(candles1HCast, structureState1H.events, symbol, '1h');
    const rangeStates = candles15mCast.map((_, idx) => (0, rangeCalculator_1.calculateRange)(candles15mCast, swings15m, structureState15m, idx));
    const sweeps = (0, sweepDetector_1.mergeSweepEvents)((0, sweepDetector_1.detectSweeps)(candles15mCast, rangeStates, symbol, '15m'), (0, sweepDetector_1.detectSwingSweeps)(candles15mCast, swings15m, symbol, '15m'));
    // Macro Regime & 4H External Liquidity Sweep Gate
    const marketRegime = (0, marketRegimeDetector_1.detectMarketRegime)(candles1HCast);
    const sweeps4H = (0, sweepDetector_1.detectSwingSweeps)(candles4HCast, swings4H, symbol, '4h');
    const fresh4hExternalSweep = (0, marketRegimeDetector_1.findFresh4hExternalSweep)(sweeps4H, tradeDirection, candles15mCast[lastIndex15m].timestamp);
    const getExpansionGateRejection = (approachVelocity) => {
        if (process.env.ENABLE_EXPANSION_EXTERNAL_SWEEP_MODE === 'false') {
            return null;
        }
        if (approachVelocity.isHighKineticEnergy && !fresh4hExternalSweep) {
            return 'high_kinetic_approach_slam';
        }
        if (marketRegime.regime === 'EXPANSION_LIQUIDATION' && !fresh4hExternalSweep) {
            return 'expansion_requires_4h_external_sweep';
        }
        return null;
    };
    const candidates = [];
    const observePoiLifecycle = (poiType, poi, formedTimestamp, blockingRules, grade = null, candidateEligible = false, poiIntegrity, gradeResult, setupAssessmentV2) => {
        const zone = poiType === 'OB'
            ? { low: poi.low, high: poi.high }
            : { low: poi.gapLow, high: poi.gapHigh };
        const currentPrice = candles15mCast[lastIndex15m].close;
        const distancePips = distanceToZonePips(symbol, currentPrice, zone.low, zone.high);
        const atrPips = averageTrueRangePips(candles15mCast, lastIndex15m, symbol, 14);
        const insideZone = distancePips === 0;
        const origin = poi.relatedEvent;
        const oppositeStructureEventsSinceOrigin = structureState15m.events
            .filter(event => event.breakTimestamp > origin.breakTimestamp && !poiSupportsTradeDirection(tradeDirection, event.direction))
            .map(event => ({ type: event.type, direction: event.direction, timestamp: event.breakTimestamp }));
        const invalidationTolerance = pipSize(symbol);
        const isInvalidated = (0, poiValidity_1.isPoiInvalidated)(tradeDirection, zone.low, zone.high, validationCandle.close, invalidationTolerance) ||
            (0, poiValidity_1.isPoiHistoricallyInvalidated)(tradeDirection, zone.low, zone.high, candles15mCast, origin.breakCandleIndex + 1, lastIndex15m, invalidationTolerance);
        const poiTestCount = poiType === 'OB'
            ? (0, poiTestCounter_1.countOBTests)(candles15mCast, poi, lastIndex15m).testCount
            : (0, poiTestCounter_1.countFVGTests)(candles15mCast, poi, lastIndex15m).testCount;
        const structureEventIsValid = isStructureEventUsable(origin, lastIndex15m);
        const displacement = (0, displacementQualityScorer_1.scoreDisplacementQuality)(candles15mCast, (0, displacementLeg_1.findDisplacementLeg)(candles15mCast, origin), symbol, '15m');
        const modelState = (0, modelDeterminer_1.determineModel)(structureState15m, sweeps, lastIndex15m, origin);
        const liquidityMagnet = (0, liquidityMagnetDetector_1.resolveDisplayLiquidityMagnet)(swings15m, currentPrice, tradeDirection, symbol, candles15mCast, lastIndex15m, swings1H, candles1HCast, lastIndex1H);
        const opposingObstacle = (0, opposingObstacleDetector_1.detectOpposingObstacle)({
            symbol,
            tradeDirection,
            entryZone: zone,
            activeOrderBlocks15m: obs,
            activeFVGs15m: fvgs,
            activeOrderBlocks1h: obs1H,
            activeFVGs1h: fvgs1H,
            candles15m: candles15mCast,
            candles1h: candles1HCast,
            currentIndex15m: lastIndex15m,
            currentIndex1h: lastIndex1H,
        });
        const signalQuality = maybeEvaluateSignalQuality({
            poiType,
            poi,
            currentIndex: lastIndex15m,
            currentPrice,
            currentTimestamp: candles15mCast[lastIndex15m].timestamp,
            poiTestCount,
            symbol,
        });
        (0, telemetry_1.recordPoiLifecycleTelemetry)({
            type: 'poi_lifecycle',
            poiId: createPoiDedupeKey(symbol, tradeDirection, poiType, formedTimestamp, zone.low, zone.high),
            symbol,
            timeframe: '15m',
            poiType,
            direction: tradeDirection,
            poiCreatedAt: formedTimestamp,
            originStructureEvent: { type: origin.type, direction: origin.direction, timestamp: origin.breakTimestamp },
            observedAt: candles15mCast[lastIndex15m].timestamp,
            currentPrice,
            zoneLow: zone.low,
            zoneHigh: zone.high,
            distancePips,
            distanceAtr: atrPips === null || atrPips === 0 ? null : distancePips / atrPips,
            oppositeStructureEventsSinceOrigin,
            poiTestCount,
            grade,
            ...(poiIntegrity ? { poiIntegrity } : {}),
            candidateEligible,
            whyNotCandidateYet: blockingRules,
            isApproaching: distancePips <= 15,
            isTouching: insideZone,
            isInvalidated,
        });
        (0, researchLedger_1.appendResearchPoiEvaluation)((0, researchLedger_1.researchPoiInputBase)({
            symbol,
            direction: tradeDirection,
            poiType,
            poi,
            formedTimestamp,
            observedAt: candles15mCast[lastIndex15m].timestamp,
            pd4H,
            pd1H,
            pd15M,
            bias4H,
            bias1H,
            bias15M: structureState15m.currentTrend,
            distancePips,
            distanceAtr: atrPips === null || atrPips === 0 ? null : distancePips / atrPips,
            atrPips,
            oppositeStructureEventsSinceOrigin,
            poiTestCount,
            displacement,
            modelState: structureEventIsValid ? modelState : null,
            triggeringSweep: structureEventIsValid ? (modelState.triggeringSweep ?? null) : null,
            liquidityMagnet,
            opposingObstacle,
            grade: gradeResult ?? null,
            signalQuality: signalQuality ?? null,
            setupAssessmentV2: setupAssessmentV2 ?? null,
            blockingRules,
            stage: candidateEligible ? 'CANDIDATE' : gradeResult ? 'GRADED_REJECTED' : 'FILTER_REJECTED',
            setupQualityVersion: setupAssessmentV2?.decision.rulebookVersion ?? null,
        }));
        try {
            shadowCohortTracker_1.ShadowCohortTracker.getInstance().registerPoiCandidate({
                symbol,
                tradeDirection,
                poiType,
                zoneLow: zone.low,
                zoneHigh: zone.high,
                formedTimestamp,
                observedTimestamp: candles15mCast[lastIndex15m].timestamp,
                stage: candidateEligible ? 'CANDIDATE' : gradeResult ? 'GRADED_REJECTED' : 'FILTER_REJECTED',
                grade: gradeResult?.grade ?? grade,
                smcScore: gradeResult?.totalScore ?? null,
                hasSweep: Boolean(modelState?.triggeringSweep),
                sweepType: modelState?.triggeringSweep?.type ?? null,
                blockingRules,
                bias4H,
                bias1H,
                pd4H: pd4H?.status,
                pd15M: pd15M?.status,
            });
        }
        catch {
            // Safe fallback
        }
        const isFatalRejection = blockingRules.some(r => r === 'poi_expired_ttl_48h' ||
            r === 'poi_or_structure_direction_conflict' ||
            r === '15m_displacement_insufficient' ||
            r === 'insufficient_liquidity_runway');
        const isDuplicate = blockingRules.includes('duplicate_poi');
        try {
            if (isInvalidated) {
                activePoiWatchlist_1.ActivePoiWatchlist.getInstance().registerOrUpdatePoi({
                    symbol,
                    timeframe: '15m',
                    poiType,
                    direction: tradeDirection,
                    low: zone.low,
                    high: zone.high,
                    formedTimestamp,
                    breakTimestamp: origin.breakTimestamp,
                    testCount: poiTestCount,
                    isInvalidated: true,
                });
            }
            else if (!isFatalRejection && poiTestCount < 3) {
                activePoiWatchlist_1.ActivePoiWatchlist.getInstance().registerOrUpdatePoi({
                    symbol,
                    timeframe: '15m',
                    poiType,
                    direction: tradeDirection,
                    low: zone.low,
                    high: zone.high,
                    formedTimestamp,
                    breakTimestamp: origin.breakTimestamp,
                    testCount: poiTestCount,
                    isInvalidated: false,
                    isNotified: isDuplicate,
                });
            }
        }
        catch {
            // Safe fallback if persistence encounters temporary disk lock
        }
    };
    const checkPoiValidityAndFreshness = (zoneLow, zoneHigh, relatedEvent, currentMarketTime) => {
        const tol = (0, assetMetrics_1.getPipSize)(symbol);
        if ((0, poiValidity_1.isPoiInvalidated)(tradeDirection, zoneLow, zoneHigh, validationCandle.close, tol) ||
            (0, poiValidity_1.isPoiHistoricallyInvalidated)(tradeDirection, zoneLow, zoneHigh, candles15mCast, relatedEvent.breakCandleIndex + 1, lastIndex15m, tol)) {
            return 'poi_invalidated';
        }
        if (isStaleWithReversed15mTrend(tradeDirection, structureState15m.currentTrend, relatedEvent.breakTimestamp, currentMarketTime)) {
            return 'stale_poi_15m_trend_reversed';
        }
        return null;
    };
    // Process OBs
    for (const ob of obs) {
        filterMetrics.evaluatedPois += 1;
        const formedTimestamp = candles15mCast[ob.formedAtIndex].timestamp;
        const currentMarketTime = candles15mCast[lastIndex15m].timestamp;
        // 48-Hour POI TTL Filter (Anti-Stale / Anti-Ghost POI)
        if (currentMarketTime - formedTimestamp > exports.MAX_POI_AGE_MS) {
            reject('poi_expired_ttl_48h');
            observePoiLifecycle('OB', ob, formedTimestamp, ['poi_expired_ttl_48h']);
            continue;
        }
        const directionConflictReasons = getDirectionConflictReasons(tradeDirection, ob.direction, ob.relatedEvent.direction);
        if (directionConflictReasons.length > 0) {
            reject('poi_or_structure_direction_conflict');
            recordDirectionConflict(directionConflictReasons);
            observePoiLifecycle('OB', ob, formedTimestamp, ['poi_or_structure_direction_conflict', ...directionConflictReasons]);
            continue;
        }
        const uniqueKey = (0, signalContext_1.createSignalId)({
            pair: symbol,
            timeframe: '15m',
            poiType: 'OB',
            formedTimestamp,
            eventTimestamp: ob.relatedEvent.breakTimestamp,
        });
        const dedupeKey = createPoiDedupeKey(symbol, tradeDirection, 'OB', formedTimestamp, ob.low, ob.high);
        if (notifiedStore.hasBeenNotified(uniqueKey) ||
            notifiedStore.hasBeenNotified(dedupeKey) ||
            notifiedStore.hasImpulseOrNewerBeenNotified(symbol, ob.relatedEvent.breakTimestamp, tradeDirection)) {
            reject('duplicate_poi');
            observePoiLifecycle('OB', ob, formedTimestamp, ['duplicate_poi']);
            continue;
        }
        if (notifiedStore.isSymbolInCooldown(symbol, currentMarketTime)) {
            reject('symbol_cooldown_active');
            observePoiLifecycle('OB', ob, formedTimestamp, ['symbol_cooldown_active']);
            continue;
        }
        // Displacement Quality
        const leg = (0, displacementLeg_1.findDisplacementLeg)(candles15mCast, ob.relatedEvent);
        const dq = (0, displacementQualityScorer_1.scoreDisplacementQuality)(candles15mCast, leg, symbol, '15m');
        if (dq === null || dq.gradePoints < minimumDisplacementPoints()) {
            reject('15m_displacement_insufficient');
            observePoiLifecycle('OB', ob, formedTimestamp, ['15m_displacement_insufficient']);
            continue;
        }
        // Distance Cap Filter (Anti-Extreme Distance)
        if (isDistanceExcessive(symbol, candles15mCast[lastIndex15m].close, ob.low, ob.high)) {
            reject('distance_exceeds_threshold');
            observePoiLifecycle('OB', ob, formedTimestamp, ['distance_exceeds_threshold']);
            continue;
        }
        // Box Width / Micro-Stop Filter (Anti-Noise & Spread Trap)
        const atrPips = averageTrueRangePips(candles15mCast, lastIndex15m, symbol, 14);
        if ((0, assetMetrics_1.isBoxTooNarrow)(symbol, ob.low, ob.high, atrPips)) {
            reject('box_too_narrow_micro_stop');
            observePoiLifecycle('OB', ob, formedTimestamp, ['box_too_narrow_micro_stop']);
            continue;
        }
        if ((0, entryMechanics_1.isRiskBelowAtrNoiseFloor)(symbol, tradeDirection, ob.low, ob.high, atrPips)) {
            reject('risk_below_noise_floor');
            observePoiLifecycle('OB', ob, formedTimestamp, ['risk_below_noise_floor']);
            continue;
        }
        // POI invalidation & stale reversed-15M trend admission gates
        const obInvalidOrStale = checkPoiValidityAndFreshness(ob.low, ob.high, ob.relatedEvent, currentMarketTime);
        if (obInvalidOrStale !== null) {
            reject(obInvalidOrStale);
            observePoiLifecycle('OB', ob, formedTimestamp, [obInvalidOrStale]);
            continue;
        }
        // Range, Sweeps, Model
        const modelState = (0, modelDeterminer_1.determineModel)(structureState15m, sweeps, lastIndex15m, ob.relatedEvent);
        // Tests count
        const poiTestResult = (0, poiTestCounter_1.countOBTests)(candles15mCast, ob, lastIndex15m);
        const liquidityMagnet = (0, liquidityMagnetDetector_1.resolveDisplayLiquidityMagnet)(swings15m, candles15mCast[lastIndex15m].close, tradeDirection, symbol, candles15mCast, lastIndex15m, swings1H, candles1HCast, lastIndex1H);
        const opposingObstacle = (0, opposingObstacleDetector_1.detectOpposingObstacle)({
            symbol,
            tradeDirection,
            entryZone: { low: ob.low, high: ob.high },
            activeOrderBlocks15m: obs,
            activeFVGs15m: fvgs,
            activeOrderBlocks1h: obs1H,
            activeFVGs1h: fvgs1H,
            candles15m: candles15mCast,
            candles1h: candles1HCast,
            currentIndex15m: lastIndex15m,
            currentIndex1h: lastIndex1H,
        });
        const allowTrendContinuationPD = shouldAllowTrendContinuationPD(symbol, tradeDirection, bias4H, bias1H, pd15M, modelState, dq, pd1H, {
            structureEvents4H: structureState4H.events,
            structureEvents1H: structureState1H.events,
            currentTrend15m: structureState15m.currentTrend,
            poiStructureEventType: ob.relatedEvent.type,
            opposingObstacle,
        });
        const approachVelocity = (0, approachVelocity_1.evaluateApproachVelocity)(candles15mCast, lastIndex15m, tradeDirection, ob.low, ob.high, symbol, atrPips);
        const obExpansionRejection = getExpansionGateRejection(approachVelocity);
        if (obExpansionRejection !== null) {
            reject(obExpansionRejection);
            observePoiLifecycle('OB', ob, formedTimestamp, [obExpansionRejection]);
            continue;
        }
        // Minimum 2.0R (1:2) Liquidity Runway Filter (Item 2)
        const runwayCheck = evaluateLiquidityRunway(symbol, tradeDirection, { low: ob.low, high: ob.high }, liquidityMagnet, opposingObstacle, { atr15mPips: atrPips });
        if (!runwayCheck.allowed) {
            reject('insufficient_liquidity_runway');
            observePoiLifecycle('OB', ob, formedTimestamp, ['insufficient_liquidity_runway']);
            continue;
        }
        // Inducement Magnet Trap Filter (Item 1)
        const inducementMagnet = (0, liquidityMagnetDetector_1.detectInducementMagnet)(swings15m, { low: ob.low, high: ob.high }, tradeDirection, symbol, candles15mCast, lastIndex15m, { atr15mPips: atrPips });
        if (inducementMagnet && inducementMagnet.isActive) {
            reject('inducement_liquidity_trap');
            observePoiLifecycle('OB', ob, formedTimestamp, ['inducement_liquidity_trap']);
            continue;
        }
        // Build GradeInput
        const gradeInput = {
            tradeDirection,
            bias4H,
            pd4H,
            bias1H,
            has15mEvent: isStructureEventUsable(ob.relatedEvent, lastIndex15m),
            displacementQuality15m: dq,
            modelState,
            poiTestResultForSweep: modelState.model === 'model1_reversal'
                ? (modelState.triggeringSweep ? { ...poiTestResult, testCount: Math.max(1, poiTestResult.testCount) } : poiTestResult)
                : null,
            poiTimeframe: '15m',
            poiTestCount: poiTestResult.testCount,
            pd1H: pd1H,
            pd15M,
            liquidityMagnet,
            opposingObstacle,
            allowTrendContinuationPD,
        };
        const gradeResult = (0, gradeCalculator_1.calculateGrade)(gradeInput);
        if (productionOrPvpAdmission(gradeResult.entryAllowed, gradeResult.totalScore)) {
            const signalQualityResult = maybeEvaluateSignalQuality({
                poiType: 'OB',
                poi: ob,
                currentIndex: lastIndex15m,
                currentPrice: candles15mCast[lastIndex15m].close,
                currentTimestamp: candles15mCast[lastIndex15m].timestamp,
                poiTestCount: poiTestResult.testCount,
                symbol,
            });
            const setupAssessmentV2 = buildSetupAssessmentV2({
                signalId: uniqueKey,
                symbol,
                tradeDirection,
                poiType: 'OB',
                poi: ob,
                gradeResult,
                currentTimestamp: candles15mCast[lastIndex15m].timestamp,
                bias4H,
                bias1H,
                pd4H,
                pd1H,
                pd15M,
                displacementQuality: dq,
                poiTestCount: poiTestResult.testCount,
                structureEventType: ob.relatedEvent.type,
                trend15m: structureState15m.currentTrend,
                sweeps: modelState.triggeringSweep ? [modelState.triggeringSweep] : [],
            });
            if (!isV2AssessmentAdmissible(setupAssessmentV2)) {
                recordV2Rejection(setupAssessmentV2, reject);
                observePoiLifecycle('OB', ob, formedTimestamp, setupAssessmentV2.decision.rejectReasons.length > 0
                    ? setupAssessmentV2.decision.rejectReasons
                    : setupAssessmentV2.decision.gradeCaps.length > 0
                        ? setupAssessmentV2.decision.gradeCaps
                        : ['v2_assessment_rejected'], gradeResult.grade, false, gradeResult.poiIntegrity, gradeResult, setupAssessmentV2);
                continue;
            }
            const setupAssessmentComparison = (0, setupAssessmentComparison_1.compareV1GradeWithV2Assessment)(gradeResult, setupAssessmentV2);
            observePoiLifecycle('OB', ob, formedTimestamp, [], gradeResult.grade, true, gradeResult.poiIntegrity, gradeResult, setupAssessmentV2);
            candidates.push({
                symbol,
                tradeDirection,
                poiType: 'OB',
                poi: ob,
                gradeResult,
                uniqueKey,
                dedupeKey,
                signalId: uniqueKey,
                signalContext: (0, signalContext_1.createSignalContext)({
                    signalId: uniqueKey,
                    pair: symbol,
                    direction: tradeDirection,
                    timeframe: '15m',
                    grade: gradeResult.grade,
                    score: gradeResult.totalScore,
                    timestamp: ob.relatedEvent.breakTimestamp,
                    lifecycleStates: ['DETECTED', 'GRADED'],
                }),
                currentPrice: candles15mCast[lastIndex15m].close,
                marketDataTimestamp: candles15mCast[lastIndex15m].timestamp,
                poiFormedTimestamp: candles15mCast[ob.formedAtIndex].timestamp,
                poiTimeframe: '15m',
                validationClosePrice: validationCandle.close,
                validationCloseTimestamp: validationCandle.timestamp,
                bias4H,
                bias1H,
                poiTestCount: poiTestResult.testCount,
                pd4H: pd4H.status === 'eq' ? 'eq' : (pd4H.status === 'premium' ? 'premium' : (pd4H.status === 'discount' ? 'discount' : 'eq')),
                pd1H: pd1H.status === 'eq' ? 'eq' : (pd1H.status === 'premium' ? 'premium' : (pd1H.status === 'discount' ? 'discount' : 'eq')),
                pd15M: pd15M.status === 'eq' ? 'eq' : (pd15M.status === 'premium' ? 'premium' : (pd15M.status === 'discount' ? 'discount' : 'eq')),
                ...(signalQualityResult ? { signalQualityResult } : {}),
                setupAssessmentV2,
                setupAssessmentComparison,
                admissionProfile: admissionProfile(),
                admissionRulebookVersion: smcAdmissionRulebook_1.SMC_ADMISSION_RULEBOOK_VERSION,
                liquidityMagnet,
                opposingObstacle,
                inducementMagnet,
                modelState,
                approachVelocity,
                allowTrendContinuationPD,
                triggerCandle: candles15mCast[lastIndex15m],
                atr15mPips: atrPips,
                marketRegime,
                externalSweep4h: fresh4hExternalSweep,
            });
        }
        else {
            recordGradeBlockOverlap(gradeResult.blockReasons);
            recordSingleRuleAblation(gradeResult);
            recordGroupAblation(gradeResult);
            recordGradeRejection(gradeResult, reject);
            observePoiLifecycle('OB', ob, formedTimestamp, gradeResult.blockReasons.length ? gradeResult.blockReasons : ['grade_below_A'], gradeResult.grade, false, gradeResult.poiIntegrity, gradeResult);
        }
    }
    // Process FVGs
    for (const fvg of fvgs) {
        filterMetrics.evaluatedPois += 1;
        const formedTimestamp = candles15mCast[fvg.middleCandleIndex].timestamp;
        const currentMarketTime = candles15mCast[lastIndex15m].timestamp;
        // 48-Hour POI TTL Filter (Anti-Stale / Anti-Ghost POI)
        if (currentMarketTime - formedTimestamp > exports.MAX_POI_AGE_MS) {
            reject('poi_expired_ttl_48h');
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['poi_expired_ttl_48h']);
            continue;
        }
        const directionConflictReasons = getDirectionConflictReasons(tradeDirection, fvg.direction, fvg.relatedEvent.direction);
        if (directionConflictReasons.length > 0) {
            reject('poi_or_structure_direction_conflict');
            recordDirectionConflict(directionConflictReasons);
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['poi_or_structure_direction_conflict', ...directionConflictReasons]);
            continue;
        }
        const uniqueKey = (0, signalContext_1.createSignalId)({
            pair: symbol,
            timeframe: '15m',
            poiType: 'FVG',
            formedTimestamp,
            eventTimestamp: fvg.relatedEvent.breakTimestamp,
        });
        const dedupeKey = createPoiDedupeKey(symbol, tradeDirection, 'FVG', formedTimestamp, fvg.gapLow, fvg.gapHigh);
        if (notifiedStore.hasBeenNotified(uniqueKey) ||
            notifiedStore.hasBeenNotified(dedupeKey) ||
            notifiedStore.hasImpulseOrNewerBeenNotified(symbol, fvg.relatedEvent.breakTimestamp, tradeDirection)) {
            reject('duplicate_poi');
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['duplicate_poi']);
            continue;
        }
        if (notifiedStore.isSymbolInCooldown(symbol, currentMarketTime)) {
            reject('symbol_cooldown_active');
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['symbol_cooldown_active']);
            continue;
        }
        // Displacement Quality
        const leg = (0, displacementLeg_1.findDisplacementLeg)(candles15mCast, fvg.relatedEvent);
        const dq = (0, displacementQualityScorer_1.scoreDisplacementQuality)(candles15mCast, leg, symbol, '15m');
        if (dq === null || dq.gradePoints < minimumDisplacementPoints()) {
            reject('15m_displacement_insufficient');
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['15m_displacement_insufficient']);
            continue;
        }
        // Distance Cap Filter (Anti-Extreme Distance)
        if (isDistanceExcessive(symbol, candles15mCast[lastIndex15m].close, fvg.gapLow, fvg.gapHigh)) {
            reject('distance_exceeds_threshold');
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['distance_exceeds_threshold']);
            continue;
        }
        // Box Width / Micro-Stop Filter (Anti-Noise & Spread Trap)
        const atrPips = averageTrueRangePips(candles15mCast, lastIndex15m, symbol, 14);
        if ((0, assetMetrics_1.isBoxTooNarrow)(symbol, fvg.gapLow, fvg.gapHigh, atrPips)) {
            reject('box_too_narrow_micro_stop');
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['box_too_narrow_micro_stop']);
            continue;
        }
        if ((0, entryMechanics_1.isRiskBelowAtrNoiseFloor)(symbol, tradeDirection, fvg.gapLow, fvg.gapHigh, atrPips)) {
            reject('risk_below_noise_floor');
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['risk_below_noise_floor']);
            continue;
        }
        // POI invalidation & stale reversed-15M trend admission gates
        const fvgInvalidOrStale = checkPoiValidityAndFreshness(fvg.gapLow, fvg.gapHigh, fvg.relatedEvent, currentMarketTime);
        if (fvgInvalidOrStale !== null) {
            reject(fvgInvalidOrStale);
            observePoiLifecycle('FVG', fvg, formedTimestamp, [fvgInvalidOrStale]);
            continue;
        }
        // Range, Sweeps, Model
        const modelState = (0, modelDeterminer_1.determineModel)(structureState15m, sweeps, lastIndex15m, fvg.relatedEvent);
        // Tests count
        const poiTestResult = (0, poiTestCounter_1.countFVGTests)(candles15mCast, fvg, lastIndex15m);
        const liquidityMagnet = (0, liquidityMagnetDetector_1.resolveDisplayLiquidityMagnet)(swings15m, candles15mCast[lastIndex15m].close, tradeDirection, symbol, candles15mCast, lastIndex15m, swings1H, candles1HCast, lastIndex1H);
        const opposingObstacle = (0, opposingObstacleDetector_1.detectOpposingObstacle)({
            symbol,
            tradeDirection,
            entryZone: { low: fvg.gapLow, high: fvg.gapHigh },
            activeOrderBlocks15m: obs,
            activeFVGs15m: fvgs,
            activeOrderBlocks1h: obs1H,
            activeFVGs1h: fvgs1H,
            candles15m: candles15mCast,
            candles1h: candles1HCast,
            currentIndex15m: lastIndex15m,
            currentIndex1h: lastIndex1H,
        });
        const isExhaustionSweepShallowFvg = evaluateIsExhaustionSweepShallowFvg(tradeDirection, fvg, candles15mCast, lastIndex15m, sweeps, pd1H, pd4H, pd15M);
        const allowTrendContinuationPD = shouldAllowTrendContinuationPD(symbol, tradeDirection, bias4H, bias1H, pd15M, modelState, dq, pd1H, {
            structureEvents4H: structureState4H.events,
            structureEvents1H: structureState1H.events,
            currentTrend15m: structureState15m.currentTrend,
            poiStructureEventType: fvg.relatedEvent.type,
            opposingObstacle,
            isExhaustionSweep: isExhaustionSweepShallowFvg,
        });
        const approachVelocity = (0, approachVelocity_1.evaluateApproachVelocity)(candles15mCast, lastIndex15m, tradeDirection, fvg.gapLow, fvg.gapHigh, symbol, atrPips);
        const fvgExpansionRejection = getExpansionGateRejection(approachVelocity);
        if (fvgExpansionRejection !== null) {
            reject(fvgExpansionRejection);
            observePoiLifecycle('FVG', fvg, formedTimestamp, [fvgExpansionRejection]);
            continue;
        }
        // Minimum 2.0R (1:2) Liquidity Runway Filter (Item 2)
        const runwayCheck = evaluateLiquidityRunway(symbol, tradeDirection, { low: fvg.gapLow, high: fvg.gapHigh }, liquidityMagnet, opposingObstacle, { atr15mPips: atrPips });
        if (!runwayCheck.allowed) {
            reject('insufficient_liquidity_runway');
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['insufficient_liquidity_runway']);
            continue;
        }
        // Inducement Magnet Trap Filter (Item 1)
        const inducementMagnet = (0, liquidityMagnetDetector_1.detectInducementMagnet)(swings15m, { low: fvg.gapLow, high: fvg.gapHigh }, tradeDirection, symbol, candles15mCast, lastIndex15m, { atr15mPips: atrPips });
        if (inducementMagnet && inducementMagnet.isActive) {
            reject('inducement_liquidity_trap');
            observePoiLifecycle('FVG', fvg, formedTimestamp, ['inducement_liquidity_trap']);
            continue;
        }
        // Build GradeInput
        const gradeInput = {
            tradeDirection,
            bias4H,
            pd4H,
            bias1H,
            has15mEvent: isStructureEventUsable(fvg.relatedEvent, lastIndex15m),
            displacementQuality15m: dq,
            modelState,
            poiTestResultForSweep: modelState.model === 'model1_reversal'
                ? (modelState.triggeringSweep ? { ...poiTestResult, testCount: Math.max(1, poiTestResult.testCount) } : poiTestResult)
                : null,
            poiTimeframe: '15m',
            poiTestCount: poiTestResult.testCount,
            pd1H: pd1H,
            pd15M,
            liquidityMagnet,
            opposingObstacle,
            allowTrendContinuationPD,
        };
        const gradeResult = (0, gradeCalculator_1.calculateGrade)(gradeInput);
        if (productionOrPvpAdmission(gradeResult.entryAllowed, gradeResult.totalScore)) {
            const signalQualityResult = maybeEvaluateSignalQuality({
                poiType: 'FVG',
                poi: fvg,
                currentIndex: lastIndex15m,
                currentPrice: candles15mCast[lastIndex15m].close,
                currentTimestamp: candles15mCast[lastIndex15m].timestamp,
                poiTestCount: poiTestResult.testCount,
                symbol,
            });
            const setupAssessmentV2 = buildSetupAssessmentV2({
                signalId: uniqueKey,
                symbol,
                tradeDirection,
                poiType: 'FVG',
                poi: fvg,
                gradeResult,
                currentTimestamp: candles15mCast[lastIndex15m].timestamp,
                bias4H,
                bias1H,
                pd4H,
                pd1H,
                pd15M,
                displacementQuality: dq,
                poiTestCount: poiTestResult.testCount,
                structureEventType: fvg.relatedEvent.type,
                trend15m: structureState15m.currentTrend,
                sweeps: modelState.triggeringSweep ? [modelState.triggeringSweep] : [],
            });
            if (gradeResult.totalScore < 7) {
                reject('fvg_low_conviction_score');
                observePoiLifecycle('FVG', fvg, formedTimestamp, ['fvg_low_conviction_score'], gradeResult.grade, false, gradeResult.poiIntegrity, gradeResult, setupAssessmentV2);
                continue;
            }
            if (!isV2AssessmentAdmissible(setupAssessmentV2)) {
                recordV2Rejection(setupAssessmentV2, reject);
                observePoiLifecycle('FVG', fvg, formedTimestamp, setupAssessmentV2.decision.rejectReasons.length > 0
                    ? setupAssessmentV2.decision.rejectReasons
                    : setupAssessmentV2.decision.gradeCaps.length > 0
                        ? setupAssessmentV2.decision.gradeCaps
                        : ['v2_assessment_rejected'], gradeResult.grade, false, gradeResult.poiIntegrity, gradeResult, setupAssessmentV2);
                continue;
            }
            const setupAssessmentComparison = (0, setupAssessmentComparison_1.compareV1GradeWithV2Assessment)(gradeResult, setupAssessmentV2);
            observePoiLifecycle('FVG', fvg, formedTimestamp, [], gradeResult.grade, true, gradeResult.poiIntegrity, gradeResult, setupAssessmentV2);
            candidates.push({
                symbol,
                tradeDirection,
                poiType: 'FVG',
                poi: fvg,
                gradeResult,
                uniqueKey,
                dedupeKey,
                signalId: uniqueKey,
                signalContext: (0, signalContext_1.createSignalContext)({
                    signalId: uniqueKey,
                    pair: symbol,
                    direction: tradeDirection,
                    timeframe: '15m',
                    grade: gradeResult.grade,
                    score: gradeResult.totalScore,
                    timestamp: fvg.relatedEvent.breakTimestamp,
                    lifecycleStates: ['DETECTED', 'GRADED'],
                }),
                currentPrice: candles15mCast[lastIndex15m].close,
                marketDataTimestamp: candles15mCast[lastIndex15m].timestamp,
                poiFormedTimestamp: candles15mCast[fvg.middleCandleIndex].timestamp,
                poiTimeframe: '15m',
                validationClosePrice: validationCandle.close,
                validationCloseTimestamp: validationCandle.timestamp,
                bias4H,
                bias1H,
                poiTestCount: poiTestResult.testCount,
                pd4H: pd4H.status === 'eq' ? 'eq' : (pd4H.status === 'premium' ? 'premium' : (pd4H.status === 'discount' ? 'discount' : 'eq')),
                pd1H: pd1H.status === 'eq' ? 'eq' : (pd1H.status === 'premium' ? 'premium' : (pd1H.status === 'discount' ? 'discount' : 'eq')),
                pd15M: pd15M.status === 'eq' ? 'eq' : (pd15M.status === 'premium' ? 'premium' : (pd15M.status === 'discount' ? 'discount' : 'eq')),
                ...(signalQualityResult ? { signalQualityResult } : {}),
                setupAssessmentV2,
                setupAssessmentComparison,
                admissionProfile: admissionProfile(),
                admissionRulebookVersion: smcAdmissionRulebook_1.SMC_ADMISSION_RULEBOOK_VERSION,
                liquidityMagnet,
                opposingObstacle,
                inducementMagnet,
                modelState,
                approachVelocity,
                allowTrendContinuationPD,
                triggerCandle: candles15mCast[lastIndex15m],
                atr15mPips: atrPips,
                isExhaustionSweepShallowFvg,
                marketRegime,
                externalSweep4h: fresh4hExternalSweep,
            });
        }
        else {
            recordGradeBlockOverlap(gradeResult.blockReasons);
            recordSingleRuleAblation(gradeResult);
            recordGroupAblation(gradeResult);
            recordGradeRejection(gradeResult, reject);
            observePoiLifecycle('FVG', fvg, formedTimestamp, gradeResult.blockReasons.length ? gradeResult.blockReasons : ['grade_below_A'], gradeResult.grade, false, gradeResult.poiIntegrity, gradeResult);
        }
    }
    const consolidatedCandidates = (0, poiConsolidator_1.consolidateCandidates)(candidates);
    recordConsolidationRejections(candidates, consolidatedCandidates);
    return finish(consolidatedCandidates);
    function recordConsolidationRejections(allCandidates, selectedCandidates) {
        const selectedKeys = new Set(selectedCandidates.map(candidate => candidate.uniqueKey));
        for (const candidate of allCandidates) {
            if (selectedKeys.has(candidate.uniqueKey))
                continue;
            const zone = candidate.poiType === 'OB'
                ? { low: candidate.poi.low, high: candidate.poi.high }
                : { low: candidate.poi.gapLow, high: candidate.poi.gapHigh };
            const atrPips = averageTrueRangePips(candles15mCast, lastIndex15m, symbol, 14);
            const displacement = (0, displacementQualityScorer_1.scoreDisplacementQuality)(candles15mCast, (0, displacementLeg_1.findDisplacementLeg)(candles15mCast, candidate.poi.relatedEvent), symbol, '15m');
            const oppositeStructureEventsSinceOrigin = structureState15m.events
                .filter(event => event.breakTimestamp > candidate.poi.relatedEvent.breakTimestamp &&
                !poiSupportsTradeDirection(candidate.tradeDirection, event.direction))
                .map(event => ({ type: event.type, direction: event.direction, timestamp: event.breakTimestamp }));
            (0, researchLedger_1.appendResearchPoiEvaluation)((0, researchLedger_1.researchPoiInputBase)({
                symbol,
                direction: candidate.tradeDirection,
                poiType: candidate.poiType,
                poi: candidate.poi,
                formedTimestamp: candidate.poiFormedTimestamp,
                observedAt: candidate.marketDataTimestamp ?? candles15mCast[lastIndex15m].timestamp,
                pd4H,
                pd1H,
                pd15M,
                bias4H,
                bias1H,
                bias15M: structureState15m.currentTrend,
                distancePips: distanceToZonePips(symbol, candidate.currentPrice, zone.low, zone.high),
                distanceAtr: atrPips === null || atrPips === 0
                    ? null
                    : distanceToZonePips(symbol, candidate.currentPrice, zone.low, zone.high) / atrPips,
                atrPips,
                oppositeStructureEventsSinceOrigin,
                poiTestCount: candidate.poiTestCount,
                displacement,
                modelState: candidate.modelState ?? null,
                triggeringSweep: candidate.modelState?.triggeringSweep ?? null,
                liquidityMagnet: candidate.liquidityMagnet ?? null,
                opposingObstacle: candidate.opposingObstacle ?? null,
                grade: candidate.gradeResult,
                signalQuality: candidate.signalQualityResult ?? null,
                setupAssessmentV2: candidate.setupAssessmentV2 ?? null,
                blockingRules: ['poi_consolidation'],
                stage: 'CONSOLIDATED_REJECTED',
                setupQualityVersion: candidate.setupAssessmentV2?.decision.rulebookVersion ?? null,
            }));
            try {
                shadowCohortTracker_1.ShadowCohortTracker.getInstance().registerPoiCandidate({
                    symbol,
                    tradeDirection: candidate.tradeDirection,
                    poiType: candidate.poiType,
                    zoneLow: zone.low,
                    zoneHigh: zone.high,
                    formedTimestamp: candidate.poiFormedTimestamp,
                    observedTimestamp: candidate.marketDataTimestamp ?? candles15mCast[lastIndex15m].timestamp,
                    stage: 'CONSOLIDATED_REJECTED',
                    grade: candidate.gradeResult.grade,
                    smcScore: candidate.gradeResult.totalScore,
                    hasSweep: Boolean(candidate.modelState?.triggeringSweep),
                    sweepType: candidate.modelState?.triggeringSweep?.type ?? null,
                    blockingRules: ['poi_consolidation'],
                    bias4H: candidate.bias4H,
                    bias1H: candidate.bias1H,
                    pd4H: candidate.pd4H,
                    pd15M: candidate.pd15M,
                });
            }
            catch {
                // Safe fallback
            }
        }
    }
}
function shouldAllowTrendContinuationPD(_symbol, tradeDirection, bias4H, bias1H, pd15M, modelState, dq, pd1H, context) {
    // 1. Exhaustion & Immediate Opposing Wall Veto
    if (context?.isExhaustionSweep)
        return false;
    if (context?.opposingObstacle?.hasObstacle && context.opposingObstacle.distancePips <= 15) {
        return false;
    }
    // 2. Must have a valid continuation or sweep-confirmed pullback model
    const hasValidModel = modelState.model === 'model2_continuation' ||
        (modelState.model === 'model1_reversal' && modelState.triggeringSweep !== null);
    if (!hasValidModel)
        return false;
    // 3. Strict Multi-Timeframe Directional Alignment (4H + 1H aligned, 15M must NOT have broken opposite)
    const expectedBias = tradeDirection === 'long' ? 'bullish' : 'bearish';
    const oppositeBias = tradeDirection === 'long' ? 'bearish' : 'bullish';
    if (bias4H !== expectedBias || bias1H !== expectedBias)
        return false;
    if (context?.currentTrend15m === oppositeBias)
        return false;
    // 4. Confirmed Institutional Trend Proof (BOS Stair-Stepping, not bare V-spike CHoCH)
    const hasHtfEventHistory = (context?.structureEvents1H?.length ?? 0) > 0 ||
        (context?.structureEvents4H?.length ?? 0) > 0;
    if (hasHtfEventHistory) {
        const last1HEvent = context?.structureEvents1H?.length
            ? context.structureEvents1H[context.structureEvents1H.length - 1]
            : undefined;
        const last4HEvent = context?.structureEvents4H?.length
            ? context.structureEvents4H[context.structureEvents4H.length - 1]
            : undefined;
        const has1HBos = last1HEvent !== undefined &&
            last1HEvent.type === 'BOS' &&
            last1HEvent.direction === expectedBias;
        const has4HBosWith15mBos = last4HEvent !== undefined &&
            last4HEvent.type === 'BOS' &&
            last4HEvent.direction === expectedBias &&
            context?.poiStructureEventType === 'BOS';
        if (!has1HBos && !has4HBosWith15mBos)
            return false;
    }
    // 5. Mandatory Local Pullback Geometry (Anti-FOMO / Never Chase Double-Premium or Double-Discount)
    const is1HPDDirectlyOpposite = Boolean(pd1H &&
        ((tradeDirection === 'long' && pd1H.status === 'premium') ||
            (tradeDirection === 'short' && pd1H.status === 'discount')));
    const is15MPDOpposite = Boolean(pd15M &&
        ((tradeDirection === 'long' && pd15M.status === 'premium') ||
            (tradeDirection === 'short' && pd15M.status === 'discount')));
    const is1HPDInIdealZone = Boolean(pd1H &&
        ((tradeDirection === 'long' && pd1H.status === 'discount') ||
            (tradeDirection === 'short' && pd1H.status === 'premium')));
    const is15MPDInIdealZone = Boolean(pd15M &&
        ((tradeDirection === 'long' && pd15M.status === 'discount') ||
            (tradeDirection === 'short' && pd15M.status === 'premium')));
    if (is15MPDOpposite && !is1HPDInIdealZone)
        return false;
    if (is1HPDDirectlyOpposite && !is15MPDInIdealZone)
        return false;
    // 6. Institutional Momentum Requirement
    if (dq === null || dq.gradePoints < 1)
        return false;
    if (dq.gradePoints >= 2 && dq.quality === 'güçlü') {
        return true;
    }
    return (is1HPDInIdealZone || is15MPDInIdealZone) && modelState.triggeringSweep !== null;
}
function isStructureEventUsable(event, currentIndex) {
    return event.breakCandleIndex >= 0 &&
        event.breakCandleIndex <= currentIndex &&
        Number.isFinite(event.breakTimestamp) &&
        Number.isFinite(event.breakClosePrice);
}
function filterClosedCandles(candles, candleDurationMs, analysisTimestamp) {
    if (!Number.isFinite(analysisTimestamp) || candleDurationMs <= 0) {
        return [];
    }
    return candles.filter(candle => Number.isFinite(candle.timestamp) &&
        candle.timestamp + candleDurationMs <= analysisTimestamp);
}
exports.MAX_POI_AGE_MS = (0, smcAdmissionRulebook_1.getPoiTtlMs)();
exports.STALE_REVERSED_15M_TREND_MS = 9 * 60 * 60 * 1000; // 9 hours
/**
 * Rejects stale POIs (> 9h since break) only when the 15M structure trend has reversed against
 * the trade direction, preserving normal < 9h pullback setups.
 */
function isStaleWithReversed15mTrend(tradeDirection, currentTrend15m, breakTimestamp, currentMarketTime) {
    if (!Number.isFinite(breakTimestamp) || !Number.isFinite(currentMarketTime)) {
        return false;
    }
    const ageSinceBreakMs = currentMarketTime - breakTimestamp;
    if (ageSinceBreakMs <= exports.STALE_REVERSED_15M_TREND_MS) {
        return false;
    }
    return ((tradeDirection === 'long' && currentTrend15m === 'bearish') ||
        (tradeDirection === 'short' && currentTrend15m === 'bullish'));
}
function isDistanceExcessive(symbol, currentPrice, zoneLow, zoneHigh) {
    if (process.env.NODE_ENV === 'test' && process.env.ENABLE_DISTANCE_FILTER !== 'true') {
        return false;
    }
    const distInfo = (0, assetMetrics_1.calculateDistance)(symbol, currentPrice, zoneLow, zoneHigh);
    const assetClass = (0, assetMetrics_1.detectAssetClass)(symbol);
    const rule = (0, smcAdmissionRulebook_1.getDistanceRule)(symbol, assetClass);
    if (rule.maxUnits !== undefined && distInfo.distanceUnits > rule.maxUnits)
        return true;
    if (rule.maxPercent !== null && distInfo.percentDistance > rule.maxPercent)
        return true;
    return false;
}
function distanceToZonePips(symbol, currentPrice, low, high) {
    if (currentPrice >= low && currentPrice <= high)
        return 0;
    const distance = currentPrice > high ? currentPrice - high : low - currentPrice;
    return distance / pipSize(symbol);
}
/**
 * Telemetry-only ATR. It is deliberately not used by admission, grading, or
 * validation; it lets later calibration compare distance across volatility.
 */
function averageTrueRangePips(candles, lastIndex, symbol, period) {
    if (lastIndex < 1)
        return null;
    const start = Math.max(1, lastIndex - period + 1);
    const ranges = [];
    for (let index = start; index <= lastIndex; index += 1) {
        const candle = candles[index];
        const previousClose = candles[index - 1].close;
        ranges.push(Math.max(candle.high - candle.low, Math.abs(candle.high - previousClose), Math.abs(candle.low - previousClose)));
    }
    if (ranges.length === 0)
        return null;
    return ranges.reduce((sum, value) => sum + value, 0) / ranges.length / pipSize(symbol);
}
function pipSize(symbol) {
    return (0, assetMetrics_1.getPipSize)(symbol);
}
function recordGradeRejection(gradeResult, reject) {
    if (gradeResult.blockReasons.length === 0) {
        reject('grade_below_A');
        return;
    }
    for (const reason of gradeResult.blockReasons) {
        if (reason.includes('4H bias'))
            reject('grade_4h_bias_conflict');
        else if (reason.includes('1H bias'))
            reject('grade_1h_bias_conflict');
        else if (reason.includes('4H premium/discount'))
            reject('grade_4h_pd_conflict');
        else if (reason.includes('15M structure'))
            reject('grade_15m_structure_missing');
        else if (reason.includes('15M displacement'))
            reject('grade_15m_displacement_insufficient');
        else if (reason.includes('liquidity/model'))
            reject('grade_liquidity_model_missing');
        else if (reason.includes('POI integrity'))
            reject('grade_poi_integrity_insufficient');
        else if (reason.includes('EQ'))
            reject('grade_4h_equilibrium');
        else if (reason.includes('3+'))
            reject('grade_poi_over_tested');
        else
            reject('grade_other_block');
    }
}
function normalizeGradeBlockReason(reason) {
    if (reason.includes('4H bias'))
        return '4h_bias_conflict';
    if (reason.includes('1H bias'))
        return '1h_bias_conflict';
    if (reason.includes('4H premium/discount'))
        return '4h_pd_conflict';
    if (reason.includes('15M structure'))
        return '15m_structure_missing';
    if (reason.includes('15M displacement'))
        return '15m_displacement_insufficient';
    if (reason.includes('liquidity/model'))
        return 'liquidity_model_missing';
    if (reason.includes('POI integrity'))
        return 'poi_integrity_insufficient';
    if (reason.includes('EQ'))
        return '4h_equilibrium';
    if (reason.includes('3+'))
        return 'poi_over_tested';
    return 'other_grade_block';
}
function gradeBlockFamily(rule) {
    if (rule === '4h_bias_conflict' || rule === '1h_bias_conflict' || rule === '4h_pd_conflict' || rule === '4h_equilibrium')
        return 'htf_context';
    if (rule === 'poi_integrity_insufficient' || rule === 'poi_quality_insufficient' || rule === 'poi_over_tested')
        return 'poi_integrity';
    if (rule === '15m_structure_missing')
        return 'structure';
    if (rule === '15m_displacement_insufficient')
        return 'momentum';
    if (rule === 'liquidity_model_missing')
        return 'liquidity';
    return 'other';
}
function accelerationEnabled() {
    return process.env.ENABLE_PVP_SIGNAL_ACCELERATION === 'true';
}
function minimumDisplacementPoints() {
    return (0, smcAdmissionRulebook_1.getMinimumDisplacementGradePoints)();
}
function productionOrPvpAdmission(entryAllowed, _score) {
    return entryAllowed;
}
function poiSupportsTradeDirection(tradeDirection, poiDirection) {
    return (tradeDirection === 'long' && poiDirection === 'bullish') ||
        (tradeDirection === 'short' && poiDirection === 'bearish');
}
/**
 * Keeps the existing hard gate intact while making its cause measurable.
 * These labels are telemetry only; they do not alter candidate admission.
 */
function getDirectionConflictReasons(tradeDirection, poiDirection, relatedEventDirection) {
    const reasons = [];
    if (!poiSupportsTradeDirection(tradeDirection, poiDirection))
        reasons.push('poi_direction_vs_4h');
    if (!poiSupportsTradeDirection(tradeDirection, relatedEventDirection))
        reasons.push('related_event_direction_vs_4h');
    if (poiDirection !== relatedEventDirection)
        reasons.push('poi_vs_related_event_direction');
    return reasons;
}
function createPoiDedupeKey(symbol, tradeDirection, poiType, formedTimestamp, low, high) {
    const pip = symbol.includes('JPY') ? 0.01 : 0.0001;
    const lowPips = Math.round(low / pip);
    const highPips = Math.round(high / pip);
    return `POI:${symbol}:${tradeDirection}:${poiType}:${formedTimestamp}:${lowPips}-${highPips}`;
}
function admissionProfile() {
    return accelerationEnabled() ? 'PVP_ACCELERATION' : 'PRODUCTION';
}
function maybeEvaluateSignalQuality(input) {
    if (process.env.ENABLE_SIGNAL_QUALITY_ENGINE !== 'true') {
        return undefined;
    }
    return (0, signalQualityEngine_1.evaluateSignalQuality)(input);
}
function maybeLogStructureDebug(candles, symbol) {
    if (process.env.ENABLE_STRUCTURE_DEBUG !== 'true') {
        return;
    }
    const snapshot = (0, structureSnapshot_1.createStructureSnapshot)(candles, symbol, '15m');
    console.log(`[STRUCTURE_SNAPSHOT] ${JSON.stringify({
        symbol: snapshot.symbol,
        timeframe: snapshot.timeframe,
        currentTrend: snapshot.currentTrend,
        currentTimestamp: snapshot.currentTimestamp,
        lastBos: snapshot.lastBos ? {
            direction: snapshot.lastBos.direction,
            breakCandleIndex: snapshot.lastBos.breakCandleIndex,
            breakTimestamp: snapshot.lastBos.breakTimestamp,
        } : null,
        lastChoch: snapshot.lastChoch ? {
            direction: snapshot.lastChoch.direction,
            breakCandleIndex: snapshot.lastChoch.breakCandleIndex,
            breakTimestamp: snapshot.lastChoch.breakTimestamp,
        } : null,
        activeOrderBlock: snapshot.activeOrderBlock ? {
            direction: snapshot.activeOrderBlock.direction,
            formedAtIndex: snapshot.activeOrderBlock.formedAtIndex,
            high: snapshot.activeOrderBlock.high,
            low: snapshot.activeOrderBlock.low,
        } : null,
        activeSweep: snapshot.activeSweep ? {
            type: snapshot.activeSweep.type,
            candleIndex: snapshot.activeSweep.candleIndex,
            sweptLevel: snapshot.activeSweep.sweptLevel,
        } : null,
        premiumDiscount: snapshot.premiumDiscount,
        counts: snapshot.structureState,
    })}`);
    console.log((0, structureSnapshot_1.formatStructureDebugLog)(snapshot));
}
function buildSetupAssessmentV2(input) {
    const zone = resolvePoiZone(input.poiType, input.poi);
    const relatedEvent = input.poi.relatedEvent;
    const latestSweep = input.sweeps[input.sweeps.length - 1] ?? null;
    const detector = {
        signalId: input.signalId,
        symbol: input.symbol,
        timeframe: '15m',
        direction: input.tradeDirection,
        detectedAt: input.currentTimestamp,
        htfBias: {
            fourHour: input.bias4H,
            oneHour: input.bias1H,
        },
        structure: {
            event: relatedEvent,
            eventType: input.structureEventType,
            trend15m: input.trend15m,
        },
        sweep: {
            present: input.structureEventType === 'CHoCH'
                ? latestSweep !== null
                : input.gradeResult.breakdown.sweep > 0,
            type: latestSweep?.type === 'sweep_high' ? 'Range High' : latestSweep?.type === 'sweep_low' ? 'Range Low' : 'Unknown',
            timestamp: latestSweep?.timestamp ?? null,
            source: latestSweep ? 'detector' : 'unknown',
        },
        poi: {
            type: input.poiType === 'OB' ? 'Order Block' : 'Fair Value Gap',
            orderBlock: input.poiType === 'OB' ? input.poi : null,
            fairValueGap: input.poiType === 'FVG' ? input.poi : null,
            zoneHigh: zone.high,
            zoneLow: zone.low,
            formedAt: input.poiType === 'OB'
                ? input.poi.formedAtIndex
                : input.poi.middleCandleIndex,
            testCount: input.poiTestCount,
        },
        premiumDiscount: {
            fourHour: input.pd4H,
            oneHour: input.pd1H,
            fifteenMinute: input.pd15M,
        },
        displacement: input.displacementQuality,
        session: {
            name: 'Unknown',
            timestamp: input.currentTimestamp,
            timezone: 'Europe/Istanbul',
        },
        liquidity: {
            events: input.sweeps.map(sweep => sweep.type === 'sweep_high' ? 'Range High' : 'Range Low'),
            notes: [],
        },
    };
    return (0, setupIntelligenceEvaluator_1.evaluateSetupIntelligenceV2)({
        detector,
        v1Grade: input.gradeResult,
    });
}
function isV2AssessmentAdmissible(assessment) {
    if (assessment.decision.hardReject)
        return false;
    return assessment.grade.value === 'A+' || assessment.grade.value === 'A' || assessment.grade.value === 'A-';
}
function recordV2Rejection(assessment, reject) {
    const hardRejects = assessment.decision.appliedRules?.hardRejects ?? [];
    if (hardRejects.length > 0) {
        for (const rule of hardRejects) {
            reject(`v2_hard_reject_${rule.id.toLowerCase()}`);
        }
        return;
    }
    reject(`v2_grade_cap_${assessment.grade.value.toLowerCase()}`);
}
function resolvePoiZone(type, poi) {
    if (type === 'OB') {
        const ob = poi;
        return { high: ob.high, low: ob.low };
    }
    const fvg = poi;
    return { high: fvg.gapHigh, low: fvg.gapLow };
}
function evaluateIsExhaustionSweepShallowFvg(tradeDirection, fvg, candles, lastIndex, sweeps, pd1H, pd4H, pd15M) {
    const isHtfOpposing = (tradeDirection === 'long' && (pd1H.status === 'premium' || pd4H.status === 'premium')) ||
        (tradeDirection === 'short' && (pd1H.status === 'discount' || pd4H.status === 'discount'));
    if (!isHtfOpposing)
        return false;
    const checkStartIndex = Math.max(0, lastIndex - 16);
    const recentSweeps = sweeps.filter(s => s.candleIndex >= checkStartIndex && s.candleIndex <= lastIndex);
    if (tradeDirection === 'long') {
        const hasHighSweep = recentSweeps.some(s => s.type === 'sweep_high');
        let hasWickRejection = false;
        for (let i = checkStartIndex; i <= Math.min(lastIndex, candles.length - 1); i++) {
            const c = candles[i];
            if (!c)
                continue;
            const range = c.high - c.low;
            const upperWick = c.high - Math.max(c.open, c.close);
            if (range > 0 && upperWick / range >= 0.35 && c.high >= fvg.gapHigh) {
                hasWickRejection = true;
                break;
            }
        }
        if (!hasHighSweep && !hasWickRejection)
            return false;
        const isShallow = pd15M?.status === 'premium' || pd15M?.status === 'eq';
        return isShallow;
    }
    else {
        const hasLowSweep = recentSweeps.some(s => s.type === 'sweep_low');
        let hasWickRejection = false;
        for (let i = checkStartIndex; i <= Math.min(lastIndex, candles.length - 1); i++) {
            const c = candles[i];
            if (!c)
                continue;
            const range = c.high - c.low;
            const lowerWick = Math.min(c.open, c.close) - c.low;
            if (range > 0 && lowerWick / range >= 0.35 && c.low <= fvg.gapLow) {
                hasWickRejection = true;
                break;
            }
        }
        if (!hasLowSweep && !hasWickRejection)
            return false;
        const isShallow = pd15M?.status === 'discount' || pd15M?.status === 'eq';
        return isShallow;
    }
}
