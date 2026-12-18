"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runRuntimeExecutionPipeline = runRuntimeExecutionPipeline;
const executionPlanner_1 = require("../src/executionPlanner");
const executionPlanningPolicy_1 = require("../src/executionPlanningPolicy");
const executionRuntimePolicy_1 = require("../src/executionRuntimePolicy");
const executionRuntime_1 = require("../src/executionRuntime");
const executionSessionManager_1 = require("../src/executionSessionManager");
const executionSessionPolicy_1 = require("../src/executionSessionPolicy");
const executionEngineManager_1 = require("../src/executionEngineManager");
const executionEnginePolicy_1 = require("../src/executionEnginePolicy");
const paperExecutionPolicy_1 = require("../src/paperExecutionPolicy");
const paperExecutionManager_1 = require("../src/paperExecutionManager");
const simulationExecutionPolicy_1 = require("../src/simulationExecutionPolicy");
const simulationExecutionManager_1 = require("../src/simulationExecutionManager");
const riskPolicy_1 = require("../src/riskPolicy");
const riskEngineManager_1 = require("../src/riskEngineManager");
const decisionCalibration_1 = require("../src/decisionCalibration");
const runtimeDecisionEvaluator_1 = require("../src/runtimeDecisionEvaluator");
const signalContext_1 = require("../src/signalContext");
const signalOutcome_1 = require("../src/signalOutcome");
const signalBenchmark_1 = require("../src/signalBenchmark");
const signalRepository_1 = require("../src/signalRepository");
const signalOutcomeTracker_1 = require("../src/signalOutcomeTracker");
const megalordEntryBridge_1 = require("./megalordEntryBridge");
function runRuntimeExecutionPipeline(candidate, repository = new signalRepository_1.NoopSignalRepository()) {
    const candidateId = sanitizeId(candidate.signalId ?? candidate.uniqueKey);
    const decisionCalibration = (0, decisionCalibration_1.calibrateDecision)({
        tradeDirection: candidate.tradeDirection,
        bias4H: candidate.bias4H,
        bias1H: candidate.bias1H,
        pd4H: candidate.pd4H,
        pd1H: candidate.pd1H,
        pd15M: candidate.pd15M,
        poiTestCount: candidate.poiTestCount,
        grade: candidate.gradeResult.grade,
        score: candidate.gradeResult.totalScore,
        admissionProfile: candidate.admissionProfile,
        blockReasons: candidate.gradeResult.blockReasons,
        breakdown: candidate.gradeResult.breakdown,
        allowTrendContinuationPD: candidate.allowTrendContinuationPD,
    });
    const decisionReport = (0, runtimeDecisionEvaluator_1.generateRuntimeDecisionReport)({
        candidateId,
        gradeResult: candidate.gradeResult,
        calibration: decisionCalibration,
        policyId: `runtime-admission-policy:${candidateId}`,
        policyName: 'Runtime Candidate Admission',
        policyVersion: 1,
    });
    const executionPlan = (0, executionPlanner_1.generateExecutionPlan)(decisionReport, (0, executionPlanningPolicy_1.createExecutionPlanningPolicy)({
        planningId: `runtime-planning:${candidateId}`,
        name: 'Runtime Execution Planning',
        mode: 'SIMULATION',
        requireEligibleDecision: true,
        requiredExecutionEligibility: false,
        maximumPlannedActions: 1,
        allowedExecutionModes: ['PAPER', 'SIMULATION'],
        defaultExecutionIntent: 'PLAN_ONLY',
    }));
    const runtimeResult = (0, executionRuntime_1.executePlan)(executionPlan, (0, executionRuntimePolicy_1.createExecutionRuntimePolicy)({
        runtimeId: `runtime:${candidateId}`,
        runtimeMode: 'SIMULATION',
        supportedAdapters: ['SIMULATION'],
        maximumRuntimeItems: 1,
    }));
    const sessionResult = (0, executionSessionManager_1.createExecutionSession)(runtimeResult, (0, executionSessionPolicy_1.createExecutionSessionPolicy)({
        sessionId: `session:${candidateId}`,
        sessionMode: 'SIMULATION',
        maximumSessionItems: 1,
    }));
    const engineResult = (0, executionEngineManager_1.executeSession)(sessionResult, (0, executionEnginePolicy_1.createExecutionEnginePolicy)({
        engineId: `engine:${candidateId}`,
        engineMode: 'SIMULATION',
        maximumCommands: 1,
    }));
    const paperResult = (0, paperExecutionManager_1.paperExecute)(engineResult, (0, paperExecutionPolicy_1.createPaperExecutionPolicy)({
        paperExecutionId: `paper:${candidateId}`,
        maximumPaperItems: 1,
    }));
    const simulationResult = (0, simulationExecutionManager_1.simulateExecution)(engineResult, (0, simulationExecutionPolicy_1.createSimulationExecutionPolicy)({
        simulationExecutionId: `simulation:${candidateId}`,
        maximumSimulationItems: 1,
    }));
    const riskResult = (0, riskEngineManager_1.evaluateRisk)(simulationResult, (0, riskPolicy_1.createRiskPolicy)({
        riskPolicyId: `risk:${candidateId}`,
        maximumRiskItems: 1,
    }));
    const firstRisk = riskResult.items[0];
    const hasPlannedAction = executionPlan.audit.plannedActions > 0;
    const hasReadyCommand = engineResult.audit.readyCommands > 0;
    const hasSimulatedItem = simulationResult.audit.simulatedItems > 0;
    const lifecycleStates = ['DETECTED', 'GRADED'];
    if (hasPlannedAction)
        lifecycleStates.push('PLANNED');
    if (hasReadyCommand)
        lifecycleStates.push('EXECUTION_READY');
    if (hasSimulatedItem)
        lifecycleStates.push('SIMULATED');
    if (firstRisk?.evaluation.executionAllowed)
        lifecycleStates.push('RISK_ACCEPTED');
    const signalContext = (0, signalContext_1.createSignalContext)({
        signalId: candidate.signalId ?? candidate.uniqueKey,
        pair: candidate.symbol,
        direction: candidate.tradeDirection,
        timeframe: '15m',
        grade: candidate.gradeResult.grade,
        score: candidate.gradeResult.totalScore,
        executionStatus: engineResult.audit.readyCommands > 0 ? 'EXECUTION_READY' : 'EXECUTION_BLOCKED',
        riskStatus: firstRisk?.riskStatus ?? 'NO_RISK',
        timestamp: candidate.poi.relatedEvent.breakTimestamp,
        lifecycleStates,
    });
    const signalOutcome = (0, signalOutcome_1.createWaitingEntryOutcome)(signalContext);
    const signalBenchmark = (0, signalBenchmark_1.createPendingSignalBenchmark)({ signalContext, signalOutcome });
    repository.createSignalRecord(signalContext);
    repository.saveOutcome(signalOutcome);
    repository.saveBenchmark(signalBenchmark);
    // Register only after the signal context has been created. The tracker evaluates
    // subsequent 15M market data; it does not treat the current signal candle as future data.
    if (firstRisk?.evaluation.executionAllowed) {
        (0, megalordEntryBridge_1.publishMegalordEntryIntent)(candidate);
        signalOutcomeTracker_1.defaultMarketDataOutcomeTracker.register({
            ...candidate,
            signalContext,
            signalId: candidate.signalId ?? candidate.uniqueKey,
        });
    }
    return Object.freeze({
        decisionReport,
        executionPlan,
        runtimeResult,
        sessionResult,
        engineResult,
        paperResult,
        simulationResult,
        riskResult,
        signalContext,
        signalOutcome,
        signalBenchmark,
        decisionCalibration,
    });
}
function sanitizeId(value) {
    return value.replace(/[^a-zA-Z0-9._:-]/g, '_');
}
