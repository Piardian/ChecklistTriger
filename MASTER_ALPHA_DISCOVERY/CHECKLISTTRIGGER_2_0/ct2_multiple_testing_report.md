# ChecklistTrigger 2.0 — Multiple Testing Report

- **Method:** Holm-Bonferroni correction applied across all 101 primary experiments (`ct2_experiment_registry.csv`, column `p_holm`), plus 9 interaction tests.
- **Result:** 0 hypotheses survive Holm-Bonferroni correction at `alpha = 0.05` (`p_holm < 0.05` AND `1.5x` cost stress > 0).
