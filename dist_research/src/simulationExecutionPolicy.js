"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIMULATION_SCENARIO_POLICY_VERSION = exports.SIMULATION_EXECUTION_POLICY_VERSION = void 0;
exports.createSimulationExecutionPolicy = createSimulationExecutionPolicy;
exports.SIMULATION_EXECUTION_POLICY_VERSION = 1;
exports.SIMULATION_SCENARIO_POLICY_VERSION = 1;
function createSimulationExecutionPolicy(input) {
    return Object.freeze({
        simulationExecutionId: input.simulationExecutionId,
        version: input.version ?? exports.SIMULATION_EXECUTION_POLICY_VERSION,
        mode: 'SIMULATION',
        allowSimulationExecution: true,
        allowRealExecution: false,
        maximumSimulationItems: input.maximumSimulationItems,
        scenarioPolicy: Object.freeze({
            version: input.scenarioPolicy?.version ?? exports.SIMULATION_SCENARIO_POLICY_VERSION,
            scenarioType: input.scenarioPolicy?.scenarioType ?? 'COMMAND_ONLY',
        }),
    });
}
