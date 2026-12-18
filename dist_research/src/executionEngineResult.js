"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_ENGINE_RESULT_VERSION = void 0;
exports.createExecutionEngineResult = createExecutionEngineResult;
exports.EXECUTION_ENGINE_RESULT_VERSION = 1;
function createExecutionEngineResult(input) {
    return Object.freeze({
        metadata: Object.freeze(input.metadata),
        engineReference: Object.freeze(input.engineReference),
        commands: Object.freeze([...input.commands]),
        warnings: Object.freeze([...input.warnings]),
        audit: Object.freeze(input.audit),
    });
}
