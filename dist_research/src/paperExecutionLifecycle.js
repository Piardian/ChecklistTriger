"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCompletedPaperLifecycle = createCompletedPaperLifecycle;
exports.createRejectedPaperLifecycle = createRejectedPaperLifecycle;
exports.createSkippedPaperLifecycle = createSkippedPaperLifecycle;
function createCompletedPaperLifecycle() {
    return Object.freeze({
        initialState: 'ACCEPTED',
        processedState: 'PROCESSED',
        finalState: 'COMPLETED',
    });
}
function createRejectedPaperLifecycle() {
    return Object.freeze({
        initialState: 'REJECTED',
        finalState: 'REJECTED',
    });
}
function createSkippedPaperLifecycle() {
    return Object.freeze({
        initialState: 'SKIPPED',
        finalState: 'SKIPPED',
    });
}
