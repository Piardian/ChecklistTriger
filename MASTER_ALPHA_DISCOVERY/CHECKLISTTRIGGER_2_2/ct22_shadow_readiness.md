# ChecklistTrigger 2.2 — Shadow Readiness

- **Status:** Read-only shadow logging design ready; **no live orders or production changes permitted**.
- **Required Before Live:** Log live Bid/Ask spread at signal and fill time (`shadow-quotes.jsonl`) to verify real spread stays below the `1.40x` break-even ceiling.
