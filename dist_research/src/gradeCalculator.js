"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scoreHTFBiasPD = scoreHTFBiasPD;
exports.scoreDisplacement = scoreDisplacement;
exports.scoreStructure = scoreStructure;
exports.scoreSweep = scoreSweep;
exports.scorePOIQuality = scorePOIQuality;
exports.calculateGrade = calculateGrade;
const gradeRulebook_1 = require("./gradeRulebook");
/**
 * Calculates the score and isEQBlocked flag for HTF Bias + Premium/Discount.
 */
function scoreHTFBiasPD(bias4H, pd4H, bias1H, tradeDirection) {
    if (bias4H === 'range' || bias4H === 'undefined') {
        return { score: 0, isEQBlocked: false };
    }
    const biasDirection = bias4H === 'bullish' ? 'long' : 'short';
    if (tradeDirection !== biasDirection) {
        return { score: -2, isEQBlocked: false };
    }
    let score = 0;
    let isEQBlocked = false;
    if (pd4H.status === 'eq') {
        score = 1; // -1 penalty compared to ideal zone (2)
        isEQBlocked = false;
    }
    else if (pd4H.status === 'undefined') {
        score = 0;
        isEQBlocked = false;
    }
    else {
        const isCorrectZone = (tradeDirection === 'short' && pd4H.status === 'premium') ||
            (tradeDirection === 'long' && pd4H.status === 'discount');
        score = isCorrectZone ? 2 : 1;
    }
    // 1H confirmation check (penalty)
    const is1HDirectional = bias1H === 'bullish' || bias1H === 'bearish';
    if (is1HDirectional && bias1H !== bias4H) {
        score -= 1;
    }
    return { score, isEQBlocked };
}
/**
 * Scores the displacement leg quality.
 */
function scoreDisplacement(dq) {
    if (dq === null) {
        return -2;
    }
    return dq.gradePoints;
}
/**
 * Scores the 15m structure event presence and quality.
 */
function scoreStructure(has15mEvent, dq) {
    if (!has15mEvent) {
        return -2;
    }
    if (dq === null) {
        return 0;
    }
    if (dq.quality === 'güçlü') {
        return 2;
    }
    else if (dq.quality === 'orta') {
        return 1;
    }
    else {
        // 'zayıf' or 'yok'
        return 0;
    }
}
/**
 * Scores the sweep / model confirmation.
 */
function scoreSweep(modelState, poiTestResultForSweep) {
    if (modelState.model === 'model1_reversal') {
        if (poiTestResultForSweep !== null && poiTestResultForSweep.testCount >= 1) {
            return 2;
        }
        return 0;
    }
    if (modelState.model === 'model2_continuation') {
        return 2;
    }
    return -2;
}
/**
 * Scores the POI quality (TF, fresh/mitigated, 1H PD zone).
 * 0 tests: +1 bonus if aligned 1H PD, 0 if not
 * 1 test: 0 (neutral)
 * 2 tests: -1 penalty
 * 3+ tests: -2 (veto)
 */
function scorePOIQuality(poiTimeframe, poiTestCount, pd1H, tradeDirection) {
    if (poiTestCount >= gradeRulebook_1.GRADE_RULES.poi.vetoAt) {
        return -2;
    }
    if (poiTestCount === gradeRulebook_1.GRADE_RULES.poi.overtestedAt) {
        return -1;
    }
    if (poiTestCount === 1) {
        return 0;
    }
    // poiTestCount === 0 (Fresh POI)
    const isCorrectZone = (tradeDirection === 'short' && pd1H.status === 'premium') ||
        (tradeDirection === 'long' && pd1H.status === 'discount');
    return isCorrectZone ? 1 : 0;
}
/**
 * Main function to evaluate a trade setup grade.
 */
function calculateGrade(input) {
    const htfBiasPD = scoreHTFBiasPD(input.bias4H, input.pd4H, input.bias1H, input.tradeDirection);
    const displacement = scoreDisplacement(input.displacementQuality15m);
    const structure = scoreStructure(input.has15mEvent, input.displacementQuality15m);
    const sweep = scoreSweep(input.modelState, input.poiTestResultForSweep);
    const poiQuality = scorePOIQuality(input.poiTimeframe, input.poiTestCount, input.pd1H, input.tradeDirection);
    const poiIntegrityReasons = [];
    if (input.poiTestCount >= 3) {
        poiIntegrityReasons.push('QUALITY_BELOW_MINIMUM', 'TEST_COUNT_GTE_3');
    }
    let totalScore = htfBiasPD.score + displacement + structure + sweep + poiQuality;
    // 15M opposite P/D penalty (-1)
    if (input.pd15M && input.pd15M.status !== 'undefined' && input.pd15M.status !== 'eq') {
        const is15MOpposite = (input.tradeDirection === 'long' && input.pd15M.status === 'premium') ||
            (input.tradeDirection === 'short' && input.pd15M.status === 'discount');
        if (is15MOpposite) {
            totalScore -= gradeRulebook_1.GRADE_RULES.scoring.fifteenMinuteOppositePdPenalty;
        }
    }
    // Liquidity Magnet Bonus (+1) if active multi-swing EQH/EQL cluster
    if (input.liquidityMagnet && input.liquidityMagnet.isActive && (input.liquidityMagnet.pointsCount ?? 2) >= 2 && totalScore < 9) {
        totalScore += gradeRulebook_1.GRADE_RULES.scoring.liquidityMagnetBonus;
    }
    let grade;
    if (totalScore >= gradeRulebook_1.GRADE_RULES.thresholds.aPlus) {
        grade = 'A+';
    }
    else if (totalScore >= gradeRulebook_1.GRADE_RULES.thresholds.a) {
        grade = 'A';
    }
    else if (totalScore >= gradeRulebook_1.GRADE_RULES.thresholds.bPlus) {
        grade = 'B+';
    }
    else if (totalScore >= gradeRulebook_1.GRADE_RULES.thresholds.b) {
        grade = 'B';
    }
    else {
        grade = 'C';
    }
    const expected4HBias = input.tradeDirection === 'long' ? 'bullish' : 'bearish';
    const is4HPDDirectlyOpposite = (input.tradeDirection === 'long' && input.pd4H.status === 'premium') ||
        (input.tradeDirection === 'short' && input.pd4H.status === 'discount');
    const is1HPDDirectlyOpposite = (input.tradeDirection === 'long' && input.pd1H.status === 'premium') ||
        (input.tradeDirection === 'short' && input.pd1H.status === 'discount');
    const is15MPDOpposite = Boolean(input.pd15M &&
        ((input.tradeDirection === 'long' && input.pd15M.status === 'premium') ||
            (input.tradeDirection === 'short' && input.pd15M.status === 'discount')));
    // Tiered Grade A+ vs Grade A Calibration:
    // 1. Grade A+ Requirements (Elite Pinnacle):
    // Must have: 0 tests, güçlü displacement, 4H+1H full directional alignment, no 4H/1H equilibrium, no opposite PD on 4H/1H/15M, and confirmed liquidity sweep.
    if (grade === 'A+') {
        const isSweepConfirmed = sweep > 0 || (input.modelState.triggeringSweep !== undefined && input.modelState.triggeringSweep !== null);
        if (input.pd4H.status === 'eq' ||
            input.pd1H.status === 'eq' ||
            is4HPDDirectlyOpposite ||
            is1HPDDirectlyOpposite ||
            is15MPDOpposite ||
            gradeRulebook_1.GRADE_RULES.aPlus.requireStrongDisplacement && input.displacementQuality15m?.quality !== 'güçlü' ||
            input.poiTestCount > gradeRulebook_1.GRADE_RULES.aPlus.maxTests ||
            input.bias1H !== expected4HBias ||
            gradeRulebook_1.GRADE_RULES.aPlus.requireSweepConfirmation && !isSweepConfirmed) {
            grade = 'A';
        }
    }
    // 2. Grade A Hard Caps (Quality Floor):
    // - Weak displacement: Cap at B+ (no entry)
    if (input.displacementQuality15m?.quality === 'zayıf' || input.displacementQuality15m?.quality === 'yok') {
        if (grade === 'A+' || grade === 'A')
            grade = 'B+';
    }
    // - Over-tested POI (>= 2 tests): Cap at B+ (no entry)
    if (input.poiTestCount >= gradeRulebook_1.GRADE_RULES.poi.overtestedAt) {
        if (grade === 'A+' || grade === 'A')
            grade = 'B+';
    }
    // - HTF Alignment: 4H bias is mandatory. 1H must align or be in range/pullback with confirmation.
    const is1HOpposite = (input.bias4H === 'bullish' && input.bias1H === 'bearish') ||
        (input.bias4H === 'bearish' && input.bias1H === 'bullish');
    const isSweepConfirmed = sweep > 0 || (input.modelState.triggeringSweep !== undefined && input.modelState.triggeringSweep !== null);
    const isOppositeAllowed = input.modelState.model === 'model1_reversal' && isSweepConfirmed;
    if (is1HOpposite && !isOppositeAllowed) {
        if (grade === 'A+' || grade === 'A')
            grade = 'B+';
    }
    // - Double Intraday P/D Conflict (Both 1H and 15M opposite): Cap at B+ (no entry)
    if (is1HPDDirectlyOpposite && is15MPDOpposite) {
        if (grade === 'A+' || grade === 'A')
            grade = 'B+';
    }
    // - 1H opposite with 4H Equilibrium: Cap at B+ (no entry)
    if (is1HPDDirectlyOpposite && input.pd4H.status === 'eq') {
        if (grade === 'A+' || grade === 'A')
            grade = 'B+';
    }
    // - Opposing Obstacle Check: If immediate obstacle (<= 15 pips), cap at B+
    if (input.opposingObstacle && input.opposingObstacle.hasObstacle && input.opposingObstacle.distancePips <= gradeRulebook_1.GRADE_RULES.caps.immediateObstacleDistancePips) {
        if (grade === 'A+' || grade === 'A')
            grade = 'B+';
    }
    const blockReasons = [];
    if (input.opposingObstacle && input.opposingObstacle.hasObstacle && input.opposingObstacle.distancePips <= gradeRulebook_1.GRADE_RULES.caps.immediateObstacleDistancePips) {
        blockReasons.push(input.opposingObstacle.warningText);
    }
    if (input.bias4H !== expected4HBias) {
        blockReasons.push('4H bias is not directional or conflicts with the trade');
    }
    if (is1HOpposite && !isOppositeAllowed) {
        blockReasons.push('1H bias opposes 4H bias and trade direction without reversal sweep confirmation');
    }
    const allowContinuationPD = Boolean(input.allowTrendContinuationPD);
    if (is4HPDDirectlyOpposite && !allowContinuationPD) {
        blockReasons.push('4H premium/discount context conflicts with the trade');
    }
    if (is1HPDDirectlyOpposite && (input.pd4H.status === 'eq' || (is4HPDDirectlyOpposite && !allowContinuationPD))) {
        blockReasons.push('1H and HTF premium/discount context conflicts with the trade');
    }
    if (is1HPDDirectlyOpposite && is15MPDOpposite) {
        blockReasons.push('15M and 1H intraday premium/discount context conflicts with the trade');
    }
    if (!input.has15mEvent) {
        blockReasons.push('15M structure confirmation is missing');
    }
    if (input.displacementQuality15m === null || input.displacementQuality15m.gradePoints < 1) {
        blockReasons.push('15M displacement quality is insufficient');
    }
    if (input.poiTestCount >= gradeRulebook_1.GRADE_RULES.poi.overtestedAt) {
        blockReasons.push('POI is already tested multiple times; fresh POIs required for entry');
    }
    if (input.modelState.model === 'none') {
        blockReasons.push('liquidity/model confirmation is missing');
    }
    if (poiIntegrityReasons.length > 0) {
        blockReasons.push('POI integrity is below the minimum entry standard');
    }
    // Category minimums check for entryAllowed
    const meetsCategoryMinimums = !(is4HPDDirectlyOpposite && !allowContinuationPD) &&
        !(is1HPDDirectlyOpposite && (input.pd4H.status === 'eq' || (is4HPDDirectlyOpposite && !allowContinuationPD))) &&
        !(is1HPDDirectlyOpposite && is15MPDOpposite) &&
        input.bias4H === expected4HBias &&
        input.modelState.model !== 'none' &&
        (input.displacementQuality15m !== null && input.displacementQuality15m.gradePoints >= gradeRulebook_1.GRADE_RULES.minEntry.displacementGradePoints) &&
        input.poiTestCount <= gradeRulebook_1.GRADE_RULES.minEntry.maxPoiTests &&
        input.has15mEvent &&
        !(input.opposingObstacle && input.opposingObstacle.hasObstacle && input.opposingObstacle.distancePips <= gradeRulebook_1.GRADE_RULES.caps.immediateObstacleDistancePips);
    const entryAllowed = blockReasons.length === 0 && (grade === 'A+' || grade === 'A') && meetsCategoryMinimums;
    return {
        totalScore,
        grade,
        entryAllowed,
        blockReasons,
        breakdown: {
            htfBiasPD: htfBiasPD.score,
            displacement,
            structure,
            sweep,
            poiQuality,
        },
        poiIntegrity: {
            decision: poiIntegrityReasons.length === 0 ? 'PASS' : 'FAIL',
            contributingReasons: poiIntegrityReasons,
        },
        liquidityMagnet: input.liquidityMagnet ?? null,
        opposingObstacle: input.opposingObstacle ?? null,
        rulebookVersion: gradeRulebook_1.GRADE_RULEBOOK_VERSION,
        rulebook: (0, gradeRulebook_1.getGradeRulebookSnapshot)(),
    };
}
