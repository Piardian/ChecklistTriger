# Convexity D1 Shadow Daemon — Runtime Acceptance Report

- **Audit Time:** 2026-12-10T08:48:07+03:00
- **Active Process:** **1** instance running (`PID 11740`, `python.exe ...convexity_shadow_runner.py`), zero duplicate instances.
- **Heartbeat & Logs:** `daily_validation_status.json` (`last_run_utc`: `2026-12-10T05:43:20.790265+00:00`, `daemon_active: true`, 15-minute cycle); `bid_ask_quotes.jsonl` has **18** lines (2 cycles × 9 symbols). `forward_signals.jsonl` is 0 lines (no D1 close signal yet).
- **Bid/Ask Feed Status:**
  - `BTCUSD`, `ETHUSD`, `LTCUSD`, `SOLUSD`: **LIVE** (`coinbase_public`, `bid < ask` verified).
  - `EURUSD`, `GBPUSD`, `USDCAD`, `USDJPY`, `XAUUSD`: **`BID_ASK_UNAVAILABLE`** (`NO_PUBLIC_FX_FEED`).
- **Startup & Reboot:**
  - `ConvexityD1ShadowValidation.bat` exists in `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\`.
  - Task Scheduler (`schtasks /SC ONLOGON`) failed with `ERROR: Erişim engellendi.` (requires admin).
  - **Reboot Test:** Not yet performed (`REBOOT_AUTOSTART_UNVERIFIED`).
