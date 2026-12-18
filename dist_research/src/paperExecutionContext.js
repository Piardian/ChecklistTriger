"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAPER_EXECUTION_CONTEXT_VERSION = void 0;
exports.createPaperExecutionContext = createPaperExecutionContext;
exports.PAPER_EXECUTION_CONTEXT_VERSION = 1;
function createPaperExecutionContext(engineResult, policy) {
    return Object.freeze({
        paperExecutionId: policy.paperExecutionId,
        paperExecutionContextVersion: exports.PAPER_EXECUTION_CONTEXT_VERSION,
        engineReference: engineResult.engineReference,
        engineResultReference: Object.freeze({
            executionEngineResultVersion: engineResult.metadata.executionEngineResultVersion,
            sessionResultVersion: engineResult.metadata.sessionResultVersion,
            runtimeResultVersion: engineResult.metadata.runtimeResultVersion,
            sessionPolicyVersion: engineResult.metadata.sessionPolicyVersion,
            enginePolicyVersion: engineResult.metadata.enginePolicyVersion,
            datasetFingerprint: engineResult.metadata.datasetFingerprint,
        }),
        paperPolicyReference: Object.freeze({
            paperExecutionId: policy.paperExecutionId,
            version: policy.version,
            mode: policy.mode,
        }),
        audit: Object.freeze({
            createdFromCommands: engineResult.commands.length,
            createdFromEngineWarnings: engineResult.warnings.length,
        }),
    });
}
