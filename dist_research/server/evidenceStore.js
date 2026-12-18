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
exports.JsonlEvidenceStore = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
class JsonlEvidenceStore {
    baseDir;
    constructor(baseDir = process.env.EVIDENCE_DIRECTORY ?? 'evidence') {
        this.baseDir = baseDir;
    }
    async appendSignalEvidence(record) {
        this.appendSignalEvidenceSync(record);
    }
    async appendOutcomeEvidence(record) {
        this.appendOutcomeEvidenceSync(record);
    }
    async appendPricePathEvidence(record) {
        this.appendPricePathEvidenceSync(record);
    }
    appendSignalEvidenceSync(record) {
        appendJsonlSync(path.join(this.baseDir, 'signals', 'signal-evidence.jsonl'), record);
    }
    appendOutcomeEvidenceSync(record) {
        appendJsonlSync(path.join(this.baseDir, 'outcomes', 'outcome-evidence.jsonl'), record);
    }
    appendPricePathEvidenceSync(record) {
        appendJsonlSync(path.join(this.baseDir, 'price-paths', 'price-path-evidence.jsonl'), record);
    }
}
exports.JsonlEvidenceStore = JsonlEvidenceStore;
function appendJsonlSync(filePath, record) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.appendFileSync(filePath, `${JSON.stringify(record)}\n`, 'utf8');
}
