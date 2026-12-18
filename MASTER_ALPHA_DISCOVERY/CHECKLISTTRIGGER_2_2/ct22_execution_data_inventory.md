# ChecklistTrigger 2.2 — Execution Data Inventory

- **Available:** 15M, 1H, 4H OHLCV (`replay_1year`, 9 symbols, `2025-10-10` to `2026-10-10`).
- **Unavailable (`BLOCKED`):** Historical Bid/Ask quotes, tick data, broker spread history, swap/financing logs, and MT5 order fill exports.
- **Execution Proxy Used:** `OHLCV_FIXED_COST_PROXY` (decomposed into 60% spread, 25% commission, 15% slippage without double-counting).
