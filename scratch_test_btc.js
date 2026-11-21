const fs = require('fs');
const path = require('path');

const SWING_ROOT = 'C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core';
const { runHistoricalMarketReplay } = require(path.join(SWING_ROOT, 'dist/src/historicalMarketReplay'));

const DATA_DIR = path.join(SWING_ROOT, 'data/replay_1year');
const symbol = 'BTCUSD';

function readCandles(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

console.log(`[Diagnostic] Loading data for ${symbol}...`);
const candles15m = readCandles(path.join(DATA_DIR, `${symbol}_15m.json`));
const candles1h = readCandles(path.join(DATA_DIR, `${symbol}_1h.json`));
const candles4h = readCandles(path.join(DATA_DIR, `${symbol}_4h.json`));

console.log(`Candles loaded: 15m=${candles15m.length}, 1h=${candles1h.length}, 4h=${candles4h.length}`);

// Test with killzone and market window disabled first, to see RAW signal count!
console.log('--- TEST 1: Replay with NO Killzone filter (24/7 raw SMC) ---');
const sessionRaw = runHistoricalMarketReplay(
  { symbol, candles15m, candles1h, candles4h },
  {
    respectMarketWindow: false,
    respectKillzone: false,
    recordEvidence: false,
    outcomeOptions: {
      entryMode: 'midpoint',
      targetRMultiple: 2.0,
      breakEvenTriggerR: 1.0,
    }
  }
);

console.log(`Raw Results -> StepCount: ${sessionRaw.replayStepCount}, Candidates: ${sessionRaw.candidateCount}, Trades: ${sessionRaw.trades.length}`);
if (sessionRaw.trades.length > 0) {
  const outcomes = {};
  let netR = 0;
  for (const t of sessionRaw.trades) {
    outcomes[t.outcomeStatus] = (outcomes[t.outcomeStatus] || 0) + 1;
    if (t.outcomeStatus === 'TAKE_PROFIT') netR += 2.0;
    else if (t.outcomeStatus === 'STOP_LOSS') netR -= 1.0;
  }
  console.log('Outcomes:', outcomes);
  console.log(`Simple Net R: ${netR.toFixed(2)}R`);
}

// Test with Killzone enabled
console.log('\n--- TEST 2: Replay with Killzone enabled ---');
const sessionKz = runHistoricalMarketReplay(
  { symbol, candles15m, candles1h, candles4h },
  {
    respectMarketWindow: true,
    respectKillzone: true,
    recordEvidence: false,
    outcomeOptions: {
      entryMode: 'midpoint',
      targetRMultiple: 2.0,
      breakEvenTriggerR: 1.0,
    }
  }
);
console.log(`Killzone Results -> StepCount: ${sessionKz.replayStepCount}, Candidates: ${sessionKz.candidateCount}, Trades: ${sessionKz.trades.length}`);
