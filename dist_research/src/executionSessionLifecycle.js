"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCompletedSessionLifecycle = createCompletedSessionLifecycle;
exports.createFailedSessionLifecycle = createFailedSessionLifecycle;
function createCompletedSessionLifecycle() {
    return Object.freeze({
        initialState: 'CREATED',
        readyState: 'READY',
        currentState: 'COMPLETED',
        finalState: 'COMPLETED',
    });
}
function createFailedSessionLifecycle() {
    return Object.freeze({
        initialState: 'CREATED',
        readyState: 'READY',
        currentState: 'FAILED',
        finalState: 'FAILED',
    });
}
