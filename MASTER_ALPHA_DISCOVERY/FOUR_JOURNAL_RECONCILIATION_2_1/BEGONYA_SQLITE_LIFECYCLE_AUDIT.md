# Begonya SQLite Lifecycle Audit

- Classification: **`SHADOW_EXECUTION_OBSERVATION_STORE`**.
- `trade_snapshots` (37126 rows, 209 distinct `trade_id`s) stores periodic execution observation snapshots, not a verified closed-trade PnL ledger.
