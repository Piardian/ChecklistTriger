import { isResearchFilterBypassed } from '../src/researchFilterBypass';

describe('research-only filter bypass', () => {
  test('does not bypass a filter outside replay mode', () => {
    expect(isResearchFilterBypassed('risk_below_noise_floor', {
      IS_REPLAY: 'false',
      RESEARCH_BYPASS_FILTERS: 'risk_below_noise_floor',
    })).toBe(false);
  });

  test('honors an explicitly configured allowlisted bypass in replay mode', () => {
    expect(isResearchFilterBypassed('risk_below_noise_floor', {
      IS_REPLAY: 'true',
      RESEARCH_BYPASS_FILTERS: 'risk_below_noise_floor, inducement_liquidity_trap',
    })).toBe(true);
    expect(isResearchFilterBypassed('inducement_liquidity_trap', {
      IS_REPLAY: 'true',
      RESEARCH_BYPASS_FILTERS: 'risk_below_noise_floor, inducement_liquidity_trap',
    })).toBe(true);
  });

  test('does not bypass an unconfigured filter', () => {
    expect(isResearchFilterBypassed('inducement_liquidity_trap', {
      IS_REPLAY: 'true',
      RESEARCH_BYPASS_FILTERS: 'risk_below_noise_floor',
    })).toBe(false);
  });
});
