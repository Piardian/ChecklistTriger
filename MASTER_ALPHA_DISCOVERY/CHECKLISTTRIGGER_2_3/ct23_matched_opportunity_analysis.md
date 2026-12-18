# ChecklistTrigger 2.3 — Matched Opportunity & PD/VOL Decomposition

- **Confirmed-Only (`fill_uncertain=False`) Decomposition (`ct23_pd_vol_decomposition.csv`):**
  - `VOL_HIGH` alone (`PD_OFF_VOL_ON`) provides the primary lift over unfiltered directional baselines.
  - Adding `pdSession` (`PD_ON_VOL_ON`) improves `INT_PD_SESS_ALIGNED_BULL` (`n=587`, `+0.1177R`, 95% CI `[+0.0031, +0.2310]`, OOS `+0.0673R`), whereas `INT_PD_SESS_ALIGNED_BEAR` (`n=574`) drops to `+0.0190R` (95% CI `[-0.0757, +0.1202]`) once uncertain fills are removed.
