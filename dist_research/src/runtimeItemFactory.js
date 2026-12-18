"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRuntimeItem = createRuntimeItem;
function createRuntimeItem(input) {
    const { item, context, policy } = input;
    return Object.freeze({
        id: `runtime-item:${policy.runtimeId}:${item.id}`,
        executionPlanReference: Object.freeze({
            executionPlanItemId: item.id,
            planningEvaluationId: item.planningEvaluationReference.planningEvaluationId,
            decisionId: item.decisionReference.decisionId,
        }),
        runtimeStatus: input.runtimeStatus,
        adapter: input.adapter,
        preparedAction: 'PLAN_ONLY',
        runtimeReason: Object.freeze({
            code: input.reasonCode,
            message: input.reasonMessage,
        }),
        summary: `${item.id} prepared as PLAN_ONLY by ${input.adapter} runtime adapter.`,
        explanation: Object.freeze({
            executionPlanItem: item,
            planningEvaluationReference: item.planningEvaluationReference,
            decisionReference: item.decisionReference,
            decisionPolicyReference: item.explanation.decisionPolicyReference,
            patternReference: item.explanation.patternReference,
            observationReference: item.explanation.observationReference,
            benchmarkReference: item.explanation.benchmarkReference,
            runtimePolicyReference: Object.freeze({
                runtimeId: context.runtimePolicyReference.runtimeId,
                version: context.runtimePolicyReference.version,
                runtimeMode: context.runtimePolicyReference.runtimeMode,
            }),
        }),
    });
}
