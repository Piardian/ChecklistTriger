"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RISK_POLICY_VERSION = void 0;
exports.createRiskPolicy = createRiskPolicy;
exports.RISK_POLICY_VERSION = 1;
function createRiskPolicy(input) {
    return Object.freeze({
        riskPolicyId: input.riskPolicyId,
        version: input.version ?? exports.RISK_POLICY_VERSION,
        mode: 'SIMULATION_RISK',
        riskType: 'POLICY_LEVEL_RISK',
        allowRiskEvaluation: true,
        allowExecution: false,
        maximumRiskItems: input.maximumRiskItems,
        rules: Object.freeze({
            requireSimulatedStatus: true,
            rejectSkipped: true,
            rejectRejected: true,
            requireScenarioAttached: true,
            requireNoMarketData: true,
            requireNoRealExecution: true,
            requireNoOrder: true,
            requireNoTrade: true,
            requireNoPosition: true,
            requireNoPnl: true,
            requireNoRiskCalculation: true,
            ...input.rules,
        }),
    });
}
