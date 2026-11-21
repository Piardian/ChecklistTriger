const fs = require('fs');
const path = require('path');
const { runHistoricalMarketReplay } = require('./dist/src/historicalMarketReplay');

const symbol = 'EURUSD';
const dataDir = path.resolve('data', 'replay_1year');
const file15m = path.join(dataDir, symbol + '_15m.json');
const file1h = path.join(dataDir, symbol + '_1h.json');
const file4h = path.join(dataDir, symbol + '_4h.json');

const candles15m = JSON.parse(fs.readFileSync(file15m, 'utf8'));
const candles1h = JSON.parse(fs.readFileSync(file1h, 'utf8'));
const candles4h = JSON.parse(fs.readFileSync(file4h, 'utf8'));

const end = new Date('2026-10-10T04:15:00.000Z').getTime();
const start1m = new Date('2026-09-11T00:00:00.000Z').getTime();

console.log('Testing 1M start timestamp:', start1m, 'end:', end);
const sess1m = runHistoricalMarketReplay(
  { symbol, candles15m, candles1h, candles4h },
  { startedTimestamp: start1m, finishedTimestamp: end, respectMarketWindow: true, respectKillzone: true }
);
console.log('1M trades count:', sess1m.trades.length);
