# ChecklistTrigger 2.0 — Manual Trade Evidence Inventory (Begonya)

- **Source:** `docs/SMC_JOURNAL.md` (131 headers: `H1-H5` early autopsy + `1-126` live observation records) and `reports/checklisttrigger_execution_cohort_report.md`.
- **Cohort Isolation:** Strictly separated from mechanical backtests.
- **Evidence Classification:**
  - `JOURNAL_REPORTED`: 49 unique manual trades (`MANUAL_1M_CONFIRMATION`), of which 42 have explicit R (`21W / 21L`, 50.0% WR, `+17.59R` gross, `+0.419R/trade`) and 7 are `UNKNOWN_R_DOLLAR_ONLY` (`#9, #12, #15, #25, #32, #48, #54`).
  - `INCOMPLETE / UNKNOWN`: 24 open/pending records at journal write time.
  - `FILTERED_NO_1M_CONFIRMATION`: 29 signals skipped by operator.
  - `BROKER_VERIFIED / VIDEO_OBSERVED / SCREENSHOT_OBSERVED`: Not available in accessible project folders (0 verified broker exports or video/screenshot logs).
