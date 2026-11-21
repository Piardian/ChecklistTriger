/** Append native admitted entry intents. No fills, outcomes, broker calls or alerts. */
import * as fs from 'fs';
import * as path from 'path';
import type { NotificationCandidate } from './pipeline';
import { buildResearchOutcomePlan } from '../src/signalOutcomeTracker';

export function buildMegalordEntryIntent(candidate: NotificationCandidate, observedAt: number) {
  if (!Number.isFinite(observedAt) || observedAt < Date.UTC(2000, 0, 1)) {
    throw new Error('Explicit epoch-ms observation time required');
  }
  const plan = buildResearchOutcomePlan(candidate);
  const direction = candidate.tradeDirection === 'long' ? 'LONG' : 'SHORT';
  const sign = direction === 'LONG' ? 1 : -1;
  if (!(plan.entryPrice > 0 && plan.stopPrice > 0 && sign * (plan.entryPrice - plan.stopPrice) > 0)) {
    throw new Error('Native original entry/stop geometry required');
  }
  return {
    schema_version: 1, source_kind: 'NATIVE_ENTRY_INTENT',
    signal_id: `CLT_NATIVE_${candidate.signalId ?? candidate.uniqueKey}`,
    symbol: candidate.symbol, direction,
    entry_time: new Date(observedAt).toISOString(), available_at: new Date(observedAt).toISOString(),
    entry_price: plan.entryPrice, sl_price: plan.stopPrice,
    // Root Megalord's existing default builds TP1; native target is preserved.
    tp1_price: 0, tp2_price: plan.targetPrice,
    status: 'PENDING_LIMIT', grade: candidate.gradeResult.grade, poi_type: candidate.poiType,
  };
}

export function publishMegalordEntryIntent(candidate: NotificationCandidate, observedAt = Date.now()): boolean {
  if (process.env.IS_REPLAY === 'true' || process.env.NODE_ENV === 'test') return false;
  try {
    const row = buildMegalordEntryIntent(candidate, observedAt);
    const file = process.env.MEGALORD_ENTRY_INTENTS_PATH ?? path.join('evidence', 'megalord_entry_intents.jsonl');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(row) + '\n', 'utf8');
    return true;
  } catch (error) {
    // Passive publication failure must not alter native admission/tracking.
    console.warn('[MegalordEntryBridge] intent could not be archived');
    return false;
  }
}
