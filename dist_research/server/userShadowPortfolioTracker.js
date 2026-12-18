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
exports.UserShadowPortfolioTracker = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const atomicFile_1 = require("./atomicFile");
const assetMetrics_1 = require("../src/assetMetrics");
const entryMechanics_1 = require("../src/entryMechanics");
const paperOutcomeTracker_1 = require("../src/paperOutcomeTracker");
const userShadowExecutionEngine_1 = require("../src/userShadowExecutionEngine");
const MAX_ACTIVE_CANDLES_1M = 4320;
const MAX_ACTIVE_CANDLES_15M = 400;
class UserShadowPortfolioTracker {
    static instance = null;
    config;
    statePath;
    ledgerPath;
    machines = new Map();
    state;
    constructor(options) {
        const initialCapital = options?.config?.initialCapitalUsd ?? userShadowExecutionEngine_1.DEFAULT_USER_SHADOW_CONFIG.initialCapitalUsd;
        const riskPct = options?.config?.riskPerTradePct ?? userShadowExecutionEngine_1.DEFAULT_USER_SHADOW_CONFIG.riskPerTradePct;
        const riskUsd = Number(((initialCapital * riskPct) / 100).toFixed(2));
        this.config = Object.freeze({
            ...userShadowExecutionEngine_1.DEFAULT_USER_SHADOW_CONFIG,
            ...(options?.config ?? {}),
            initialCapitalUsd: initialCapital,
            riskPerTradePct: riskPct,
            riskPerTradeUsd: options?.config?.riskPerTradeUsd ?? riskUsd,
            executionMode: 'SHADOW_PAPER_ONLY',
            realBrokerExecutionAllowed: false,
        });
        const isTest = process.env.NODE_ENV === 'test';
        this.statePath = options?.statePath !== undefined
            ? options.statePath
            : (process.env.USER_SHADOW_PORTFOLIO_PATH ?? (isTest ? null : path.resolve(process.cwd(), 'data', 'user_shadow_portfolio.json')));
        this.ledgerPath = options?.ledgerPath !== undefined
            ? options.ledgerPath
            : (process.env.USER_SHADOW_LEDGER_PATH ?? (isTest ? null : path.resolve(process.cwd(), 'evidence', 'user_shadow_ledger.jsonl')));
        this.state = this.loadState();
        this.rebuildActiveMachines();
    }
    static getInstance(options) {
        if (!UserShadowPortfolioTracker.instance) {
            UserShadowPortfolioTracker.instance = new UserShadowPortfolioTracker(options);
        }
        return UserShadowPortfolioTracker.instance;
    }
    static resetInstance() {
        UserShadowPortfolioTracker.instance = null;
    }
    /** Registers a qualifying 15M signal into the Shadow Paper Trading portfolio. */
    registerCandidate(candidate, options) {
        const signalId = candidate.signalId ?? candidate.uniqueKey;
        if (this.state.signals[signalId]) {
            return false;
        }
        const zone = candidate.poiType === 'OB'
            ? { low: candidate.poi.low, high: candidate.poi.high }
            : { low: candidate.poi.gapLow, high: candidate.poi.gapHigh };
        const signalTimestamp = candidate.marketDataTimestamp ?? candidate.signalContext?.timestamp ?? Date.now();
        const registeredAtMs = options?.observedAtMs ?? Date.now();
        const pipSize = (0, assetMetrics_1.getPipSize)(candidate.symbol);
        const targetLiquidityPrice = resolveTargetLiquidityPrice(candidate, zone, pipSize);
        const entryPlan = (0, entryMechanics_1.calculateCeEntry)({
            symbol: candidate.symbol,
            direction: candidate.tradeDirection,
            zoneLow: zone.low,
            zoneHigh: zone.high,
            entryModel: 'midpoint',
            dynamicBuffer: true,
            atr15mPips: candidate.atr15mPips,
        });
        const stopBufferPips = pipSize > 0 ? entryPlan.buffer / pipSize : 1.5;
        const context = {
            signalId,
            symbol: candidate.symbol,
            direction: candidate.tradeDirection,
            poiType: candidate.poiType,
            zoneLow: zone.low,
            zoneHigh: zone.high,
            targetLiquidityPrice,
            pipSize,
            stopBufferPips,
            createdAtMs: registeredAtMs,
        };
        const machine = new userShadowExecutionEngine_1.UserShadowStateMachine(context, this.config);
        this.machines.set(signalId, machine);
        this.state.signals[signalId] = {
            context,
            snapshot: machine.getSnapshot(),
            registeredAtMs,
            signalTimestamp,
            lastProcessed15mTimestamp: signalTimestamp,
            lastProcessed1mTimestamp: signalTimestamp,
            candles15m: [],
            candles1m: [],
        };
        this.persist();
        this.appendLedgerEvent('SIGNAL_REGISTERED', signalId, candidate.symbol, {
            direction: candidate.tradeDirection,
            poiType: candidate.poiType,
            zoneLow: zone.low,
            zoneHigh: zone.high,
            targetLiquidityPrice,
            executionMode: this.config.executionMode,
            realBrokerExecutionAllowed: this.config.realBrokerExecutionAllowed,
            riskPerTradeUsd: this.config.riskPerTradeUsd,
        });
        return true;
    }
    /** Feeds closed 15M candles to active ambush/monitoring setups for sweep & TTL tracking. */
    on15mCandles(symbol, candles15m, options) {
        if (candles15m.length === 0)
            return;
        const nowMs = options?.nowMs ?? Date.now();
        let changed = false;
        for (const entry of Object.values(this.state.signals)) {
            if (entry.context.symbol !== symbol)
                continue;
            if (isTerminalPhase(entry.snapshot.phase) || entry.snapshot.phase === 'OPEN')
                continue;
            const machine = this.getOrCreateMachine(entry);
            const new15m = candles15m
                .filter(c => c.timestamp > entry.lastProcessed15mTimestamp &&
                c.timestamp > entry.signalTimestamp &&
                c.timestamp + 15 * 60_000 <= nowMs)
                .sort((a, b) => a.timestamp - b.timestamp);
            for (const c of new15m) {
                const before = machine.getSnapshot();
                machine.notify15mCandle(c);
                const after = machine.getSnapshot();
                entry.lastProcessed15mTimestamp = Math.max(entry.lastProcessed15mTimestamp, c.timestamp);
                entry.candles15m.push(stripCandle(c));
                if (entry.candles15m.length > MAX_ACTIVE_CANDLES_15M) {
                    entry.candles15m = entry.candles15m.slice(-MAX_ACTIVE_CANDLES_15M);
                }
                entry.snapshot = after;
                changed = true;
                this.emitTransitionEvents(entry, before, after, c.timestamp);
                if (machine.isTerminal()) {
                    this.compactTerminalCandles(entry);
                    break;
                }
            }
        }
        if (changed)
            this.persist();
    }
    /** Feeds closed 1M candles to active/open shadow positions & monitors. */
    on1mCandles(symbol, candles1m, options) {
        if (candles1m.length === 0)
            return;
        const nowMs = options?.nowMs ?? Date.now();
        let changed = false;
        for (const entry of Object.values(this.state.signals)) {
            if (entry.context.symbol !== symbol)
                continue;
            if (isTerminalPhase(entry.snapshot.phase))
                continue;
            const machine = this.getOrCreateMachine(entry);
            const minStartTs = Math.max(entry.lastProcessed1mTimestamp, entry.registeredAtMs - 60_000);
            const new1m = candles1m
                .filter(c => c.timestamp > entry.lastProcessed1mTimestamp &&
                c.timestamp >= minStartTs &&
                c.timestamp + 60_000 <= nowMs)
                .sort((a, b) => a.timestamp - b.timestamp);
            for (const c of new1m) {
                const before = machine.getSnapshot();
                machine.processCandle(c);
                const after = machine.getSnapshot();
                entry.lastProcessed1mTimestamp = Math.max(entry.lastProcessed1mTimestamp, c.timestamp);
                entry.candles1m.push(stripCandle(c));
                if (entry.candles1m.length > MAX_ACTIVE_CANDLES_1M) {
                    entry.candles1m = entry.candles1m.slice(-MAX_ACTIVE_CANDLES_1M);
                }
                entry.snapshot = after;
                changed = true;
                this.emitTransitionEvents(entry, before, after, c.timestamp);
                if (machine.isTerminal()) {
                    this.compactTerminalCandles(entry);
                    break;
                }
            }
        }
        if (changed)
            this.persist();
    }
    /** Returns symbols with active 1M monitoring or open paper positions so live 1M polling stays fed. */
    getSymbolsNeeding1mFeed() {
        const symbols = new Set();
        for (const entry of Object.values(this.state.signals)) {
            const p = entry.snapshot.phase;
            if (p === 'MONITORING_1M_CHOCH' || p === 'FIB_50_LIMIT_ARMED' || p === 'OPEN') {
                symbols.add(entry.context.symbol);
            }
        }
        return Array.from(symbols);
    }
    getSignal(signalId) {
        return this.state.signals[signalId];
    }
    getPortfolioReport() {
        let activeWatches = 0;
        let openPositions = 0;
        let winsCount = 0;
        let lossesCount = 0;
        let cancelledBelow2RCount = 0;
        let expiredCount = 0;
        let invalidatedCount = 0;
        let netRealizedR = 0;
        let netRealizedPnlUsd = 0;
        const allEntries = Object.values(this.state.signals);
        for (const entry of allEntries) {
            const snap = entry.snapshot;
            if (snap.phase === 'ARMED_WAITING_TOUCH' ||
                snap.phase === 'MONITORING_1M_CHOCH' ||
                snap.phase === 'FIB_50_LIMIT_ARMED') {
                activeWatches += 1;
            }
            else if (snap.phase === 'OPEN') {
                openPositions += 1;
            }
            else if (snap.phase === 'CLOSED') {
                netRealizedR += snap.realizedR;
                netRealizedPnlUsd += snap.realizedPnlUsd;
                if (snap.outcome === 'TP1_BE' || snap.outcome === 'TP2_TRAILED') {
                    winsCount += 1;
                }
                else if (snap.outcome === 'SL') {
                    lossesCount += 1;
                }
            }
            else if (snap.phase === 'CANCELLED_RR_BELOW_2R') {
                cancelledBelow2RCount += 1;
            }
            else if (snap.phase === 'EXPIRED') {
                expiredCount += 1;
            }
            else if (snap.phase === 'INVALIDATED') {
                invalidatedCount += 1;
            }
        }
        const closedTrades = winsCount + lossesCount;
        const winRatePct = closedTrades > 0 ? Number(((winsCount / closedTrades) * 100).toFixed(2)) : 0;
        const roundedNetR = Number(netRealizedR.toFixed(2));
        const roundedNetPnl = Number(netRealizedPnlUsd.toFixed(2));
        const currentBalanceUsd = Number((this.config.initialCapitalUsd + roundedNetPnl).toFixed(2));
        return {
            version: 1,
            updatedAt: new Date().toISOString(),
            accountConfig: this.config,
            summary: {
                currentBalanceUsd,
                netRealizedR: roundedNetR,
                netRealizedPnlUsd: roundedNetPnl,
                totalSignals: allEntries.length,
                activeWatches,
                openPositions,
                closedTrades,
                winsCount,
                lossesCount,
                cancelledBelow2RCount,
                expiredCount,
                invalidatedCount,
                winRatePct,
            },
            signals: this.state.signals,
        };
    }
    getOrCreateMachine(entry) {
        const existing = this.machines.get(entry.context.signalId);
        if (existing)
            return existing;
        const machine = this.replayEntryToMachine(entry);
        this.machines.set(entry.context.signalId, machine);
        return machine;
    }
    rebuildActiveMachines() {
        for (const entry of Object.values(this.state.signals)) {
            if (!isTerminalPhase(entry.snapshot.phase)) {
                const machine = this.replayEntryToMachine(entry);
                this.machines.set(entry.context.signalId, machine);
                entry.snapshot = machine.getSnapshot();
            }
        }
    }
    replayEntryToMachine(entry) {
        const machine = new userShadowExecutionEngine_1.UserShadowStateMachine(entry.context, this.config);
        const timeline = [];
        for (const c15 of entry.candles15m) {
            timeline.push({ kind: '15m', closeAt: c15.timestamp + 15 * 60_000, candle: c15 });
        }
        for (const c1 of entry.candles1m) {
            timeline.push({ kind: '1m', closeAt: c1.timestamp + 60_000, candle: c1 });
        }
        timeline.sort((a, b) => {
            if (a.closeAt !== b.closeAt)
                return a.closeAt - b.closeAt;
            // 1m bar finishes slightly before or right alongside 15m bar close
            return a.kind === '1m' ? -1 : 1;
        });
        for (const item of timeline) {
            if (machine.isTerminal())
                break;
            if (item.kind === '15m') {
                machine.notify15mCandle(item.candle);
            }
            else {
                machine.processCandle(item.candle);
            }
        }
        return machine;
    }
    emitTransitionEvents(entry, before, after, candleTimestamp) {
        const id = entry.context.signalId;
        const sym = entry.context.symbol;
        if (!before.boxBreached15m && after.boxBreached15m) {
            this.appendLedgerEvent('BOX_BREACHED_15M_SWEEP_MODE', id, sym, {
                candleTimestamp,
                requiredChochCount: after.requiredChochCount,
            });
        }
        if (before.phase !== after.phase) {
            this.appendLedgerEvent(`PHASE_${after.phase}`, id, sym, {
                candleTimestamp,
                fromPhase: before.phase,
                toPhase: after.phase,
                fibAnchor: after.fibAnchor,
                fib50EntryPrice: after.fib50EntryPrice,
                stopLoss: after.stopLoss,
                entryPrice: after.entryPrice,
                targetR: after.targetR,
                outcome: after.outcome,
                realizedR: after.realizedR,
                realizedPnlUsd: after.realizedPnlUsd,
                reason: after.terminationReason,
            });
        }
        if (!before.tp1Taken && after.tp1Taken) {
            this.appendLedgerEvent('TP1_50PCT_AND_BE_ARMED', id, sym, {
                candleTimestamp,
                tp1Price: after.tp1Price,
                entryPrice: after.entryPrice,
            });
        }
        if (!before.tp2Taken && after.tp2Taken) {
            this.appendLedgerEvent('TP2_LIQUIDITY_AND_TRAILING_ARMED', id, sym, {
                candleTimestamp,
                tp2Price: after.tp2Price,
                trailingStopPrice: after.trailingStopPrice,
            });
        }
    }
    compactTerminalCandles(entry) {
        entry.candles1m = [];
        entry.candles15m = [];
        this.machines.delete(entry.context.signalId);
    }
    loadState() {
        if (!this.statePath || !fs.existsSync(this.statePath)) {
            return { version: 1, accountConfig: this.config, signals: {} };
        }
        try {
            const raw = fs.readFileSync(this.statePath, 'utf8').replace(/^\uFEFF/, '');
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && parsed.signals) {
                return {
                    version: 1,
                    accountConfig: this.config,
                    signals: parsed.signals,
                };
            }
        }
        catch (err) {
            console.warn('[UserShadowPortfolioTracker] Failed to load state; starting clean:', err);
        }
        return { version: 1, accountConfig: this.config, signals: {} };
    }
    persist() {
        if (!this.statePath)
            return;
        try {
            (0, atomicFile_1.atomicWriteFileSync)(this.statePath, JSON.stringify(this.state, null, 2), 'utf8');
        }
        catch (err) {
            console.warn('[UserShadowPortfolioTracker] Persist failed:', err);
        }
    }
    appendLedgerEvent(eventType, signalId, symbol, payload) {
        if (!this.ledgerPath)
            return;
        try {
            fs.mkdirSync(path.dirname(this.ledgerPath), { recursive: true });
            fs.appendFileSync(this.ledgerPath, JSON.stringify({
                timestamp: new Date().toISOString(),
                executionMode: this.config.executionMode,
                realBrokerExecutionAllowed: this.config.realBrokerExecutionAllowed,
                eventType,
                signalId,
                symbol,
                ...payload,
            }) + '\n', 'utf8');
        }
        catch (err) {
            console.warn('[UserShadowPortfolioTracker] Ledger append failed:', err);
        }
    }
}
exports.UserShadowPortfolioTracker = UserShadowPortfolioTracker;
function resolveTargetLiquidityPrice(candidate, zone, pipSize) {
    const isLong = candidate.tradeDirection === 'long';
    const entryPlan = (0, entryMechanics_1.calculateCeEntry)({
        symbol: candidate.symbol,
        direction: candidate.tradeDirection,
        zoneLow: zone.low,
        zoneHigh: zone.high,
        entryModel: 'midpoint',
        dynamicBuffer: true,
        atr15mPips: candidate.atr15mPips,
    });
    const nominalEntry = entryPlan.entryPrice;
    const nominalRisk = entryPlan.riskDistance;
    // 1. Liquidity Magnet if active, on reward side, and >= 2.0R from nominal entry
    const magnet = candidate.liquidityMagnet;
    if (magnet && magnet.isActive && Number.isFinite(magnet.priceLevel)) {
        const reward = isLong
            ? magnet.priceLevel - nominalEntry
            : nominalEntry - magnet.priceLevel;
        if (reward >= nominalRisk * 2.0) {
            return magnet.priceLevel;
        }
    }
    // 2. Planned TP2 target from TradeExpectancyPlan if valid and >= 2.0R
    const candidateAny = candidate;
    const planTp2 = candidateAny.expectancyPlan?.tp2?.price;
    if (planTp2 !== undefined && Number.isFinite(planTp2)) {
        const reward = isLong ? planTp2 - nominalEntry : nominalEntry - planTp2;
        if (reward >= nominalRisk * 2.0) {
            return planTp2;
        }
    }
    // 3. Paper target selector fallback (strictly >= 2.0R)
    return (0, paperOutcomeTracker_1.selectPaperTarget)({
        entryPrice: nominalEntry,
        stopLossPrice: entryPlan.stopPrice,
        tradeDirection: candidate.tradeDirection,
        symbol: candidate.symbol,
        liquidityMagnet: candidate.liquidityMagnet,
        opposingObstacle: candidate.opposingObstacle,
    }).targetPrice;
}
function stripCandle(c) {
    return {
        timestamp: c.timestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
    };
}
function isTerminalPhase(phase) {
    return (phase === 'CLOSED' ||
        phase === 'CANCELLED_RR_BELOW_2R' ||
        phase === 'INVALIDATED' ||
        phase === 'EXPIRED');
}
