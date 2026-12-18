# ChecklistTrigger 2.3 — Execution Data Status

- **Historical Bid/Ask / Tick / Broker Spread:** `BLOCKED` (not stored by user; `OHLCV_FIXED_COST_PROXY` is the only available historical execution model).
- **Required Future Data:** Live `shadow-quotes.jsonl` recording Bid/Ask at signal and fill timestamps.
