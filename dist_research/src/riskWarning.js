"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRiskWarning = createRiskWarning;
function createRiskWarning(type, severity, message) {
    return Object.freeze({ type, severity, message });
}
