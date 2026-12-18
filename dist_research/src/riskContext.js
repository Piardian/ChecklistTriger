"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RISK_CONTEXT_VERSION = void 0;
exports.createRiskContext = createRiskContext;
exports.RISK_CONTEXT_VERSION = 1;
function createRiskContext(simulationResult, riskPolicy) {
    return Object.freeze({
        riskPolicyId: riskPolicy.riskPolicyId,
        riskContextVersion: exports.RISK_CONTEXT_VERSION,
        simulationReference: simulationResult.simulationExecutionReference,
        simulationResultReference: Object.freeze({
            simulationExecutionResultVersion: simulationResult.metadata.simulationExecutionResultVersion,
            executionEngineResultVersion: simulationResult.metadata.executionEngineResultVersion,
            enginePolicyVersion: simulationResult.metadata.enginePolicyVersion,
            sessionResultVersion: simulationResult.metadata.sessionResultVersion,
            simulationExecutionPolicyVersion: simulationResult.metadata.simulationExecutionPolicyVersion,
            scenarioPolicyVersion: simulationResult.metadata.scenarioPolicyVersion,
            datasetFingerprint: simulationResult.metadata.datasetFingerprint,
        }),
        riskPolicyReference: Object.freeze({
            riskPolicyId: riskPolicy.riskPolicyId,
            version: riskPolicy.version,
            mode: riskPolicy.mode,
            riskType: riskPolicy.riskType,
        }),
        audit: Object.freeze({
            createdFromSimulationItems: simulationResult.items.length,
            createdFromSimulationWarnings: simulationResult.warnings.length,
        }),
    });
}
