const fs = require('fs');
const path = require('path');
const { runPipeline } = require('./dist/server/pipeline');
const { evaluateKillzoneFilter } = require('./dist/server/killzone');

class FastCandleStore {
  constructor() { this.c15m = []; this.c1h = []; this.c4h = []; this.c1m = []; }
  set(c15m, c1h, c4h, c1m) { this.c15m = c15m; this.c1h = c1h; this.c4h = c4h; this.c1m = c1m; }
  getCandles(_s, tf) {
    if (tf === '15m') return this.c15m;
    if (tf === '1h') return this.c1h;
    if (tf === '4h') return this.c4h;
    if (tf === '1m') return this.c1m;
    return [];
  }
}

class FastNotifiedStore {
  constructor() { this.keys = new Set(); }
  hasBeenNotified(k) { return this.keys.has(k); }
  hasDurablyBeenNotified(k) { return this.keys.has(k); }
  markAsNotified(k) { this.keys.add(k); }
  reservePending(arr) {
    for (const k of arr) { if (this.keys.has(k)) return false; this.keys.add(k); }
    return true;
  }
  hasImpulseOrNewerBeenNotified(sym, breakTs) { return false; }
}

const sym = 'EURUSD';
let f15 = path.resolve('data', 'replay_1year', sym + '_15m.json');
let f1h = path.resolve('data', 'replay_1year', sym + '_1h.json');
let f4h = path.resolve('data', 'replay_1year', sym + '_4h.json');

const all15mRaw = JSON.parse(fs.readFileSync(f15, 'utf8'));
const all1hRaw = JSON.parse(fs.readFileSync(f1h, 'utf8'));
const all4hRaw = JSON.parse(fs.readFileSync(f4h, 'utf8'));

const startTimestamp = new Date('2026-09-11T00:00:00Z').getTime();
const endTimestamp = new Date('2026-10-11T23:59:59Z').getTime();

const all15m = all15mRaw.filter(c => c.timestamp >= startTimestamp - 7 * 86400000 && c.timestamp <= endTimestamp);
const all1h = all1hRaw.filter(c => c.timestamp <= endTimestamp);
const all4h = all4hRaw.filter(c => c.timestamp <= endTimestamp);

const store = new FastCandleStore();
const notified = new FastNotifiedStore();

console.log('Testing first 50 killzone bars in September 2026...');
let p1h = 0, p4h = 0;
let tested = 0;

for (let i = 100; i < all15m.length - 15 && tested < 50; i++) {
  const c15 = all15m.slice(0, i + 1);
  const curTime = c15[c15.length - 1].timestamp;
  if (curTime < startTimestamp || curTime > endTimestamp) continue;

  const kz = evaluateKillzoneFilter(new Date(curTime));
  if (!kz.active) continue;

  while (p1h < all1h.length && all1h[p1h].timestamp <= curTime) p1h++;
  while (p4h < all4h.length && all4h[p4h].timestamp <= curTime) p4h++;

  const c1h = all1h.slice(0, p1h);
  const c4h = all4h.slice(0, p4h);

  store.set(c15, c1h, c4h, []);
  tested++;
  const candidates = runPipeline(sym, store, notified);
  if (candidates && candidates.length > 0) {
    console.log('Candidate at ' + new Date(curTime).toISOString() + ': ' + candidates[0].tradeDirection + ' grade: ' + candidates[0].gradeResult.grade);
  }
}
console.log('Tested ' + tested + ' bars in ' + sym);
