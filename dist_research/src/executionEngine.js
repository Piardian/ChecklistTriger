"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeSession = executeSession;
const executionCommand_1 = require("./executionCommand");
const executionEngineContext_1 = require("./executionEngineContext");
const executionEngineResult_1 = require("./executionEngineResult");
const executionWarning_1 = require("./executionWarning");
function executeSession(sessionResult, enginePolicy) {
    const context = (0, executionEngineContext_1.createExecutionEngineContext)(sessionResult, enginePolicy);
    const warnings = collectExecutionWarnings(sessionResult, enginePolicy);
    const commands = sessionResult.sessionItems
        .slice(0, enginePolicy.maximumCommands)
        .map(item => createCommandForSessionItem(item, enginePolicy, context));
    return (0, executionEngineResult_1.createExecutionEngineResult)({
        metadata: {
            executionEngineResultVersion: executionEngineResult_1.EXECUTION_ENGINE_RESULT_VERSION,
            sessionResultVersion: sessionResult.metadata.sessionResultVersion,
            runtimeResultVersion: sessionResult.metadata.runtimeResultVersion,
            sessionPolicyVersion: sessionResult.metadata.sessionPolicyVersion,
            enginePolicyVersion: enginePolicy.version,
            datasetFingerprint: sessionResult.metadata.datasetFingerprint,
        },
        engineReference: {
            engineId: enginePolicy.engineId,
            sessionId: sessionResult.sessionReference.sessionId,
            runtimeId: sessionResult.sessionReference.runtimeId,
            engineMode: enginePolicy.engineMode,
            sessionMode: sessionResult.sessionReference.sessionMode,
            runtimeMode: sessionResult.sessionReference.runtimeMode,
        },
        commands,
        warnings,
        audit: {
            inputSessionItems: sessionResult.sessionItems.length,
            inputSessionWarnings: sessionResult.warnings.length,
            generatedCommands: commands.length,
            readyCommands: commands.filter(item => item.commandStatus === 'READY').length,
            blockedCommands: commands.filter(item => item.commandStatus === 'BLOCKED').length,
            skippedCommands: commands.filter(item => item.commandStatus === 'SKIPPED').length,
        },
    });
}
function createCommandForSessionItem(sessionItem, enginePolicy, context) {
    if (!enginePolicy.allowEngine) {
        return (0, executionCommand_1.createExecutionCommand)({
            sessionItem,
            context,
            commandType: 'SKIP_EXECUTION',
            commandStatus: 'SKIPPED',
            reasonCode: 'ENGINE_DISABLED',
            reasonMessage: 'Execution engine is disabled by policy.',
        });
    }
    if (enginePolicy.engineMode === 'BROKER') {
        return (0, executionCommand_1.createExecutionCommand)({
            sessionItem,
            context,
            commandType: 'BLOCK_EXECUTION',
            commandStatus: 'BLOCKED',
            reasonCode: 'BROKER_ENGINE_RESERVED',
            reasonMessage: 'Broker execution engine is reserved and cannot execute in Sprint 11.',
        });
    }
    if (sessionItem.sessionState === 'FAILED' || sessionItem.sessionState === 'CANCELLED') {
        return (0, executionCommand_1.createExecutionCommand)({
            sessionItem,
            context,
            commandType: 'BLOCK_EXECUTION',
            commandStatus: 'BLOCKED',
            reasonCode: 'SESSION_ITEM_NOT_EXECUTABLE',
            reasonMessage: 'Session item is not executable because its lifecycle did not complete successfully.',
        });
    }
    return (0, executionCommand_1.createExecutionCommand)({
        sessionItem,
        context,
        commandType: 'PREPARE_EXECUTION',
        commandStatus: 'READY',
        reasonCode: 'EXECUTION_READY_FOR_FUTURE_LAYER',
        reasonMessage: 'Session item is ready for a future execution layer. No execution was attempted.',
    });
}
function collectExecutionWarnings(sessionResult, enginePolicy) {
    const warnings = [];
    if (sessionResult.sessionItems.length === 0) {
        warnings.push((0, executionWarning_1.createExecutionWarning)('NO_SESSION_ITEMS', 'WARNING', 'ExecutionSessionResult contains no session items to orchestrate.'));
    }
    if (!enginePolicy.allowEngine) {
        warnings.push((0, executionWarning_1.createExecutionWarning)('ENGINE_DISABLED', 'ERROR', 'Execution engine is disabled by policy.'));
    }
    if (!enginePolicy.allowExecution) {
        warnings.push((0, executionWarning_1.createExecutionWarning)('EXECUTION_DISABLED', 'INFO', 'Execution is disabled by policy. Sprint 11 orchestrates only.'));
    }
    if (enginePolicy.engineMode === 'BROKER') {
        warnings.push((0, executionWarning_1.createExecutionWarning)('BROKER_ENGINE_RESERVED', 'ERROR', 'Broker execution engine is reserved and cannot execute in Sprint 11.'));
    }
    if (sessionResult.warnings.length > 0) {
        warnings.push((0, executionWarning_1.createExecutionWarning)('SESSION_WARNINGS_PRESENT', 'WARNING', 'ExecutionSessionResult contains warnings carried into the execution engine.'));
    }
    if (sessionResult.lifecycle.finalState !== 'COMPLETED') {
        warnings.push((0, executionWarning_1.createExecutionWarning)('SESSION_NOT_COMPLETED', 'ERROR', 'ExecutionSessionResult lifecycle is not completed.'));
    }
    if (sessionResult.sessionReference.sessionMode !== enginePolicy.engineMode) {
        warnings.push((0, executionWarning_1.createExecutionWarning)('ENGINE_MODE_MISMATCH', 'WARNING', 'Execution engine mode differs from the session mode.'));
    }
    if (sessionResult.sessionItems.length > enginePolicy.maximumCommands) {
        warnings.push((0, executionWarning_1.createExecutionWarning)('MAXIMUM_COMMANDS_EXCEEDED', 'WARNING', 'Some session items were not converted to commands because maximumCommands was exceeded.'));
    }
    return warnings;
}
