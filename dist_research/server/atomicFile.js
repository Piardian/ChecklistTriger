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
exports.atomicWriteFileSync = atomicWriteFileSync;
exports.readFileWithRetrySync = readFileWithRetrySync;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const RETRYABLE_FS_CODES = new Set(['EBUSY', 'EPERM', 'EACCES']);
const BACKOFF_MS = [10, 25, 50, 100];
function syncSleepMs(durationMs) {
    try {
        const sab = new SharedArrayBuffer(4);
        const view = new Int32Array(sab);
        Atomics.wait(view, 0, 0, durationMs);
    }
    catch {
        const deadline = Date.now() + durationMs;
        while (Date.now() < deadline) {
            // Fallback busy wait if SharedArrayBuffer is unavailable
        }
    }
}
function isRetryableFsError(error) {
    const code = error?.code;
    return typeof code === 'string' && RETRYABLE_FS_CODES.has(code);
}
/**
 * Atomically persists content via a unique sibling `.tmp` file with bounded
 * Windows `EBUSY`/`EPERM`/`EACCES` rename retries and guaranteed temp cleanup.
 */
function atomicWriteFileSync(filePath, content, encoding = 'utf8') {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tempFilePath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
    try {
        if (typeof content === 'string') {
            fs.writeFileSync(tempFilePath, content, encoding);
        }
        else {
            fs.writeFileSync(tempFilePath, content);
        }
        for (let attempt = 0;; attempt += 1) {
            try {
                fs.renameSync(tempFilePath, filePath);
                return;
            }
            catch (error) {
                if (!isRetryableFsError(error) || attempt >= BACKOFF_MS.length) {
                    throw error;
                }
                syncSleepMs(BACKOFF_MS[attempt]);
            }
        }
    }
    finally {
        try {
            if (fs.existsSync(tempFilePath)) {
                fs.unlinkSync(tempFilePath);
            }
        }
        catch {
            // Best-effort cleanup so failed atomic writes do not leave stale .tmp files.
        }
    }
}
/**
 * Reads a text file with short retries on transient Windows file lock errors.
 */
function readFileWithRetrySync(filePath, encoding = 'utf8') {
    for (let attempt = 0;; attempt += 1) {
        try {
            return fs.readFileSync(filePath, encoding);
        }
        catch (error) {
            if (!isRetryableFsError(error) || attempt >= BACKOFF_MS.length) {
                throw error;
            }
            syncSleepMs(BACKOFF_MS[attempt]);
        }
    }
}
