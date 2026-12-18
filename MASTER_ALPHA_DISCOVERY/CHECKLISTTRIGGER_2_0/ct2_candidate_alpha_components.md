# ChecklistTrigger 2.0 — Candidate Alpha Components

- **CONFIRMED_POSITIVE_EDGE:** **0**
- **PROMISING_UNCONFIRMED (9 candidates, none pass 1.5x cost stress):**
  1. `INT_PD_SESS_ALIGNED_BEAR` (`pdSession=PREMIUM` + `BEARISH` + `VOL_HIGH`): `n=812`, `net_1x=+0.1166R`, 95% CI `[+0.0387, +0.1952]`, `OOS=+0.2658R`, `1.5x=-0.0242R`.
  2. `INT_PD_SESS_ALIGNED_BULL` (`pdSession=DISCOUNT` + `BULLISH` + `VOL_HIGH`): `n=801`, `net_1x=+0.1099R`, 95% CI `[+0.0112, +0.1984]`, `OOS=+0.0819R`, `1.5x=-0.0277R`.
  3. `POI_FRESH_0_TOUCH`: `n=58`, `net_1x=+0.0483R`, 95% CI `[-0.3081, +0.3899]`, `OOS=-0.1292R`.
  4. `VOL_HIGH`: `n=4274`, `net_1x=+0.0295R`, 95% CI `[-0.0107, +0.0639]`, `OOS=+0.0250R`.
  5. `VOL_HIGH` × `4H1H_ALIGNED` / `SWEEP_CHOCH` / `LONDON` / `NY_OVERLAP` / `OB_FVG`: `+0.028R` to `+0.048R` at 1.0x, all negative at 1.5x.
