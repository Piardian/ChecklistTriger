"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAPER_EXECUTION_ITEM_VERSION = void 0;
exports.createPaperExecutionItem = createPaperExecutionItem;
const paperExecutionLifecycle_1 = require("./paperExecutionLifecycle");
exports.PAPER_EXECUTION_ITEM_VERSION = 1;
function createPaperExecutionItem(command, context) {
    if (command.commandStatus === 'SKIPPED') {
        return createItem({
            command,
            context,
            lifecycle: (0, paperExecutionLifecycle_1.createSkippedPaperLifecycle)(),
            paperStatus: 'SKIPPED',
            reasonCode: 'COMMAND_SKIPPED_BY_ENGINE',
            reasonMessage: 'Execution command was skipped by the execution engine; no paper lifecycle was processed.',
            accepted: false,
            processed: false,
            completed: false,
        });
    }
    if (command.commandStatus !== 'READY') {
        return createItem({
            command,
            context,
            lifecycle: (0, paperExecutionLifecycle_1.createRejectedPaperLifecycle)(),
            paperStatus: 'REJECTED',
            reasonCode: 'COMMAND_NOT_READY_FOR_PAPER_EXECUTION',
            reasonMessage: 'Execution command was not READY and was rejected by Paper Execution.',
            accepted: false,
            processed: false,
            completed: false,
        });
    }
    return createItem({
        command,
        context,
        lifecycle: (0, paperExecutionLifecycle_1.createCompletedPaperLifecycle)(),
        paperStatus: 'COMPLETED',
        reasonCode: 'PAPER_EXECUTION_LIFECYCLE_COMPLETED',
        reasonMessage: 'Execution command completed the paper-only lifecycle. No real execution was attempted.',
        accepted: true,
        processed: true,
        completed: true,
    });
}
function createItem(input) {
    const { command, context } = input;
    return Object.freeze({
        id: `paper-execution-item:${context.paperExecutionId}:${command.id}`,
        version: exports.PAPER_EXECUTION_ITEM_VERSION,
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
        lifecycle: input.lifecycle,
        paperStatus: input.paperStatus,
        paperReason: Object.freeze({
            code: input.reasonCode,
            message: input.reasonMessage,
        }),
        audit: Object.freeze({
            accepted: input.accepted,
            processed: input.processed,
            completed: input.completed,
            realExecution: false,
            orderCreated: false,
            positionCreated: false,
            pnlCalculated: false,
        }),
        summary: `${command.id} closed as ${input.paperStatus} by paper execution ${context.paperExecutionId}.`,
        explanation: Object.freeze({
            executionCommand: command,
            paperExecutionReference: Object.freeze({
                paperExecutionId: context.paperExecutionId,
                mode: 'PAPER',
            }),
        }),
    });
}
