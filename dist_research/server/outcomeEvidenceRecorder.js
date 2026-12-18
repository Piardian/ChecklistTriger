"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.appendCompletedSignalOutcomeEvidenceAsync = appendCompletedSignalOutcomeEvidenceAsync;
const signalEvidence_1 = require("../src/signalEvidence");
const evidenceStore_1 = require("./evidenceStore");
const defaultStore = new evidenceStore_1.JsonlEvidenceStore();
async function appendCompletedSignalOutcomeEvidenceAsync(input, store = defaultStore) {
    if (process.env.ENABLE_EVIDENCE_RECORDER === 'false')
        return;
    const entry = input.entry ?? (input.evaluation ? {
        triggered: input.evaluation.entryTriggeredAt !== null,
        timestamp: input.evaluation.entryTriggeredAt,
        price: input.evaluation.entryPrice,
        entryMode: input.evaluation.entryMode ?? 'midpoint',
    } : undefined);
    const risk = input.risk ?? (input.evaluation ? {
        stop: input.evaluation.stopPrice,
        target: input.evaluation.targetPrice,
        riskDistance: input.evaluation.riskDistance,
        targetR: input.evaluation.targetRMultiple ?? 2,
    } : undefined);
    const record = (0, signalEvidence_1.createCompletedSignalOutcomeEvidence)({
        signalId: input.signalId,
        outcome: {
            type: input.outcomeType,
            holdingTimeMs: input.holdingTimeMs ?? null,
            holdingBars: input.holdingBars ?? input.evaluation?.holdingBars ?? null,
            rrAchieved: input.rrAchieved ?? null,
            maximumFavorableExcursion: input.maximumFavorableExcursion ?? null,
            maximumAdverseExcursion: input.maximumAdverseExcursion ?? null,
            exitTimestamp: input.exitTimestamp,
            exitPrice: input.exitPrice ?? null,
            exitReason: input.exitReason,
        },
        entry,
        risk,
        ...(input.evaluation ? { evaluation: input.evaluation } : {}),
    });
    await store.appendOutcomeEvidence(record);
}
