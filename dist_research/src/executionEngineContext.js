"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_ENGINE_CONTEXT_VERSION = void 0;
exports.createExecutionEngineContext = createExecutionEngineContext;
exports.EXECUTION_ENGINE_CONTEXT_VERSION = 1;
function createExecutionEngineContext(sessionResult, enginePolicy) {
    return Object.freeze({
        engineId: enginePolicy.engineId,
        engineContextVersion: exports.EXECUTION_ENGINE_CONTEXT_VERSION,
        engineMode: enginePolicy.engineMode,
        sessionReference: Object.freeze({
            sessionId: sessionResult.sessionReference.sessionId,
            runtimeId: sessionResult.sessionReference.runtimeId,
            sessionMode: sessionResult.sessionReference.sessionMode,
            runtimeMode: sessionResult.sessionReference.runtimeMode,
        }),
        sessionResultReference: Object.freeze({
            sessionResultVersion: sessionResult.metadata.sessionResultVersion,
            runtimeResultVersion: sessionResult.metadata.runtimeResultVersion,
            runtimePolicyVersion: sessionResult.metadata.runtimePolicyVersion,
            sessionPolicyVersion: sessionResult.metadata.sessionPolicyVersion,
            datasetFingerprint: sessionResult.metadata.datasetFingerprint,
        }),
        enginePolicyReference: Object.freeze({
            engineId: enginePolicy.engineId,
            version: enginePolicy.version,
            engineMode: enginePolicy.engineMode,
        }),
        audit: Object.freeze({
            createdFromSessionItems: sessionResult.sessionItems.length,
            createdFromSessionWarnings: sessionResult.warnings.length,
        }),
    });
}
