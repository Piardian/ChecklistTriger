"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_CONTEXT_VERSION = void 0;
exports.createExecutionContext = createExecutionContext;
exports.EXECUTION_CONTEXT_VERSION = 1;
function createExecutionContext(executionPlan, runtimePolicy) {
    return Object.freeze({
        runtimeId: runtimePolicy.runtimeId,
        runtimeVersion: exports.EXECUTION_CONTEXT_VERSION,
        runtimeMode: runtimePolicy.runtimeMode,
        executionPlanReference: Object.freeze({
            executionPlanVersion: executionPlan.metadata.executionPlanVersion,
            datasetFingerprint: executionPlan.metadata.datasetFingerprint,
            generatedFromPlanningId: executionPlan.metadata.generatedFromPlanningId,
        }),
        planningPolicyReference: executionPlan.planningPolicyReference,
        runtimePolicyReference: Object.freeze({
            runtimeId: runtimePolicy.runtimeId,
            version: runtimePolicy.version,
            runtimeMode: runtimePolicy.runtimeMode,
        }),
        audit: Object.freeze({
            createdFromPlannedActions: executionPlan.plannedActions.length,
            createdFromBlockedActions: executionPlan.blockedActions.length,
        }),
    });
}
