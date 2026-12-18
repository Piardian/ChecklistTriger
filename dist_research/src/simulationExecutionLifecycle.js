"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSimulatedLifecycle = createSimulatedLifecycle;
exports.createRejectedSimulationLifecycle = createRejectedSimulationLifecycle;
exports.createSkippedSimulationLifecycle = createSkippedSimulationLifecycle;
function createSimulatedLifecycle() {
    return Object.freeze({
        initialState: 'QUEUED',
        activeState: 'SIMULATING',
        finalState: 'SIMULATED',
    });
}
function createRejectedSimulationLifecycle() {
    return Object.freeze({
        initialState: 'REJECTED',
        finalState: 'REJECTED',
    });
}
function createSkippedSimulationLifecycle() {
    return Object.freeze({
        initialState: 'SKIPPED',
        finalState: 'SKIPPED',
    });
}
