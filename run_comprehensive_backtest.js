const fs = require('fs');
const path = require('path');
const child_process = require('child_process');

const SYMBOLS = ['BTCUSD', 'ETHUSD', 'SOLUSD', 'LTCUSD', 'EURUSD', 'GBPUSD', 'XAUUSD', 'USDJPY', 'USDCAD'];
const DATA_DIR = path.resolve('data', 'replay_1year');

const periodArg = process.argv.find(a => a.startsWith('--period='))?.split('=')[1] || '1m';
const maxConcurrency = 3; // Keep CPU healthy and responsive

const END_TS = new Date('2026-10-10T04:15:00.000Z').getTime();
let START_TS;
let periodName;

if (periodArg === '3m') {
  START_TS = new Date('2026-07-10T04:15:00.000Z').getTime();
  periodName = '3-Month (2026-07-10 to 2026-10-10)';
} else if (periodArg === '1y') {
  START_TS = new Date('2025-10-10T04:30:00.000Z').getTime();
  periodName = '1-Year (2025-10-10 to 2026-10-10)';
} else {
  START_TS = new Date('2026-09-10T04:15:00.000Z').getTime();
  periodName = '1-Month (2026-09-10 to 2026-10-10)';
}

const OUT_DIR = path.resolve('evidence', `replay_${periodArg}`);
fs.mkdirSync(OUT_DIR, { recursive: true });

console.log('================================================================');
console.log(`[Backtest Runner] Running Period: ${periodName}`);
console.log(`[Backtest Runner] Symbols: ${SYMBOLS.join(', ')}`);
console.log(`[Backtest Runner] Concurrency Limit: ${maxConcurrency} workers`);
console.log(`[Backtest Runner] Worker Script: dist/server/replaySymbolWorker.js`);
console.log('================================================================\n');

function runSymbol(symbol) {
  return new Promise((resolve, reject) => {
    const workerScript = path.resolve('dist', 'server', 'replaySymbolWorker.js');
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
        cwd: path.resolve(__dirname),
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

    child.on('error', err => reject(err));
  });
}

// Simple worker pool
async function runAll() {
  const t0 = Date.now();
  const queue = [...SYMBOLS];
  const results = {};

  async function worker() {
    while (queue.length > 0) {
      const sym = queue.shift();
      try {
        const session = await runSymbol(sym);
        results[sym] = session;
      } catch (err) {
        console.error(`Failed to process ${sym}:`, err.message);
      }
    }
  }

  const workers = Array.from({ length: Math.min(maxConcurrency, SYMBOLS.length) }, () => worker());
  await Promise.all(workers);

  const durationSec = Math.round((Date.now() - t0) / 1000);
  console.log(`\n================================================================`);
  console.log(`[Backtest Runner] All symbols completed in ${durationSec}s!`);
  console.log(`================================================================\n`);

  const summary = [];
  let totalCandidates = 0;
  let totalTrades = 0;
  let totalTp = 0;
  let totalBe = 0;
  let totalSl = 0;
  let totalExpired = 0;
  let totalUnres = 0;
  let totalNetR = 0;

  for (const sym of SYMBOLS) {
    const session = results[sym];
    if (!session) continue;

    const trades = session.trades || [];
    const tp = trades.filter(t => t.outcomeStatus === 'TAKE_PROFIT').length;
    const be = trades.filter(t => t.outcomeStatus === 'BREAK_EVEN').length;
    const sl = trades.filter(t => t.outcomeStatus === 'STOP_LOSS').length;
    const exp = trades.filter(t => t.outcomeStatus === 'EXPIRED').length;
    const unres = trades.filter(t => t.outcomeStatus === 'UNRESOLVED').length;

    const resolved = tp + be + sl;
    const winRate = resolved > 0 ? (((tp + be) / resolved) * 100).toFixed(1) + '%' : 'N/A';
    const pureWinRate = (tp + sl) > 0 ? ((tp / (tp + sl)) * 100).toFixed(1) + '%' : 'N/A';
    const netR = (tp * 2.0) + (be * 0.5) - (sl * 1.0);

    totalCandidates += session.candidateCount || trades.length;
    totalTrades += trades.length;
    totalTp += tp;
    totalBe += be;
    totalSl += sl;
    totalExpired += exp;
    totalUnres += unres;
    totalNetR += netR;

    summary.push({
      Symbol: sym,
      Candidates: session.candidateCount || trades.length,
      Trades: trades.length,
      TP: tp,
      BE: be,
      SL: sl,
      Expired: exp,
      Unres: unres,
      'WinRate (w/ BE)': winRate,
      'Pure WinRate': pureWinRate,
      'Net R': (netR >= 0 ? '+' : '') + netR.toFixed(1) + 'R',
    });
  }

  console.table(summary);

  const totalResolved = totalTp + totalBe + totalSl;
  const aggWinRate = totalResolved > 0 ? (((totalTp + totalBe) / totalResolved) * 100).toFixed(1) + '%' : 'N/A';
  const aggPureWinRate = (totalTp + totalSl) > 0 ? ((totalTp / (totalTp + totalSl)) * 100).toFixed(1) + '%' : 'N/A';
  const profitFactor = (totalSl * 1.0) > 0 ? (((totalTp * 2.0) + (totalBe * 0.5)) / (totalSl * 1.0)).toFixed(2) : 'Inf';

  console.log(`\n--- Aggregate Portfolio Results (${periodName}) ---`);
  console.log(`Total Candidates: ${totalCandidates}`);
  console.log(`Total Executed Trades: ${totalTrades}`);
  console.log(`Take Profit (TP): ${totalTp} (+${(totalTp * 2).toFixed(1)}R)`);
  console.log(`Break Even (BE): ${totalBe} (+${(totalBe * 0.5).toFixed(1)}R)`);
  console.log(`Stop Loss (SL): ${totalSl} (-${(totalSl * 1.0).toFixed(1)}R)`);
  console.log(`Expired / No Fill: ${totalExpired}`);
  console.log(`Unresolved / Open: ${totalUnres}`);
  console.log(`Win Rate (including BE): ${aggWinRate}`);
  console.log(`Pure Win Rate (TP / (TP+SL)): ${aggPureWinRate}`);
  console.log(`Profit Factor: ${profitFactor}`);
  console.log(`NET PORTFOLIO R: ${(totalNetR >= 0 ? '+' : '') + totalNetR.toFixed(1)}R`);

  // Save report JSON
  const reportPath = path.join(OUT_DIR, `summary_${periodArg}.json`);
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        period: periodName,
        durationSec,
        totalCandidates,
        totalTrades,
        totalTp,
        totalBe,
        totalSl,
        totalExpired,
        totalUnres,
        aggWinRate,
        aggPureWinRate,
        profitFactor,
        netR: totalNetR,
        table: summary,
      },
      null,
      2
    )
  );
  console.log(`\nSummary saved to: ${reportPath}`);
}

runAll().catch(err => {
  console.error('Fatal error during backtest:', err);
  process.exit(1);
});
