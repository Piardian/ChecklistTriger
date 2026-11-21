const fs = require('fs');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const SWING_ROOT = 'C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core';
const DATA_DIR = path.join(SWING_ROOT, 'data/replay_1year');

const SYMBOLS = [
  'BTCUSD',
  'ETHUSD',
  'SOLUSD',
  'LTCUSD',
  'EURUSD',
  'GBPUSD',
  'XAUUSD',
  'USDJPY',
  'USDCAD'
];

if (!isMainThread) {
  // Worker Thread execution
  const { symbol } = workerData;
  const { runHistoricalMarketReplay } = require(path.join(SWING_ROOT, 'dist/src/historicalMarketReplay'));
  
  const f15 = path.join(DATA_DIR, `${symbol}_15m.json`);
  const f1h = path.join(DATA_DIR, `${symbol}_1h.json`);
  const f4h = path.join(DATA_DIR, `${symbol}_4h.json`);

  if (!fs.existsSync(f15) || !fs.existsSync(f1h) || !fs.existsSync(f4h)) {
    parentPort.postMessage({ error: `Missing data for ${symbol}`, symbol });
    process.exit(0);
  }

  const candles15m = JSON.parse(fs.readFileSync(f15, 'utf8'));
  const candles1h = JSON.parse(fs.readFileSync(f1h, 'utf8'));
  const candles4h = JSON.parse(fs.readFileSync(f4h, 'utf8'));

  const session = runHistoricalMarketReplay(
    { symbol, candles15m, candles1h, candles4h },
    {
      respectMarketWindow: true,
      respectKillzone: false,
      recordEvidence: false,
      outcomeOptions: {
        entryMode: 'midpoint',
        targetRMultiple: 2.0,
        breakEvenTriggerR: 1.0,
      }
    }
  );

  let tp = 0, sl = 0, be = 0, exp = 0, netR = 0;
  for (const t of session.trades) {
    if (t.outcomeStatus === 'TAKE_PROFIT') { tp++; netR += 2.0; }
    else if (t.outcomeStatus === 'STOP_LOSS') { sl++; netR -= 1.0; }
    else if (t.outcomeStatus === 'BREAK_EVEN') { be++; }
    else if (t.outcomeStatus === 'EXPIRED') { exp++; }
  }

  parentPort.postMessage({
    symbol,
    bars: candles15m.length,
    candidates: session.candidateCount,
    filled: tp + sl + be,
    tp, sl, be, exp,
    netR,
    trades: session.trades
  });
  process.exit(0);
}

// Main Thread
console.log('================================================================');
console.log(`LAUNCHING 9 WORKERS IN PARALLEL FOR 1-YEAR BACKTEST...`);
console.log('================================================================');

let completed = 0;
const results = [];
let totalCandidates = 0, totalFilled = 0, totalTP = 0, totalSL = 0, totalBE = 0, totalExp = 0, totalNetR = 0;

for (const symbol of SYMBOLS) {
  const worker = new Worker(__filename, { workerData: { symbol } });
  
  worker.on('message', msg => {
    if (msg.error) {
      console.log(`[${symbol}] ERROR: ${msg.error}`);
    } else {
      results.push(msg);
      totalCandidates += msg.candidates;
      totalFilled += msg.filled;
      totalTP += msg.tp;
      totalSL += msg.sl;
      totalBE += msg.be;
      totalExp += msg.exp;
      totalNetR += msg.netR;
      const wr = (msg.tp + msg.sl) > 0 ? ((msg.tp / (msg.tp + msg.sl)) * 100).toFixed(1) + '%' : 'N/A';
      console.log(`[DONE ${msg.symbol}] Candidates: ${msg.candidates} | Filled: ${msg.filled} (TP: ${msg.tp}, SL: ${msg.sl}, BE: ${msg.be}, Exp: ${msg.exp}) | WR: ${wr} | Net: ${msg.netR.toFixed(2)}R`);
    }
  });

  worker.on('error', err => console.error(`[WORKER ERROR ${symbol}]`, err));
  
  worker.on('exit', () => {
    completed++;
    if (completed === SYMBOLS.length) {
      console.log('\n================================================================');
      console.log('ALL 9 SYMBOLS COMPLETED (FULL 1-YEAR RESULTS):');
      console.log(`Total Candidates: ${totalCandidates}`);
      console.log(`Total Filled Trades: ${totalFilled} (TP: ${totalTP}, SL: ${totalSL}, BE: ${totalBE}, Expired: ${totalExp})`);
      const portWR = (totalTP + totalSL) > 0 ? ((totalTP / (totalTP + totalSL)) * 100).toFixed(1) + '%' : 'N/A';
      console.log(`Portfolio Win Rate: ${portWR}`);
      console.log(`Portfolio Net R: ${totalNetR.toFixed(2)}R`);
      console.log('================================================================');
      
      fs.writeFileSync(
        path.join(SWING_ROOT, 'portfolio_1year_parallel_results.json'),
        JSON.stringify({ summary: { totalCandidates, totalFilled, totalTP, totalSL, totalBE, totalExp, portWR, totalNetR }, results }, null, 2),
        'utf8'
      );
    }
  });
}
