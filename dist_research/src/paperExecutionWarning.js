"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPaperExecutionWarning = createPaperExecutionWarning;
function createPaperExecutionWarning(type, severity, message) {
    return Object.freeze({ type, severity, message });
}
