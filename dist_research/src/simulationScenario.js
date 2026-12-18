"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIMULATION_SCENARIO_VERSION = void 0;
exports.createSimulationScenario = createSimulationScenario;
exports.SIMULATION_SCENARIO_VERSION = 1;
function createSimulationScenario(command, context) {
    const status = resolveScenarioStatus(command);
    return Object.freeze({
        id: `simulation-scenario:${context.simulationExecutionId}:${command.id}`,
        version: exports.SIMULATION_SCENARIO_VERSION,
        scenarioType: context.simulationPolicyReference.scenarioType,
        scenarioVersion: context.simulationPolicyReference.scenarioPolicyVersion,
        scenarioCapabilities: Object.freeze(['COMMAND_ONLY', 'NO_MARKET_DATA', 'NO_PNL', 'NO_RISK']),
        commandReference: Object.freeze({
            commandId: command.id,
            commandType: command.commandType,
            commandStatus: command.commandStatus,
        }),
        expectedPath: Object.freeze({
            queued: status === 'SIMULATED',
            simulated: status === 'SIMULATED',
            rejected: status === 'REJECTED',
            skipped: status === 'SKIPPED',
        }),
        scenarioResult: Object.freeze({
            status,
            reasonCode: reasonCode(status),
            reasonMessage: reasonMessage(status),
        }),
        audit: Object.freeze({
            marketDataUsed: false,
            realExecution: false,
            orderCreated: false,
            tradeCreated: false,
            positionCreated: false,
            pnlCalculated: false,
            riskCalculated: false,
        }),
    });
}
function resolveScenarioStatus(command) {
    if (command.commandStatus === 'READY')
        return 'SIMULATED';
    if (command.commandStatus === 'SKIPPED')
        return 'SKIPPED';
    return 'REJECTED';
}
function reasonCode(status) {
    if (status === 'SIMULATED')
        return 'COMMAND_ONLY_SCENARIO_SIMULATED';
    if (status === 'SKIPPED')
        return 'COMMAND_ONLY_SCENARIO_SKIPPED';
    return 'COMMAND_ONLY_SCENARIO_REJECTED';
}
function reasonMessage(status) {
    if (status === 'SIMULATED')
        return 'Command-only scenario was deterministically simulated without market data.';
    if (status === 'SKIPPED')
        return 'Command-only scenario was skipped because the execution command was skipped.';
    return 'Command-only scenario was rejected because the execution command was not READY.';
}
