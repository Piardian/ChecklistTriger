"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateRisk = evaluateRisk;
const riskContext_1 = require("./riskContext");
const riskEvaluation_1 = require("./riskEvaluation");
const riskEvaluationItem_1 = require("./riskEvaluationItem");
const riskEvaluationResult_1 = require("./riskEvaluationResult");
const riskWarning_1 = require("./riskWarning");
function evaluateRisk(simulationResult, riskPolicy) {
    const context = (0, riskContext_1.createRiskContext)(simulationResult, riskPolicy);
    const warnings = collectRiskWarnings(simulationResult, riskPolicy);
    const items = simulationResult.items
        .slice(0, riskPolicy.maximumRiskItems)
        .map(item => {
        const evaluation = (0, riskEvaluation_1.createRiskEvaluation)({
            item,
            policy: riskPolicy,
            riskPolicyId: riskPolicy.riskPolicyId,
        });
        return (0, riskEvaluationItem_1.createRiskEvaluationItem)({
            simulationItem: item,
            evaluation,
            context,
        });
    });
    return (0, riskEvaluationResult_1.createRiskEvaluationResult)({
        metadata: {
            riskEvaluationResultVersion: riskEvaluationResult_1.RISK_EVALUATION_RESULT_VERSION,
            simulationExecutionResultVersion: simulationResult.metadata.simulationExecutionResultVersion,
            simulationExecutionPolicyVersion: simulationResult.metadata.simulationExecutionPolicyVersion,
            scenarioPolicyVersion: simulationResult.metadata.scenarioPolicyVersion,
            riskPolicyVersion: riskPolicy.version,
            datasetFingerprint: simulationResult.metadata.datasetFingerprint,
        },
        riskReference: {
            riskPolicyId: riskPolicy.riskPolicyId,
            simulationExecutionId: simulationResult.simulationExecutionReference.simulationExecutionId,
            engineId: simulationResult.simulationExecutionReference.engineId,
            sessionId: simulationResult.simulationExecutionReference.sessionId,
            runtimeId: simulationResult.simulationExecutionReference.runtimeId,
            mode: riskPolicy.mode,
            riskType: riskPolicy.riskType,
        },
        items,
        warnings,
        audit: {
            inputSimulationItems: simulationResult.items.length,
            inputSimulationWarnings: simulationResult.warnings.length,
            generatedRiskItems: items.length,
            acceptedItems: items.filter(item => item.riskStatus === 'ACCEPTED').length,
            rejectedItems: items.filter(item => item.riskStatus === 'REJECTED').length,
            skippedItems: items.filter(item => item.riskStatus === 'SKIPPED').length,
            lotCalculations: 0,
            marginCalculations: 0,
            pnlCalculations: 0,
            ordersCreated: 0,
            positionsCreated: 0,
            realExecutions: 0,
        },
    });
}
function collectRiskWarnings(simulationResult, riskPolicy) {
    const warnings = [];
    if (simulationResult.items.length === 0) {
        warnings.push((0, riskWarning_1.createRiskWarning)('NO_SIMULATION_ITEMS', 'WARNING', 'SimulationExecutionResult contains no items to evaluate.'));
    }
    if (simulationResult.warnings.length > 0) {
        warnings.push((0, riskWarning_1.createRiskWarning)('SIMULATION_WARNINGS_PRESENT', 'WARNING', 'SimulationExecutionResult contains warnings carried into Risk Engine.'));
    }
    if (simulationResult.items.some(item => item.simulationStatus !== 'SIMULATED')) {
        warnings.push((0, riskWarning_1.createRiskWarning)('NON_SIMULATED_ITEM_REJECTED', 'WARNING', 'Non-SIMULATED items are rejected or skipped by policy-level risk evaluation.'));
    }
    if (simulationResult.items.length > riskPolicy.maximumRiskItems) {
        warnings.push((0, riskWarning_1.createRiskWarning)('MAXIMUM_RISK_ITEMS_EXCEEDED', 'WARNING', 'Some simulation items were not converted to risk items because maximumRiskItems was exceeded.'));
    }
    if (!riskPolicy.allowExecution) {
        warnings.push((0, riskWarning_1.createRiskWarning)('EXECUTION_DISABLED', 'INFO', 'Execution is disabled by policy. Risk Engine evaluates only.'));
    }
    warnings.push((0, riskWarning_1.createRiskWarning)('POLICY_LEVEL_RISK_ONLY', 'INFO', 'Sprint 14 evaluates policy-level risk only. No lot, margin, PnL, order, or position logic is executed.'));
    return warnings;
}
