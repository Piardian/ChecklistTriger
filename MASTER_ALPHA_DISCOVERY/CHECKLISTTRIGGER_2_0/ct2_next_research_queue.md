# ChecklistTrigger 2.0 — Next Research Queue

1. Collect live Bid/Ask spread + `1M` bar shadow logs (`shadow-quotes.jsonl`) across all 9 symbols.
2. Test `SessionPD_HighVol_Filter` with real spread and minimum stop-distance cap (`costR <= 0.12R`).
3. Explore non-limit / momentum-breakout exit structures (e.g., ATR trailing stop) under `VOL_HIGH`.
