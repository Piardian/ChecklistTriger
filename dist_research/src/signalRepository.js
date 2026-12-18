"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NoopSignalRepository = exports.InMemorySignalRepository = void 0;
class InMemorySignalRepository {
    records = new Map();
    createSignalRecord(context) {
        const existing = this.records.get(context.signalId);
        if (existing) {
            return existing;
        }
        const record = freezeRecord({ signalId: context.signalId, context });
        this.records.set(context.signalId, record);
        return record;
    }
    updateSignalRecord(context) {
        const existing = this.records.get(context.signalId);
        const record = freezeRecord({
            signalId: context.signalId,
            context,
            outcome: existing?.outcome,
            benchmark: existing?.benchmark,
        });
        this.records.set(context.signalId, record);
        return record;
    }
    loadSignalRecord(signalId) {
        return this.records.get(signalId);
    }
    findSignal(query) {
        return this.listSignals(query)[0];
    }
    listSignals(query = {}) {
        return Object.freeze([...this.records.values()].filter(record => matchesQuery(record, query)));
    }
    saveOutcome(outcome) {
        const existing = this.records.get(outcome.signalId);
        const context = existing?.context ?? createMissingContext(outcome.signalId, outcome.timestamp);
        const record = freezeRecord({
            signalId: outcome.signalId,
            context,
            outcome,
            benchmark: existing?.benchmark,
        });
        this.records.set(outcome.signalId, record);
        return record;
    }
    saveBenchmark(benchmark) {
        const existing = this.records.get(benchmark.signalId);
        const context = existing?.context ?? createMissingContext(benchmark.signalId, benchmark.benchmarkTimestamp);
        const record = freezeRecord({
            signalId: benchmark.signalId,
            context,
            outcome: existing?.outcome,
            benchmark,
        });
        this.records.set(benchmark.signalId, record);
        return record;
    }
}
exports.InMemorySignalRepository = InMemorySignalRepository;
class NoopSignalRepository {
    createSignalRecord(context) {
        return freezeRecord({ signalId: context.signalId, context });
    }
    updateSignalRecord(context) {
        return freezeRecord({ signalId: context.signalId, context });
    }
    loadSignalRecord(_signalId) {
        return undefined;
    }
    findSignal() {
        return undefined;
    }
    listSignals() {
        return Object.freeze([]);
    }
    saveOutcome(outcome) {
        return freezeRecord({
            signalId: outcome.signalId,
            context: createMissingContext(outcome.signalId, outcome.timestamp),
            outcome,
        });
    }
    saveBenchmark(benchmark) {
        return freezeRecord({
            signalId: benchmark.signalId,
            context: createMissingContext(benchmark.signalId, benchmark.benchmarkTimestamp),
            benchmark,
        });
    }
}
exports.NoopSignalRepository = NoopSignalRepository;
function matchesQuery(record, query) {
    if (query.signalId && record.signalId !== query.signalId)
        return false;
    if (query.pair && record.context.pair !== query.pair)
        return false;
    if (query.timeframe && record.context.timeframe !== query.timeframe)
        return false;
    if (query.grade && record.context.grade !== query.grade)
        return false;
    if (query.outcomeType && record.outcome?.outcomeType !== query.outcomeType)
        return false;
    if (query.benchmarkStatus && record.benchmark?.benchmarkStatus !== query.benchmarkStatus)
        return false;
    return true;
}
function freezeRecord(record) {
    return Object.freeze({ ...record });
}
function createMissingContext(signalId, timestamp) {
    return Object.freeze({
        signalId,
        pair: 'EURUSD',
        direction: 'long',
        timeframe: '15m',
        timestamp,
        lifecycle: Object.freeze({
            states: Object.freeze(['DETECTED']),
            currentState: 'DETECTED',
        }),
    });
}
