"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSimulationExecutionWarning = createSimulationExecutionWarning;
function createSimulationExecutionWarning(type, severity, message) {
    return Object.freeze({ type, severity, message });
}
