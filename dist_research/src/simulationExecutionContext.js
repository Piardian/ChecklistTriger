"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIMULATION_EXECUTION_CONTEXT_VERSION = void 0;
exports.createSimulationExecutionContext = createSimulationExecutionContext;
exports.SIMULATION_EXECUTION_CONTEXT_VERSION = 1;
function createSimulationExecutionContext(engineResult, policy) {
    return Object.freeze({
        simulationExecutionId: policy.simulationExecutionId,
        simulationExecutionContextVersion: exports.SIMULATION_EXECUTION_CONTEXT_VERSION,
        engineReference: engineResult.engineReference,
        engineResultReference: Object.freeze({
            executionEngineResultVersion: engineResult.metadata.executionEngineResultVersion,
            sessionResultVersion: engineResult.metadata.sessionResultVersion,
            runtimeResultVersion: engineResult.metadata.runtimeResultVersion,
            sessionPolicyVersion: engineResult.metadata.sessionPolicyVersion,
            enginePolicyVersion: engineResult.metadata.enginePolicyVersion,
            datasetFingerprint: engineResult.metadata.datasetFingerprint,
        }),
        simulationPolicyReference: Object.freeze({
            simulationExecutionId: policy.simulationExecutionId,
            version: policy.version,
            mode: policy.mode,
            scenarioPolicyVersion: policy.scenarioPolicy.version,
            scenarioType: policy.scenarioPolicy.scenarioType,
        }),
        audit: Object.freeze({
            createdFromCommands: engineResult.commands.length,
            createdFromEngineWarnings: engineResult.warnings.length,
        }),
    });
}
