"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.GOVERNANCE_FRAMEWORK_VERSION = void 0;
exports.buildGovernanceFramework = buildGovernanceFramework;
exports.buildGovernanceTelemetryRecord = buildGovernanceTelemetryRecord;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
exports.GOVERNANCE_FRAMEWORK_VERSION = 1;
function buildGovernanceFramework(input) {
    const generatedAt = input.generatedAt ?? new Date().toISOString();
    const records = input.repository.listSignals();
    const evidenceBySignalId = indexBySignalId(input.signalEvidence ?? []);
    const operationalBySignalId = indexOperationalBySignalId(input.operationalTelemetry ?? []);
    const policySummary = buildPolicySummary();
    const configurationSummary = buildConfigurationSummary(generatedAt);
    const versionSummary = buildVersionSummary(input.validationReport?.validationVersion ?? 1);
    const auditEntries = buildAuditEntries(records, evidenceBySignalId, operationalBySignalId, generatedAt);
    const reliabilityMetrics = buildReliabilityMetrics(records, input.operationalTelemetry ?? []);
    const systemSnapshot = buildSystemSnapshot(configurationSummary, versionSummary, input.validationReport);
    const evidenceSummary = Object.freeze({
        policySummary,
        versionSummary,
        configurationSummary,
        auditSummary: Object.freeze({
            auditCount: auditEntries.length,
            policyAppliedCount: auditEntries.filter(entry => entry.type === 'POLICY_APPLIED').length,
            validationCompletedCount: auditEntries.filter(entry => entry.type === 'VALIDATION_COMPLETED').length,
            communicationSentCount: auditEntries.filter(entry => entry.type === 'COMMUNICATION_SENT').length,
        }),
    });
    const telemetry = Object.freeze(buildGovernanceTelemetryRecord(records, reliabilityMetrics, auditEntries));
    return Object.freeze({
        governanceVersion: exports.GOVERNANCE_FRAMEWORK_VERSION,
        generatedAt,
        policySummary,
        configurationSummary,
        versionSummary,
        auditEntries: Object.freeze(auditEntries),
        reliabilityMetrics,
        systemSnapshot,
        evidenceSummary,
        telemetry,
    });
}
function buildGovernanceTelemetryRecord(records, reliabilityMetrics, auditEntries) {
    return {
        type: 'governance',
        signalId: records[0]?.signalId ?? 'SYSTEM',
        policyEvaluationTimeMs: 0,
        configurationLoadTimeMs: 0,
        auditWriteTimeMs: 0,
        snapshotGenerationTimeMs: 0,
        reliabilityMetrics,
        auditEntries,
    };
}
function buildPolicySummary() {
    const featureFlags = Object.freeze({
        ENABLE_TELEMETRY: process.env.ENABLE_TELEMETRY === 'true',
        ENABLE_VALIDATION_FRAMEWORK: process.env.ENABLE_VALIDATION_FRAMEWORK !== 'false',
        ENABLE_PRESENTATION_V2: process.env.ENABLE_PRESENTATION_V2 === 'true',
        ENABLE_COMMUNICATION_V2: process.env.ENABLE_COMMUNICATION_V2 === 'true',
        ENABLE_RUNTIME_MONITOR: process.env.ENABLE_RUNTIME_MONITOR === 'true',
    });
    return Object.freeze({
        featureFlags,
        runtimePolicies: Object.freeze(['Production immutability', 'Shadow-first validation', 'No trade logic mutation']),
        validationPolicies: Object.freeze(['Lifecycle tracking required', 'Benchmark visibility required', 'Trend reporting enabled']),
        communicationPolicies: Object.freeze(['Channel abstraction', 'Narrative preserved', 'Evidence-backed messaging']),
        operationalPolicies: Object.freeze(['Telemetry enabled', 'Retry visibility', 'Health snapshots']),
    });
}
function buildConfigurationSummary(generatedAt) {
    const configVersion = process.env.CONFIG_VERSION ?? '1.0';
    const changedFields = parseList(process.env.CONFIG_CHANGED_FIELDS ?? '');
    const appliedAt = process.env.CONFIG_APPLIED_AT ?? generatedAt;
    const configurationHash = hashString(JSON.stringify({
        configVersion,
        changedFields,
        appliedAt,
        flags: buildPolicySummary().featureFlags,
    }));
    return Object.freeze({
        configVersion,
        changedFields: Object.freeze(changedFields),
        appliedAt,
        configurationHash,
    });
}
function buildVersionSummary(validationVersion) {
    const packageJsonPath = path.join(process.cwd(), 'package.json');
    const applicationVersion = fs.existsSync(packageJsonPath)
        ? JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')).version ?? '0.0.0'
        : '0.0.0';
    return Object.freeze({
        applicationVersion,
        pipelineVersion: '1',
        rulebookVersion: process.env.RULEBOOK_VERSION ?? '1',
        presentationVersion: process.env.PRESENTATION_VERSION ?? '1',
        communicationVersion: process.env.COMMUNICATION_VERSION ?? '1',
        validationVersion: String(validationVersion),
        governanceVersion: exports.GOVERNANCE_FRAMEWORK_VERSION,
    });
}
function buildAuditEntries(records, evidenceBySignalId, operationalBySignalId, generatedAt) {
    return records.flatMap(record => {
        const entries = [
            {
                type: 'POLICY_APPLIED',
                signalId: record.signalId,
                timestamp: generatedAt,
                details: `Policy summary applied for ${record.context.pair} ${record.context.timeframe}`,
            },
        ];
        if (evidenceBySignalId.has(record.signalId)) {
            entries.push({
                type: 'VALIDATION_COMPLETED',
                signalId: record.signalId,
                timestamp: evidenceBySignalId.get(record.signalId).metadata.recordedAt,
                details: `Validation evidence recorded for ${record.signalId}`,
            });
        }
        if (operationalBySignalId.has(record.signalId)) {
            entries.push({
                type: 'COMMUNICATION_SENT',
                signalId: record.signalId,
                timestamp: operationalBySignalId.get(record.signalId).executionTimeline.at(-1)?.endedAt ?? generatedAt,
                details: `Operational telemetry recorded for ${record.signalId}`,
            });
        }
        entries.push({
            type: 'CONFIGURATION_LOADED',
            signalId: record.signalId,
            timestamp: generatedAt,
            details: `Configuration loaded for ${record.signalId}`,
        });
        return entries;
    });
}
function buildReliabilityMetrics(records, operationalTelemetry) {
    const total = records.length;
    const successCount = records.filter(record => Boolean(record.outcome && record.outcome.outcomeType !== 'CANCELLED' && record.outcome.outcomeType !== 'MANUAL_CANCELLED')).length;
    const retryCount = operationalTelemetry.reduce((sum, item) => sum + item.retrySummary.retryCount, 0);
    const failureCount = records.filter(record => record.outcome?.outcomeType === 'STOP_LOSS' || record.outcome?.outcomeType === 'CANCELLED' || record.outcome?.outcomeType === 'MANUAL_CANCELLED').length;
    const recoveryCount = operationalTelemetry.filter(item => item.retrySummary.recoverySuccess).length;
    const availability = operationalTelemetry.length > 0 ? operationalTelemetry.filter(item => item.healthStatus.telegram === 'OK' && item.healthStatus.evidence === 'OK').length / operationalTelemetry.length : 0;
    return Object.freeze({
        successRate: ratio(successCount, total),
        retryRate: ratio(retryCount, total),
        failureRate: ratio(failureCount, total),
        recoveryRate: ratio(recoveryCount, operationalTelemetry.length),
        pipelineAvailability: Math.round(availability * 10000) / 10000,
    });
}
function buildSystemSnapshot(configurationSummary, versionSummary, validationReport) {
    return Object.freeze({
        activeConfiguration: configurationSummary,
        runtimeHealth: {
            provider: 'OK',
            telegram: 'OK',
            screenshot: 'OK',
            overlay: 'OK',
            evidence: 'OK',
        },
        validationStatus: {
            validationCoverage: validationReport?.qualityMetrics.validationCoverage ?? 0,
            evidenceCoverage: validationReport?.qualityMetrics.evidenceCoverage ?? 0,
            communicationCoverage: validationReport?.qualityMetrics.communicationCoverage ?? 0,
            presentationCoverage: validationReport?.qualityMetrics.presentationCoverage ?? 0,
            benchmarkCoverage: validationReport?.benchmarkFramework.benchmarkCoverage ?? 0,
        },
        featureFlags: buildPolicySummary().featureFlags,
        versionSummary,
    });
}
function indexBySignalId(records) {
    const map = new Map();
    for (const record of records) {
        map.set(record.metadata.signalId, record);
    }
    return map;
}
function indexOperationalBySignalId(records) {
    const map = new Map();
    for (const record of records) {
        map.set(record.signalId, record);
    }
    return map;
}
function parseList(value) {
    return value.split(',').map(item => item.trim()).filter(Boolean);
}
function hashString(value) {
    let hash = 0;
    for (let index = 0; index < value.length; index += 1) {
        hash = (hash << 5) - hash + value.charCodeAt(index);
        hash |= 0;
    }
    return Math.abs(hash).toString(16);
}
function ratio(numerator, denominator) {
    if (denominator <= 0)
        return 0;
    return Math.round((numerator / denominator) * 10000) / 10000;
}
