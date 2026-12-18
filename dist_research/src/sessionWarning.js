"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSessionWarning = createSessionWarning;
function createSessionWarning(type, severity, message) {
    return Object.freeze({ type, severity, message });
}
