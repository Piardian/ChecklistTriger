"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIGNAL_OUTCOME_ENGINE_VERSION = exports.SIGNAL_EVIDENCE_GRADE_VERSION = exports.SIGNAL_EVIDENCE_DETECTOR_VERSION = exports.SIGNAL_EVIDENCE_ENGINE_VERSION = exports.SIGNAL_EVIDENCE_STRATEGY_VERSION = exports.SIGNAL_EVIDENCE_SCHEMA_VERSION = void 0;
exports.createSignalEvidenceRecord = createSignalEvidenceRecord;
exports.createCompletedSignalOutcomeEvidence = createCompletedSignalOutcomeEvidence;
exports.createSignalPricePathEvidenceRecord = createSignalPricePathEvidenceRecord;
exports.SIGNAL_EVIDENCE_SCHEMA_VERSION = 2;
exports.SIGNAL_EVIDENCE_STRATEGY_VERSION = 'SWING_BOS_CORE_V1';
exports.SIGNAL_EVIDENCE_ENGINE_VERSION = 1;
exports.SIGNAL_EVIDENCE_DETECTOR_VERSION = 1;
exports.SIGNAL_EVIDENCE_GRADE_VERSION = 1;
exports.SIGNAL_OUTCOME_ENGINE_VERSION = 1;
function createSignalEvidenceRecord(input) {
    return deepFreeze({
        evidenceSchemaVersion: input.evidenceSchemaVersion ?? exports.SIGNAL_EVIDENCE_SCHEMA_VERSION,
        ...input,
    });
}
function createCompletedSignalOutcomeEvidence(input) {
    return deepFreeze({
        evidenceSchemaVersion: input.evidenceSchemaVersion ?? exports.SIGNAL_EVIDENCE_SCHEMA_VERSION,
        appendedAt: input.appendedAt ?? new Date(input.outcome.exitTimestamp).toISOString(),
        signalId: input.signalId,
        outcome: input.outcome,
        ...(input.entry ? { entry: input.entry } : {}),
        ...(input.risk ? { risk: input.risk } : {}),
        ...(input.evaluation ? { evaluation: input.evaluation } : {}),
        ...(input.outcomeEngineVersion !== undefined ? { outcomeEngineVersion: input.outcomeEngineVersion } : {}),
    });
}
function createSignalPricePathEvidenceRecord(input) {
    return deepFreeze({
        evidenceSchemaVersion: input.evidenceSchemaVersion ?? exports.SIGNAL_EVIDENCE_SCHEMA_VERSION,
        signalId: input.signalId,
        symbol: input.symbol,
        recordedAt: input.recordedAt ?? new Date().toISOString(),
        points: input.points,
    });
}
function deepFreeze(value) {
    if (value && typeof value === 'object') {
        Object.freeze(value);
        for (const nested of Object.values(value)) {
            deepFreeze(nested);
        }
    }
    return value;
}
