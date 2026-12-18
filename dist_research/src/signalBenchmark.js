"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIGNAL_BENCHMARK_VERSION = void 0;
exports.createPendingSignalBenchmark = createPendingSignalBenchmark;
exports.SIGNAL_BENCHMARK_VERSION = 1;
function createPendingSignalBenchmark(input) {
    return Object.freeze({
        version: exports.SIGNAL_BENCHMARK_VERSION,
        signalId: input.signalContext.signalId,
        prediction: Object.freeze({
            predictedGrade: input.signalContext.grade ?? 'UNKNOWN',
            predictedScore: input.signalContext.score ?? 0,
        }),
        reality: Object.freeze({
            outcomeType: input.signalOutcome.outcomeType,
            outcomeVersion: input.signalOutcome.version,
        }),
        benchmarkStatus: 'PENDING',
        benchmarkTimestamp: input.signalOutcome.timestamp,
        smcReview: input.smcReview,
        metadata: Object.freeze({
            benchmarkVersion: exports.SIGNAL_BENCHMARK_VERSION,
            source: 'RUNTIME_FOUNDATION',
            decisionMade: false,
            learningApplied: false,
            policyEvolutionApplied: false,
        }),
    });
}
