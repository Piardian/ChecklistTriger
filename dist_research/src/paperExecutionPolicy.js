"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAPER_EXECUTION_POLICY_VERSION = void 0;
exports.createPaperExecutionPolicy = createPaperExecutionPolicy;
exports.PAPER_EXECUTION_POLICY_VERSION = 1;
function createPaperExecutionPolicy(input) {
    return Object.freeze({
        paperExecutionId: input.paperExecutionId,
        version: input.version ?? exports.PAPER_EXECUTION_POLICY_VERSION,
        mode: 'PAPER',
        allowPaperExecution: true,
        allowRealExecution: false,
        maximumPaperItems: input.maximumPaperItems,
    });
}
