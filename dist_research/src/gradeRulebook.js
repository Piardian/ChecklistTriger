"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GRADE_RULES = exports.GRADE_RULEBOOK_VERSION = void 0;
exports.getGradeRulebookSnapshot = getGradeRulebookSnapshot;
exports.GRADE_RULEBOOK_VERSION = 'GradeRulebook.v2';
exports.GRADE_RULES = Object.freeze({
    thresholds: Object.freeze({ aPlus: 8, a: 6, bPlus: 4, b: 2 }),
    poi: Object.freeze({ overtestedAt: 2, vetoAt: 3, freshCount: 0, reversalSweepMinTests: 1 }),
    aPlus: Object.freeze({
        maxTests: 0,
        requireStrongDisplacement: true,
        requireFullHtfAlignment: true,
        disallowEquilibrium: true,
        disallowOppositePd: true,
        requireSweepConfirmation: true,
    }),
    caps: Object.freeze({
        weakDisplacementMaxGrade: 'B+',
        overtestedMaxGrade: 'B+',
        mixedContinuationHtfMaxGrade: 'B+',
        doubleIntradayPdConflictMaxGrade: 'B+',
        oneHourOppositeWithFourHourEqMaxGrade: 'B+',
        immediateObstacleDistancePips: 15,
        immediateObstacleMaxGrade: 'B+',
    }),
    scoring: Object.freeze({
        fifteenMinuteOppositePdPenalty: 1,
        liquidityMagnetBonus: 1,
    }),
    minEntry: Object.freeze({ displacementGradePoints: 1, maxPoiTests: 1 }),
});
function getGradeRulebookSnapshot() {
    return Object.freeze({ version: exports.GRADE_RULEBOOK_VERSION, ...exports.GRADE_RULES });
}
