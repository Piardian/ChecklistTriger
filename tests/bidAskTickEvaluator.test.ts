import { evaluateBidAskTicks, BidAskTickEvaluationInput } from '../src/bidAskTickEvaluator';
const plan={entryPrice:100,stopPrice:98,targetPrice:104,riskDistance:2,entryWindowBars:4,maxHoldBars:2};
const candle={timestamp:900_000,open:101,high:103,low:99,close:101};
const shortCandle={timestamp:900_000,open:99.5,high:101.5,low:98.5,close:100};
const base=(direction:'long'|'short',quotes:BidAskTickEvaluationInput['quotes'],overrides:Partial<BidAskTickEvaluationInput>={}):BidAskTickEvaluationInput=>({
 direction,zoneLow:99,zoneHigh:101,startTimestamp:0,
 plan:direction==='long'?plan:{entryPrice:100,stopPrice:102,targetPrice:96,riskDistance:2,entryWindowBars:4,maxHoldBars:2},
 candles15m:[direction==='long'?candle:shortCandle],quotes,requireReaction:false,targetFillPolicy:'touch_at_limit',...overrides,
});
describe('evaluateBidAskTicks',()=>{
 test('includes the first M15 candle opening exactly at the detection boundary',()=>{
  const r=evaluateBidAskTicks(base('long',[
   {timestampMs:1_000_000,bid:99.9,ask:100},
  ],{startTimestamp:900_000,candles15m:[{...candle,timestamp:900_000}]}));
  expect(r.entryTimestamp).toBe(1_000_000);
  expect(r.entryPrice).toBe(100);
 });
 test('long entry requires ASK touch, not BID-only touch',()=>{
  expect(evaluateBidAskTicks(base('long',[{timestampMs:1_000_000,bid:99.9,ask:100.1}])).status).toBe('WAITING_ENTRY');
  expect(evaluateBidAskTicks(base('long',[{timestampMs:1_000_000,bid:99.8,ask:100}])).entryPrice).toBe(100);
 });
 test('short entry requires BID touch, not ASK-only touch',()=>{
  expect(evaluateBidAskTicks(base('short',[{timestampMs:1_000_000,bid:99.9,ask:100.1}])).status).toBe('WAITING_ENTRY');
  expect(evaluateBidAskTicks(base('short',[{timestampMs:1_000_000,bid:100,ask:100.2}])).entryPrice).toBe(100);
 });
 test('long stop is checked on BID, including after entry in the same candle',()=>{
  const r=evaluateBidAskTicks(base('long',[{timestampMs:1_000_000,bid:99.9,ask:100},{timestampMs:1_001_000,bid:97.8,ask:98}]));
  expect(r.reason).toBe('STOP_MARKET_FIRST_EXECUTABLE_QUOTE');expect(r.exitPrice).toBe(97.8);
 });
 test('short stop is checked on ASK',()=>{
  const r=evaluateBidAskTicks(base('short',[{timestampMs:1_000_000,bid:100,ask:100.1},{timestampMs:1_001_000,bid:101.8,ask:102.2}]));
  expect(r.exitPrice).toBe(102.2);
 });
 test('long target is checked on BID with explicit touch-limit proxy',()=>{
  const r=evaluateBidAskTicks(base('long',[{timestampMs:1_000_000,bid:99.9,ask:100},{timestampMs:1_001_000,bid:104,ask:104.1}]));
  expect(r.reason).toBe('TARGET_TOUCH_LIMIT_PROXY');expect(r.exitPrice).toBe(104);expect(r.rr).toBe(2);
 });
 test('normalizes R to the actual executable entry-to-stop distance when the limit fills better than midpoint',()=>{
  const r=evaluateBidAskTicks(base('long',[{timestampMs:1_000_000,bid:99.4,ask:99.5},{timestampMs:1_001_000,bid:104,ask:104.1}]));
  expect(r.reason).toBe('TARGET_TOUCH_LIMIT_PROXY');
  expect(r.entryPrice).toBe(99.5);
  expect(r.rr).toBeCloseTo(3,10); // (104 - 99.5) / (99.5 - 98)
 });
 test('short target is checked on ASK',()=>{
  const r=evaluateBidAskTicks(base('short',[{timestampMs:1_000_000,bid:100,ask:100.1},{timestampMs:1_001_000,bid:95.9,ask:96}]));
  expect(r.exitPrice).toBe(96);
 });
 test('wide spread can trigger an immediate executable-side stop at entry',()=>{
  const r=evaluateBidAskTicks(base('long',[{timestampMs:1_000_000,bid:97.9,ask:100}]));
  expect(r.reason).toBe('IMMEDIATE_SPREAD_STOP_AT_ENTRY');expect(r.rr).toBeLessThan(0);
 });
 test('max-hold reached without any quote remains OPEN, not fabricated as a fill',()=>{
  const candles=[candle,{timestamp:1_800_000,open:100,high:101,low:99,close:100},{timestamp:2_700_000,open:100,high:101,low:99,close:100}];
  const r=evaluateBidAskTicks(base('long',[{timestampMs:1_000_000,bid:99.9,ask:100}],{candles15m:candles}));
  expect(r.status).toBe('OPEN');expect(r.exitPrice).toBeNull();
 });
 test('legacy reaction slice cancels the pending entry when the midpoint entry level is touched',()=>{
  const sliced={timestamp:900_000,open:100.5,high:101,low:98,close:98.5};
  const r=evaluateBidAskTicks(base('long',[
   {timestampMs:1_000_000,bid:99.8,ask:100},
   {timestampMs:1_900_000,bid:96.8,ask:96.9},
  ],{candles15m:[sliced,{...candle,timestamp:1_800_000}],requireReaction:true}));
  expect(r.status).toBe('CANCELLED');expect(r.reason).toBe('ENTRY_REACTION_SLICE_THROUGH_ZONE');expect(r.rejectedReactionBars).toBe(1);expect(r.entryTimestamp).toBeNull();
 });
 test('reaction slice does not cancel when the legacy midpoint entry level was never touched',()=>{
  const sliced={timestamp:900_000,open:100.5,high:100.8,low:98.5,close:98.5};
  const next={timestamp:1_800_000,open:98,high:99,low:96,close:98};
  const alternatePlan={entryPrice:97,stopPrice:95,targetPrice:101,riskDistance:2,entryWindowBars:4,maxHoldBars:2};
  const r=evaluateBidAskTicks(base('long',[
   {timestampMs:1_900_000,bid:96.8,ask:97},
  ],{candles15m:[sliced,next],plan:alternatePlan,requireReaction:true}));
  expect(r.status).toBe('OPEN');expect(r.entryPrice).toBe(97);expect(r.rejectedReactionBars).toBe(0);
 });
 test('counts subsequent supplied market candles, not wall-clock quarters',()=>{
  const candles=[candle,{timestamp:1_800_000,open:100,high:101,low:99,close:100},{timestamp:2_700_000,open:100,high:101,low:99,close:100}];
  const r=evaluateBidAskTicks(base('long',[
   {timestampMs:1_000_000,bid:99.9,ask:100},
   {timestampMs:1_900_000,bid:101,ask:101.1},
   {timestampMs:2_800_000,bid:102,ask:102.1},
  ],{candles15m:candles}));
  expect(r.status).toBe('COMPLETED');expect(r.reason).toBe('MAX_HOLD_MARK_TO_LAST_EXECUTABLE_QUOTE');expect(r.exitTimestamp).toBe(2_800_000);
 });
 test('cancels pending entry when legacy midpoint stop invalidation fires',()=>{
  const invalid={timestamp:900_000,open:97.5,high:99,low:97,close:98};
  const r=evaluateBidAskTicks(base('long',[{timestampMs:1_000_000,bid:97.8,ask:97.9}],{candles15m:[invalid]}));
  expect(r.status).toBe('CANCELLED');expect(r.reason).toBe('PRE_ENTRY_STOP_INVALIDATION');
 });
 test('rejects out-of-order and crossed quotes',()=>{
  expect(()=>evaluateBidAskTicks(base('long',[{timestampMs:1_001_000,bid:100,ask:100.1},{timestampMs:1_000_000,bid:100,ask:100.1}]))).toThrow('Out-of-order');
  expect(()=>evaluateBidAskTicks(base('long',[{timestampMs:1_000_000,bid:101,ask:100.1}]))).toThrow('Invalid BID/ASK');
 });
 test('matches legacy expiry boundary: N eligible bars wait; N+1 expires',()=>{
  const bars=Array.from({length:4},(_,i)=>({...candle,timestamp:900_000+i*900_000}));
  const four=evaluateBidAskTicks(base('long',[],{candles15m:bars}));
  const five=evaluateBidAskTicks(base('long',[],{candles15m:[...bars,{...candle,timestamp:4_500_000}]}));
  expect(four.status).toBe('WAITING_ENTRY');expect(five.status).toBe('COMPLETED');expect(five.reason).toBe('ENTRY_WINDOW_EXPIRED');
 });
 test('rejects unordered M15 candles rather than sorting them silently',()=>{
  expect(()=>evaluateBidAskTicks(base('long',[],{candles15m:[{...candle,timestamp:1_800_000},candle]}))).toThrow('not strictly chronological');
 });
});
