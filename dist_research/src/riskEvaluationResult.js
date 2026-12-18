"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RISK_EVALUATION_RESULT_VERSION = void 0;
exports.createRiskEvaluationResult = createRiskEvaluationResult;
exports.RISK_EVALUATION_RESULT_VERSION = 1;
function createRiskEvaluationResult(input) {
    return Object.freeze({
        metadata: Object.freeze(input.metadata),
        riskReference: Object.freeze(input.riskReference),
        items: Object.freeze([...input.items]),
        warnings: Object.freeze([...input.warnings]),
        audit: Object.freeze(input.audit),
    });
}
