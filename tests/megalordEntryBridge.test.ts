import { buildMegalordEntryIntent, publishMegalordEntryIntent } from '../server/megalordEntryBridge';
import type { NotificationCandidate } from '../server/pipeline';

const candidate = {
  symbol: 'EURUSD', tradeDirection: 'long', poiType: 'OB',
  poi: {low:1.10, high:1.11}, uniqueKey:'native-fixture',
  gradeResult: {grade:'A+'},
} as NotificationCandidate;

test('native intent preserves original geometry and contains no future outcome', () => {
  const at=Date.parse('2026-10-01T10:00Z');
  const row=buildMegalordEntryIntent(candidate,at);
  expect(row.entry_time).toBe('2026-10-01T10:00:00.000Z');
  expect(row.available_at).toBe(row.entry_time);
  expect(row.entry_price).toBeCloseTo(1.105);
  expect(row.sl_price).toBeLessThan(row.entry_price);
  expect(row.tp2_price).toBeGreaterThan(row.entry_price);
  expect(row.status).toBe('PENDING_LIMIT');
  expect(row).not.toHaveProperty('exit_time');
  expect(row).not.toHaveProperty('raw_r_result');
  expect(() => buildMegalordEntryIntent(candidate,NaN)).toThrow();
});

test('test and historical replay never publish live intents', () => {
  expect(publishMegalordEntryIntent(candidate)).toBe(false);
});
