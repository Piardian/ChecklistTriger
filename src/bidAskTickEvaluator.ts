import type { Candle } from './types';
import { isSliceThroughCandle } from './entryMechanics';
export interface BidAskQuote { readonly timestampMs:number; readonly bid:number; readonly ask:number; }
export interface BidAskPlan { readonly entryPrice:number; readonly stopPrice:number; readonly targetPrice:number; readonly riskDistance:number; readonly entryWindowBars:number; readonly maxHoldBars:number; }
export interface BidAskTickEvaluationInput {
 readonly direction:'long'|'short'; readonly zoneLow:number; readonly zoneHigh:number; readonly startTimestamp:number;
 readonly plan:BidAskPlan; readonly candles15m:readonly Candle[]; readonly quotes:readonly BidAskQuote[];
 readonly requireReaction:boolean; readonly targetFillPolicy:'touch_at_limit';
}
export interface BidAskTickEvaluationResult {
 readonly status:'WAITING_ENTRY'|'OPEN'|'COMPLETED'|'CANCELLED'; readonly reason:string;
 readonly entryTimestamp:number|null; readonly entryPrice:number|null; readonly exitTimestamp:number|null;
 readonly exitPrice:number|null; readonly rr:number|null; readonly evaluatedBars:number;
 readonly quoteCount:number; readonly rejectedReactionBars:number;
}
const BAR_MS=900_000;
const validQuote=(q:BidAskQuote)=>Number.isSafeInteger(q.timestampMs)&&Number.isFinite(q.bid)&&Number.isFinite(q.ask)&&q.bid>0&&q.ask>=q.bid;
const isWeekend=(ts:number)=>[0,6].includes(new Date(ts).getUTCDay());
function makeResult(status:BidAskTickEvaluationResult['status'],reason:string,entry:BidAskQuote|null,entryPrice:number|null,exit:BidAskQuote|null,exitPrice:number|null,rr:number|null,evaluatedBars:number,quoteCount:number,rejectedReactionBars:number):BidAskTickEvaluationResult{
 return {status,reason,entryTimestamp:entry?.timestampMs??null,entryPrice,exitTimestamp:exit?.timestampMs??null,exitPrice,rr,evaluatedBars,quoteCount,rejectedReactionBars};
}
/** Research-only chronological quote evaluator. Input arrays must already be ordered. */
export function evaluateBidAskTicks(input:BidAskTickEvaluationInput):BidAskTickEvaluationResult{
 const {direction,plan}=input;
 if(![plan.entryPrice,plan.stopPrice,plan.targetPrice,plan.riskDistance,input.startTimestamp,input.zoneLow,input.zoneHigh].every(Number.isFinite)||
 plan.riskDistance<=0||!Number.isInteger(plan.entryWindowBars)||!Number.isInteger(plan.maxHoldBars)||plan.entryWindowBars<1||plan.maxHoldBars<1||input.zoneLow>input.zoneHigh) throw new RangeError('Invalid tick-evaluation plan or zone');
 if(input.targetFillPolicy!=='touch_at_limit') throw new Error('Unsupported target fill policy');
 for(let i=0;i<input.quotes.length;i++){const q=input.quotes[i];if(!validQuote(q))throw new Error(`Invalid BID/ASK quote at index ${i}`);if(i&&q.timestampMs<input.quotes[i-1].timestampMs)throw new Error(`Out-of-order BID/ASK quote at index ${i}`);}
 for(let i=0;i<input.candles15m.length;i++){const c=input.candles15m[i];if(![c.timestamp,c.open,c.high,c.low,c.close].every(Number.isFinite)||c.high<c.low||c.timestamp%BAR_MS!==0)throw new Error(`Invalid M15 candle at index ${i}`);if(i&&c.timestamp<=input.candles15m[i-1].timestamp)throw new Error(`M15 candles are not strictly chronological at index ${i}`);}
 const bars=input.candles15m.filter(c=>c.timestamp>input.startTimestamp), quotes=input.quotes;
 let qi=0,evaluatedBars=0,processedQuotes=0,rejectedReactionBars=0;
 let entry:BidAskQuote|null=null,entryPrice:number|null=null,entryBar=-1,entryQuoteIndex=-1;
 // Preserve existing midpoint pre-entry invalidation and reaction-filter semantics.
 for(let bi=0;bi<bars.length&&evaluatedBars<plan.entryWindowBars;bi++){
  const bar=bars[bi];if(isWeekend(bar.timestamp))continue;evaluatedBars++;
  const invalid=direction==='long'?(bar.open<=plan.stopPrice||(bar.low<=plan.stopPrice&&bar.open<plan.entryPrice)):(bar.open>=plan.stopPrice||(bar.high>=plan.stopPrice&&bar.open>plan.entryPrice));
  if(invalid)return makeResult('CANCELLED','PRE_ENTRY_STOP_INVALIDATION',null,null,null,null,null,evaluatedBars,processedQuotes,rejectedReactionBars);
  if(input.requireReaction&&isSliceThroughCandle(direction,bar,input.zoneLow,input.zoneHigh)){rejectedReactionBars++;continue;}
  const end=bar.timestamp+BAR_MS;while(qi<quotes.length&&quotes[qi].timestampMs<bar.timestamp)qi++;
  while(qi<quotes.length&&quotes[qi].timestampMs<end){const q=quotes[qi],idx=qi++;if(q.timestampMs<=input.startTimestamp)continue;processedQuotes++;const side=direction==='long'?q.ask:q.bid;if(direction==='long'?side<=plan.entryPrice:side>=plan.entryPrice){entry=q;entryPrice=side;entryBar=bi;entryQuoteIndex=idx;break;}}
  if(entry)break;
 }
 if(!entry||entryPrice===null){const expired=evaluatedBars>=plan.entryWindowBars;return makeResult(expired?'COMPLETED':'WAITING_ENTRY',expired?'ENTRY_WINDOW_EXPIRED':'NO_EXECUTABLE_ENTRY',null,null,null,null,null,evaluatedBars,processedQuotes,rejectedReactionBars);}
 const exitSide=(q:BidAskQuote)=>direction==='long'?q.bid:q.ask;
 const calcR=(price:number)=>(direction==='long'?price-entryPrice!:entryPrice!-price)/plan.riskDistance;
 // Count completed M15 bars AFTER the entry bar, excluding weekends like the legacy engine.
 let completedHoldBars=0,lastCountedBar=bars[entryBar].timestamp,lastQuote:BidAskQuote|null=null,lastExit:number|null=null;
 let activeHoldBar=-1;
 for(let i=entryQuoteIndex+1;i<quotes.length;i++){
  const q=quotes[i];if(q.timestampMs<=entry.timestampMs)continue;
  // Advance across actual supplied bars only; missing bars are not synthesized.
  while(activeHoldBar+1<bars.length&&q.timestampMs>=bars[activeHoldBar+1].timestamp+BAR_MS)activeHoldBar++;
  const current=bars.findIndex((b,index)=>index>entryBar&&q.timestampMs>=b.timestamp&&q.timestampMs<b.timestamp+BAR_MS);
  if(current<0)continue;
  if(current!==lastCountedBar){lastCountedBar=current;const c=bars[current];if(!isWeekend(c.timestamp))completedHoldBars++;}
  const px=exitSide(q);lastQuote=q;lastExit=px;
  if(direction==='long'?px<=plan.stopPrice:px>=plan.stopPrice)return makeResult('COMPLETED','STOP_MARKET_FIRST_EXECUTABLE_QUOTE',entry,entryPrice,q,px,calcR(px),evaluatedBars,processedQuotes+(i-entryQuoteIndex),rejectedReactionBars);
  if(direction==='long'?px>=plan.targetPrice:px<=plan.targetPrice)return makeResult('COMPLETED','TARGET_TOUCH_LIMIT_PROXY',entry,entryPrice,q,plan.targetPrice,calcR(plan.targetPrice),evaluatedBars,processedQuotes+(i-entryQuoteIndex),rejectedReactionBars);
  if(completedHoldBars>=plan.maxHoldBars)return makeResult('COMPLETED','MAX_HOLD_MARK_TO_LAST_EXECUTABLE_QUOTE',entry,entryPrice,q,px,calcR(px),evaluatedBars,processedQuotes+(i-entryQuoteIndex),rejectedReactionBars);
 }
 return makeResult('OPEN',lastQuote?'QUOTE_STREAM_ENDED_WITH_OPEN_POSITION':'ENTRY_FILLED_NO_SUBSEQUENT_QUOTES',entry,entryPrice,null,null,null,evaluatedBars,processedQuotes+Math.max(0,quotes.length-entryQuoteIndex-1),rejectedReactionBars);
}
