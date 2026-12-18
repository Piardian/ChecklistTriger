"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GRADE_ENGINE_VERSION = exports.SIGNAL_INTELLIGENCE_SNAPSHOT_VERSION = void 0;
exports.createSignalIntelligenceSnapshot = createSignalIntelligenceSnapshot;
exports.SIGNAL_INTELLIGENCE_SNAPSHOT_VERSION = 1;
exports.GRADE_ENGINE_VERSION = 1;
function createSignalIntelligenceSnapshot(input) {
    return {
        snapshotVersion: exports.SIGNAL_INTELLIGENCE_SNAPSHOT_VERSION,
        timestamp: new Date(input.candidate.relatedEventTimestamp).toISOString(),
        symbol: input.symbol,
        timeframe: input.timeframe,
        candidateId: input.candidateId,
        candidate: input.candidate,
        signalQuality: input.signalQuality,
        grade: input.grade,
        engine: {
            signalQualityVersion: input.signalQuality.version,
            gradeVersion: exports.GRADE_ENGINE_VERSION,
        },
    };
}
