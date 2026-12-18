"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createValidatedDataset = createValidatedDataset;
function createValidatedDataset(input) {
    if (!input.validationReport.valid) {
        throw new Error('Cannot create ValidatedLabeledDataset from invalid validation report.');
    }
    const outcomesByCandidateId = new Map();
    for (const outcome of input.outcomes) {
        outcomesByCandidateId.set(outcome.candidateId, outcome);
    }
    const items = [];
    for (const snapshot of input.snapshots) {
        const outcome = outcomesByCandidateId.get(snapshot.candidateId);
        if (outcome) {
            items.push(Object.freeze({
                candidateId: snapshot.candidateId,
                snapshot,
                outcome,
            }));
        }
    }
    return Object.freeze({
        items: Object.freeze(items),
        coverage: Object.freeze({ ...input.validationReport.coverage }),
    });
}
