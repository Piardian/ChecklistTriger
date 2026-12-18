"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_SESSION_POLICY_VERSION = void 0;
exports.createExecutionSessionPolicy = createExecutionSessionPolicy;
exports.EXECUTION_SESSION_POLICY_VERSION = 1;
function createExecutionSessionPolicy(input) {
    return Object.freeze({
        sessionId: input.sessionId,
        version: input.version ?? exports.EXECUTION_SESSION_POLICY_VERSION,
        sessionMode: input.sessionMode,
        allowSession: true,
        allowExecution: false,
        closeImmediately: true,
        maximumSessionItems: input.maximumSessionItems,
    });
}
