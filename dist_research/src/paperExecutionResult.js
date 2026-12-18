"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAPER_EXECUTION_RESULT_VERSION = void 0;
exports.createPaperExecutionResult = createPaperExecutionResult;
exports.PAPER_EXECUTION_RESULT_VERSION = 1;
function createPaperExecutionResult(input) {
    return Object.freeze({
        metadata: Object.freeze(input.metadata),
        paperExecutionReference: Object.freeze(input.paperExecutionReference),
        items: Object.freeze([...input.items]),
        warnings: Object.freeze([...input.warnings]),
        audit: Object.freeze(input.audit),
    });
}
