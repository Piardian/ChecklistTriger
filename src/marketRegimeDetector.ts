import { Candle } from './types';
import { SweepEvent } from './sweepDetector';

export type MarketRegimeMode = 'BALANCED_SWING' | 'EXPANSION_LIQUIDATION';

export interface MarketRegimeState {
  readonly regime: MarketRegimeMode;
  readonly expansionDirection: 'bullish' | 'bearish' | 'neutral';
  readonly atrExpansionRatio: number;
  readonly netImpulseAtrMultiple: number;
  readonly consecutiveImpulseBars: number;
  readonly reasons: readonly string[];
}

function trueRange(curr: Candle, prevClose: number): number {
  return Math.max(
    curr.high - curr.low,
    Math.abs(curr.high - prevClose),
    Math.abs(curr.low - prevClose)
  );
}

/**
 * Evaluates macro intraday market regime using closed 1H candles.
 * Distinguishes between:
 *  - BALANCED_SWING: Normal two-way structure where 15m internal POIs hold cleanly.
 *  - EXPANSION_LIQUIDATION: One-way momentum/liquidation phase where mid-range 15m POIs
 *    act as fuel and get breached until a 4H External Liquidity Sweep occurs.
 */
export function detectMarketRegime(candles1H: readonly Candle[]): MarketRegimeState {
  if (candles1H.length < 25) {
    return {
      regime: 'BALANCED_SWING',
      expansionDirection: 'neutral',
      atrExpansionRatio: 1,
      netImpulseAtrMultiple: 0,
      consecutiveImpulseBars: 0,
      reasons: ['insufficient_1h_history'],
    };
  }

  const trValues: number[] = [];
  for (let i = 1; i < candles1H.length; i++) {
    trValues.push(trueRange(candles1H[i], candles1H[i - 1].close));
  }

  // Baseline ATR over prior 20 bars (excluding the latest 3 bars to avoid self-contamination)
  const baselineSlice = trValues.slice(-23, -3);
  const recentSlice = trValues.slice(-3);

  const baselineAtr =
    baselineSlice.length > 0
      ? baselineSlice.reduce((sum, v) => sum + v, 0) / baselineSlice.length
      : 0;
  const recentAtr =
    recentSlice.length > 0
      ? recentSlice.reduce((sum, v) => sum + v, 0) / recentSlice.length
      : 0;

  if (baselineAtr <= 0) {
    return {
      regime: 'BALANCED_SWING',
      expansionDirection: 'neutral',
      atrExpansionRatio: 1,
      netImpulseAtrMultiple: 0,
      consecutiveImpulseBars: 0,
      reasons: ['zero_baseline_atr'],
    };
  }

  const atrExpansionRatio = Math.round((recentAtr / baselineAtr) * 100) / 100;

  // Net 4-hour directional impulse relative to baseline 1H ATR
  const lastIdx = candles1H.length - 1;
  const start4h = candles1H[lastIdx - 3];
  const end4h = candles1H[lastIdx];
  const netMove = end4h.close - start4h.open;
  const netImpulseAtrMultiple = Math.round((Math.abs(netMove) / baselineAtr) * 100) / 100;

  // Count consecutive strong directional 1H candles from the latest candle backwards (up to 6)
  const latestDir = end4h.close >= end4h.open ? 'bullish' : 'bearish';
  let consecutiveImpulseBars = 0;
  for (let i = lastIdx; i >= Math.max(0, lastIdx - 5); i--) {
    const c = candles1H[i];
    const dir = c.close >= c.open ? 'bullish' : 'bearish';
    const range = c.high - c.low;
    const bodyRatio = range > 0 ? Math.abs(c.close - c.open) / range : 0;
    if (dir === latestDir && bodyRatio >= 0.45) {
      consecutiveImpulseBars += 1;
    } else {
      break;
    }
  }

  const reasons: string[] = [];
  if (atrExpansionRatio >= 1.45 && netImpulseAtrMultiple >= 2.2) {
    reasons.push(`1h_atr_expansion_${atrExpansionRatio}x_with_impulse_${netImpulseAtrMultiple}x`);
  }
  if (consecutiveImpulseBars >= 4 && netImpulseAtrMultiple >= 2.5) {
    reasons.push(`consecutive_1h_impulse_${consecutiveImpulseBars}_bars`);
  }
  if (netImpulseAtrMultiple >= 3.2) {
    reasons.push(`extreme_4h_net_displacement_${netImpulseAtrMultiple}x_atr`);
  }

  const isExpansion = reasons.length > 0;
  const expansionDirection: 'bullish' | 'bearish' | 'neutral' = isExpansion
    ? netMove >= 0
      ? 'bullish'
      : 'bearish'
    : 'neutral';

  return {
    regime: isExpansion ? 'EXPANSION_LIQUIDATION' : 'BALANCED_SWING',
    expansionDirection,
    atrExpansionRatio,
    netImpulseAtrMultiple,
    consecutiveImpulseBars,
    reasons,
  };
}

/**
 * Finds the freshest 4H External Liquidity Sweep aligned with the intended trade direction.
 * - 'long' trades require a 4H 'sweep_low' (Sell-Side Liquidity swept & reclaimed)
 * - 'short' trades require a 4H 'sweep_high' (Buy-Side Liquidity swept & rejected)
 */
export function findFresh4hExternalSweep(
  sweeps4H: readonly SweepEvent[],
  tradeDirection: 'long' | 'short',
  currentTimestamp: number,
  maxAgeMs = 24 * 60 * 60 * 1000
): SweepEvent | null {
  const requiredType = tradeDirection === 'long' ? 'sweep_low' : 'sweep_high';
  for (let i = sweeps4H.length - 1; i >= 0; i--) {
    const s = sweeps4H[i];
    if (s.type !== requiredType) continue;
    const age = currentTimestamp - s.timestamp;
    if (age >= 0 && age <= maxAgeMs) {
      return s;
    }
  }
  return null;
}
