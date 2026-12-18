"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createValidationReport = createValidationReport;
function createValidationReport(issues, coverage) {
    const errorCount = issues.filter(issue => issue.severity === 'error').length;
    const warningCount = issues.filter(issue => issue.severity === 'warning').length;
    return {
        valid: errorCount === 0,
        issues: [...issues],
        summary: {
            errorCount,
            warningCount,
        },
        coverage,
    };
}
