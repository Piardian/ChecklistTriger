# ChecklistTrigger 2.3 — Fill Uncertainty Root Cause

- **Code Condition (`ct21_alpha_miner.ts`):** `fillUncertain = pen < 0.5 * costPrice` where `pen = entryPrice - b.low` (Bullish) or `b.high - entryPrice` (Bearish).
- **Meaning:** Out of 1,613 filled trades (`812` Bearish, `801` Bullish), **452 trades** (`238` Bearish, `214` Bullish) only touched the limit price by less than half the round-trip spread/cost. On OHLCV bars without Bid/Ask, these shallow wick touches are **unconfirmed fills**.
