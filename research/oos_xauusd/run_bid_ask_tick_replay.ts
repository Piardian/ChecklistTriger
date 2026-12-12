import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import { createHash } from 'crypto';
import * as dotenv from 'dotenv';
import { runHistoricalMarketReplay, HistoricalMarketReplayDataset } from '../../src/historicalMarketReplay';
import { buildResearchOutcomePlan } from '../../src/signalOutcomeTracker';
import { evaluateBidAskTicks, BidAskQuote } from '../../src/bidAskTickEvaluator';
import { runPipeline, NotificationCandidate } from '../../server/pipeline';
import { StoredCandle } from '../../server/candleStore';

const SYMBOL = 'XAUUSD' as const;
const HOLDOUT_START = Date.parse('2026-10-11T00:00:00.000Z');
const HOLDOUT_END = Date.parse('2026-12-12T00:00:00.000Z');
const BAR_MS = 900_000;
const ARM_DEFINITIONS = [
  { id: 'baseline', bypassFilters: [] as string[] },
  { id: 'risk_bypass_only', bypassFilters: ['risk_below_noise_floor'] },
  { id: 'inducement_bypass_only', bypassFilters: ['inducement_liquidity_trap'] },
  { id: 'joint_bypass', bypassFilters: ['risk_below_noise_floor', 'inducement_liquidity_trap'] },
] as const;

interface CapturedCandidate {
  arm: string;
  detectedTimestamp: number;
  candidate: NotificationCandidate;
  key: string;
  startTimestamp: number;
  endTimestamp: number;
  quotes: BidAskQuote[];
}

function parseTimestamp(raw: string): number {
  const value = raw.trim();
  const numeric = Number(value);
  if (value !== '' && Number.isFinite(numeric)) {
    return Math.trunc(numeric >= 100_000_000_000 ? numeric : numeric * 1000);
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw new Error(`Invalid tick timestamp: ${value}`);
  return parsed;
}

function hashFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function readCandles(filePath: string, timeframe: string): StoredCandle[] {
  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error(`${timeframe}: expected JSON array`);
  const candles = parsed.map((row, index) => {
    if (!row || typeof row !== 'object') throw new Error(`${timeframe}[${index}]: invalid row`);
    const c = row as Record<string, unknown>;
    for (const key of ['timestamp', 'open', 'high', 'low', 'close']) {
      if (typeof c[key] !== 'number' || !Number.isFinite(c[key])) throw new Error(`${timeframe}[${index}]: invalid ${key}`);
    }
    if ((c.high as number) < (c.low as number)) throw new Error(`${timeframe}[${index}]: high < low`);
    return c as unknown as StoredCandle;
  });
  for (let i = 1; i < candles.length; i += 1) {
    if (candles[i].timestamp <= candles[i - 1].timestamp) throw new Error(`${timeframe}: unordered timestamps at ${i}`);
  }
  return candles;
}

function configureReplayEnvironment(repoRoot: string): void {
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
  delete process.env.ENABLE_SIGNAL_QUALITY_ENGINE;
  delete process.env.ENABLE_DISTANCE_FILTER;
  delete process.env.REQUIRE_ENTRY_REACTION;
  process.env.SYMBOL_QUARANTINE_PATH = path.join(repoRoot, 'config', 'symbol_quarantine.json');
}

function candidateEvaluationEnd(candles: readonly StoredCandle[], startTimestamp: number): number {
  const maxRelevantBars = 96 + 96 + 1; // entry window + max hold + expiry sentinel
  let seen = 0;
  for (const candle of candles) {
    if (candle.timestamp < startTimestamp || [0, 6].includes(new Date(candle.timestamp).getUTCDay())) continue;
    seen += 1;
    if (seen >= maxRelevantBars) return Math.min(HOLDOUT_END, candle.timestamp + BAR_MS);
  }
  return HOLDOUT_END;
}

function candidateZone(candidate: NotificationCandidate): { low: number; high: number } {
  return 'high' in candidate.poi
    ? { low: candidate.poi.low, high: candidate.poi.high }
    : { low: candidate.poi.gapLow, high: candidate.poi.gapHigh };
}

async function collectQuotes(tickFile: string, candidates: CapturedCandidate[]): Promise<{
  ticksRead: number; ticksInCandidateWindows: number; firstTick: number | null; lastTick: number | null;
}> {
  const stream = fs.createReadStream(tickFile, { encoding: 'utf8' });
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let delimiter = ',';
  let tsIndex = -1, askIndex = -1, bidIndex = -1;
  let lineNo = 0, ticksRead = 0, ticksInCandidateWindows = 0;
  let previousTimestamp = Number.NEGATIVE_INFINITY;
  let firstTick: number | null = null, lastTick: number | null = null;
  const ordered = [...candidates].sort((a, b) => a.startTimestamp - b.startTimestamp);
  let active: CapturedCandidate[] = [];
  let next = 0;

  for await (const rawLine of lines) {
    lineNo += 1;
    if (!rawLine.trim()) continue;
    if (lineNo === 1) {
      delimiter = rawLine.includes(';') && !rawLine.includes(',') ? ';' : rawLine.includes('\t') && !rawLine.includes(',') ? '\t' : ',';
      const headers = rawLine.replace(/^\uFEFF/, '').split(delimiter).map(v => v.trim().toLowerCase());
      tsIndex = headers.findIndex(v => ['timestamp', 'time', 'datetime', 'date'].includes(v));
      askIndex = headers.findIndex(v => ['askprice', 'ask', 'ask_price'].includes(v));
      bidIndex = headers.findIndex(v => ['bidprice', 'bid', 'bid_price'].includes(v));
      if (tsIndex < 0 || askIndex < 0 || bidIndex < 0) throw new Error(`CSV header must contain timestamp, askPrice, bidPrice. Found: ${headers.join(',')}`);
      continue;
    }
    const cells = rawLine.split(delimiter);
    if (Math.max(tsIndex, askIndex, bidIndex) >= cells.length) throw new Error(`Malformed CSV row at line ${lineNo}`);
    const timestampMs = parseTimestamp(cells[tsIndex]);
    const ask = Number(cells[askIndex]), bid = Number(cells[bidIndex]);
    if (!Number.isFinite(ask) || !Number.isFinite(bid) || bid <= 0 || ask < bid) throw new Error(`Invalid BID/ASK at line ${lineNo}`);
    if (timestampMs < previousTimestamp) throw new Error(`Out-of-order tick at line ${lineNo}: ${timestampMs} < ${previousTimestamp}`);
    previousTimestamp = timestampMs;
    ticksRead += 1;
    if (timestampMs >= HOLDOUT_START && timestampMs < HOLDOUT_END) {
      firstTick = firstTick ?? timestampMs;
      lastTick = timestampMs;
    }

    while (next < ordered.length && ordered[next].startTimestamp < timestampMs) {
      active.push(ordered[next]);
      next += 1;
    }
    active = active.filter(c => c.endTimestamp > timestampMs);
    if (active.length > 0) {
      // Share one immutable quote object across overlapping candidate windows;
      // each candidate retains only a reference, avoiding repeated object allocation.
      const quote = { timestampMs, bid, ask };
      for (const candidate of active) {
        if (timestampMs > candidate.startTimestamp && timestampMs < candidate.endTimestamp) {
          candidate.quotes.push(quote);
          ticksInCandidateWindows += 1;
        }
      }
    }
  }
  return { ticksRead, ticksInCandidateWindows, firstTick, lastTick };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const tickArg = args.indexOf('--ticks');
  if (tickArg < 0 || !args[tickArg + 1]) throw new Error('Usage: npx ts-node research/oos_xauusd/run_bid_ask_tick_replay.ts --ticks <raw-tick.csv>');
  const tickFile = path.resolve(args[tickArg + 1]);
  if (!fs.existsSync(tickFile)) throw new Error(`Tick file not found: ${tickFile}`);

  const repoRoot = path.resolve(__dirname, '../..');
  const inputDir = path.join(repoRoot, 'xauusd_oos');
  const file15m = path.join(inputDir, 'XAUUSD_15m.json');
  const file1h = path.join(inputDir, 'XAUUSD_1h.json');
  const file4h = path.join(inputDir, 'XAUUSD_4h.json');
  for (const file of [file15m, file1h, file4h]) if (!fs.existsSync(file)) throw new Error(`Required candle input missing: ${file}`);

  configureReplayEnvironment(repoRoot);
  const candles15m = readCandles(file15m, '15m');
  const candles1h = readCandles(file1h, '1h');
  const candles4h = readCandles(file4h, '4h');
  const dataset: HistoricalMarketReplayDataset = { symbol: SYMBOL, candles15m, candles1h, candles4h };
  const outcomeOptions = {
    entryMode: 'midpoint' as const, entryWindowBars: 96, maxHoldBars: 96,
    invalidationBufferPips: 1, targetRMultiple: 2, dynamicBuffer: true,
    requireReaction: true, enableTieredTpTrailing: false, enablePartialTp: false, includePricePath: false,
  };
  const commonOptions = {
    startedTimestamp: HOLDOUT_START, finishedTimestamp: HOLDOUT_END - 1,
    respectMarketWindow: true, respectKillzone: true, recordEvidence: false,
    includePricePath: false, requireClosedCandles: true, outcomeOptions,
  };

  const captured: CapturedCandidate[] = [];
  const originalBypass = process.env.RESEARCH_BYPASS_FILTERS;
  try {
    for (const arm of ARM_DEFINITIONS) {
      if (arm.bypassFilters.length) process.env.RESEARCH_BYPASS_FILTERS = arm.bypassFilters.join(',');
      else delete process.env.RESEARCH_BYPASS_FILTERS;
      const armCaptured: CapturedCandidate[] = [];
      const replay = runHistoricalMarketReplay(dataset, {
        ...commonOptions,
        candidateGenerator: input => {
          const generated = runPipeline(input.symbol, input.candleStore, input.notifiedStore, input.replayTimestamp);
          for (const candidate of generated) {
            const candidateObservationTimestamp =
              candidate.validationCloseTimestamp ??
              candidate.marketDataTimestamp ??
              candidate.poi.relatedEvent.breakTimestamp;
            // Candidate generation is the earliest executable point in this replay.
            // Never let an earlier POI/validation timestamp expose pre-detection ticks.
            // Candle timestamps are bar-open timestamps. The signal is observable
            // only after the replay candle closes, so no tick from that candle may
            // be used for entry or exit evaluation.
            const detectedTimestamp = input.replayTimestamp + BAR_MS;
            const startTimestamp = Math.max(detectedTimestamp, candidateObservationTimestamp + BAR_MS);
            armCaptured.push({
              arm: arm.id, detectedTimestamp, candidate,
              key: candidate.signalId ?? candidate.uniqueKey,
              startTimestamp,
              endTimestamp: candidateEvaluationEnd(candles15m, startTimestamp),
              quotes: [],
            });
          }
          return generated;
        },
      });
      const accepted = new Set(replay.trades.map(t => t.signalId));
      captured.push(...armCaptured.filter(c => accepted.has(c.key)));
      console.log(`[capture] ${arm.id}: ${replay.candidateCount} replay candidates, ${captured.filter(c => c.arm === arm.id).length} retained`);
    }
  } finally {
    if (originalBypass === undefined) delete process.env.RESEARCH_BYPASS_FILTERS;
    else process.env.RESEARCH_BYPASS_FILTERS = originalBypass;
  }

  const tickHash = await hashFile(tickFile);
  const tickStats = await collectQuotes(tickFile, captured);
  const results = captured.map(item => {
    const zone = candidateZone(item.candidate);
    const plan = buildResearchOutcomePlan(item.candidate, outcomeOptions);
    const result = evaluateBidAskTicks({
      direction: item.candidate.tradeDirection,
      zoneLow: zone.low, zoneHigh: zone.high, startTimestamp: item.startTimestamp,
      plan, candles15m: candles15m.filter(c => c.timestamp >= item.startTimestamp && c.timestamp < item.endTimestamp),
      quotes: item.quotes, requireReaction: true, targetFillPolicy: 'touch_at_limit',
    });
    return {
      arm: item.arm, signalId: item.key, detectedTimestamp: item.detectedTimestamp,
      direction: item.candidate.tradeDirection, poiType: item.candidate.poiType,
      poiLow: zone.low, poiHigh: zone.high, plan, tickQuoteCount: item.quotes.length, result,
    };
  });

  const summaries = Object.fromEntries(ARM_DEFINITIONS.map(arm => {
    const rows = results.filter(r => r.arm === arm.id);
    const completed = rows.filter(r => r.result.status === 'COMPLETED' && r.result.rr !== null);
    const returns = completed.map(r => r.result.rr as number);
    const grossProfit = returns.filter(v => v > 0).reduce((a, b) => a + b, 0);
    const grossLoss = -returns.filter(v => v < 0).reduce((a, b) => a + b, 0);
    const netR = returns.reduce((a, b) => a + b, 0);
    return [arm.id, {
      candidates: rows.length, completed: completed.length,
      takeProfit: rows.filter(r => r.result.status === 'COMPLETED' && r.result.reason === 'TARGET_TOUCH_LIMIT_PROXY').length,
      stopLoss: rows.filter(r => r.result.status === 'COMPLETED' && ['STOP_MARKET_FIRST_EXECUTABLE_QUOTE', 'IMMEDIATE_SPREAD_STOP_AT_ENTRY'].includes(r.result.reason)).length,
      immediateSpreadStop: rows.filter(r => r.result.reason === 'IMMEDIATE_SPREAD_STOP_AT_ENTRY').length,
      open: rows.filter(r => r.result.status === 'OPEN').length,
      expiredUnfilled: rows.filter(r => r.result.reason === 'ENTRY_WINDOW_EXPIRED').length,
      cancelledBeforeEntry: rows.filter(r => r.result.status === 'CANCELLED').length,
      waitingEntry: rows.filter(r => r.result.status === 'WAITING_ENTRY').length,
      netR, expectancyR: completed.length ? netR / completed.length : null,
      profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 'INF' : null,
    }];
  }));

  const outputDir = path.join(inputDir, 'bid_ask_tick_replay');
  fs.mkdirSync(outputDir, { recursive: true });
  const report = {
    schemaVersion: 1,
    status: 'RESEARCH_ONLY_TICK_REPLAY_NOT_EXECUTION_GRADE',
    holdout: { startInclusiveUtc: new Date(HOLDOUT_START).toISOString(), endExclusiveUtc: new Date(HOLDOUT_END).toISOString() },
    input: { tickFile: path.basename(tickFile), tickSha256: tickHash, ticksRead: tickStats.ticksRead, ticksInCandidateWindows: tickStats.ticksInCandidateWindows, firstTickUtc: tickStats.firstTick ? new Date(tickStats.firstTick).toISOString() : null, lastTickUtc: tickStats.lastTick ? new Date(tickStats.lastTick).toISOString() : null },
    protocol: { arms: ARM_DEFINITIONS, entryWindowBars: 96, maxHoldBars: 96, requireReaction: true, entrySide: 'ASK for long / BID for short', exitSide: 'BID for long / ASK for short', targetFillPolicy: 'touch_at_limit proxy', spreadDeductedSeparately: false },
    summaries,
    limitations: [
      'Dukascopy quotes are not venue-matched The5ers quotes; results are proxy research only.',
      'Broker commission, financing and observed slippage are not included because verified account-specific values were not supplied.',
      'Target touch is a limit-fill proxy and does not model queue priority or partial fills.',
      'No claim of positive expectancy or deployment readiness follows from this replay.',
    ],
    trades: results,
  };
  const outFile = path.join(outputDir, 'xauusd_bid_ask_tick_replay_report.json');
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({ output: outFile, tickHash, tickStats, summaries }, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
