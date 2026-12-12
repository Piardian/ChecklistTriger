import type { Candle } from './types';
import { isSliceThroughCandle } from './entryMechanics';

export interface BidAskQuote {
  readonly timestampMs: number;
  readonly bid: number;
  readonly ask: number;
}

export interface BidAskPlan {
  readonly entryPrice: number;
  readonly stopPrice: number;
  readonly targetPrice: number;
  readonly riskDistance: number;
  readonly entryWindowBars: number;
  readonly maxHoldBars: number;
}

export interface BidAskTickEvaluationInput {
  readonly direction: 'long' | 'short';
  readonly zoneLow: number;
  readonly zoneHigh: number;
  readonly startTimestamp: number;
  readonly plan: BidAskPlan;
  readonly candles15m: readonly Candle[];
  readonly quotes: readonly BidAskQuote[];
  readonly requireReaction: boolean;
  /** Target touch is a proxy limit-fill assumption, not proof of queue execution. */
  readonly targetFillPolicy: 'touch_at_limit';
}

export interface BidAskTickEvaluationResult {
  readonly status: 'WAITING_ENTRY' | 'OPEN' | 'COMPLETED' | 'CANCELLED';
  readonly reason: string;
  readonly entryTimestamp: number | null;
  readonly entryPrice: number | null;
  readonly exitTimestamp: number | null;
  readonly exitPrice: number | null;
  readonly rr: number | null;
  readonly evaluatedBars: number;
  readonly quoteCount: number;
  readonly rejectedReactionBars: number;
}

function validQuote(q: BidAskQuote): boolean {
  return Number.isFinite(q.timestampMs) && Number.isFinite(q.bid) &&
    Number.isFinite(q.ask) && q.bid > 0 && q.ask >= q.bid;
}

function isWeekend(ts: number): boolean {
  const day = new Date(ts).getUTCDay();
  return day === 0 || day === 6;
}

/**
 * Research-only sequential quote evaluator. It deliberately does not construct plans,
 * candidates, SignalOutcome objects, or mutate the production outcome engine.
 */
export function evaluateBidAskTicks(input: BidAskTickEvaluationInput): BidAskTickEvaluationResult {
  const { direction, plan } = input;
  if (!(plan.riskDistance > 0) || !(plan.entryWindowBars > 0) || !(plan.maxHoldBars > 0)) {
    throw new RangeError('Invalid plan dimensions');
  }
  if (input.targetFillPolicy !== 'touch_at_limit') throw new Error('Unsupported target fill policy');
  for (let i = 0; i < input.quotes.length; i += 1) {
    const q = input.quotes[i];
    if (!validQuote(q)) throw new Error(`Invalid BID/ASK quote at index ${i}`);
    if (i > 0 && q.timestampMs < input.quotes[i - 1].timestampMs) {
      throw new Error(`Out-of-order BID/ASK quote at index ${i}`);
    }
  }

  const bars = [...input.candles15m]
    .filter(c => c.timestamp > input.startTimestamp)
    .sort((a, b) => a.timestamp - b.timestamp);
  const quotes = input.quotes.filter(q => q.timestampMs > input.startTimestamp);
  let marketBars = 0;
  let entry: BidAskQuote | null = null;
  let entryBarIndex = -1;
  let rejectedReactionBars = 0;
  let processedQuotes = 0;

  for (let bi = 0; bi < bars.length; bi += 1) {
    const bar = bars[bi];
    if (isWeekend(bar.timestamp)) continue;
    marketBars += 1;
    if (marketBars > plan.entryWindowBars) break;
    if (input.requireReaction && isSliceThroughCandle(direction, bar, input.zoneLow, input.zoneHigh)) {
      rejectedReactionBars += 1;
      continue;
    }
    const barEnd = bar.timestamp + 15 * 60_000;
    for (const q of quotes) {
      if (q.timestampMs < bar.timestamp || q.timestampMs >= barEnd) continue;
      processedQuotes += 1;
      const executableEntrySide = direction === 'long' ? q.ask : q.bid;
      const touched = direction === 'long'
        ? executableEntrySide <= plan.entryPrice
        : executableEntrySide >= plan.entryPrice;
      if (touched) {
        entry = q;
        entryBarIndex = bi;
        break;
      }
    }
    if (entry) break;
  }

  const base = { evaluatedBars: marketBars, quoteCount: processedQuotes, rejectedReactionBars };
  if (!entry) {
    return { ...base, status: marketBars >= plan.entryWindowBars ? 'COMPLETED' : 'WAITING_ENTRY',
      reason: marketBars >= plan.entryWindowBars ? 'ENTRY_WINDOW_EXPIRED' : 'NO_EXECUTABLE_ENTRY',
      entryTimestamp: null, entryPrice: null, exitTimestamp: null, exitPrice: null, rr: null };
  }

  const entryPrice = direction === 'long' ? entry.ask : entry.bid;
  const exitSide = (q: BidAskQuote) => direction === 'long' ? q.bid : q.ask;
  let mfe = 0;
  let mae = 0;
  let heldBars = 0;
  let lastQuote: BidAskQuote | null = null;
  const entryBarStart = bars[entryBarIndex].timestamp;
  const holdStart = entryBarStart + 15 * 60_000;

  for (const q of quotes) {
    if (q.timestampMs <= entry.timestampMs) continue;
    lastQuote = q;
    const executable = exitSide(q);
    const favorable = direction === 'long' ? executable - entryPrice : entryPrice - executable;
    const adverse = -favorable;
    mfe = Math.max(mfe, favorable);
    mae = Math.max(mae, adverse);
    const stopHit = direction === 'long' ? executable <= plan.stopPrice : executable >= plan.stopPrice;
    if (stopHit) {
      const rr = (direction === 'long' ? executable - entryPrice : entryPrice - executable) / plan.riskDistance;
      return { ...base, status: 'COMPLETED', reason: 'STOP_MARKET_FIRST_EXECUTABLE_QUOTE',
        entryTimestamp: entry.timestampMs, entryPrice, exitTimestamp: q.timestampMs,
        exitPrice: executable, rr };
    }
    const targetHit = direction === 'long' ? executable >= plan.targetPrice : executable <= plan.targetPrice;
    if (targetHit) {
      const rr = (direction === 'long' ? plan.targetPrice - entryPrice : entryPrice - plan.targetPrice) / plan.riskDistance;
      return { ...base, status: 'COMPLETED', reason: 'TARGET_TOUCH_LIMIT_PROXY',
        entryTimestamp: entry.timestampMs, entryPrice, exitTimestamp: q.timestampMs,
        exitPrice: plan.targetPrice, rr };
    }
    if (q.timestampMs >= holdStart) {
      const elapsedBars = Math.floor((q.timestampMs - holdStart) / (15 * 60_000)) + 1;
      heldBars = Math.max(heldBars, elapsedBars);
      if (heldBars >= plan.maxHoldBars) {
        const rr = (direction === 'long' ? executable - entryPrice : entryPrice - executable) / plan.riskDistance;
        return { ...base, status: 'COMPLETED', reason: 'MAX_HOLD_MARK_TO_EXECUTABLE_QUOTE',
          entryTimestamp: entry.timestampMs, entryPrice, exitTimestamp: q.timestampMs,
          exitPrice: executable, rr };
      }
    }
  }
  if (lastQuote) {
    return { ...base, status: 'OPEN', reason: 'QUOTE_STREAM_ENDED_WITH_OPEN_POSITION',
      entryTimestamp: entry.timestampMs, entryPrice, exitTimestamp: null, exitPrice: null, rr: null };
  }
  return { ...base, status: 'OPEN', reason: 'ENTRY_FILLED_NO_SUBSEQUENT_QUOTES',
    entryTimestamp: entry.timestampMs, entryPrice, exitTimestamp: null, exitPrice: null, rr: null };
}
