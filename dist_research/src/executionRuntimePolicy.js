"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXECUTION_RUNTIME_POLICY_VERSION = void 0;
exports.createExecutionRuntimePolicy = createExecutionRuntimePolicy;
exports.EXECUTION_RUNTIME_POLICY_VERSION = 1;
function createExecutionRuntimePolicy(input) {
    return Object.freeze({
        runtimeId: input.runtimeId,
        version: input.version ?? exports.EXECUTION_RUNTIME_POLICY_VERSION,
        runtimeMode: input.runtimeMode,
        allowRuntime: true,
        allowExecution: false,
        supportedAdapters: Object.freeze([...input.supportedAdapters]),
        maximumRuntimeItems: input.maximumRuntimeItems,
    });
}
