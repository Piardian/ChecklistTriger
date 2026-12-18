"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSignalLifecycle = createSignalLifecycle;
function createSignalLifecycle(states) {
    if (states.length === 0) {
        throw new Error('Signal lifecycle must contain at least one state.');
    }
    return Object.freeze({
        states: Object.freeze([...states]),
        currentState: states[states.length - 1],
    });
}
