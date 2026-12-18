"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_ENGINE_POLICY_VERSION = void 0;
exports.createExecutionEnginePolicy = createExecutionEnginePolicy;
exports.EXECUTION_ENGINE_POLICY_VERSION = 1;
function createExecutionEnginePolicy(input) {
    return Object.freeze({
        engineId: input.engineId,
        version: input.version ?? exports.EXECUTION_ENGINE_POLICY_VERSION,
        engineMode: input.engineMode,
        allowEngine: true,
        allowExecution: false,
        maximumCommands: input.maximumCommands,
    });
}
