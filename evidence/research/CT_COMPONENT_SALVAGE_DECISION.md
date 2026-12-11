# ChecklistTrigger — Component Salvage Decision

**Date:** 2026-12-11  
**Repository base:** `main` at `c5cd319b1bfe750c0ca00244b6b90a3cff5be9bc`  
**Working branch:** `audit/ct-evidence-ledger-2026-12-11`  
**Basis:** `CT_MASTER_EVIDENCE_LEDGER.md`, `CT_COMPONENT_UNIVERSE.md`, `CT_RESEARCH_GAP_MATRIX.md`

## 1. Decision principle

This is a research-priority decision, not a declaration of profitability. Keep separate:
- predictive alpha candidates;
- context/regime filters;
- signal hygiene;
- execution mechanics;
- risk controls;
- scoring/presentation.

No component is approved as confirmed positive alpha. No source changes, experiments, backtests, or live actions are authorized by this document.

## 2. Salvage for isolated research

These are the best candidates for further controlled research because their causal definitions can be isolated and they are core to the existing system.

| Priority | Component | Decision | Research question | Guardrail |
|---|---|---|---|---|
| 1 | OB | SALVAGE — isolate | Does an OB event provide incremental net expectancy without FVG, P/D, HTF, sweep, or session confluence? | Freeze OB definition and test standalone before combinations |
| 2 | FVG | SALVAGE — isolate | Does an FVG event provide incremental net expectancy independently of OB and other filters? | Define gap formation, mitigation, expiry, and entry consistently |
| 3 | BOS | SALVAGE — isolate | Does continuation structure add predictive value beyond the base POI event? | Do not pool BOS and CHoCH |
| 4 | CHoCH | SALVAGE — isolate | Does reversal structure add predictive value independently? | Separate reversal cohort and regime |
| 5 | Displacement | SALVAGE — secondary | Does a pre-defined displacement measure improve conditional expectancy? | Do not assume larger displacement is better; test monotonicity |
| 6 | Liquidity sweep | SALVAGE — secondary | Does sweep add incremental value conditional on a frozen base setup? | Existing H3 marginal contribution was near zero and absolute expectancy negative |

The first research wave should be limited to OB-only and FVG-only. BOS/CHoCH and displacement/sweep should not be combined into a large confluence package before their individual effects are understood.

## 3. Preserve as supporting infrastructure, not alpha

| Component | Decision | Permitted role | Limitation |
|---|---|---|---|
| POI lifecycle, freshness, deduplication | KEEP | Data/signal hygiene | Must not be credited with alpha without incremental return evidence |
| P/D | KEEP AS FILTER HYPOTHESIS | Context/risk gate | Prior tests did not establish robust positive expectancy |
| HTF bias | KEEP AS FILTER HYPOTHESIS | Context/risk gate | H1 results were mixed/negative in reviewed cohort |
| Session / killzone | KEEP AS OPTIONAL GATE | Time-window restriction | Interaction evidence incomplete |
| News guard | KEEP, operationally review | Event-risk control | Static event schedule freshness and lack of automatic provider are concerns |
| Entry mechanics | KEEP | Execution layer | Must use realistic fills and costs; not an alpha source |
| Risk engine / asset metrics | KEEP | Position sizing and normalization | Risk controls do not create predictive edge |
| Price-derived market regime | KEEP AS EXPERIMENTAL GATE | Condition other motors | It is OHLC/ATR/impulse-based, not external macro |
| Research exporter / validation / ledger | KEEP | Reproducibility and evidence capture | Tooling quality is not evidence of strategy edge |

## 4. Deprioritize or close as standalone alpha claims

| Component / proposal | Decision | Reason |
|---|---|---|
| Grade A/A+ as alpha signal | CLOSE CURRENT CLAIM | Grade-outcome monotonicity not established; candidate A+ counterfactuals selected losing trades |
| Narrative engine as independent alpha | CLOSE CURRENT CLAIM | Narrative removal had zero grade effect in the reviewed historical subset |
| 1M Unicorn as validated edge | DEFER | Tiny narrow sample; bundled conditions; default `requireFullUnicorn=false` means iFVG is not mandatory |
| Large OB+BB+FVG+IFVG confluence bundle | DEFER | Too many degrees of freedom and several components lack distinct implementation/evidence |
| Triple-/quadruple-timeframe P/D optimization | DEFER | No independent study identified; high multiple-testing risk |
| Sweep+CHoCH as a presumed reversal edge | DEFER | Must first isolate both event definitions and test separately |
| External macro SMC overlay | BLOCKED, NOT REJECTED | No dedicated DXY/VIX/yield integration identified; historical point-in-time synchronized data is required |
| CVD / order-flow confirmation | BLOCKED, NOT REJECTED | Venue-matched historical trades/quotes/order-book data is required |
| Dedicated Breaker / Mitigation Block | DEFER DISCOVERY | Distinct causal zone lifecycle not identified in current main scan |

“Close current claim” means stop treating it as a supported alpha proposition; it does not mean delete source code. “Blocked” means evidence/data is missing, not that the hypothesis has failed.

## 5. Recommended research sequence

1. **Evidence reconciliation first:** attach manifests for the historical datasets behind CT2.1, CT2.3, and H1–H5, including file hashes, symbols, timeframes, date ranges, and data source. Do not combine overlapping sample counts.
2. **Execution-data gate:** determine whether venue-matched Bid/Ask/tick data exists for the intended symbols and periods. If not, classify fill-sensitive hypotheses as blocked.
3. **Freeze OB-only protocol:** one causal definition, one baseline, one entry/exit model, one cost model, one primary metric, predeclared minimum sample and OOS split.
4. **Freeze FVG-only protocol separately:** do not tune it on the OB results or merge the hypotheses.
5. **Run one experiment at a time only after explicit approval:** report gross and net expectancy, PF, drawdown, confidence intervals, symbol/regime splits, 1.5x/2x cost stress, and multiple-testing controls.
6. **Only then test interactions:** combine components only if standalone or conditional incremental value is demonstrated.
7. **Megalord admission:** research-only/shadow first; production alpha integration requires independent OOS and forward evidence.

## 6. Current allocation

- **Research now (once data gates are met):** OB-only, FVG-only.
- **Research later:** BOS, CHoCH, displacement, sweep as separately defined hypotheses.
- **Keep as infrastructure/filters:** POI hygiene, P/D, HTF, session, news, regime, entry, risk, research tooling.
- **Do not claim as alpha:** grade, narrative, 1M Unicorn, large confluence bundles.
- **Blocked pending data/source discovery:** external macro, CVD/order flow, distinct Breaker/Mitigation Block definitions.

## 7. Final decision

**Confirmed positive alpha: 0.**  
**Approved production alpha modules for Megalord: 0.**  
**Top two salvage research candidates: OB-only and FVG-only.**

This decision deliberately avoids broad parameter mining and premature strategy combination. The next valid step is data/provenance and execution-data reconciliation, followed by one frozen isolated experiment after explicit authorization.
