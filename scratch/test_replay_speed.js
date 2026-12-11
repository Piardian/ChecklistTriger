const fs = require('fs');
const path = require('path');
require('dotenv').config();

const { runHistoricalMarketReplay } = require('./dist/src/historicalMarketReplay.js');

function testSpeed() {
  const symbol = 'EURUSD';
  console.log(`Loading dataset for ${symbol}...`);
  const c15 = JSON.parse(fs.readFileSync(`data/replay_1year/${symbol}_15m.json`, 'utf8'));
  const c1h = JSON.parse(fs.readFileSync(`data/replay_1year/${symbol}_1h.json`, 'utf8'));
  const c4h = JSON.parse(fs.readFileSync(`data/replay_1year/${symbol}_4h.json`, 'utf8'));

  const dataset = {
    symbol,
    candles15m: c15,
    candles1h: c1h,
    candles4h: c4h,
  };

  // 1 month test: 2026-09-10 to 2026-10-10
  const startedTimestamp = new Date('2026-09-10T00:00:00Z').getTime();
  const finishedTimestamp = new Date('2026-10-10T23:59:59Z').getTime();

  console.log(`Running 1-month replay for ${symbol}...`);
  const t0 = Date.now();
  const session = runHistoricalMarketReplay(dataset, {
    startedTimestamp,
    finishedTimestamp,
    respectMarketWindow: true,
    respectKillzone: true,
    recordEvidence: false
  });
  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`Replay completed in ${elapsed}s!`);
  console.log(`Replay steps: ${session.replayStepCount}, Candidates: ${session.candidateCount}, Trades: ${session.trades.length}`);
  console.log(`Skipped Killzone: ${session.skippedKillzoneSteps}, Skipped MarketWindow: ${session.skippedMarketWindowSteps}`);
  
  session.trades.forEach(t => {
    console.log(`- Trade ${t.symbol} ${t.direction} at ${new Date(t.detectedTimestamp).toISOString()} -> Outcome: ${t.outcomeStatus}, RR: ${t.rrAchieved}, Grade: ${t.grade}`);
  });
}

testSpeed();
