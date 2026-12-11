import * as fs from 'fs';
import * as path from 'path';
import {
  HistoricalMarketReplayDataset,
  HistoricalMarketReplayTrade,
  runHistoricalMarketReplay,
} from '../src/historicalMarketReplay';
import { StoredCandle } from '../server/candleStore';
import { ALL_SYMBOLS, Symbol } from '../server/universe';
import { NotificationCandidate, runPipeline } from '../server/pipeline';
import { evaluateHardMarketWindow, evaluateKillzoneFilter } from '../server/killzone';

interface CandidateFeatures {
  readonly poiType: 'OB' | 'FVG';
  readonly direction: 'long' | 'short';
  readonly grade: string | null;
  readonly bias4H: string;
  readonly bias1H: string;
  readonly pd4H: string;
  readonly pd1H: string;
  readonly poiTestCount: number;
  readonly externalSweep4hType: string | null;
  readonly marketRegime: string | null;
  readonly marketRegimeDirection: string | null;
  readonly isExhaustionSweepShallowFvg: boolean;
  readonly allowTrendContinuationPD: boolean;
  readonly killzoneActive: boolean;
  readonly marketWindowActive: boolean;
}

interface CombinationReplayTrade extends HistoricalMarketReplayTrade {
  readonly features: CandidateFeatures;
}

interface SymbolRun {
  readonly symbol: Symbol;
  readonly replaySteps: number;
  readonly candidateCount: number;
  readonly trades: readonly CombinationReplayTrade[];
}

const DATA_DIR = path.resolve(process.env.COMBO_DATA_DIR ?? process.env.CANDLE_DATA_DIR ?? 'data');
const OUT_DIR = path.resolve(process.env.COMBO_OUTPUT_DIR ?? 'evidence/combination-research');
const START = readOptionalTimestamp(process.env.COMBO_START_TIMESTAMP);
const END = readOptionalTimestamp(process.env.COMBO_END_TIMESTAMP);
const SYMBOLS = readSymbols(process.env.COMBO_SYMBOLS);

function readOptionalTimestamp(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`Invalid timestamp: ${raw}`);
  return value;
}

function readSymbols(raw: string | undefined): Symbol[] {
  if (!raw) return [...ALL_SYMBOLS];
  const requested = raw.split(',').map(x => x.trim().toUpperCase()).filter(Boolean);
  const invalid = requested.filter(x => !ALL_SYMBOLS.includes(x as Symbol));
  if (invalid.length) throw new Error(`Unsupported symbols: ${invalid.join(', ')}`);
  return [...new Set(requested as Symbol[])];
}

function readCandles(filePath: string): StoredCandle[] {
  if (!fs.existsSync(filePath)) throw new Error(`Missing candle file: ${filePath}`);
  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error(`Candle file must contain an array: ${filePath}`);
  return parsed.map((value, index) => {
    if (!value || typeof value !== 'object') throw new Error(`Invalid candle ${index}: ${filePath}`);
    const row = value as Record<string, unknown>;
    const candle = {
      timestamp: Number(row.timestamp),
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
    };
    if (!Object.values(candle).every(Number.isFinite)) {
      throw new Error(`Non-finite OHLC candle ${index}: ${filePath}`);
    }
    if (candle.timestamp <= 0 || candle.open <= 0 || candle.high <= 0 ||
        candle.low <= 0 || candle.close <= 0 ||
        candle.high < Math.max(candle.open, candle.close, candle.low) ||
        candle.low > Math.min(candle.open, candle.close, candle.high)) {
      throw new Error(`Invalid OHLC geometry at candle ${index}: ${filePath}`);
    }
    return candle;
  });
}

function captureFeatures(candidate: NotificationCandidate, timestamp: number): CandidateFeatures {
  return Object.freeze({
    poiType: candidate.poiType,
    direction: candidate.tradeDirection,
    grade: candidate.gradeResult?.grade ?? null,
    bias4H: candidate.bias4H,
    bias1H: candidate.bias1H,
    pd4H: candidate.pd4H,
    pd1H: candidate.pd1H,
    poiTestCount: candidate.poiTestCount,
    externalSweep4hType: candidate.externalSweep4h?.type ?? null,
    marketRegime: candidate.marketRegime?.regime ?? null,
    marketRegimeDirection: candidate.marketRegime?.expansionDirection ?? null,
    isExhaustionSweepShallowFvg: candidate.isExhaustionSweepShallowFvg === true,
    allowTrendContinuationPD: candidate.allowTrendContinuationPD === true,
    killzoneActive: evaluateKillzoneFilter(new Date(timestamp), candidate.symbol).active,
    marketWindowActive: evaluateHardMarketWindow(new Date(timestamp), candidate.symbol).active,
  });
}

function runSymbol(symbol: Symbol): SymbolRun {
  const dataset: HistoricalMarketReplayDataset = {
    symbol,
    candles15m: readCandles(path.join(DATA_DIR, `${symbol}_15m.json`)),
    candles1h: readCandles(path.join(DATA_DIR, `${symbol}_1h.json`)),
    candles4h: readCandles(path.join(DATA_DIR, `${symbol}_4h.json`)),
  };
  const featuresBySignal = new Map<string, CandidateFeatures>();

  const session = runHistoricalMarketReplay(dataset, {
    startedTimestamp: START,
    finishedTimestamp: END,
    respectMarketWindow: false,
    respectKillzone: false,
    recordEvidence: false,
    includePricePath: false,
    outcomeOptions: {
      entryWindowBars: 16,
      maxHoldBars: 32,
      entryMode: 'midpoint',
      targetRMultiple: 2,
      dynamicBuffer: false,
      requireReaction: false,
      includePricePath: false,
    },
    candidateGenerator: input => {
      const candidates = runPipeline(input.symbol, input.candleStore, input.notifiedStore, input.replayTimestamp);
      for (const candidate of candidates) {
        const key = candidate.signalId ?? candidate.uniqueKey;
        featuresBySignal.set(key, captureFeatures(candidate, input.replayTimestamp));
      }
      return candidates;
    },
  });

  const trades: CombinationReplayTrade[] = session.trades.map(trade => {
    const features = featuresBySignal.get(trade.signalId);
    if (!features) throw new Error(`Feature record missing for replay signal ${trade.signalId}`);
    return Object.freeze({ ...trade, features });
  });

  return Object.freeze({
    symbol,
    replaySteps: session.replayStepCount,
    candidateCount: session.candidateCount,
    trades: Object.freeze(trades),
  });
}

function main(): void {
  const runs: SymbolRun[] = [];
  const issues: { symbol: string; error: string }[] = [];
  for (const symbol of SYMBOLS) {
    try {
      console.log(`[CombinationReplay] ${symbol}: loading local OHLC data`);
      runs.push(runSymbol(symbol));
    } catch (error) {
      issues.push({ symbol, error: error instanceof Error ? error.message : String(error) });
      console.error(`[CombinationReplay] ${symbol}: ${issues[issues.length - 1].error}`);
    }
  }

  const totalCandidates = runs.reduce((sum, run) => sum + run.candidateCount, 0);
  if (runs.length === 0) throw new Error('No symbol replay completed; no report written.');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const outputFile = path.join(OUT_DIR, `combination-replay-${runId}.json`);
  const report = {
    schemaVersion: 1,
    researchMode: 'POST_PIPELINE_CONDITIONAL_ABLATION',
    generatedAt: new Date().toISOString(),
    dataDirectory: path.relative(process.cwd(), DATA_DIR),
    outcomeModel: {
      entryMode: 'midpoint',
      targetRMultiple: 2,
      entryWindowBars: 16,
      maxHoldBars: 32,
      dynamicBuffer: false,
      requireReaction: false,
      costsIncluded: false,
    },
    causalControls: {
      replayClock: '15m',
      higherTimeframesCutAtReplayTimestamp: true,
      futureCandlesUsedForOutcomeOnly: true,
      telemetryAndResearchLedgerWritesDisabledByReplay: true,
      brokerOrLiveExecution: false,
    },
    limitations: [
      'This is a post-pipeline conditional ablation: it compares filters on candidates already admitted by the current pipeline.',
      'It does not estimate the standalone value of components rejected upstream by the production pipeline.',
      'Results are gross OHLC replay outcomes; spread, commission, slippage, latency, and queue position are not modeled.',
      'IFVG/1m confirmation is not tested because this replay dataset contains 15m/1h/4h candles only.',
      'External macro factors such as DXY, yields, VIX, and event-calendar vintages are not present in this candidate schema.',
      'No candidate is production eligible from this report alone.',
    ],
    totals: {
      symbolsRequested: SYMBOLS.length,
      symbolsCompleted: runs.length,
      inputIssues: issues.length,
      candidates: totalCandidates,
    },
    inputIssues: issues,
    runs,
  };

  fs.writeFileSync(outputFile, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[CombinationReplay] candidates=${totalCandidates} report=${outputFile}`);
}

main();
