"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.simulateExecution = simulateExecution;
const simulationExecutionContext_1 = require("./simulationExecutionContext");
const simulationExecutionItem_1 = require("./simulationExecutionItem");
const simulationExecutionResult_1 = require("./simulationExecutionResult");
const simulationExecutionWarning_1 = require("./simulationExecutionWarning");
const simulationScenario_1 = require("./simulationScenario");
function simulateExecution(engineResult, policy) {
    const context = (0, simulationExecutionContext_1.createSimulationExecutionContext)(engineResult, policy);
    const warnings = collectSimulationExecutionWarnings(engineResult, policy);
    const items = engineResult.commands
        .slice(0, policy.maximumSimulationItems)
        .map(command => (0, simulationExecutionItem_1.createSimulationExecutionItem)({
        command,
        scenario: (0, simulationScenario_1.createSimulationScenario)(command, context),
        context,
    }));
    return (0, simulationExecutionResult_1.createSimulationExecutionResult)({
        metadata: {
            simulationExecutionResultVersion: simulationExecutionResult_1.SIMULATION_EXECUTION_RESULT_VERSION,
            executionEngineResultVersion: engineResult.metadata.executionEngineResultVersion,
            enginePolicyVersion: engineResult.metadata.enginePolicyVersion,
            sessionResultVersion: engineResult.metadata.sessionResultVersion,
            simulationExecutionPolicyVersion: policy.version,
            scenarioPolicyVersion: policy.scenarioPolicy.version,
            datasetFingerprint: engineResult.metadata.datasetFingerprint,
        },
        simulationExecutionReference: {
            simulationExecutionId: policy.simulationExecutionId,
            engineId: engineResult.engineReference.engineId,
            sessionId: engineResult.engineReference.sessionId,
            runtimeId: engineResult.engineReference.runtimeId,
            mode: policy.mode,
            scenarioType: policy.scenarioPolicy.scenarioType,
        },
        items,
        warnings,
        audit: {
            inputCommands: engineResult.commands.length,
            inputEngineWarnings: engineResult.warnings.length,
            generatedSimulationItems: items.length,
            attachedScenarios: items.filter(item => item.audit.scenarioAttached).length,
            simulatedItems: items.filter(item => item.simulationStatus === 'SIMULATED').length,
            rejectedItems: items.filter(item => item.simulationStatus === 'REJECTED').length,
            skippedItems: items.filter(item => item.simulationStatus === 'SKIPPED').length,
            marketDataUsed: 0,
            realExecutions: 0,
            ordersCreated: 0,
            tradesCreated: 0,
            positionsCreated: 0,
            pnlCalculations: 0,
            riskCalculations: 0,
        },
    });
}
function collectSimulationExecutionWarnings(engineResult, policy) {
    const warnings = [];
    if (engineResult.commands.length === 0) {
        warnings.push((0, simulationExecutionWarning_1.createSimulationExecutionWarning)('NO_EXECUTION_COMMANDS', 'WARNING', 'ExecutionEngineResult contains no commands to simulate.'));
    }
    if (engineResult.warnings.length > 0) {
        warnings.push((0, simulationExecutionWarning_1.createSimulationExecutionWarning)('ENGINE_WARNINGS_PRESENT', 'WARNING', 'ExecutionEngineResult contains warnings carried into Simulation Execution.'));
    }
    if (engineResult.commands.some(command => command.commandStatus !== 'READY')) {
        warnings.push((0, simulationExecutionWarning_1.createSimulationExecutionWarning)('NON_READY_COMMAND_REJECTED', 'WARNING', 'Non-READY execution commands are rejected or skipped by Simulation Execution.'));
    }
    if (engineResult.commands.length > policy.maximumSimulationItems) {
        warnings.push((0, simulationExecutionWarning_1.createSimulationExecutionWarning)('MAXIMUM_SIMULATION_ITEMS_EXCEEDED', 'WARNING', 'Some execution commands were not converted to simulation items because maximumSimulationItems was exceeded.'));
    }
    if (!policy.allowRealExecution) {
        warnings.push((0, simulationExecutionWarning_1.createSimulationExecutionWarning)('REAL_EXECUTION_DISABLED', 'INFO', 'Real execution is disabled by policy. Sprint 13 is simulation-only.'));
    }
    if (engineResult.engineReference.engineMode !== 'SIMULATION') {
        warnings.push((0, simulationExecutionWarning_1.createSimulationExecutionWarning)('NON_SIMULATION_ENGINE_MODE', 'WARNING', 'ExecutionEngineResult was not produced in SIMULATION mode.'));
    }
    warnings.push((0, simulationExecutionWarning_1.createSimulationExecutionWarning)('MARKET_DATA_NOT_AVAILABLE_BY_DESIGN', 'INFO', 'Sprint 13 command-only simulation does not use market data by design.'));
    return warnings;
}
