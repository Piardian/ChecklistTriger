"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createExecutionSessionFromRuntimeResult = createExecutionSessionFromRuntimeResult;
const executionSessionContext_1 = require("./executionSessionContext");
const executionSessionLifecycle_1 = require("./executionSessionLifecycle");
const executionSession_1 = require("./executionSession");
const executionSessionItem_1 = require("./executionSessionItem");
const executionSessionResult_1 = require("./executionSessionResult");
const sessionWarning_1 = require("./sessionWarning");
function createExecutionSessionFromRuntimeResult(runtimeResult, sessionPolicy) {
    const context = (0, executionSessionContext_1.createExecutionSessionContext)(runtimeResult, sessionPolicy);
    const warnings = collectSessionWarnings(runtimeResult, sessionPolicy);
    const runtimeItems = [...runtimeResult.processedItems, ...runtimeResult.skippedItems]
        .slice(0, sessionPolicy.maximumSessionItems);
    const sessionItems = runtimeItems.map(item => (0, executionSessionItem_1.createExecutionSessionItem)(item, context));
    const hasErrors = warnings.some(item => item.severity === 'ERROR');
    const lifecycle = hasErrors ? (0, executionSessionLifecycle_1.createFailedSessionLifecycle)() : (0, executionSessionLifecycle_1.createCompletedSessionLifecycle)();
    const session = (0, executionSession_1.createExecutionSession)({
        context,
        lifecycle,
        items: sessionItems,
        warnings,
    });
    return (0, executionSessionResult_1.createExecutionSessionResult)({
        metadata: {
            sessionResultVersion: executionSessionResult_1.EXECUTION_SESSION_RESULT_VERSION,
            runtimeResultVersion: runtimeResult.metadata.runtimeResultVersion,
            runtimePolicyVersion: runtimeResult.metadata.runtimePolicyVersion,
            sessionPolicyVersion: sessionPolicy.version,
            datasetFingerprint: runtimeResult.metadata.datasetFingerprint,
        },
        sessionReference: {
            sessionId: sessionPolicy.sessionId,
            runtimeId: runtimeResult.runtimeReference.runtimeId,
            sessionMode: sessionPolicy.sessionMode,
            runtimeMode: runtimeResult.runtimeReference.runtimeMode,
        },
        lifecycle: session.lifecycle,
        sessionItems: session.items,
        warnings: session.warnings,
        audit: {
            inputRuntimeProcessedItems: runtimeResult.processedItems.length,
            inputRuntimeSkippedItems: runtimeResult.skippedItems.length,
            sessionItems: session.items.length,
            completedItems: session.items.filter(item => item.sessionState === 'COMPLETED').length,
            failedItems: session.items.filter(item => item.sessionState === 'FAILED').length,
            cancelledItems: session.items.filter(item => item.sessionState === 'CANCELLED').length,
        },
    });
}
function collectSessionWarnings(runtimeResult, sessionPolicy) {
    const warnings = [];
    const totalRuntimeItems = runtimeResult.processedItems.length + runtimeResult.skippedItems.length;
    if (totalRuntimeItems === 0) {
        warnings.push((0, sessionWarning_1.createSessionWarning)('NO_RUNTIME_ITEMS', 'WARNING', 'RuntimeResult contains no runtime items to place into a session.'));
    }
    if (!sessionPolicy.allowSession) {
        warnings.push((0, sessionWarning_1.createSessionWarning)('SESSION_DISABLED', 'ERROR', 'Execution session is disabled by policy.'));
    }
    if (!sessionPolicy.allowExecution) {
        warnings.push((0, sessionWarning_1.createSessionWarning)('EXECUTION_DISABLED', 'INFO', 'Execution is disabled by policy. Sprint 10 manages session lifecycle only.'));
    }
    if (sessionPolicy.sessionMode === 'BROKER') {
        warnings.push((0, sessionWarning_1.createSessionWarning)('BROKER_SESSION_RESERVED', 'ERROR', 'Broker session is reserved and cannot execute in Sprint 10.'));
    }
    if (runtimeResult.runtimeReference.runtimeMode !== sessionPolicy.sessionMode) {
        warnings.push((0, sessionWarning_1.createSessionWarning)('SESSION_MODE_MISMATCH', 'WARNING', 'Session mode differs from the RuntimeResult runtime mode.'));
    }
    if (runtimeResult.warnings.length > 0) {
        warnings.push((0, sessionWarning_1.createSessionWarning)('RUNTIME_WARNINGS_PRESENT', 'WARNING', 'RuntimeResult contains warnings carried into the session.'));
    }
    if (totalRuntimeItems > sessionPolicy.maximumSessionItems) {
        warnings.push((0, sessionWarning_1.createSessionWarning)('MAXIMUM_SESSION_ITEMS_EXCEEDED', 'WARNING', 'Some runtime items were not included because maximumSessionItems was exceeded.'));
    }
    return warnings;
}
