import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import * as dotenv from 'dotenv';
import { runHistoricalMarketReplay, HistoricalMarketReplaySession, HistoricalMarketReplayTrade } from '../../src/historicalMarketReplay';
import { StoredCandle } from '../../server/candleStore';
import { HistoricalMarketReplayDataset } from '../../src/historicalMarketReplay';
import { Symbol } from '../../server/universe';

const SYMBOL: Symbol = 'XAUUSD';
const HOLDOUT_START = Date.parse('2026-10-11T00:00:00.000Z');
const HOLDOUT_END_EXCLUSIVE = Date.parse('2026-12-12T00:00:00.000Z');
const INPUT_DIR_NAME = 'xauusd_oos';
const BOOTSTRAP_REPLICATES = 1000;
const BOOTSTRAP_SEED = 20261212;
const CLOSED = new Set(['TAKE_PROFIT', 'STOP_LOSS', 'BREAK_EVEN']);

function sha256(filePath: string): string {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function readCandles(filePath: string, timeframe: string): StoredCandle[] {
  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error(`${timeframe}: expected a JSON array`);
  const candles = parsed.map((value, index) => {
    if (!value || typeof value !== 'object') throw new Error(`${timeframe}[${index}]: invalid row`);
    const c = value as Record<string, unknown>;
    for (const key of ['timestamp', 'open', 'high', 'low', 'close']) {
      if (typeof c[key] !== 'number' || !Number.isFinite(c[key])) {
        throw new Error(`${timeframe}[${index}]: invalid ${key}`);
      }
    }
    if ((c.high as number) < (c.low as number)) throw new Error(`${timeframe}[${index}]: high < low`);
    return c as unknown as StoredCandle;
  });
  for (let i = 1; i < candles.length; i += 1) {
    if (candles[i].timestamp <= candles[i - 1].timestamp) {
      throw new Error(`${timeframe}: timestamps are not strictly increasing at index ${i}`);
    }
  }
  return candles;
}

function envSnapshot(): Record<string, string> {
  const keys = [
    'IS_REPLAY',
    'ENABLE_RESEARCH_LEDGER',
    'ENABLE_KILLZONE',
    'ENABLE_BROAD_KILLZONE',
    'ENABLE_ASIAN_SESSION_SHIELD',
    'ENABLE_PVP_KILLZONE_BYPASS',
    'ENABLE_EXPANSION_EXTERNAL_SWEEP_MODE',
    'ENABLE_PVP_SIGNAL_ACCELERATION',
    'ENABLE_SIGNAL_QUALITY_ENGINE',
    'ENABLE_DISTANCE_FILTER',
    'DISABLE_KILLZONE_7_24',
    'REQUIRE_ENTRY_REACTION',
    'ENABLE_PARTIAL_TP',
    'ENABLE_TIERED_TP_TRAILING',
    'ENABLE_SYMBOL_COOLDOWN',
    'SYMBOL_COOLDOWN_HOURS',
    'SYMBOL_QUARANTINE_ENABLED',
  ];
  return Object.fromEntries(keys.map(key => [key, process.env[key] ?? '<UNSET>']));
}

function utcDay(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const index = (sorted.length - 1) * p;
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (index - lo);
}

function blockBootstrap(trades: readonly HistoricalMarketReplayTrade[]): {
  replicates: number;
  seed: number;
  distinctDetectionDays: number;
  ci95Low: number | null;
  ci95High: number | null;
} {
  const byDay = new Map<string, number[]>();
  for (const trade of trades) {
    if (!CLOSED.has(trade.outcomeStatus) || trade.rrAchieved === null || !Number.isFinite(trade.rrAchieved)) continue;
    const key = utcDay(trade.detectedTimestamp);
    const block = byDay.get(key) ?? [];
    block.push(trade.rrAchieved);
    byDay.set(key, block);
  }
  const blocks = [...byDay.values()];
  const count = blocks.reduce((sum, block) => sum + block.length, 0);
  if (count < 10 || blocks.length < 5) {
    return { replicates: BOOTSTRAP_REPLICATES, seed: BOOTSTRAP_SEED, distinctDetectionDays: blocks.length, ci95Low: null, ci95High: null };
  }

  let state = BOOTSTRAP_SEED >>> 0;
  const random = (): number => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const means: number[] = [];
  for (let rep = 0; rep < BOOTSTRAP_REPLICATES; rep += 1) {
    const sample: number[] = [];
    for (let i = 0; i < blocks.length; i += 1) {
      const selected = blocks[Math.floor(random() * blocks.length)];
      sample.push(...selected);
    }
    if (sample.length > 0) means.push(sample.reduce((sum, value) => sum + value, 0) / sample.length);
  }
  means.sort((a, b) => a - b);
  return {
    replicates: BOOTSTRAP_REPLICATES,
    seed: BOOTSTRAP_SEED,
    distinctDetectionDays: blocks.length,
    ci95Low: quantile(means, 0.025),
    ci95High: quantile(means, 0.975),
  };
}

function summarize(replay: HistoricalMarketReplaySession): Record<string, unknown> {
  const closed = replay.trades.filter(t =>
    CLOSED.has(t.outcomeStatus) && t.rrAchieved !== null && Number.isFinite(t.rrAchieved)
  );
  const returns = closed.map(t => t.rrAchieved as number);
  const grossProfit = returns.filter(value => value > 0).reduce((sum, value) => sum + value, 0);
  const grossLoss = -returns.filter(value => value < 0).reduce((sum, value) => sum + value, 0);
  const netR = returns.reduce((sum, value) => sum + value, 0);
  const ordered = [...closed].sort((a, b) => (a.exitTimestamp ?? 0) - (b.exitTimestamp ?? 0));
  let equity = 0;
  let peak = 0;
  let maxDrawdownR = 0;
  for (const trade of ordered) {
    equity += trade.rrAchieved as number;
    peak = Math.max(peak, equity);
    maxDrawdownR = Math.max(maxDrawdownR, peak - equity);
  }

  const events: Array<{ timestamp: number; delta: number }> = [];
  for (const trade of replay.trades) {
    if (trade.entryTriggeredAt === null) continue;
    events.push({ timestamp: trade.entryTriggeredAt, delta: 1 });
    events.push({ timestamp: trade.exitTimestamp ?? HOLDOUT_END_EXCLUSIVE, delta: -1 });
  }
  events.sort((a, b) => a.timestamp - b.timestamp || a.delta - b.delta);
  let concurrent = 0;
  let maxConcurrentPositions = 0;
  for (const event of events) {
    concurrent += event.delta;
    maxConcurrentPositions = Math.max(maxConcurrentPositions, concurrent);
  }

  return {
    candidates: replay.candidateCount,
    entryTriggered: replay.trades.filter(t => t.entryTriggeredAt !== null).length,
    closed: closed.length,
    takeProfit: replay.trades.filter(t => t.outcomeStatus === 'TAKE_PROFIT').length,
    stopLoss: replay.trades.filter(t => t.outcomeStatus === 'STOP_LOSS').length,
    breakEven: replay.trades.filter(t => t.outcomeStatus === 'BREAK_EVEN').length,
    expired: replay.trades.filter(t => t.outcomeStatus === 'EXPIRED').length,
    unresolved: replay.trades.filter(t => t.outcomeStatus === 'UNRESOLVED').length,
    grossNetR: netR,
    expectancyRPerClosedTrade: closed.length ? netR / closed.length : null,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : (grossProfit > 0 ? 'INF' : null),
    winRate: closed.length ? returns.filter(value => value > 0).length / closed.length : null,
    tradeSequenceMaxDrawdownR: maxDrawdownR,
    maxConcurrentPositions: maxConcurrentPositions,
    costSensitivityR: Object.fromEntries([0.05, 0.10, 0.20, 0.30].map(cost => [
      `${cost.toFixed(2)}R_per_closed_trade`,
      netR - cost * closed.length,
    ])),
    detectionDayBlockBootstrap: blockBootstrap(replay.trades),
    limitations: [
      'Cost sensitivity is a flat R haircut, not measured broker spread, commission, slippage, or financing.',
      'Trade-sequence drawdown is not portfolio drawdown and does not size overlapping positions.',
      'OHLC outcomes do not establish intrabar Bid/Ask fill chronology.',
    ],
  };
}

function compareSignalSets(
  left: { id: string; replay: HistoricalMarketReplaySession },
  right: { id: string; replay: HistoricalMarketReplaySession }
): Record<string, unknown> {
  const leftById = new Map(left.replay.trades.map(trade => [trade.signalId, trade]));
  const rightById = new Map(right.replay.trades.map(trade => [trade.signalId, trade]));
  const sharedIds = [...leftById.keys()].filter(id => rightById.has(id));
  const detectionShifts = sharedIds
    .map(id => Math.abs((leftById.get(id) as HistoricalMarketReplayTrade).detectedTimestamp -
      (rightById.get(id) as HistoricalMarketReplayTrade).detectedTimestamp))
    .filter(delta => delta > 0);
  return {
    leftArm: left.id,
    rightArm: right.id,
    sharedSignalIds: sharedIds.length,
    leftOnlySignalIds: [...leftById.keys()].filter(id => !rightById.has(id)).length,
    rightOnlySignalIds: [...rightById.keys()].filter(id => !leftById.has(id)).length,
    sharedSignalsWithDetectionTimeShift: detectionShifts.length,
    maxDetectionTimeShiftMs: detectionShifts.length ? Math.max(...detectionShifts) : 0,
  };
}

function main(): void {
  const repoRoot = path.resolve(__dirname, '../..');
  const inputDir = path.join(repoRoot, INPUT_DIR_NAME);
  const manifestPath = path.join(inputDir, 'source_manifest.json');
  const file15m = path.join(inputDir, 'XAUUSD_15m.json');
  const file1h = path.join(inputDir, 'XAUUSD_1h.json');
  const file4h = path.join(inputDir, 'XAUUSD_4h.json');
  for (const file of [manifestPath, file15m, file1h, file4h]) {
    if (!fs.existsSync(file)) throw new Error(`Required OOS input missing: ${file}`);
  }

  dotenv.config({ path: path.join(repoRoot, '.env') });
  process.env.IS_REPLAY = 'true';
  process.env.ENABLE_TELEMETRY = 'false';
  process.env.ENABLE_KILLZONE = 'true';
  process.env.ENABLE_PVP_KILLZONE_BYPASS = 'false';
  process.env.ENABLE_ASIAN_SESSION_SHIELD = 'false';
  process.env.ENABLE_BROAD_KILLZONE = 'false';
  process.env.ENABLE_EXPANSION_EXTERNAL_SWEEP_MODE = 'true';
  process.env.ENABLE_PVP_SIGNAL_ACCELERATION = 'true';
  process.env.ENABLE_SYMBOL_COOLDOWN = 'true';
  process.env.SYMBOL_COOLDOWN_HOURS = '3';
  process.env.SYMBOL_QUARANTINE_ENABLED = 'true';
  process.env.ENABLE_RESEARCH_LEDGER = 'false';
  // Pin optional gates to the exact prior-run state instead of inheriting host/.env drift.
  delete process.env.ENABLE_SIGNAL_QUALITY_ENGINE;
  delete process.env.ENABLE_DISTANCE_FILTER;
  delete process.env.REQUIRE_ENTRY_REACTION;
  process.env.SYMBOL_QUARANTINE_PATH = path.join(repoRoot, 'config', 'symbol_quarantine.json');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    symbol?: string;
    ticks_in_requested_range?: number;
    first_tick_utc?: string;
    last_tick_utc?: string;
    files?: Array<{ name: string; sha256: string; size_bytes: number }>;
  };
  if (manifest.symbol !== SYMBOL) throw new Error(`Manifest symbol mismatch: ${manifest.symbol}`);

  const candles15m = readCandles(file15m, '15m');
  const candles1h = readCandles(file1h, '1h');
  const candles4h = readCandles(file4h, '4h');
  if (candles15m.length < 1000 || candles1h.length < 250 || candles4h.length < 100) {
    throw new Error('OOS dataset is unexpectedly small; refusing to run replay.');
  }
  const firstHoldout15m = candles15m.find(c => c.timestamp >= HOLDOUT_START);
  const last15m = candles15m[candles15m.length - 1];
  const warmup4h = candles4h.filter(c => c.timestamp < HOLDOUT_START);
  const warmup1h = candles1h.filter(c => c.timestamp < HOLDOUT_START);
  if (!firstHoldout15m || firstHoldout15m.timestamp > HOLDOUT_START + 24 * 60 * 60_000) {
    throw new Error('M15 holdout start coverage is missing or delayed by more than one market-session day.');
  }
  if (warmup4h.length < 50 || warmup1h.length < 50) {
    throw new Error(`Insufficient HTF warm-up: H4=${warmup4h.length}, H1=${warmup1h.length}`);
  }
  if (last15m.timestamp >= HOLDOUT_END_EXCLUSIVE) {
    throw new Error('Unexpected M15 candle at or beyond the exclusive holdout end.');
  }

  const outputDir = path.join(inputDir, 'replay_run');
  fs.mkdirSync(outputDir, { recursive: true });
  process.chdir(outputDir);
  process.env.DATA_DIR = path.join(outputDir, 'data');

  const dataset: HistoricalMarketReplayDataset = { symbol: SYMBOL, candles15m, candles1h, candles4h };
  const originalBypass = process.env.RESEARCH_BYPASS_FILTERS;
  const outcomeOptions = {
    entryMode: 'midpoint' as const,
    entryWindowBars: 96,
    maxHoldBars: 96,
    invalidationBufferPips: 1,
    targetRMultiple: 2,
    dynamicBuffer: true,
    requireReaction: true,
    enableTieredTpTrailing: false,
    enablePartialTp: false,
    includePricePath: false,
  };
  const commonOptions = {
    startedTimestamp: HOLDOUT_START,
    finishedTimestamp: HOLDOUT_END_EXCLUSIVE - 1,
    respectMarketWindow: true,
    respectKillzone: true,
    recordEvidence: false,
    includePricePath: false,
    outcomeOptions,
  };

  const armDefinitions = [
    { id: 'baseline', bypassFilters: [] as string[] },
    { id: 'risk_bypass_only', bypassFilters: ['risk_below_noise_floor'] },
    { id: 'inducement_bypass_only', bypassFilters: ['inducement_liquidity_trap'] },
    { id: 'joint_bypass', bypassFilters: ['risk_below_noise_floor', 'inducement_liquidity_trap'] },
  ];
  const arms: Array<{
    id: string;
    bypassFilters: string[];
    replay: HistoricalMarketReplaySession;
    summary: Record<string, unknown>;
  }> = [];
  try {
    for (const definition of armDefinitions) {
      if (definition.bypassFilters.length === 0) delete process.env.RESEARCH_BYPASS_FILTERS;
      else process.env.RESEARCH_BYPASS_FILTERS = definition.bypassFilters.join(',');
      // Each arm receives a fresh replay store; no arm inherits another arm's dedupe state.
      const replay = runHistoricalMarketReplay(dataset, commonOptions);
      arms.push({
        ...definition,
        replay,
        summary: summarize(replay),
      });
    }
  } finally {
    if (originalBypass === undefined) delete process.env.RESEARCH_BYPASS_FILTERS;
    else process.env.RESEARCH_BYPASS_FILTERS = originalBypass;
  }
  const netR = (arm: typeof arms[number]): number =>
    Number(arm.summary.grossNetR ?? 0);
  const baselineNetR = netR(arms[0]);
  const riskOnlyNetR = netR(arms[1]);
  const inducementOnlyNetR = netR(arms[2]);
  const jointNetR = netR(arms[3]);
  const featureSnapshots = arms.flatMap(arm => arm.replay.trades.map(trade => ({
    arm: arm.id,
    signalId: trade.signalId,
    detectedTimestamp: trade.detectedTimestamp,
    direction: trade.direction,
    poiType: trade.poiType,
    grade: trade.grade,
    score: trade.score,
    outcomeStatus: trade.outcomeStatus,
    entryTriggeredAt: trade.entryTriggeredAt,
    exitTimestamp: trade.exitTimestamp,
    rrAchieved: trade.rrAchieved,
    features: trade.features,
  })));
  const featureSnapshotAudit = {
    schemaVersion: 1,
    snapshotCount: featureSnapshots.length,
    allSnapshotsVersioned: featureSnapshots.every(snapshot => snapshot.features.snapshotVersion === 1),
    missingOptionalGroups: {
      signalQuality: featureSnapshots.filter(snapshot => snapshot.features.signalQuality === null).length,
      marketRegime: featureSnapshots.filter(snapshot => snapshot.features.marketRegime === null).length,
      approachVelocity: featureSnapshots.filter(snapshot => snapshot.features.approachVelocity === null).length,
      setupAssessmentV2: featureSnapshots.filter(snapshot => snapshot.features.setupAssessmentV2 === null).length,
    },
    note: 'Null optional groups mean the source candidate did not carry that feature at signal-generation time; no retrospective values are inferred.',
  };

  const featureSnapshotPath = path.join(outputDir, 'xauusd_candidate_feature_snapshots.json');
  fs.writeFileSync(featureSnapshotPath, JSON.stringify({
    schemaVersion: 2,
    symbol: SYMBOL,
    holdoutStartUtc: new Date(HOLDOUT_START).toISOString(),
    holdoutEndExclusiveUtc: new Date(HOLDOUT_END_EXCLUSIVE).toISOString(),
    inputManifestSha256: sha256(manifestPath),
    featureSnapshotAudit,
    snapshots: featureSnapshots,
  }, null, 2), 'utf8');

  const report = {
    schemaVersion: 4,
    status: 'FROZEN_FOUR_ARM_FILTER_ABLATION_REPLAY_COMPLETED_NOT_EXECUTION_GRADE',
    experiment: {
      hypothesis: 'Estimate the individual and combined effects of bypassing risk_below_noise_floor and inducement_liquidity_trap on XAUUSD candidate flow and OHLC outcomes.',
      arms: ['baseline', 'risk_bypass_only', 'inducement_bypass_only', 'joint_bypass'],
      selectionWarning: 'The two filters were selected from earlier discovery work. This four-arm replay is a post-selection ablation on the same holdout and is exploratory, not an independent confirmatory validation.',
    },
    featureSnapshotFile: path.basename(featureSnapshotPath),
    featureSnapshotAudit,
    symbol: SYMBOL,
    holdout: {
      startInclusiveUtc: new Date(HOLDOUT_START).toISOString(),
      endExclusiveUtc: new Date(HOLDOUT_END_EXCLUSIVE).toISOString(),
      firstScannedM15Utc: new Date(firstHoldout15m.timestamp).toISOString(),
      lastAvailableM15Utc: new Date(last15m.timestamp).toISOString(),
    },
    input: {
      manifestSha256: sha256(manifestPath),
      m15Sha256: sha256(file15m),
      h1Sha256: sha256(file1h),
      h4Sha256: sha256(file4h),
      rawTickSource: manifest.files ?? [],
      ticksInRequestedRange: manifest.ticks_in_requested_range ?? null,
      firstTickUtc: manifest.first_tick_utc ?? null,
      lastTickUtc: manifest.last_tick_utc ?? null,
    },
    warmup: { completedH1Bars: warmup1h.length, completedH4Bars: warmup4h.length },
    frozenProtocol: {
      outcomeContract: 'CHECKLISTTRIGGER_OUTCOME_CONTRACT_V1',
      respectMarketWindow: true,
      respectKillzone: true,
      recordEvidence: false,
      entryMode: 'midpoint',
      entryWindowBars: 96,
      maxHoldBars: 96,
      invalidationBufferPips: 1,
      targetRMultiple: 2,
      dynamicBuffer: true,
      requireReaction: true,
      enableTieredTpTrailing: false,
      enablePartialTp: false,
      breakEvenEnabled: false,
      environment: envSnapshot(),
      repositoryCommit: process.env.GIT_COMMIT ?? 'NOT_PROVIDED',
      replayOnlyBypassGuard: 'RESEARCH_BYPASS_FILTERS is honored only when IS_REPLAY=true.',
    },
    arms: arms.map(arm => ({
      id: arm.id,
      bypassFilters: arm.bypassFilters,
      summary: arm.summary,
      replaySession: arm.replay,
    })),
    comparison: {
      arms: Object.fromEntries(arms.map(arm => [arm.id, {
        candidates: arm.replay.candidateCount,
        closed: arm.summary.closed,
        netR: arm.summary.grossNetR,
        expectancyRPerClosedTrade: arm.summary.expectancyRPerClosedTrade,
        profitFactor: arm.summary.profitFactor,
      }])),
      totalNetRContrasts: {
        riskBypassMainEffect: ((riskOnlyNetR + jointNetR) - (baselineNetR + inducementOnlyNetR)) / 2,
        inducementBypassMainEffect: ((inducementOnlyNetR + jointNetR) - (baselineNetR + riskOnlyNetR)) / 2,
        interaction: jointNetR - riskOnlyNetR - inducementOnlyNetR + baselineNetR,
        jointVsBaseline: jointNetR - baselineNetR,
      },
      pairwiseSignalOverlap: arms.flatMap((left, index) => arms.slice(index + 1).map(right => compareSignalSets(left, right))),
      interpretationWarning: 'These are descriptive contrasts of independently replayed adaptive signal streams, not clean causal estimates: bypasses change candidate timing, deduplication, and subsequent opportunity availability. Compare candidate identities and timestamps before attributing alpha to a filter.',
    },
    limitations: [
      'This is a signal-generation and midpoint-OHLC outcome replay, not broker-executable performance.',
      'The raw Dukascopy tick file was used to construct M15/H1/H4 candles; the current outcome engine consumes OHLC candles, not Bid/Ask tick chronology.',
      'Bid/Ask OHLC, spread, commission, financing, slippage, latency, queue priority, and partial-fill behavior are not modelled in this run.',
      'HistoricalReplayNotifiedStore does not reproduce actual live notification cooldown history.',
      'The four-arm ablation is post-selection exploratory analysis on one holdout; small trade counts or confidence intervals spanning zero remain inconclusive.',
      'Each arm has independent deduplication state; bypasses can alter later signal availability and detection timestamps, so factorial R contrasts are descriptive rather than causal.',
      'Maximum concurrent positions is descriptive; no account-level portfolio position cap is enforced by this single-symbol replay.',
      'All incidental pipeline persistence is isolated under this replay_run directory; live project data and evidence are not modified.',
    ],
  };

  const reportPath = path.join(outputDir, 'xauusd_signal_replay_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({
    status: report.status,
    reportPath,
    featureSnapshotPath,
    baseline: arms[0].summary,
    riskBypassOnly: arms[1].summary,
    inducementBypassOnly: arms[2].summary,
    jointBypass: arms[3].summary,
    comparison: report.comparison,
  }, null, 2));
}

main();
