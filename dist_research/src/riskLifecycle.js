"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAcceptedRiskLifecycle = createAcceptedRiskLifecycle;
exports.createRejectedRiskLifecycle = createRejectedRiskLifecycle;
exports.createSkippedRiskLifecycle = createSkippedRiskLifecycle;
function createAcceptedRiskLifecycle() {
    return Object.freeze({
        initialState: 'QUEUED',
        activeState: 'EVALUATING',
        finalState: 'ACCEPTED',
    });
}
function createRejectedRiskLifecycle() {
    return Object.freeze({
        initialState: 'REJECTED',
        finalState: 'REJECTED',
    });
}
function createSkippedRiskLifecycle() {
    return Object.freeze({
        initialState: 'SKIPPED',
        finalState: 'SKIPPED',
    });
}
