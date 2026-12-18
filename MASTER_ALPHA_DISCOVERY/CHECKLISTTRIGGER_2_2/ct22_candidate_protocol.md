# ChecklistTrigger 2.2 — Candidate Protocol

- **INT_PD_SESS_ALIGNED_BEAR:** `direction == 'BEARISH' AND pdSession == 'PREMIUM' AND volRegime == 'HIGH'`
  - `pdSession`: 20-bar (5-hour) rolling high/low P/D (`pos > 0.60` = PREMIUM).
  - `volRegime`: 14-period 15M ATR percentile rank over last 96 bars (`> 0.67` = HIGH).
  - Entry: `15M Midpoint` (`(poiLow + poiHigh)/2`), Exit: `Plan B` (50% @ 1R + BE, 50% @ 2R), `fillIdx + 1` causal evaluation.
- **INT_PD_SESS_ALIGNED_BULL:** `direction == 'BULLISH' AND pdSession == 'DISCOUNT' AND volRegime == 'HIGH'` (`pos < 0.40` = DISCOUNT).
- **Symmetry & Overlap:** Long and Short conditions are exact mirror images; 0% trade overlap between Bearish and Bullish cohorts.
