"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSignalId = createSignalId;
exports.createSignalContext = createSignalContext;
const signalLifecycle_1 = require("./signalLifecycle");
function createSignalId(input) {
    return `${input.pair}_${input.timeframe}_${input.poiType}_${input.formedTimestamp}_${input.eventTimestamp}`;
}
function createSignalContext(input) {
    return Object.freeze({
        signalId: input.signalId,
        pair: input.pair,
        direction: input.direction,
        timeframe: input.timeframe,
        grade: input.grade,
        score: input.score,
        executionStatus: input.executionStatus,
        riskStatus: input.riskStatus,
        timestamp: input.timestamp,
        lifecycle: (0, signalLifecycle_1.createSignalLifecycle)(input.lifecycleStates ?? ['DETECTED']),
    });
}
