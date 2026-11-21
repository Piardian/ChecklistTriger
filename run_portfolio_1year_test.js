const fs = require('fs');
const path = require('path');

const SWING_ROOT = 'C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core';
const { runHistoricalMarketReplay } = require(path.join(SWING_ROOT, 'dist/src/historicalMarketReplay'));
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

function readCandles(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

console.log('================================================================');
console.log('STARTING DETERMINISTIC 1-YEAR 9-SYMBOL BACKTEST (CHECKLIST TRIGGER)');
console.log('Conditions: STOP_LOSS_FIRST Intra-bar Resolution, Limit Midpoint Entry, Real 1-Year Data');
console.log('================================================================\n');

const results = [];
let portfolioCandidates = 0;
let portfolioTrades = 0;
let portfolioTP = 0;
let portfolioSL = 0;
let portfolioBE = 0;
let portfolioExpired = 0;
let portfolioNetR = 0.0;

for (const symbol of SYMBOLS) {
  const f15 = path.join(DATA_DIR, `${symbol}_15m.json`);
  const f1h = path.join(DATA_DIR, `${symbol}_1h.json`);
  const f4h = path.join(DATA_DIR, `${symbol}_4h.json`);

  if (!fs.existsSync(f15) || !fs.existsSync(f1h) || !fs.existsSync(f4h)) {
    console.log(`[SKIP] Missing data for ${symbol}`);
    continue;
  }

  const candles15m = readCandles(f15);
  const candles1h = readCandles(f1h);
  const candles4h = readCandles(f4h);

  const session = runHistoricalMarketReplay(
    { symbol, candles15m, candles1h, candles4h },
    {
      respectMarketWindow: true,
      respectKillzone: false, // 24/7 testing so crypto and commodities get full fair chance
      recordEvidence: false,
      outcomeOptions: {
        entryMode: 'midpoint',
        targetRMultiple: 2.0,
        breakEvenTriggerR: 1.0,
      }
    }
  );

  let symTP = 0;
  let symSL = 0;
  let symBE = 0;
  let symExpired = 0;
  let symNetR = 0.0;
  const tradeDetails = [];

  for (const t of session.trades) {
    if (t.outcomeStatus === 'TAKE_PROFIT') {
      symTP++;
      symNetR += 2.0;
    } else if (t.outcomeStatus === 'STOP_LOSS') {
      symSL++;
      symNetR -= 1.0;
    } else if (t.outcomeStatus === 'BREAK_EVEN') {
      symBE++;
    } else if (t.outcomeStatus === 'EXPIRED') {
      symExpired++;
    }
    tradeDetails.push({
      date: new Date(t.detectedTimestamp).toISOString().split('T')[0],
      direction: t.direction,
      status: t.outcomeStatus,
      grade: t.grade,
      score: t.score,
      rr: t.rrAchieved
    });
  }

  portfolioCandidates += session.candidateCount;
  portfolioTrades += (symTP + symSL + symBE);
  portfolioTP += symTP;
  portfolioSL += symSL;
  portfolioBE += symBE;
  portfolioExpired += symExpired;
  portfolioNetR += symNetR;

  const winRate = (symTP + symSL) > 0 ? ((symTP / (symTP + symSL)) * 100).toFixed(1) + '%' : 'N/A';

  results.push({
    symbol,
    bars: candles15m.length,
    candidates: session.candidateCount,
    filledTrades: symTP + symSL + symBE,
    tp: symTP,
    sl: symSL,
    be: symBE,
    expired: symExpired,
    winRate,
    netR: symNetR.toFixed(2) + 'R',
    trades: tradeDetails
  });

  console.log(`[${symbol}] Candidates: ${session.candidateCount} | Filled: ${symTP + symSL + symBE} (TP: ${symTP}, SL: ${symSL}, BE: ${symBE}, Expired: ${symExpired}) | WinRate: ${winRate} | Net R: ${symNetR.toFixed(2)}R`);
}

console.log('\n================================================================');
console.log('PORTFOLIO 1-YEAR TOTAL SUMMARY:');
console.log(`Total Candidates: ${portfolioCandidates}`);
console.log(`Total Filled Trades: ${portfolioTrades} (TP: ${portfolioTP}, SL: ${portfolioSL}, BE: ${portfolioBE}, Expired: ${portfolioExpired})`);
const portWR = (portfolioTP + portfolioSL) > 0 ? ((portfolioTP / (portfolioTP + portfolioSL)) * 100).toFixed(1) + '%' : 'N/A';
console.log(`Portfolio Win Rate: ${portWR}`);
console.log(`Portfolio Net R: ${portfolioNetR.toFixed(2)}R`);
console.log('================================================================');

fs.writeFileSync(
  path.join(SWING_ROOT, 'portfolio_1year_results.json'),
  JSON.stringify({ summary: { portfolioCandidates, portfolioTrades, portfolioTP, portfolioSL, portfolioBE, portfolioExpired, portWR, portfolioNetR }, results }, null, 2),
  'utf8'
);
