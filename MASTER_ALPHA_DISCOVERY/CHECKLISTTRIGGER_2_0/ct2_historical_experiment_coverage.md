# ChecklistTrigger 2.0 — Historical Experiment Coverage

## Previously Tested (CT1)
- **B0 / B0-ZT:** Canonical 15M Midpoint and Zone Touch baselines (FAILED).
- **H1:** 4H + 1H HTF trend alignment ON vs OFF (FAILED, `-0.0938R` delta).
- **H2:** Production P/D rule ON vs OFF vs STRICT (FAILED, `-0.0105R` / `-0.1239R` delta) — **narrowly tested**, did not test 7+ P/D range anchors or 9-cell 4H×1H matrix.
- **H3:** Sweep confirmation ON vs OFF (FAILED, `+0.0053R` delta).
- **H4:** POI freshness & duplicate control (FAILED for edge, reduced MaxDD `50.6R -> 36.8R`).
- **H5:** 1M confirmation on `USDCAD` 95k bars (INCONCLUSIVE, `n=2..4`, high spread/risk ratio `0.40R-0.52R`).

## Newly Covered in CT2 (110 Hypotheses)
- **A (P/D Range Anchors & 9-Cell Matrix):** 7 causal P/D anchors (`4H`, `1H`, `15M`, `D1`, `PrevDay`, `W1`, `Session`) × Discount/Equilibrium/Premium × Long/Short, plus 4H×1H 9-cell matrix.
- **B (MTF Trend):** 4H, 1H, D1, aligned, pullback, opposite, all-3 aligned.
- **C & D (Structure & POI):** BOS vs CHoCH, Close vs Wick break, OB vs FVG vs OB+FVG, POI touch count (`0`, `1`, `2+`).
- **E (Liquidity):** Sweep present vs absent, Sweep+CHoCH vs Sweep+BOS.
- **F & G (Entry & Exit):** Midpoint vs Zone Touch vs Market Entry × Plan B (Partial+BE), Plan A (2R), 1.5R, 3.0R.
- **H (Session & Regime):** Asia, London, NY Overlap, NY PM, Rollover × Low/Mid/High ATR Volatility.
- **I (Interactions):** High-volatility × Session P/D alignment, High-volatility × Session, High-volatility × Trend.
