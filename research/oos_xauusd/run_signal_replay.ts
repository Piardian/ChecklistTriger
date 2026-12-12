import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import * as dotenv from 'dotenv';
import { runHistoricalMarketReplay } from '../../src/historicalMarketReplay';
import { StoredCandle } from '../../server/candleStore';
import { HistoricalMarketReplayDataset } from '../../src/historicalMarketReplay';
import { Symbol } from '../../server/universe';

const SYMBOL: Symbol = 'XAUUSD';
const HOLDOUT_START = Date.parse('2026-10-11T00:00:00.000Z');
const HOLDOUT_END_EXCLUSIVE = Date.parse('2026-12-12T00:00:00.000Z');
const INPUT_DIR_NAME = 'xauusd_oos';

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

  // Load the project's local configuration before moving the working directory.
  dotenv.config({ path: path.join(repoRoot, '.env') });
  process.env.IS_REPLAY = 'true';
  process.env.ENABLE_TELEMETRY = 'false';
  process.env.ENABLE_RESEARCH_LEDGER = 'false';
  process.env.SYMBOL_QUARANTINE_PATH = path.join(repoRoot, 'config', 'symbol_quarantine.json');
  if (process.env.SYMBOL_QUARANTINE_ENABLED === undefined) {
    process.env.SYMBOL_QUARANTINE_ENABLED = 'true';
  }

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
  // The pipeline contains ancillary local ledgers/watchlists. Change cwd so any
  // incidental writes are confined to this research output directory.
  process.chdir(outputDir);
  process.env.DATA_DIR = path.join(outputDir, 'data');

  const dataset: HistoricalMarketReplayDataset = {
    symbol: SYMBOL,
    candles15m,
    candles1h,
    candles4h,
  };

  const replay = runHistoricalMarketReplay(dataset, {
    startedTimestamp: HOLDOUT_START,
    finishedTimestamp: HOLDOUT_END_EXCLUSIVE - 1,
    respectMarketWindow: true,
    respectKillzone: true,
    recordEvidence: false,
    includePricePath: false,
    outcomeOptions: {
      entryMode: 'midpoint',
      entryWindowBars: 288,
      maxHoldBars: 288,
      invalidationBufferPips: 1,
      targetRMultiple: 2,
      dynamicBuffer: false,
      requireReaction: process.env.REQUIRE_ENTRY_REACTION === 'true',
      includePricePath: false,
    },
  });

  const counts = {
    candidates: replay.candidateCount,
    tp: replay.trades.filter(t => t.outcomeStatus === 'TAKE_PROFIT').length,
    sl: replay.trades.filter(t => t.outcomeStatus === 'STOP_LOSS').length,
    breakEven: replay.trades.filter(t => t.outcomeStatus === 'BREAK_EVEN').length,
    expired: replay.trades.filter(t => t.outcomeStatus === 'EXPIRED').length,
    unresolved: replay.trades.filter(t => t.outcomeStatus === 'UNRESOLVED').length,
    entryTriggered: replay.trades.filter(t => t.entryTriggeredAt !== null).length,
  };
  const featureSnapshots = replay.trades.map(trade => ({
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
  }));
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
    schemaVersion: 1,
    symbol: SYMBOL,
    holdoutStartUtc: new Date(HOLDOUT_START).toISOString(),
    holdoutEndExclusiveUtc: new Date(HOLDOUT_END_EXCLUSIVE).toISOString(),
    inputManifestSha256: sha256(manifestPath),
    featureSnapshotAudit,
    snapshots: featureSnapshots,
  }, null, 2), 'utf8');

  const report = {
    schemaVersion: 2,
    status: 'SIGNAL_REPLAY_COMPLETED_NOT_EXECUTION_GRADE',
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
    replayConfiguration: {
      respectMarketWindow: true,
      respectKillzone: true,
      recordEvidence: false,
      entryMode: 'midpoint',
      entryWindowBars: 288,
      maxHoldBars: 288,
      invalidationBufferPips: 1,
      targetRMultiple: 2,
      dynamicBuffer: false,
      requireEntryReaction: process.env.REQUIRE_ENTRY_REACTION === 'true',
      symbolCooldownNote: 'HistoricalReplayNotifiedStore does not replay live notification cooldown events; do not assume cooldown parity.',
      environment: envSnapshot(),
      repositoryCommit: process.env.GIT_COMMIT ?? 'NOT_PROVIDED',
    },
    replaySession: replay,
    counts,
    limitations: [
      'This is a signal-generation and midpoint-OHLC outcome replay, not broker-executable performance.',
      'Bid/Ask OHLC and spread fields are not consumed by the existing signal outcome engine.',
      'Intrabar tick order is unavailable in this ZIP; stop/target chronology cannot be reconstructed from OHLC.',
      'HistoricalReplayNotifiedStore does not reproduce actual live notification cooldown history.',
      'No slippage or commission is applied.',
      'All incidental pipeline persistence is isolated under this replay_run directory; live project data and evidence are not modified.',
    ],
  };

  const reportPath = path.join(outputDir, 'xauusd_signal_replay_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({
    status: report.status,
    reportPath,
    replaySteps: replay.replayStepCount,
    skippedMarketWindowSteps: replay.skippedMarketWindowSteps,
    skippedKillzoneSteps: replay.skippedKillzoneSteps,
    ...counts,
    sessionId: replay.replaySessionId,
  }, null, 2));
}

main();
