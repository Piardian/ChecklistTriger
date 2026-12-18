"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIGNAL_OUTCOME_VERSION = void 0;
exports.createSignalOutcome = createSignalOutcome;
exports.createWaitingEntryOutcome = createWaitingEntryOutcome;
const signalLifecycle_1 = require("./signalLifecycle");
exports.SIGNAL_OUTCOME_VERSION = 1;
function createSignalOutcome(input) {
    const timestamp = input.timestamp ?? input.signalContext.timestamp;
    const reason = input.reason ?? defaultReason(input.outcomeType);
    const lifecycleDurationMs = Math.max(0, timestamp - input.signalContext.timestamp);
    const outcomeLifecycle = (0, signalLifecycle_1.createSignalLifecycle)([
        ...input.signalContext.lifecycle.states,
        input.outcomeType,
    ]);
    return Object.freeze({
        version: exports.SIGNAL_OUTCOME_VERSION,
        signalId: input.signalContext.signalId,
        outcomeType: input.outcomeType,
        timestamp,
        reason: Object.freeze(reason),
        lifecycleDurationMs,
        metadata: Object.freeze({
            lifecycleDurationMs,
            sourceLifecycleState: input.signalContext.lifecycle.currentState,
            outcomeLifecycleState: outcomeLifecycle.currentState,
            createdFromRuntime: true,
            realExecutionTracked: false,
            brokerStatusTracked: false,
        }),
    });
}
function createWaitingEntryOutcome(signalContext) {
    return createSignalOutcome({
        signalContext,
        outcomeType: 'WAITING_ENTRY',
        reason: {
            code: 'WAITING_FOR_ENTRY_RETEST',
            message: 'Signal passed risk evaluation and is waiting for entry-zone retest. No broker execution is implied.',
        },
    });
}
function defaultReason(outcomeType) {
    switch (outcomeType) {
        case 'ENTRY_TRIGGERED':
            return { code: 'ENTRY_ZONE_TRIGGERED', message: 'Entry zone was triggered.' };
        case 'TAKE_PROFIT':
            return { code: 'TAKE_PROFIT_REACHED', message: 'Take-profit condition was reached.' };
        case 'STOP_LOSS':
            return { code: 'STOP_LOSS_REACHED', message: 'Stop-loss condition was reached.' };
        case 'BREAK_EVEN':
            return { code: 'BREAK_EVEN_REACHED', message: 'Break-even condition was reached after moving stop to entry.' };
        case 'EXPIRED':
            return { code: 'ENTRY_WINDOW_EXPIRED', message: 'Signal expired before entry trigger.' };
        case 'CANCELLED':
            return { code: 'SIGNAL_CANCELLED', message: 'Signal was cancelled by an invalidation rule.' };
        case 'MANUAL_CANCELLED':
            return { code: 'SIGNAL_MANUALLY_CANCELLED', message: 'Signal was manually cancelled.' };
        case 'UNKNOWN':
            return { code: 'OUTCOME_UNKNOWN', message: 'Signal outcome is unknown.' };
        case 'WAITING_ENTRY':
        default:
            return { code: 'WAITING_FOR_ENTRY_RETEST', message: 'Signal is waiting for entry-zone retest.' };
    }
}
