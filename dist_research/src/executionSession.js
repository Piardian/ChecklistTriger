"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_SESSION_VERSION = void 0;
exports.createExecutionSession = createExecutionSession;
exports.EXECUTION_SESSION_VERSION = 1;
function createExecutionSession(input) {
    return Object.freeze({
        metadata: Object.freeze({
            executionSessionVersion: exports.EXECUTION_SESSION_VERSION,
            runtimeResultVersion: input.context.runtimeResultReference.runtimeResultVersion,
            sessionPolicyVersion: input.context.sessionPolicyReference.version,
            datasetFingerprint: input.context.runtimeResultReference.datasetFingerprint,
        }),
        context: input.context,
        lifecycle: input.lifecycle,
        items: Object.freeze([...input.items]),
        warnings: Object.freeze([...input.warnings]),
    });
}
