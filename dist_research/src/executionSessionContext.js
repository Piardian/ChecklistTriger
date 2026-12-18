"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_SESSION_CONTEXT_VERSION = void 0;
exports.createExecutionSessionContext = createExecutionSessionContext;
exports.EXECUTION_SESSION_CONTEXT_VERSION = 1;
function createExecutionSessionContext(runtimeResult, sessionPolicy) {
    return Object.freeze({
        sessionId: sessionPolicy.sessionId,
        sessionContextVersion: exports.EXECUTION_SESSION_CONTEXT_VERSION,
        sessionMode: sessionPolicy.sessionMode,
        runtimeReference: Object.freeze({
            runtimeId: runtimeResult.runtimeReference.runtimeId,
            runtimeMode: runtimeResult.runtimeReference.runtimeMode,
        }),
        runtimeResultReference: Object.freeze({
            runtimeResultVersion: runtimeResult.metadata.runtimeResultVersion,
            runtimePolicyVersion: runtimeResult.metadata.runtimePolicyVersion,
            executionPlanVersion: runtimeResult.metadata.executionPlanVersion,
            datasetFingerprint: runtimeResult.metadata.datasetFingerprint,
        }),
        sessionPolicyReference: Object.freeze({
            sessionId: sessionPolicy.sessionId,
            version: sessionPolicy.version,
            sessionMode: sessionPolicy.sessionMode,
        }),
        audit: Object.freeze({
            createdFromProcessedItems: runtimeResult.processedItems.length,
            createdFromSkippedItems: runtimeResult.skippedItems.length,
            createdFromRuntimeWarnings: runtimeResult.warnings.length,
        }),
    });
}
