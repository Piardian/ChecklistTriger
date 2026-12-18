"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_PLANNING_POLICY_VERSION = void 0;
exports.createExecutionPlanningPolicy = createExecutionPlanningPolicy;
exports.EXECUTION_PLANNING_POLICY_VERSION = 1;
function createExecutionPlanningPolicy(input) {
    return Object.freeze({
        version: input.version ?? exports.EXECUTION_PLANNING_POLICY_VERSION,
        planningId: input.planningId,
        name: input.name,
        mode: input.mode,
        allowExecution: false,
        requireEligibleDecision: input.requireEligibleDecision,
        requiredExecutionEligibility: input.requiredExecutionEligibility,
        maximumPlannedActions: input.maximumPlannedActions,
        allowedExecutionModes: Object.freeze([...input.allowedExecutionModes]),
        defaultExecutionIntent: input.defaultExecutionIntent,
    });
}
