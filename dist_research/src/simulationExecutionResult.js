"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIMULATION_EXECUTION_RESULT_VERSION = void 0;
exports.createSimulationExecutionResult = createSimulationExecutionResult;
exports.SIMULATION_EXECUTION_RESULT_VERSION = 1;
function createSimulationExecutionResult(input) {
    return Object.freeze({
        metadata: Object.freeze(input.metadata),
        simulationExecutionReference: Object.freeze(input.simulationExecutionReference),
        items: Object.freeze([...input.items]),
        warnings: Object.freeze([...input.warnings]),
        audit: Object.freeze(input.audit),
    });
}
