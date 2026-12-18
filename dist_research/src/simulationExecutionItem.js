"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIMULATION_EXECUTION_ITEM_VERSION = void 0;
exports.createSimulationExecutionItem = createSimulationExecutionItem;
const simulationExecutionLifecycle_1 = require("./simulationExecutionLifecycle");
exports.SIMULATION_EXECUTION_ITEM_VERSION = 1;
function createSimulationExecutionItem(input) {
    const { command, scenario, context } = input;
    return Object.freeze({
        id: `simulation-execution-item:${context.simulationExecutionId}:${command.id}`,
        version: exports.SIMULATION_EXECUTION_ITEM_VERSION,
        commandReference: Object.freeze({
            commandId: command.id,
            commandType: command.commandType,
            commandStatus: command.commandStatus,
            sessionItemId: command.sessionItemReference.sessionItemId,
            runtimeItemId: command.sessionItemReference.runtimeItemId,
            executionPlanItemId: command.sessionItemReference.executionPlanItemId,
            planningEvaluationId: command.sessionItemReference.planningEvaluationId,
            decisionId: command.sessionItemReference.decisionId,
        }),
        scenario,
        lifecycle: lifecycleForScenario(scenario.scenarioResult.status),
        simulationStatus: scenario.scenarioResult.status,
        simulationReason: Object.freeze({
            code: scenario.scenarioResult.reasonCode,
            message: scenario.scenarioResult.reasonMessage,
        }),
        audit: Object.freeze({
            scenarioAttached: true,
            marketDataUsed: false,
            realExecution: false,
            orderCreated: false,
            tradeCreated: false,
            positionCreated: false,
            pnlCalculated: false,
            riskCalculated: false,
        }),
        summary: `${command.id} resolved as ${scenario.scenarioResult.status} by command-only simulation ${context.simulationExecutionId}.`,
        explanation: Object.freeze({
            executionCommand: command,
            simulationExecutionReference: Object.freeze({
                simulationExecutionId: context.simulationExecutionId,
                mode: 'SIMULATION',
            }),
        }),
    });
}
function lifecycleForScenario(status) {
    if (status === 'SIMULATED')
        return (0, simulationExecutionLifecycle_1.createSimulatedLifecycle)();
    if (status === 'SKIPPED')
        return (0, simulationExecutionLifecycle_1.createSkippedSimulationLifecycle)();
    return (0, simulationExecutionLifecycle_1.createRejectedSimulationLifecycle)();
}
