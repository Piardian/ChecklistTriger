"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createExecutionWarning = createExecutionWarning;
function createExecutionWarning(type, severity, message) {
    return Object.freeze({ type, severity, message });
}
