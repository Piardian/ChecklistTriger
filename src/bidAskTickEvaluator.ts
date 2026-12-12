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
 if(direction==='long'&&!(plan.stopPrice<plan.entryPrice&&plan.targetPrice>plan.entryPrice))throw new RangeError('Invalid long stop/entry/target ordering');
 if(direction==='short'&&!(plan.targetPrice<plan.entryPrice&&plan.stopPrice>plan.entryPrice))throw new RangeError('Invalid short stop/entry/target ordering');
 for(let i=0;i<input.quotes.length;i++){const q=input.quotes[i];if(!validQuote(q))throw new Error(`Invalid BID/ASK quote at index ${i}`);if(i&&q.timestampMs<input.quotes[i-1].timestampMs)throw new Error(`Out-of-order BID/ASK quote at index ${i}`);}
 for(let i=0;i<input.candles15m.length;i++){const c=input.candles15m[i];if(![c.timestamp,c.open,c.high,c.low,c.close].every(Number.isFinite)||c.high<c.low||c.timestamp%BAR_MS!==0)throw new Error(`Invalid M15 candle at index ${i}`);if(i&&c.timestamp<=input.candles15m[i-1].timestamp)throw new Error(`M15 candles are not strictly chronological at index ${i}`);}
 const bars=input.candles15m.filter(c=>c.timestamp>=input.startTimestamp), quotes=input.quotes;
 let qi=0,evaluatedBars=0,processedQuotes=0,rejectedReactionBars=0;
 let entry:BidAskQuote|null=null,entryPrice:number|null=null,entryBar=-1,entryQuoteIndex=-1;
 // Preserve existing midpoint pre-entry invalidation and reaction-filter semantics.
 for(let bi=0;bi<bars.length&&evaluatedBars<plan.entryWindowBars;bi++){
  const bar=bars[bi];if(isWeekend(bar.timestamp))continue;evaluatedBars++;
  const invalid=direction==='long'?(bar.open<=plan.stopPrice||(bar.low<=plan.stopPrice&&bar.open<plan.entryPrice)):(bar.open>=plan.stopPrice||(bar.high>=plan.stopPrice&&bar.open>plan.entryPrice));
  if(invalid)return makeResult('CANCELLED','PRE_ENTRY_STOP_INVALIDATION',null,null,null,null,null,evaluatedBars,processedQuotes,rejectedReactionBars);
  const midpointEntryTouched=bar.low<=plan.entryPrice&&bar.high>=plan.entryPrice;
  if(midpointEntryTouched&&input.requireReaction&&isSliceThroughCandle(direction,bar,input.zoneLow,input.zoneHigh)){
   rejectedReactionBars++;
   return makeResult('CANCELLED','ENTRY_REACTION_SLICE_THROUGH_ZONE',null,null,null,null,null,evaluatedBars,processedQuotes,rejectedReactionBars);
  }
  const end=bar.timestamp+BAR_MS;while(qi<quotes.length&&quotes[qi].timestampMs<bar.timestamp)qi++;
  while(qi<quotes.length&&quotes[qi].timestampMs<end){const q=quotes[qi],idx=qi++;if(q.timestampMs<=input.startTimestamp)continue;processedQuotes++;const side=direction==='long'?q.ask:q.bid;if(direction==='long'?side<=plan.entryPrice:side>=plan.entryPrice){entry=q;entryPrice=side;entryBar=bi;entryQuoteIndex=idx;break;}}
  if(entry)break;
 }
 if(!entry||entryPrice===null){
  // Legacy evaluateOutcome expires only when it observes the candle AFTER the
  // final eligible entry-window candle. Exactly N candles is still WAITING_ENTRY.
  const hasExpirySentinel=bars.reduce((count,bar)=>count+(isWeekend(bar.timestamp)?0:1),0)>plan.entryWindowBars;
  return makeResult(hasExpirySentinel?'COMPLETED':'WAITING_ENTRY',
   hasExpirySentinel?'ENTRY_WINDOW_EXPIRED':'NO_EXECUTABLE_ENTRY',
   null,null,null,null,null,evaluatedBars,processedQuotes,rejectedReactionBars);
 }
 // Normalize R by the risk implied by the actual executable entry fill,
 // not by the midpoint reference used to construct the original plan. The
 // executable-side limit rule only permits fills at or better than the planned
 // entry; that changes the realized entry-to-stop distance, so the planned
 // midpoint riskDistance would misstate the realized R multiple.
 const actualRiskDistance=Math.abs(entryPrice-plan.stopPrice);
 if(!Number.isFinite(actualRiskDistance)||actualRiskDistance<=0)throw new Error('Invalid actual risk distance after BID/ASK entry fill');
 const exitSide=(q:BidAskQuote)=>direction==='long'?q.bid:q.ask;
 const calcR=(price:number)=>(direction==='long'?price-entryPrice!:entryPrice!-price)/actualRiskDistance;
 // The entry quote itself contains both sides of the market. Check the executable
 // exit side immediately so an unusually wide spread cannot create a free fill.
 const entryExitSide=direction==='long'?entry.bid:entry.ask;
 if(direction==='long'?entryExitSide<=plan.stopPrice:entryExitSide>=plan.stopPrice)
  return makeResult('COMPLETED','IMMEDIATE_SPREAD_STOP_AT_ENTRY',entry,entryPrice,entry,entryExitSide,(direction==='long'?entryExitSide-entryPrice:entryPrice-entryExitSide)/actualRiskDistance,evaluatedBars,processedQuotes,rejectedReactionBars);
 if(direction==='long'?entryExitSide>=plan.targetPrice:entryExitSide<=plan.targetPrice)
  return makeResult('COMPLETED','TARGET_TOUCH_LIMIT_PROXY',entry,entryPrice,entry,plan.targetPrice,(direction==='long'?plan.targetPrice-entryPrice:entryPrice-plan.targetPrice)/plan.riskDistance,evaluatedBars,processedQuotes,rejectedReactionBars);
 // Process the remainder of the entry bar first, then subsequent M15 bars.
 // A single forward-only quote cursor keeps runtime O(number of bars + number of quotes).
 let cursor=entryQuoteIndex+1,quoteCount=processedQuotes;
 const evaluateBarQuotes=(bar:Candle,allowHoldExpiry:boolean):BidAskTickEvaluationResult|null=>{
  const barEnd=bar.timestamp+BAR_MS;let lastInBar:BidAskQuote|null=null,lastPx:number|null=null;
  while(cursor<quotes.length&&quotes[cursor].timestampMs<barEnd){
   const q=quotes[cursor++];
   if(q.timestampMs<bar.timestamp||q.timestampMs<=entry!.timestampMs)continue;
   quoteCount++;const px=exitSide(q);lastInBar=q;lastPx=px;
   if(direction==='long'?px<=plan.stopPrice:px>=plan.stopPrice)return makeResult('COMPLETED','STOP_MARKET_FIRST_EXECUTABLE_QUOTE',entry,entryPrice,q,px,calcR(px),evaluatedBars,quoteCount,rejectedReactionBars);
   if(direction==='long'?px>=plan.targetPrice:px<=plan.targetPrice)return makeResult('COMPLETED','TARGET_TOUCH_LIMIT_PROXY',entry,entryPrice,q,plan.targetPrice,calcR(plan.targetPrice),evaluatedBars,quoteCount,rejectedReactionBars);
  }
  if(allowHoldExpiry){if(lastInBar&&lastPx!==null)return makeResult('COMPLETED','MAX_HOLD_MARK_TO_LAST_EXECUTABLE_QUOTE',entry,entryPrice,lastInBar,lastPx,calcR(lastPx),evaluatedBars,quoteCount,rejectedReactionBars);return makeResult('OPEN','MAX_HOLD_REACHED_WITHOUT_EXECUTABLE_QUOTE',entry,entryPrice,null,null,null,evaluatedBars,quoteCount,rejectedReactionBars);}
  return null;
 };
 const entryCandle=bars[entryBar];
 const entryRemainder=evaluateBarQuotes(entryCandle,false);
 if(entryRemainder)return entryRemainder;
 let heldMarketBars=0;
 for(let bi=entryBar+1;bi<bars.length;bi++){
  const bar=bars[bi];
  if(isWeekend(bar.timestamp))continue;
  heldMarketBars++;
  const done=evaluateBarQuotes(bar,heldMarketBars>=plan.maxHoldBars);
  if(done)return done;
  if(heldMarketBars>=plan.maxHoldBars)break;
 }

 const remainingQuoteCount=Math.max(0,quotes.length-cursor);
 return makeResult('OPEN',remainingQuoteCount>0?'NO_FUTURE_M15_CANDLE_FOR_REMAINING_QUOTES':'QUOTE_STREAM_ENDED_WITH_OPEN_POSITION',entry,entryPrice,null,null,null,evaluatedBars,quoteCount+remainingQuoteCount,rejectedReactionBars);
}
