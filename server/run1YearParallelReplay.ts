import * as dotenv from 'dotenv';
dotenv.config();

import * as child_process from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { HistoricalMarketReplaySession } from '../src/historicalMarketReplay';
import { universeCohort } from './universe';

process.env.ENABLE_TELEMETRY = 'false';
process.env.IS_REPLAY = 'true';

const SYMBOLS = ['BTCUSD', 'ETHUSD', 'SOLUSD', 'LTCUSD', 'EURUSD', 'GBPUSD', 'XAUUSD', 'USDJPY', 'USDCAD'] as const;
const DATA_DIR = path.resolve('data', 'replay_1year');
const OUT_DIR = path.resolve('evidence', 'replay_1year');

// Full 1 Year: 2025-10-10 to 2026-10-10
const START_TS = new Date('2025-10-10T00:00:00.000Z').getTime();
const END_TS = new Date('2026-10-10T04:15:00.000Z').getTime();

async function runSymbol(symbol: string): Promise<HistoricalMarketReplaySession> {
  return new Promise((resolve, reject) => {
    const workerScript = path.resolve(__dirname, 'replaySymbolWorker.ts');
    const child = child_process.fork(
      workerScript,
      [
        `--symbol=${symbol}`,
        `--dataDir=${DATA_DIR}`,
        `--start=${START_TS}`,
        `--end=${END_TS}`,
        `--outDir=${OUT_DIR}`,
      ],
      {
        execArgv: ['-r', 'ts-node/register'],
        cwd: path.resolve(__dirname, '..'),
        stdio: 'pipe',
        env: {
          ...process.env,
          ENABLE_TELEMETRY: 'false',
          IS_REPLAY: 'true',
        },
      }
    );

    child.stdout?.on('data', data => {
      const line = data.toString().trim();
      if (line) console.log(line);
    });

    child.stderr?.on('data', data => {
      const line = data.toString().trim();
      if (line) console.error(`[Error:${symbol}] ${line}`);
    });

    child.on('close', code => {
      if (code !== 0) {
        return reject(new Error(`Worker for ${symbol} exited with code ${code}`));
      }
      try {
        const sessionFile = path.join(OUT_DIR, `${symbol}_session.json`);
        const sessionData = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
        resolve(sessionData);
      } catch (err) {
        reject(err);
      }
    });

    child.on('error', err => {
      reject(err);
    });
  });
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log('================================================================');
  console.log(`[1YearParallelReplay] Starting 1-year backtest across ${SYMBOLS.length} symbols in PARALLEL...`);
  console.log(`[1YearParallelReplay] Window: 2025-10-10 to 2026-10-10 (~35,040 15m bars / symbol)`);
  console.log(`[1YearParallelReplay] Model: Begonya 0.0 CE + Dynamic Buffer + Reaction Guard + Kill Zone + HTF Alignment`);
  console.log(`[1YearParallelReplay] Symbols: ${SYMBOLS.join(', ')}`);
  console.log(`[1YearParallelReplay] Parallel Cores: ${SYMBOLS.length} concurrent workers`);
  console.log('================================================================\n');

  const startTime = Date.now();

  const results = await Promise.allSettled(
    SYMBOLS.map(symbol => runSymbol(symbol))
  );

  const durationSec = Math.round((Date.now() - startTime) / 1000);
  console.log(`\n================================================================`);
  console.log(`[1YearParallelReplay] All parallel workers finished in ${durationSec}s (${(durationSec / 60).toFixed(1)} mins)!`);
  console.log('================================================================\n');

  const summaryRows: any[] = [];
  let totalCandidates = 0;
  let totalTp = 0;
  let totalBe = 0;
  let totalSl = 0;
  let totalExpired = 0;
  let totalUnresolved = 0;
  let netR = 0;

  for (let i = 0; i < SYMBOLS.length; i++) {
    const symbol = SYMBOLS[i];
    const res = results[i];

    if (res.status === 'fulfilled') {
      const session = res.value;
      const trades = session.trades ?? [];
      const tp = trades.filter((t: any) => t.outcomeStatus === 'TAKE_PROFIT').length;
      const be = trades.filter((t: any) => t.outcomeStatus === 'BREAK_EVEN').length;
      const sl = trades.filter((t: any) => t.outcomeStatus === 'STOP_LOSS').length;
      const expired = trades.filter((t: any) => t.outcomeStatus === 'EXPIRED').length;
      const unresolved = trades.filter((t: any) => t.outcomeStatus === 'UNRESOLVED').length;
      const resolved = tp + be + sl;
      const wr = resolved > 0 ? (((tp + be) / resolved) * 100).toFixed(1) + '%' : 'N/A';
      const symNetR = (tp * 2.0) + (be * 0.5) - (sl * 1.0);

      totalCandidates += trades.length;
      totalTp += tp;
      totalBe += be;
      totalSl += sl;
      totalExpired += expired;
      totalUnresolved += unresolved;
      netR += symNetR;

      summaryRows.push({
        symbol,
        cohort: universeCohort(symbol as any),
        steps: session.replayStepCount,
        candidates: trades.length,
        takeProfit: tp,
        breakEven: be,
        stopLoss: sl,
        expired,
        unresolved,
        winRate: wr,
        netR: symNetR.toFixed(1) + 'R',
      });
    } else {
      console.error(`[1YearParallelReplay] Symbol ${symbol} failed:`, res.reason);
      summaryRows.push({
        symbol,
        cohort: universeCohort(symbol as any),
        error: String(res.reason),
      });
    }
  }

  const finalReport = {
    reportVersion: 1,
    timeframe: '1_YEAR (2025-10-10 to 2026-10-10)',
    model: 'Begonya 0.0 CE + Dynamic Buffer + Reaction Shield + Kill Zone + HTF Alignment',
    symbols: summaryRows,
    aggregate: {
      totalSymbols: SYMBOLS.length,
      totalCandidates,
      totalTakeProfit: totalTp,
      totalBreakEven: totalBe,
      totalStopLoss: totalSl,
      totalExpired,
      totalUnresolved,
      resolvedTrades: totalTp + totalBe + totalSl,
      resolvedWinRate: (totalTp + totalBe + totalSl) > 0
        ? (((totalTp + totalBe) / (totalTp + totalBe + totalSl)) * 100).toFixed(1) + '%'
        : '0.0%',
      netR: (netR >= 0 ? '+' : '') + netR.toFixed(1) + 'R',
      executionDurationSeconds: durationSec,
    },
  };

  const reportPath = path.join(OUT_DIR, 'historical-market-replay-1year-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(finalReport, null, 2), 'utf8');

  console.log('================================================================');
  console.log('🌺 CLT 1 YILLIK REPLAY SONUÇLARI (Begonya 0.0 CE Modeli) 🌺');
  console.log('================================================================');
  console.log(JSON.stringify(finalReport.aggregate, null, 2));
  console.log('\nSymbol Breakdown:');
  console.table(summaryRows);
}

main().catch(err => {
  console.error('[1YearParallelReplay] Fatal error:', err);
  process.exit(1);
});
