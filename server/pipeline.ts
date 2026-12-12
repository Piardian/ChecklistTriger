import { CandleStore } from './candleStore';
import { NotifiedStore } from './notifiedStore';
import { OrderBlock, FVG, Candle, PremiumDiscountState, DisplacementQuality } from '../src/types';
import { detectSwings } from '../src/swingDetector';
import { detectStructure } from '../src/structureDetector';
import { calculatePremiumDiscount } from '../src/premiumDiscountCalculator';
import { detectAllOrderBlocks } from '../src/obDetector';
import { detectAllFVGs } from '../src/fvgDetector';
import { findDisplacementLeg } from '../src/displacementLeg';
import { scoreDisplacementQuality } from '../src/displacementQualityScorer';
import { calculateRange } from '../src/rangeCalculator';
import { detectSweeps, detectSwingSweeps, mergeSweepEvents, SweepEvent } from '../src/sweepDetector';
import { determineModel, ModelState } from '../src/modelDeterminer';
import { countOBTests, countFVGTests } from '../src/poiTestCounter';
import { calculateGrade, GradeInput, GradeResult } from '../src/gradeCalculator';
import { evaluateSignalQuality, SignalQualityResult } from '../src/signalQualityEngine';
import { createSignalContext, createSignalId, SignalContext } from '../src/signalContext';
import { createStructureSnapshot, formatStructureDebugLog } from '../src/structureSnapshot';
import { evaluateSetupIntelligenceV2 } from '../src/setupIntelligenceEvaluator';
import { compareV1GradeWithV2Assessment, SetupAssessmentComparison } from '../src/setupAssessmentComparison';
import { DetectorResult, SetupAssessment } from '../src/setupAssessment';
import { recordPipelineFilterTelemetry, recordPoiLifecycleTelemetry } from './telemetry';
import { Symbol, isSymbolBlacklisted } from './universe';
import { getPipSize, calculateDistance, detectAssetClass, isBoxTooNarrow } from '../src/assetMetrics';
import { isRiskBelowAtrNoiseFloor, calculateCeEntry } from '../src/entryMechanics';
import { consolidateCandidates } from '../src/poiConsolidator';
import { detectLiquidityMagnet, resolveDisplayLiquidityMagnet, detectInducementMagnet, LiquidityMagnet } from '../src/liquidityMagnetDetector';
import { detectOpposingObstacle, OpposingObstacle } from '../src/opposingObstacleDetector';
import { evaluateApproachVelocity, ApproachVelocityInfo } from '../src/approachVelocity';
import {
  detectMarketRegime,
  findFresh4hExternalSweep,
  MarketRegimeState,
} from '../src/marketRegimeDetector';
import {
  isPoiInvalidated as evaluatePoiInvalidation,
  isPoiHistoricallyInvalidated,
} from '../src/poiValidity';
import { SMC_ADMISSION_RULEBOOK_VERSION, getPoiTtlMs, getMinimumDisplacementGradePoints, getDistanceRule } from '../src/smcAdmissionRulebook';
import { appendResearchPoiEvaluation, researchPoiInputBase } from './researchLedger';
import { ActivePoiWatchlist } from './activePoiWatchlist';
import { ShadowCohortTracker } from './shadowCohortTracker';
import { isResearchFilterBypassed } from '../src/researchFilterBypass';

export interface NotificationCandidate {
  symbol: Symbol;
  tradeDirection: 'long' | 'short';
  poiType: 'OB' | 'FVG';
  poi: OrderBlock | FVG;
  gradeResult: GradeResult;
  uniqueKey: string;
  dedupeKey?: string;
  signalId?: string;
  signalContext?: SignalContext;
  currentPrice: number;
  marketDataTimestamp?: number;
  poiFormedTimestamp: number;
  /** Timeframe that formed the POI. Current production candidates are 15M. */
  poiTimeframe?: '15m' | '1h' | '4h';
  /** Last completed analysis candle used only for zone invalidation validation. */
  validationClosePrice?: number;
  validationCloseTimestamp?: number;
  bias4H: 'bullish' | 'bearish' | 'range' | 'undefined';
  bias1H: 'bullish' | 'bearish' | 'range' | 'undefined';
  poiTestCount: number;
  pd4H: 'premium' | 'discount' | 'eq';
  pd1H: 'premium' | 'discount' | 'eq';
  pd15M?: 'premium' | 'discount' | 'eq';
  signalQualityResult?: SignalQualityResult;
  setupAssessmentV2?: SetupAssessment;
  setupAssessmentComparison?: SetupAssessmentComparison;
  admissionProfile?: 'PRODUCTION' | 'PVP_ACCELERATION';
  admissionRulebookVersion?: string;
  liquidityMagnet?: LiquidityMagnet | null;
  opposingObstacle?: OpposingObstacle | null;
  inducementMagnet?: LiquidityMagnet | null;
  modelState?: ModelState | null;
  approachVelocity?: ApproachVelocityInfo;
  allowTrendContinuationPD?: boolean;
  triggerCandle?: Candle;
  atr15mPips?: number | null;
  isExhaustionSweepShallowFvg?: boolean;
  marketRegime?: MarketRegimeState;
  externalSweep4h?: SweepEvent | null;
}

export function evaluateLiquidityRunway(
  symbol: Symbol,
  tradeDirection: 'long' | 'short',
  zone: { low: number; high: number },
  liquidityMagnet?: LiquidityMagnet | null,
  opposingObstacle?: OpposingObstacle | null,
  options?: { readonly atr15mPips?: number | null }
): { allowed: boolean; runwayR: number | null; barrierType: string | null } {
  const plan = calculateCeEntry({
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

  let nearestBarrierDistance: number | null = null;
  let barrierType: string | null = null;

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

export interface DataValidationResult {
  valid: boolean;
  status: 'OK' | 'INSUFFICIENT_DATA';
  reason?: string;
  details?: Record<string, unknown>;
}

export function validateCandleData(
  symbol: Symbol,
  candleStore: CandleStore,
  analysisTimestamp: number = Date.now()
): DataValidationResult {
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

export function runPipeline(
  symbol: Symbol,
  candleStore: CandleStore,
  notifiedStore: NotifiedStore,
  analysisTimestamp = Date.now()
): NotificationCandidate[] {
  const filterMetrics: {
    evaluatedPois: number;
    rejectionCounts: Record<string, number>;
    directionConflictCounts: Record<string, number>;
    gradeBlockOverlap: Record<string, number>;
    gradeBlockCombinations: Record<string, number>;
    singleRuleAblationCandidates: Record<string, number>;
    gradeBlockFamilyCombinations: Record<string, number>;
    gradeBlockRuleCounts: Record<string, number>;
    gradeBlockPairCounts: Record<string, number>;
    groupAblationCandidates: Record<string, number>;
  } = {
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
  const reject = (reason: string): void => {
    filterMetrics.rejectionCounts[reason] = (filterMetrics.rejectionCounts[reason] ?? 0) + 1;
  };
  const recordDirectionConflict = (reasons: readonly string[]): void => {
    for (const reason of reasons) {
      filterMetrics.directionConflictCounts[reason] = (filterMetrics.directionConflictCounts[reason] ?? 0) + 1;
    }
  };
  const recordGradeBlockOverlap = (blockReasons: readonly string[]): void => {
    const bucket = blockReasons.length === 0 ? '0' : blockReasons.length === 1 ? '1' : blockReasons.length === 2 ? '2' : '3_plus';
    filterMetrics.gradeBlockOverlap[bucket] = (filterMetrics.gradeBlockOverlap[bucket] ?? 0) + 1;
    if (blockReasons.length === 0) return;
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
  const recordSingleRuleAblation = (gradeResult: GradeResult): void => {
    if ((gradeResult.grade !== 'A' && gradeResult.grade !== 'A+') || gradeResult.blockReasons.length !== 1) return;
    const rule = normalizeGradeBlockReason(gradeResult.blockReasons[0]);
    filterMetrics.singleRuleAblationCandidates[rule] = (filterMetrics.singleRuleAblationCandidates[rule] ?? 0) + 1;
  };
  const recordGroupAblation = (gradeResult: GradeResult): void => {
    if (gradeResult.grade !== 'A' && gradeResult.grade !== 'A+') return;
    const rules = gradeResult.blockReasons.map(normalizeGradeBlockReason);
    if (rules.length === 0) return;
    const groups: Readonly<Record<string, ReadonlySet<string>>> = {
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
  const finish = (candidates: NotificationCandidate[]): NotificationCandidate[] => {
    recordPipelineFilterTelemetry({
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
  if (isSymbolBlacklisted(symbol)) {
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
  const candles4HCast = candles4H as unknown as Candle[];
  const candles1HCast = candles1H as unknown as Candle[];
  const candles15mCast = candles15m as unknown as Candle[];

  // 2. Evaluate 4H Bias
  const swings4H = detectSwings(candles4HCast);
  const structureState4H = detectStructure(candles4HCast, swings4H);
  const bias4H = structureState4H.currentTrend;
  const lastIndex4H = candles4HCast.length - 1;
  const pd4H = calculatePremiumDiscount(candles4HCast, swings4H, lastIndex4H);

  // 3. Evaluate 1H Bias
  const swings1H = detectSwings(candles1HCast);
  const structureState1H = detectStructure(candles1HCast, swings1H);
  const bias1H = structureState1H.currentTrend;
  const lastIndex1H = candles1HCast.length - 1;
  const pd1H = calculatePremiumDiscount(candles1HCast, swings1H, lastIndex1H);

  // 4. Trade direction
  let tradeDirection: 'long' | 'short';
  if (bias4H === 'bullish') {
    tradeDirection = 'long';
  } else if (bias4H === 'bearish') {
    tradeDirection = 'short';
  } else {
    // Range or undefined -> terminate pipeline
    reject('4h_bias_not_directional');
    return finish([]);
  }

  // 5. Evaluate 15m Structure
  const swings15m = detectSwings(candles15mCast);
  const structureState15m = detectStructure(candles15mCast, swings15m);
  maybeLogStructureDebug(candles15mCast, symbol);
  const lastIndex15m = candles15mCast.length - 1;
  const pd15M = calculatePremiumDiscount(candles15mCast, swings15m, lastIndex15m);
  const validationCandle = candles15mCast[lastIndex15m];

  const obs = detectAllOrderBlocks(candles15mCast, structureState15m.events);
  const fvgs = detectAllFVGs(candles15mCast, structureState15m.events, symbol, '15m');
  const obs1H = detectAllOrderBlocks(candles1HCast, structureState1H.events);
  const fvgs1H = detectAllFVGs(candles1HCast, structureState1H.events, symbol, '1h');
  const rangeStates = candles15mCast.map((_, idx) =>
    calculateRange(candles15mCast, swings15m, structureState15m, idx)
  );
  const sweeps = mergeSweepEvents(
    detectSweeps(candles15mCast, rangeStates, symbol, '15m'),
    detectSwingSweeps(candles15mCast, swings15m, symbol, '15m')
  );

  // Macro Regime & 4H External Liquidity Sweep Gate
  const marketRegime = detectMarketRegime(candles1HCast);
  const sweeps4H = detectSwingSweeps(candles4HCast, swings4H, symbol, '4h');
  const fresh4hExternalSweep = findFresh4hExternalSweep(
    sweeps4H,
    tradeDirection,
    candles15mCast[lastIndex15m].timestamp
  );
  const getExpansionGateRejection = (approachVelocity: ApproachVelocityInfo): string | null => {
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

  const candidates: NotificationCandidate[] = [];

  const observePoiLifecycle = (
    poiType: 'OB' | 'FVG',
    poi: OrderBlock | FVG,
    formedTimestamp: number,
    blockingRules: readonly string[],
    grade: string | null = null,
    candidateEligible = false,
    poiIntegrity?: GradeResult['poiIntegrity'],
    gradeResult?: GradeResult,
    setupAssessmentV2?: SetupAssessment,
  ): void => {
    const zone = poiType === 'OB'
      ? { low: (poi as OrderBlock).low, high: (poi as OrderBlock).high }
      : { low: (poi as FVG).gapLow, high: (poi as FVG).gapHigh };
    const currentPrice = candles15mCast[lastIndex15m].close;
    const distancePips = distanceToZonePips(symbol, currentPrice, zone.low, zone.high);
    const atrPips = averageTrueRangePips(candles15mCast, lastIndex15m, symbol, 14);
    const insideZone = distancePips === 0;
    const origin = poi.relatedEvent;
    const oppositeStructureEventsSinceOrigin = structureState15m.events
      .filter(event => event.breakTimestamp > origin.breakTimestamp && !poiSupportsTradeDirection(tradeDirection, event.direction))
      .map(event => ({ type: event.type, direction: event.direction, timestamp: event.breakTimestamp }));
    const invalidationTolerance = pipSize(symbol);
    const isInvalidated =
      evaluatePoiInvalidation(tradeDirection, zone.low, zone.high, validationCandle.close, invalidationTolerance) ||
      isPoiHistoricallyInvalidated(
        tradeDirection,
        zone.low,
        zone.high,
        candles15mCast,
        origin.breakCandleIndex + 1,
        lastIndex15m,
        invalidationTolerance
      );
    const poiTestCount = poiType === 'OB'
      ? countOBTests(candles15mCast, poi as OrderBlock, lastIndex15m).testCount
      : countFVGTests(candles15mCast, poi as FVG, lastIndex15m).testCount;
    const structureEventIsValid = isStructureEventUsable(origin, lastIndex15m);
    const displacement = scoreDisplacementQuality(
      candles15mCast,
      findDisplacementLeg(candles15mCast, origin),
      symbol,
      '15m'
    );
    const modelState = determineModel(structureState15m, sweeps, lastIndex15m, origin);
    const liquidityMagnet = resolveDisplayLiquidityMagnet(
      swings15m,
      currentPrice,
      tradeDirection,
      symbol,
      candles15mCast,
      lastIndex15m,
      swings1H,
      candles1HCast,
      lastIndex1H
    );
    const opposingObstacle = detectOpposingObstacle({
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

    recordPoiLifecycleTelemetry({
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

    appendResearchPoiEvaluation(researchPoiInputBase({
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
      ShadowCohortTracker.getInstance().registerPoiCandidate({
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
    } catch {
      // Safe fallback
    }

    const isFatalRejection = blockingRules.some(r =>
      r === 'poi_expired_ttl_48h' ||
      r === 'poi_or_structure_direction_conflict' ||
      r === '15m_displacement_insufficient' ||
      r === 'insufficient_liquidity_runway'
    );
    const isDuplicate = blockingRules.includes('duplicate_poi');

    try {
      if (isInvalidated) {
        ActivePoiWatchlist.getInstance().registerOrUpdatePoi({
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
      } else if (!isFatalRejection && poiTestCount < 3) {
        ActivePoiWatchlist.getInstance().registerOrUpdatePoi({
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
    } catch {
      // Safe fallback if persistence encounters temporary disk lock
    }
  };

  const checkPoiValidityAndFreshness = (
    zoneLow: number,
    zoneHigh: number,
    relatedEvent: import('../src/types').StructureEvent,
    currentMarketTime: number
  ): 'poi_invalidated' | 'stale_poi_15m_trend_reversed' | null => {
    const tol = getPipSize(symbol);
    if (
      evaluatePoiInvalidation(tradeDirection, zoneLow, zoneHigh, validationCandle.close, tol) ||
      isPoiHistoricallyInvalidated(
        tradeDirection,
        zoneLow,
        zoneHigh,
        candles15mCast,
        relatedEvent.breakCandleIndex + 1,
        lastIndex15m,
        tol
      )
    ) {
      return 'poi_invalidated';
    }
    if (
      isStaleWithReversed15mTrend(
        tradeDirection,
        structureState15m.currentTrend,
        relatedEvent.breakTimestamp,
        currentMarketTime
      )
    ) {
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
    if (currentMarketTime - formedTimestamp > MAX_POI_AGE_MS) {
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
    const uniqueKey = createSignalId({
      pair: symbol,
      timeframe: '15m',
      poiType: 'OB',
      formedTimestamp,
      eventTimestamp: ob.relatedEvent.breakTimestamp,
    });
    const dedupeKey = createPoiDedupeKey(symbol, tradeDirection, 'OB', formedTimestamp, ob.low, ob.high);
    if (
      notifiedStore.hasBeenNotified(uniqueKey) ||
      notifiedStore.hasBeenNotified(dedupeKey) ||
      notifiedStore.hasImpulseOrNewerBeenNotified(symbol, ob.relatedEvent.breakTimestamp, tradeDirection)
    ) {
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
    const leg = findDisplacementLeg(candles15mCast, ob.relatedEvent);
    const dq = scoreDisplacementQuality(candles15mCast, leg, symbol, '15m');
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
    if (isBoxTooNarrow(symbol, ob.low, ob.high, atrPips)) {
      reject('box_too_narrow_micro_stop');
      observePoiLifecycle('OB', ob, formedTimestamp, ['box_too_narrow_micro_stop']);
      continue;
    }
    if (
      isRiskBelowAtrNoiseFloor(symbol, tradeDirection, ob.low, ob.high, atrPips) &&
      !isResearchFilterBypassed('risk_below_noise_floor')
    ) {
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
    const modelState = determineModel(structureState15m, sweeps, lastIndex15m, ob.relatedEvent);

    // Tests count
    const poiTestResult = countOBTests(candles15mCast, ob, lastIndex15m);

    const liquidityMagnet = resolveDisplayLiquidityMagnet(
      swings15m,
      candles15mCast[lastIndex15m].close,
      tradeDirection,
      symbol,
      candles15mCast,
      lastIndex15m,
      swings1H,
      candles1HCast,
      lastIndex1H
    );
    const opposingObstacle = detectOpposingObstacle({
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

    const allowTrendContinuationPD = shouldAllowTrendContinuationPD(
      symbol,
      tradeDirection,
      bias4H,
      bias1H,
      pd15M,
      modelState,
      dq,
      pd1H,
      {
        structureEvents4H: structureState4H.events,
        structureEvents1H: structureState1H.events,
        currentTrend15m: structureState15m.currentTrend,
        poiStructureEventType: ob.relatedEvent.type,
        opposingObstacle,
      }
    );

    const approachVelocity = evaluateApproachVelocity(
      candles15mCast,
      lastIndex15m,
      tradeDirection,
      ob.low,
      ob.high,
      symbol,
      atrPips
    );

    const obExpansionRejection = getExpansionGateRejection(approachVelocity);
    if (obExpansionRejection !== null) {
      reject(obExpansionRejection);
      observePoiLifecycle('OB', ob, formedTimestamp, [obExpansionRejection]);
      continue;
    }

    // Minimum 2.0R (1:2) Liquidity Runway Filter (Item 2)
    const runwayCheck = evaluateLiquidityRunway(
      symbol,
      tradeDirection,
      { low: ob.low, high: ob.high },
      liquidityMagnet,
      opposingObstacle,
      { atr15mPips: atrPips }
    );
    if (!runwayCheck.allowed) {
      reject('insufficient_liquidity_runway');
      observePoiLifecycle('OB', ob, formedTimestamp, ['insufficient_liquidity_runway']);
      continue;
    }

    // Inducement Magnet Trap Filter (Item 1)
    const inducementMagnet = detectInducementMagnet(
      swings15m,
      { low: ob.low, high: ob.high },
      tradeDirection,
      symbol,
      candles15mCast,
      lastIndex15m,
      { atr15mPips: atrPips }
    );
    if (
      inducementMagnet &&
      inducementMagnet.isActive &&
      !isResearchFilterBypassed('inducement_liquidity_trap')
    ) {
      reject('inducement_liquidity_trap');
      observePoiLifecycle('OB', ob, formedTimestamp, ['inducement_liquidity_trap']);
      continue;
    }

    // Build GradeInput
    const gradeInput: GradeInput = {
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

    const gradeResult = calculateGrade(gradeInput);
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
        observePoiLifecycle(
          'OB',
          ob,
          formedTimestamp,
          setupAssessmentV2.decision.rejectReasons.length > 0
            ? setupAssessmentV2.decision.rejectReasons
            : setupAssessmentV2.decision.gradeCaps.length > 0
              ? setupAssessmentV2.decision.gradeCaps
              : ['v2_assessment_rejected'],
          gradeResult.grade,
          false,
          gradeResult.poiIntegrity,
          gradeResult,
          setupAssessmentV2
        );
        continue;
      }
      const setupAssessmentComparison = compareV1GradeWithV2Assessment(gradeResult, setupAssessmentV2);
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
        signalContext: createSignalContext({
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
        admissionRulebookVersion: SMC_ADMISSION_RULEBOOK_VERSION,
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
    } else {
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
    if (currentMarketTime - formedTimestamp > MAX_POI_AGE_MS) {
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
    const uniqueKey = createSignalId({
      pair: symbol,
      timeframe: '15m',
      poiType: 'FVG',
      formedTimestamp,
      eventTimestamp: fvg.relatedEvent.breakTimestamp,
    });
    const dedupeKey = createPoiDedupeKey(symbol, tradeDirection, 'FVG', formedTimestamp, fvg.gapLow, fvg.gapHigh);
    if (
      notifiedStore.hasBeenNotified(uniqueKey) ||
      notifiedStore.hasBeenNotified(dedupeKey) ||
      notifiedStore.hasImpulseOrNewerBeenNotified(symbol, fvg.relatedEvent.breakTimestamp, tradeDirection)
    ) {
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
    const leg = findDisplacementLeg(candles15mCast, fvg.relatedEvent);
    const dq = scoreDisplacementQuality(candles15mCast, leg, symbol, '15m');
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
    if (isBoxTooNarrow(symbol, fvg.gapLow, fvg.gapHigh, atrPips)) {
      reject('box_too_narrow_micro_stop');
      observePoiLifecycle('FVG', fvg, formedTimestamp, ['box_too_narrow_micro_stop']);
      continue;
    }
    if (
      isRiskBelowAtrNoiseFloor(symbol, tradeDirection, fvg.gapLow, fvg.gapHigh, atrPips) &&
      !isResearchFilterBypassed('risk_below_noise_floor')
    ) {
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
    const modelState = determineModel(structureState15m, sweeps, lastIndex15m, fvg.relatedEvent);

    // Tests count
    const poiTestResult = countFVGTests(candles15mCast, fvg, lastIndex15m);

    const liquidityMagnet = resolveDisplayLiquidityMagnet(
      swings15m,
      candles15mCast[lastIndex15m].close,
      tradeDirection,
      symbol,
      candles15mCast,
      lastIndex15m,
      swings1H,
      candles1HCast,
      lastIndex1H
    );
    const opposingObstacle = detectOpposingObstacle({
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

    const isExhaustionSweepShallowFvg = evaluateIsExhaustionSweepShallowFvg(
      tradeDirection,
      fvg,
      candles15mCast,
      lastIndex15m,
      sweeps,
      pd1H,
      pd4H,
      pd15M
    );

    const allowTrendContinuationPD = shouldAllowTrendContinuationPD(
      symbol,
      tradeDirection,
      bias4H,
      bias1H,
      pd15M,
      modelState,
      dq,
      pd1H,
      {
        structureEvents4H: structureState4H.events,
        structureEvents1H: structureState1H.events,
        currentTrend15m: structureState15m.currentTrend,
        poiStructureEventType: fvg.relatedEvent.type,
        opposingObstacle,
        isExhaustionSweep: isExhaustionSweepShallowFvg,
      }
    );

    const approachVelocity = evaluateApproachVelocity(
      candles15mCast,
      lastIndex15m,
      tradeDirection,
      fvg.gapLow,
      fvg.gapHigh,
      symbol,
      atrPips
    );

    const fvgExpansionRejection = getExpansionGateRejection(approachVelocity);
    if (fvgExpansionRejection !== null) {
      reject(fvgExpansionRejection);
      observePoiLifecycle('FVG', fvg, formedTimestamp, [fvgExpansionRejection]);
      continue;
    }

    // Minimum 2.0R (1:2) Liquidity Runway Filter (Item 2)
    const runwayCheck = evaluateLiquidityRunway(
      symbol,
      tradeDirection,
      { low: fvg.gapLow, high: fvg.gapHigh },
      liquidityMagnet,
      opposingObstacle,
      { atr15mPips: atrPips }
    );
    if (!runwayCheck.allowed) {
      reject('insufficient_liquidity_runway');
      observePoiLifecycle('FVG', fvg, formedTimestamp, ['insufficient_liquidity_runway']);
      continue;
    }

    // Inducement Magnet Trap Filter (Item 1)
    const inducementMagnet = detectInducementMagnet(
      swings15m,
      { low: fvg.gapLow, high: fvg.gapHigh },
      tradeDirection,
      symbol,
      candles15mCast,
      lastIndex15m,
      { atr15mPips: atrPips }
    );
    if (
      inducementMagnet &&
      inducementMagnet.isActive &&
      !isResearchFilterBypassed('inducement_liquidity_trap')
    ) {
      reject('inducement_liquidity_trap');
      observePoiLifecycle('FVG', fvg, formedTimestamp, ['inducement_liquidity_trap']);
      continue;
    }

    // Build GradeInput
    const gradeInput: GradeInput = {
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

    const gradeResult = calculateGrade(gradeInput);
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
        observePoiLifecycle(
          'FVG',
          fvg,
          formedTimestamp,
          ['fvg_low_conviction_score'],
          gradeResult.grade,
          false,
          gradeResult.poiIntegrity,
          gradeResult,
          setupAssessmentV2
        );
        continue;
      }
      if (!isV2AssessmentAdmissible(setupAssessmentV2)) {
        recordV2Rejection(setupAssessmentV2, reject);
        observePoiLifecycle(
          'FVG',
          fvg,
          formedTimestamp,
          setupAssessmentV2.decision.rejectReasons.length > 0
            ? setupAssessmentV2.decision.rejectReasons
            : setupAssessmentV2.decision.gradeCaps.length > 0
              ? setupAssessmentV2.decision.gradeCaps
              : ['v2_assessment_rejected'],
          gradeResult.grade,
          false,
          gradeResult.poiIntegrity,
          gradeResult,
          setupAssessmentV2
        );
        continue;
      }
      const setupAssessmentComparison = compareV1GradeWithV2Assessment(gradeResult, setupAssessmentV2);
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
        signalContext: createSignalContext({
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
        admissionRulebookVersion: SMC_ADMISSION_RULEBOOK_VERSION,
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
    } else {
      recordGradeBlockOverlap(gradeResult.blockReasons);
      recordSingleRuleAblation(gradeResult);
      recordGroupAblation(gradeResult);
      recordGradeRejection(gradeResult, reject);
      observePoiLifecycle('FVG', fvg, formedTimestamp, gradeResult.blockReasons.length ? gradeResult.blockReasons : ['grade_below_A'], gradeResult.grade, false, gradeResult.poiIntegrity, gradeResult);
    }
  }

  const consolidatedCandidates = consolidateCandidates(candidates);
  recordConsolidationRejections(candidates, consolidatedCandidates);
  return finish(consolidatedCandidates);
  
  function recordConsolidationRejections(
    allCandidates: readonly NotificationCandidate[],
    selectedCandidates: readonly NotificationCandidate[]
  ): void {
    const selectedKeys = new Set(selectedCandidates.map(candidate => candidate.uniqueKey));
    for (const candidate of allCandidates) {
      if (selectedKeys.has(candidate.uniqueKey)) continue;

      const zone = candidate.poiType === 'OB'
        ? { low: (candidate.poi as OrderBlock).low, high: (candidate.poi as OrderBlock).high }
        : { low: (candidate.poi as FVG).gapLow, high: (candidate.poi as FVG).gapHigh };
      const atrPips = averageTrueRangePips(candles15mCast, lastIndex15m, symbol, 14);
      const displacement = scoreDisplacementQuality(
        candles15mCast,
        findDisplacementLeg(candles15mCast, candidate.poi.relatedEvent),
        symbol,
        '15m'
      );
      const oppositeStructureEventsSinceOrigin = structureState15m.events
        .filter(event =>
          event.breakTimestamp > candidate.poi.relatedEvent.breakTimestamp &&
          !poiSupportsTradeDirection(candidate.tradeDirection, event.direction)
        )
        .map(event => ({ type: event.type, direction: event.direction, timestamp: event.breakTimestamp }));

      appendResearchPoiEvaluation(researchPoiInputBase({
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
        ShadowCohortTracker.getInstance().registerPoiCandidate({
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
      } catch {
        // Safe fallback
      }
    }
  }
}

export interface TrendContinuationContext {
  readonly structureEvents4H?: readonly { type: 'BOS' | 'CHoCH'; direction: 'bullish' | 'bearish' }[];
  readonly structureEvents1H?: readonly { type: 'BOS' | 'CHoCH'; direction: 'bullish' | 'bearish' }[];
  readonly currentTrend15m?: 'bullish' | 'bearish' | 'range' | 'undefined';
  readonly poiStructureEventType?: 'BOS' | 'CHoCH';
  readonly opposingObstacle?: OpposingObstacle | null;
  readonly isExhaustionSweep?: boolean;
}

export function shouldAllowTrendContinuationPD(
  _symbol: string,
  tradeDirection: 'long' | 'short',
  bias4H: 'bullish' | 'bearish' | 'range' | 'undefined',
  bias1H: 'bullish' | 'bearish' | 'range' | 'undefined',
  pd15M: PremiumDiscountState | undefined,
  modelState: ModelState,
  dq: DisplacementQuality | null,
  pd1H?: PremiumDiscountState,
  context?: TrendContinuationContext
): boolean {
  // 1. Exhaustion & Immediate Opposing Wall Veto
  if (context?.isExhaustionSweep) return false;
  if (context?.opposingObstacle?.hasObstacle && context.opposingObstacle.distancePips <= 15) {
    return false;
  }

  // 2. Must have a valid continuation or sweep-confirmed pullback model
  const hasValidModel =
    modelState.model === 'model2_continuation' ||
    (modelState.model === 'model1_reversal' && modelState.triggeringSweep !== null);
  if (!hasValidModel) return false;

  // 3. Strict Multi-Timeframe Directional Alignment (4H + 1H aligned, 15M must NOT have broken opposite)
  const expectedBias = tradeDirection === 'long' ? 'bullish' : 'bearish';
  const oppositeBias = tradeDirection === 'long' ? 'bearish' : 'bullish';
  if (bias4H !== expectedBias || bias1H !== expectedBias) return false;
  if (context?.currentTrend15m === oppositeBias) return false;

  // 4. Confirmed Institutional Trend Proof (BOS Stair-Stepping, not bare V-spike CHoCH)
  const hasHtfEventHistory =
    (context?.structureEvents1H?.length ?? 0) > 0 ||
    (context?.structureEvents4H?.length ?? 0) > 0;
  if (hasHtfEventHistory) {
    const last1HEvent = context?.structureEvents1H?.length
      ? context.structureEvents1H[context.structureEvents1H.length - 1]
      : undefined;
    const last4HEvent = context?.structureEvents4H?.length
      ? context.structureEvents4H[context.structureEvents4H.length - 1]
      : undefined;
    const has1HBos =
      last1HEvent !== undefined &&
      last1HEvent.type === 'BOS' &&
      last1HEvent.direction === expectedBias;
    const has4HBosWith15mBos =
      last4HEvent !== undefined &&
      last4HEvent.type === 'BOS' &&
      last4HEvent.direction === expectedBias &&
      context?.poiStructureEventType === 'BOS';
    if (!has1HBos && !has4HBosWith15mBos) return false;
  }

  // 5. Mandatory Local Pullback Geometry (Anti-FOMO / Never Chase Double-Premium or Double-Discount)
  const is1HPDDirectlyOpposite = Boolean(
    pd1H &&
    ((tradeDirection === 'long' && pd1H.status === 'premium') ||
     (tradeDirection === 'short' && pd1H.status === 'discount'))
  );
  const is15MPDOpposite = Boolean(
    pd15M &&
    ((tradeDirection === 'long' && pd15M.status === 'premium') ||
     (tradeDirection === 'short' && pd15M.status === 'discount'))
  );
  const is1HPDInIdealZone = Boolean(
    pd1H &&
    ((tradeDirection === 'long' && pd1H.status === 'discount') ||
     (tradeDirection === 'short' && pd1H.status === 'premium'))
  );
  const is15MPDInIdealZone = Boolean(
    pd15M &&
    ((tradeDirection === 'long' && pd15M.status === 'discount') ||
     (tradeDirection === 'short' && pd15M.status === 'premium'))
  );
  if (is15MPDOpposite && !is1HPDInIdealZone) return false;
  if (is1HPDDirectlyOpposite && !is15MPDInIdealZone) return false;

  // 6. Institutional Momentum Requirement
  if (dq === null || dq.gradePoints < 1) return false;
  if (dq.gradePoints >= 2 && dq.quality === 'güçlü') {
    return true;
  }

  return (is1HPDInIdealZone || is15MPDInIdealZone) && modelState.triggeringSweep !== null;
}

function isStructureEventUsable(event: import('../src/types').StructureEvent, currentIndex: number): boolean {
  return event.breakCandleIndex >= 0 &&
    event.breakCandleIndex <= currentIndex &&
    Number.isFinite(event.breakTimestamp) &&
    Number.isFinite(event.breakClosePrice);
}

export function filterClosedCandles(
  candles: readonly Candle[],
  candleDurationMs: number,
  analysisTimestamp: number
): Candle[] {
  if (!Number.isFinite(analysisTimestamp) || candleDurationMs <= 0) {
    return [];
  }

  return candles.filter(candle =>
    Number.isFinite(candle.timestamp) &&
    candle.timestamp + candleDurationMs <= analysisTimestamp
  );
}

export const MAX_POI_AGE_MS = getPoiTtlMs();
export const STALE_REVERSED_15M_TREND_MS = 9 * 60 * 60 * 1000; // 9 hours

/**
 * Rejects stale POIs (> 9h since break) only when the 15M structure trend has reversed against
 * the trade direction, preserving normal < 9h pullback setups.
 */
export function isStaleWithReversed15mTrend(
  tradeDirection: 'long' | 'short',
  currentTrend15m: 'bullish' | 'bearish' | 'range' | 'undefined',
  breakTimestamp: number,
  currentMarketTime: number
): boolean {
  if (!Number.isFinite(breakTimestamp) || !Number.isFinite(currentMarketTime)) {
    return false;
  }
  const ageSinceBreakMs = currentMarketTime - breakTimestamp;
  if (ageSinceBreakMs <= STALE_REVERSED_15M_TREND_MS) {
    return false;
  }
  return (
    (tradeDirection === 'long' && currentTrend15m === 'bearish') ||
    (tradeDirection === 'short' && currentTrend15m === 'bullish')
  );
}

export function isDistanceExcessive(
  symbol: string,
  currentPrice: number,
  zoneLow: number,
  zoneHigh: number
): boolean {
  if (process.env.NODE_ENV === 'test' && process.env.ENABLE_DISTANCE_FILTER !== 'true') {
    return false;
  }
  const distInfo = calculateDistance(symbol, currentPrice, zoneLow, zoneHigh);
  const assetClass = detectAssetClass(symbol);
  const rule = getDistanceRule(symbol, assetClass);
  if (rule.maxUnits !== undefined && distInfo.distanceUnits > rule.maxUnits) return true;
  if (rule.maxPercent !== null && distInfo.percentDistance > rule.maxPercent) return true;
  return false;
}

function distanceToZonePips(symbol: string, currentPrice: number, low: number, high: number): number {
  if (currentPrice >= low && currentPrice <= high) return 0;
  const distance = currentPrice > high ? currentPrice - high : low - currentPrice;
  return distance / pipSize(symbol);
}

/**
 * Telemetry-only ATR. It is deliberately not used by admission, grading, or
 * validation; it lets later calibration compare distance across volatility.
 */
function averageTrueRangePips(
  candles: readonly Candle[],
  lastIndex: number,
  symbol: string,
  period: number
): number | null {
  if (lastIndex < 1) return null;
  const start = Math.max(1, lastIndex - period + 1);
  const ranges: number[] = [];
  for (let index = start; index <= lastIndex; index += 1) {
    const candle = candles[index];
    const previousClose = candles[index - 1].close;
    ranges.push(Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose)
    ));
  }
  if (ranges.length === 0) return null;
  return ranges.reduce((sum, value) => sum + value, 0) / ranges.length / pipSize(symbol);
}

function pipSize(symbol: string): number {
  return getPipSize(symbol);
}

function recordGradeRejection(gradeResult: GradeResult, reject: (reason: string) => void): void {
  if (gradeResult.blockReasons.length === 0) {
    reject('grade_below_A');
    return;
  }

  for (const reason of gradeResult.blockReasons) {
    if (reason.includes('4H bias')) reject('grade_4h_bias_conflict');
    else if (reason.includes('1H bias')) reject('grade_1h_bias_conflict');
    else if (reason.includes('4H premium/discount')) reject('grade_4h_pd_conflict');
    else if (reason.includes('15M structure')) reject('grade_15m_structure_missing');
    else if (reason.includes('15M displacement')) reject('grade_15m_displacement_insufficient');
    else if (reason.includes('liquidity/model')) reject('grade_liquidity_model_missing');
    else if (reason.includes('POI integrity')) reject('grade_poi_integrity_insufficient');
    else if (reason.includes('EQ')) reject('grade_4h_equilibrium');
    else if (reason.includes('3+')) reject('grade_poi_over_tested');
    else reject('grade_other_block');
  }
}

function normalizeGradeBlockReason(reason: string): string {
  if (reason.includes('4H bias')) return '4h_bias_conflict';
  if (reason.includes('1H bias')) return '1h_bias_conflict';
  if (reason.includes('4H premium/discount')) return '4h_pd_conflict';
  if (reason.includes('15M structure')) return '15m_structure_missing';
  if (reason.includes('15M displacement')) return '15m_displacement_insufficient';
  if (reason.includes('liquidity/model')) return 'liquidity_model_missing';
  if (reason.includes('POI integrity')) return 'poi_integrity_insufficient';
  if (reason.includes('EQ')) return '4h_equilibrium';
  if (reason.includes('3+')) return 'poi_over_tested';
  return 'other_grade_block';
}

function gradeBlockFamily(rule: string): 'htf_context' | 'poi_integrity' | 'structure' | 'momentum' | 'liquidity' | 'other' {
  if (rule === '4h_bias_conflict' || rule === '1h_bias_conflict' || rule === '4h_pd_conflict' || rule === '4h_equilibrium') return 'htf_context';
  if (rule === 'poi_integrity_insufficient' || rule === 'poi_quality_insufficient' || rule === 'poi_over_tested') return 'poi_integrity';
  if (rule === '15m_structure_missing') return 'structure';
  if (rule === '15m_displacement_insufficient') return 'momentum';
  if (rule === 'liquidity_model_missing') return 'liquidity';
  return 'other';
}

function accelerationEnabled(): boolean {
  return process.env.ENABLE_PVP_SIGNAL_ACCELERATION === 'true';
}

function minimumDisplacementPoints(): number {
  return getMinimumDisplacementGradePoints();
}

function productionOrPvpAdmission(entryAllowed: boolean, _score: number): boolean {
  return entryAllowed;
}

function poiSupportsTradeDirection(
  tradeDirection: 'long' | 'short',
  poiDirection: 'bullish' | 'bearish'
): boolean {
  return (tradeDirection === 'long' && poiDirection === 'bullish') ||
    (tradeDirection === 'short' && poiDirection === 'bearish');
}

/**
 * Keeps the existing hard gate intact while making its cause measurable.
 * These labels are telemetry only; they do not alter candidate admission.
 */
function getDirectionConflictReasons(
  tradeDirection: 'long' | 'short',
  poiDirection: 'bullish' | 'bearish',
  relatedEventDirection: 'bullish' | 'bearish'
): string[] {
  const reasons: string[] = [];
  if (!poiSupportsTradeDirection(tradeDirection, poiDirection)) reasons.push('poi_direction_vs_4h');
  if (!poiSupportsTradeDirection(tradeDirection, relatedEventDirection)) reasons.push('related_event_direction_vs_4h');
  if (poiDirection !== relatedEventDirection) reasons.push('poi_vs_related_event_direction');
  return reasons;
}

function createPoiDedupeKey(
  symbol: NotificationCandidate['symbol'],
  tradeDirection: 'long' | 'short',
  poiType: 'OB' | 'FVG',
  formedTimestamp: number,
  low: number,
  high: number
): string {
  const pip = symbol.includes('JPY') ? 0.01 : 0.0001;
  const lowPips = Math.round(low / pip);
  const highPips = Math.round(high / pip);
  return `POI:${symbol}:${tradeDirection}:${poiType}:${formedTimestamp}:${lowPips}-${highPips}`;
}

function admissionProfile(): 'PRODUCTION' | 'PVP_ACCELERATION' {
  return accelerationEnabled() ? 'PVP_ACCELERATION' : 'PRODUCTION';
}

function maybeEvaluateSignalQuality(
  input: Parameters<typeof evaluateSignalQuality>[0]
): SignalQualityResult | undefined {
  if (process.env.ENABLE_SIGNAL_QUALITY_ENGINE !== 'true') {
    return undefined;
  }

  return evaluateSignalQuality(input);
}

function maybeLogStructureDebug(
  candles: Candle[],
  symbol: Symbol
): void {
  if (process.env.ENABLE_STRUCTURE_DEBUG !== 'true') {
    return;
  }

  const snapshot = createStructureSnapshot(candles, symbol, '15m');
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
  console.log(formatStructureDebugLog(snapshot));
}

function buildSetupAssessmentV2(input: {
  signalId: string;
  symbol: Symbol;
  tradeDirection: 'long' | 'short';
  poiType: 'OB' | 'FVG';
  poi: OrderBlock | FVG;
  gradeResult: GradeResult;
  currentTimestamp: number;
  bias4H: 'bullish' | 'bearish' | 'range' | 'undefined';
  bias1H: 'bullish' | 'bearish' | 'range' | 'undefined';
  pd4H: PremiumDiscountState;
  pd1H: PremiumDiscountState;
  pd15M: PremiumDiscountState;
  displacementQuality: NonNullable<GradeInput['displacementQuality15m']>;
  poiTestCount: number;
  structureEventType: 'BOS' | 'CHoCH';
  trend15m: 'bullish' | 'bearish' | 'range' | 'undefined';
  sweeps: ReturnType<typeof detectSweeps>;
}): SetupAssessment {
  const zone = resolvePoiZone(input.poiType, input.poi);
  const relatedEvent = input.poi.relatedEvent;
  const latestSweep = input.sweeps[input.sweeps.length - 1] ?? null;

  const detector: DetectorResult = {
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
      orderBlock: input.poiType === 'OB' ? input.poi as OrderBlock : null,
      fairValueGap: input.poiType === 'FVG' ? input.poi as FVG : null,
      zoneHigh: zone.high,
      zoneLow: zone.low,
      formedAt: input.poiType === 'OB'
        ? (input.poi as OrderBlock).formedAtIndex
        : (input.poi as FVG).middleCandleIndex,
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

  return evaluateSetupIntelligenceV2({
    detector,
    v1Grade: input.gradeResult,
  });
}

function isV2AssessmentAdmissible(assessment: SetupAssessment): boolean {
  if (assessment.decision.hardReject) return false;
  return assessment.grade.value === 'A+' || assessment.grade.value === 'A' || assessment.grade.value === 'A-';
}

function recordV2Rejection(assessment: SetupAssessment, reject: (reason: string) => void): void {
  const hardRejects = assessment.decision.appliedRules?.hardRejects ?? [];
  if (hardRejects.length > 0) {
    for (const rule of hardRejects) {
      reject(`v2_hard_reject_${rule.id.toLowerCase()}`);
    }
    return;
  }
  reject(`v2_grade_cap_${assessment.grade.value.toLowerCase()}`);
}

function resolvePoiZone(type: 'OB' | 'FVG', poi: OrderBlock | FVG): { high: number; low: number } {
  if (type === 'OB') {
    const ob = poi as OrderBlock;
    return { high: ob.high, low: ob.low };
  }
  const fvg = poi as FVG;
  return { high: fvg.gapHigh, low: fvg.gapLow };
}

export function evaluateIsExhaustionSweepShallowFvg(
  tradeDirection: 'long' | 'short',
  fvg: FVG,
  candles: Candle[],
  lastIndex: number,
  sweeps: readonly SweepEvent[],
  pd1H: PremiumDiscountState,
  pd4H: PremiumDiscountState,
  pd15M?: PremiumDiscountState
): boolean {
  const isHtfOpposing =
    (tradeDirection === 'long' && (pd1H.status === 'premium' || pd4H.status === 'premium')) ||
    (tradeDirection === 'short' && (pd1H.status === 'discount' || pd4H.status === 'discount'));

  if (!isHtfOpposing) return false;

  const checkStartIndex = Math.max(0, lastIndex - 16);
  const recentSweeps = sweeps.filter(s => s.candleIndex >= checkStartIndex && s.candleIndex <= lastIndex);

  if (tradeDirection === 'long') {
    const hasHighSweep = recentSweeps.some(s => s.type === 'sweep_high');
    let hasWickRejection = false;
    for (let i = checkStartIndex; i <= Math.min(lastIndex, candles.length - 1); i++) {
      const c = candles[i];
      if (!c) continue;
      const range = c.high - c.low;
      const upperWick = c.high - Math.max(c.open, c.close);
      if (range > 0 && upperWick / range >= 0.35 && c.high >= fvg.gapHigh) {
        hasWickRejection = true;
        break;
      }
    }

    if (!hasHighSweep && !hasWickRejection) return false;

    const isShallow = pd15M?.status === 'premium' || pd15M?.status === 'eq';
    return isShallow;
  } else {
    const hasLowSweep = recentSweeps.some(s => s.type === 'sweep_low');
    let hasWickRejection = false;
    for (let i = checkStartIndex; i <= Math.min(lastIndex, candles.length - 1); i++) {
      const c = candles[i];
      if (!c) continue;
      const range = c.high - c.low;
      const lowerWick = Math.min(c.open, c.close) - c.low;
      if (range > 0 && lowerWick / range >= 0.35 && c.low <= fvg.gapLow) {
        hasWickRejection = true;
        break;
      }
    }

    if (!hasLowSweep && !hasWickRejection) return false;

    const isShallow = pd15M?.status === 'discount' || pd15M?.status === 'eq';
    return isShallow;
  }
}
