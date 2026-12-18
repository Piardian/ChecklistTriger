"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_SESSION_RESULT_VERSION = void 0;
exports.createExecutionSessionResult = createExecutionSessionResult;
exports.EXECUTION_SESSION_RESULT_VERSION = 1;
function createExecutionSessionResult(input) {
    return Object.freeze({
        metadata: Object.freeze(input.metadata),
        sessionReference: Object.freeze(input.sessionReference),
        lifecycle: input.lifecycle,
        sessionItems: Object.freeze([...input.sessionItems]),
        warnings: Object.freeze([...input.warnings]),
        audit: Object.freeze(input.audit),
    });
}
