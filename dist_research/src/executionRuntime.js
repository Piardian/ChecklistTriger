"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.executePlan = executePlan;
const executionContext_1 = require("./executionContext");
const executionPlan_1 = require("./executionPlan");
const brokerRuntimeAdapter_1 = require("./brokerRuntimeAdapter");
const paperRuntimeAdapter_1 = require("./paperRuntimeAdapter");
const runtimeResult_1 = require("./runtimeResult");
const simulationRuntimeAdapter_1 = require("./simulationRuntimeAdapter");
const runtimeItemFactory_1 = require("./runtimeItemFactory");
function executePlan(executionPlan, runtimePolicy) {
    const context = (0, executionContext_1.createExecutionContext)(executionPlan, runtimePolicy);
    const warnings = [];
    const processedItems = [];
    const skippedItems = [];
    if (executionPlan.plannedActions.length === 0) {
        warnings.push(warning('NO_PLANNED_ACTIONS', 'WARNING', 'ExecutionPlan contains no planned actions to prepare.'));
    }
    if (!runtimePolicy.allowRuntime) {
        warnings.push(warning('RUNTIME_DISABLED', 'ERROR', 'Runtime is disabled by policy.'));
    }
    if (!runtimePolicy.allowExecution) {
        warnings.push(warning('EXECUTION_DISABLED', 'INFO', 'Execution is disabled by policy. Sprint 9 prepares only.'));
    }
    const adapter = resolveRuntimeAdapter(runtimePolicy.runtimeMode);
    if (!runtimePolicy.supportedAdapters.includes(runtimePolicy.runtimeMode)) {
        warnings.push(warning('UNSUPPORTED_ADAPTER', 'ERROR', 'Runtime mode is not listed in supportedAdapters.'));
    }
    if (runtimePolicy.runtimeMode === 'BROKER') {
        warnings.push(warning('BROKER_RUNTIME_RESERVED', 'ERROR', 'Broker runtime is reserved and cannot execute in Sprint 9.'));
    }
    for (const item of executionPlan.plannedActions) {
        if (processedItems.length >= runtimePolicy.maximumRuntimeItems) {
            skippedItems.push(createSkippedRuntimeItem(item, runtimePolicy));
            continue;
        }
        if (!runtimePolicy.allowRuntime || !runtimePolicy.supportedAdapters.includes(runtimePolicy.runtimeMode)) {
            skippedItems.push(createSkippedRuntimeItem(item, runtimePolicy));
            continue;
        }
        processedItems.push(adapter.prepare(item, context, runtimePolicy));
    }
    if (skippedItems.length > 0 && executionPlan.plannedActions.length > runtimePolicy.maximumRuntimeItems) {
        warnings.push(warning('MAXIMUM_RUNTIME_ITEMS_EXCEEDED', 'WARNING', 'Some planned actions were skipped by maximumRuntimeItems.'));
    }
    return Object.freeze({
        metadata: Object.freeze({
            runtimeResultVersion: runtimeResult_1.RUNTIME_RESULT_VERSION,
            executionPlanVersion: executionPlan_1.EXECUTION_PLAN_VERSION,
            runtimePolicyVersion: runtimePolicy.version,
            datasetFingerprint: executionPlan.metadata.datasetFingerprint,
        }),
        runtimeReference: Object.freeze({
            runtimeId: runtimePolicy.runtimeId,
            runtimeMode: runtimePolicy.runtimeMode,
        }),
        processedItems: Object.freeze(processedItems),
        skippedItems: Object.freeze(skippedItems),
        warnings: Object.freeze(warnings),
        audit: Object.freeze({
            inputPlannedActions: executionPlan.plannedActions.length,
            inputBlockedActions: executionPlan.blockedActions.length,
            processedItems: processedItems.length,
            skippedItems: skippedItems.length,
            blockedItems: processedItems.filter(item => item.runtimeStatus === 'BLOCKED').length,
        }),
    });
}
function resolveRuntimeAdapter(runtimeMode) {
    if (runtimeMode === 'PAPER')
        return new paperRuntimeAdapter_1.PaperRuntimeAdapter();
    if (runtimeMode === 'SIMULATION')
        return new simulationRuntimeAdapter_1.SimulationRuntimeAdapter();
    return new brokerRuntimeAdapter_1.BrokerRuntimeAdapter();
}
function createSkippedRuntimeItem(item, policy) {
    const context = (0, executionContext_1.createExecutionContext)({
        metadata: {
            executionPlanVersion: executionPlan_1.EXECUTION_PLAN_VERSION,
            decisionReportVersion: 1,
            datasetFingerprint: item.explanation.benchmarkReference?.datasetFingerprint ?? 'unknown',
            generatedFromPlanningId: item.explanation.planningPolicyReference.planningId,
            generatedFromPlanningPolicyVersion: item.explanation.planningPolicyReference.version,
        },
        planningPolicyReference: {
            planningId: item.explanation.planningPolicyReference.planningId,
            name: item.explanation.planningPolicyReference.planningId,
            version: item.explanation.planningPolicyReference.version,
            mode: item.explanation.planningPolicyReference.mode,
        },
        planningEvaluations: [],
        plannedActions: [item],
        blockedActions: [],
        warnings: [],
        audit: {
            evaluatedDecisions: 1,
            planningEvaluations: 1,
            plannedActions: 1,
            blockedActions: 0,
        },
    }, policy);
    return (0, runtimeItemFactory_1.createRuntimeItem)({
        item,
        context,
        policy,
        adapter: policy.runtimeMode,
        runtimeStatus: 'SKIPPED',
        reasonCode: 'RUNTIME_ITEM_SKIPPED',
        reasonMessage: 'Runtime item was skipped by runtime policy constraints.',
    });
}
function warning(type, severity, message) {
    return Object.freeze({ type, severity, message });
}
