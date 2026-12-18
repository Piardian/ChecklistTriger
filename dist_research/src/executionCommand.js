"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_COMMAND_VERSION = void 0;
exports.createExecutionCommand = createExecutionCommand;
exports.EXECUTION_COMMAND_VERSION = 1;
function createExecutionCommand(input) {
    const { sessionItem, context } = input;
    return Object.freeze({
        id: `execution-command:${context.engineId}:${sessionItem.id}`,
        version: exports.EXECUTION_COMMAND_VERSION,
        commandType: input.commandType,
        commandStatus: input.commandStatus,
        sessionItemReference: Object.freeze({
            sessionItemId: sessionItem.id,
            runtimeItemId: sessionItem.runtimeItemReference.runtimeItemId,
            executionPlanItemId: sessionItem.runtimeItemReference.executionPlanItemId,
            planningEvaluationId: sessionItem.runtimeItemReference.planningEvaluationId,
            decisionId: sessionItem.runtimeItemReference.decisionId,
        }),
        commandReason: Object.freeze({
            code: input.reasonCode,
            message: input.reasonMessage,
        }),
        audit: Object.freeze({
            validatedSessionItem: true,
            executionReady: input.commandStatus === 'READY',
            executed: false,
        }),
        summary: `${sessionItem.id} mapped to ${input.commandType} with ${input.commandStatus} status by execution engine ${context.engineId}.`,
        explanation: Object.freeze({
            executionSessionItem: sessionItem,
            engineReference: Object.freeze({
                engineId: context.engineId,
                engineMode: context.engineMode,
            }),
        }),
    });
}
