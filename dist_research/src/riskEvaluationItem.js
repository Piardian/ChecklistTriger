"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RISK_EVALUATION_ITEM_VERSION = void 0;
exports.createRiskEvaluationItem = createRiskEvaluationItem;
const riskLifecycle_1 = require("./riskLifecycle");
exports.RISK_EVALUATION_ITEM_VERSION = 1;
function createRiskEvaluationItem(input) {
    const { simulationItem, evaluation, context } = input;
    return Object.freeze({
        id: `risk-evaluation-item:${context.riskPolicyId}:${simulationItem.id}`,
        version: exports.RISK_EVALUATION_ITEM_VERSION,
        simulationItemReference: Object.freeze({
            simulationItemId: simulationItem.id,
            simulationStatus: simulationItem.simulationStatus,
            scenarioId: simulationItem.scenario.id,
            commandId: simulationItem.commandReference.commandId,
            executionPlanItemId: simulationItem.commandReference.executionPlanItemId,
            planningEvaluationId: simulationItem.commandReference.planningEvaluationId,
            decisionId: simulationItem.commandReference.decisionId,
        }),
        lifecycle: lifecycleForStatus(evaluation.evaluationStatus),
        evaluation,
        riskStatus: evaluation.evaluationStatus,
        explanation: Object.freeze({
            simulationExecutionItem: simulationItem,
            riskReference: Object.freeze({
                riskPolicyId: context.riskPolicyId,
                mode: context.riskPolicyReference.mode,
                riskType: context.riskPolicyReference.riskType,
            }),
        }),
    });
}
function lifecycleForStatus(status) {
    if (status === 'ACCEPTED')
        return (0, riskLifecycle_1.createAcceptedRiskLifecycle)();
    if (status === 'SKIPPED')
        return (0, riskLifecycle_1.createSkippedRiskLifecycle)();
    return (0, riskLifecycle_1.createRejectedRiskLifecycle)();
}
