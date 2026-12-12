/**
 * Research-only filter bypasses for deterministic historical experiments.
 *
 * A bypass is honored only inside an explicitly marked replay process. This
 * prevents a stale environment variable from weakening live admission gates.
 */
export type ResearchBypassableFilter =
  | 'risk_below_noise_floor'
  | 'inducement_liquidity_trap';

const ALLOWED_FILTERS: readonly ResearchBypassableFilter[] = [
  'risk_below_noise_floor',
  'inducement_liquidity_trap',
];

export function isResearchFilterBypassed(
  filter: ResearchBypassableFilter,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (env.IS_REPLAY !== 'true') return false;
  if (!ALLOWED_FILTERS.includes(filter)) return false;

  const configured = (env.RESEARCH_BYPASS_FILTERS ?? '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);

  return configured.includes(filter);
}
