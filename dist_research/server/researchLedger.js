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
exports.RESEARCH_LEDGER_SCHEMA_VERSION = void 0;
exports.appendResearchPoiEvaluation = appendResearchPoiEvaluation;
exports.researchPoiInputBase = researchPoiInputBase;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const smcAdmissionRulebook_1 = require("../src/smcAdmissionRulebook");
exports.RESEARCH_LEDGER_SCHEMA_VERSION = 2;
const seenKeys = new Set();
function appendResearchPoiEvaluation(input) {
    if (process.env.ENABLE_RESEARCH_LEDGER === 'false' || process.env.ENABLE_TELEMETRY === 'false' || process.env.IS_REPLAY === 'true') {
        return;
    }
    const recordId = [input.symbol, input.timeframe, input.poiType, input.poi.formedTimestamp, input.observedAt, input.stage, input.blockingRules.join('|')].join(':');
    if (seenKeys.has(recordId))
        return;
    seenKeys.add(recordId);
    const record = Object.freeze({
        schemaVersion: exports.RESEARCH_LEDGER_SCHEMA_VERSION,
        recordId,
        ...input,
    });
    const filePath = process.env.RESEARCH_LEDGER_PATH ?? path.join('evidence', 'research', 'setup-evaluations.jsonl');
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.appendFileSync(filePath, JSON.stringify(record) + '\n', 'utf8');
}
function researchPoiInputBase(input) {
    const formedIndex = input.poiType === 'OB'
        ? input.poi.formedAtIndex
        : input.poi.middleCandleIndex;
    const formedTimestamp = input.formedTimestamp;
    const zone = input.poiType === 'OB'
        ? { low: input.poi.low, high: input.poi.high }
        : { low: input.poi.gapLow, high: input.poi.gapHigh };
    return {
        observedAt: input.observedAt, cutoffTimestamp: input.observedAt, stage: input.stage,
        symbol: input.symbol, timeframe: '15m', direction: input.direction, poiType: input.poiType,
        poi: { low: zone.low, high: zone.high, formedTimestamp, formedIndex },
        relatedEvent: input.poi.relatedEvent, blockingRules: input.blockingRules,
        features: {
            bias4H: input.bias4H, bias1H: input.bias1H, bias15M: input.bias15M,
            pd4H: input.pd4H, pd1H: input.pd1H, pd15M: input.pd15M,
            poiAgeBars: Math.max(0, Math.floor((input.observedAt - formedTimestamp) / (15 * 60 * 1000))),
            poiAgeMs: Math.max(0, input.observedAt - formedTimestamp),
            poiTestCount: input.poiTestCount, distancePips: input.distancePips, distanceAtr: input.distanceAtr, atrPips: input.atrPips,
            oppositeStructureEventsSinceOrigin: input.oppositeStructureEventsSinceOrigin, displacement: input.displacement,
            modelState: input.modelState, triggeringSweep: input.triggeringSweep, liquidityMagnet: input.liquidityMagnet,
            opposingObstacle: input.opposingObstacle, grade: input.grade, signalQuality: input.signalQuality,
            setupAssessmentV2: input.setupAssessmentV2,
        },
        rulebook: {
            gradeVersion: input.grade?.rulebookVersion ?? null,
            setupQualityVersion: input.setupQualityVersion ?? input.setupAssessmentV2?.decision.rulebookVersion ?? null,
            admissionVersion: input.admissionVersion ?? smcAdmissionRulebook_1.SMC_ADMISSION_RULEBOOK_VERSION,
        },
    };
}
