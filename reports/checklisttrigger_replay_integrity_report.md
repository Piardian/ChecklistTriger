# ChecklistTrigger — Historical Replay ve Look-Ahead Denetim Raporu (`Replay Integrity & Causality Audit`)

- **Denetim Tarihi:** `2026-12-09`
- **İncelenen Modüller ve Betikler:**
  - `src/historicalMarketReplay.ts`, `server/pipeline.ts`, `server/replaySymbolWorker.ts`, `server/run1YearParallelReplay.ts`
  - `src/swingDetector.ts`, `src/structureDetector.ts`, `src/fvgDetector.ts`, `src/obDetector.ts`, `src/poiValidity.ts`, `src/poiTestCounter.ts`, `src/signalValidationGate.ts`, `src/signalOutcomeTracker.ts`
  - Eski JS/Python benchmark betikleri: `run_fast_benchmark.js`, `run_multi_period_benchmark.js`, `run_fast_multi_period.js`, `run_portfolio_1year_test.js`, `run_comprehensive_backtest.js`, `strict_matched_audit.py`, `comprehensive_live_audit.py`
- **Doğrulama Test Paketi:** `tests/researchIntegrityAudit20.test.ts` (`20/20 PASS`)
- **Nicel Karşılaştırma Çıktısı:** `reports/ct_artifacts/replay_audit_and_canonical_b0.json`

---

## 1. Timestamp Semantiği ve Kapanmış Mum Doğrulaması (Bölüm 3.A)

1. **Ampirik Kanıt (`Timestamp = Bar OPEN`):**
   - Hem Binance (`BTCUSD`, `ETHUSD`, `SOLUSD`, `LTCUSD`) hem Twelve Data (`EURUSD`, `GBPUSD`, `USDCAD`, `USDJPY`, `XAUUSD`) OHLC kayıtlarında `candle.timestamp` alanı mumun **açılış zamanını (`T_open`)** temsil etmektedir (`100/100` `1H` mumunun `OHLC` değerleri `[T, T+15m, T+30m, T+45m]` açılışlı dört `15M` mumun tam agregasyonudur).
2. **Nedensel Kapanış Koşulu:**
   - Yalnızca `timestamp <= decisionTimestamp` kontrolü **ağır gelecek veri sızıntısına (`look-ahead bias`)** yol açar!
   - `T_open` açılışlı `15M` sinyali en erken **`T_decision = T_open + 15dk`** anında (mum kapandığında) üretilebilir.
   - Bu karar anında (`T_decision`):
     - Kapanmış `15M` mumları: `c15.timestamp + 15dk <= T_decision` (yani `c15.timestamp <= T_open`).
     - Kapanmış `1H` mumları: `c1h.timestamp + 60dk <= T_decision` (ör. `08:30` karar anında `08:00` açılışlı `1H` mumu `09:00`'da kapanacağı için **dışlanmalıdır**!).
     - Kapanmış `4H` mumları: `c4h.timestamp + 240dk <= T_decision` (ör. `08:30` karar anında `08:00` açılışlı `4H` mumu `12:00`'de kapanacağı için **dışlanmalıdır**!).
     - Kapanmış sinyal-sonrası `1M` onay mumları: `c1m.timestamp >= T_decision` (`[T_open, T_open + 14dk]` aralığındaki 15 adet `1M` mum sinyal mumunun **içindedir**; onay ve dolum için kullanılamaz!).

---

## 2. Mevcut Kodda Tespit Edilen 4 Kritik Replay & Benchmark Hatası

### Hata #1: `src/historicalMarketReplay.ts` İçinde `Open-Timestamp` Kaynaklı Off-By-One (1-Bar Kayma)
- **Konum:** `src/historicalMarketReplay.ts` satır `298`, `321`, `396–401` ve `server/pipeline.ts` satır `306–308`.
- **Mekanizma:** `runHistoricalMarketReplay` her adımda `candleStore.setCutoffTimestamp(candle.timestamp)` ayarlayıp `runPipeline(..., analysisTimestamp = candle.timestamp)` çağırır. `runPipeline` içindeki `filterClosedCandles(raw15m, 15 * 60_000, analysisTimestamp)` ise `c.timestamp + 15m <= candle.timestamp` şartını arar ve **o adımda kapanmış olması gereken cari `candle.timestamp` mumunu diziden düşürür!**
- **Sonuç:** Sinyal tespiti 1 mum gecikirken, `evaluateOutcome` (`src/signalOutcomeTracker.ts`) `validationCloseTimestamp = candle.timestamp - 15m` değerini görüp `candle.timestamp` mumunu ilk "gelecek" dolum mumu olarak işler.
- **Nicel Etki (9 Sembol, 1 Yıl Tam Denetim):**
  - `buggy_open_ts` (`analysisTimestamp = T_open`): `410` sinyal, `202` dolum, Net `E[R] = -0.1663R/işlem` (`-33.60R`).
  - `causal_close_ts` (`analysisTimestamp = T_open + 15m`, poller kapıları hariç): `410` sinyal, `207` dolum, Net `E[R] = -0.1786R/işlem` (`-36.96R`).
  - `canonical_production_b0` (`analysisTimestamp = T_open + 15m` + `SetupFamilyGuard` + `SignalValidationGate`): **`402` tekil sinyal, `201` dolum, Net `E[R] = -0.1732R/işlem` (`-34.81R`)**.

### Hata #2: `SignalValidationGate` İçinde Duvar Saati (`Date.now()`) Kontrolünün 1 Yıllık Resmi Replay'i Sıfırlaması
- **Konum:** `src/signalValidationGate.ts` (market data staleness kontrolü) ve `server/replaySymbolWorker.ts`.
- **Mekanizma:** Kapı, adayın `marketDataTimestamp` değerini simülasyon saati yerine gerçek sistem duvar saati `Date.now()` ile kıyaslayıp `> 30 dk` ise `FAIL (STALE_MARKET_DATA)` döndürmektedir.
- **Sonuç:** `evidence/replay_1year/historical-market-replay-1year-report.json` dosyasında 9 sembolün tamamında **`totalCandidates: 0`** üretilmiş ve resmi 1 yıllık paralel replay tamamen işlevsiz kalmıştır.

### Hata #3: Eski JS Benchmark Betiklerinde Ağır Gelecek Veri Sızıntısı (`Look-Ahead Bias`)
- **Konum:** `run_fast_benchmark.js`, `run_multi_period_benchmark.js`, `run_fast_multi_period.js`.
- **Tespit Edilen 3 Ayrı Sızıntı:**
  1. `runPipeline(sym, store, notified)` çağrılırken **4. argüman (`analysisTimestamp`) hiç verilmemiştir**! `runPipeline` varsayılan olarak `Date.now()` (Aralık 2026!) kullandığı için `filterClosedCandles` koruması tamamen devre dışı kalmıştır.
  2. `1H` ve `4H` mumları `all1h.filter(c => c.timestamp <= curTime)` ve `all4h.filter(c => c.timestamp <= curTime)` ile kesilmiştir. Timestamp açılış zamanı olduğu için `08:15` karar anında `08:00`–`12:00` `4H` mumunun gelecekteki `3 saat 45 dakikalık` yüksek/düşük/kapanış bilgisi HTF bias, sweep ve P/D hesabına sızmıştır!
  3. **`run_fast_multi_period.js` (Satır `89–91`):** Döngü başlamadan önce **tüm 1 yıllık gelecek dizisi üzerinde** `detectSwings(all15m)` ve `detectStructure(all15m, swings)` tek seferde hesaplanıp geçmiş barlara enjekte edilmiştir. Ayrıca `1M` filtrelemesinde `c.timestamp >= curTime` kullanılarak sinyal mumunun içindeki 15 dakikalık `1M` barlar sinyal kapanmadan önce okunmuştur.

### Hata #4: `run_comprehensive_backtest.js` (`summary_1y.json`) İçinde Çift Sayımlı Kısmi-TP Muhasebesi ve Sıfır Maliyet
- **Konum:** `run_comprehensive_backtest.js` satır `136` (`netR = (tp * 2.0) + (be * 0.5) - (sl * 1.0)`).
- **Matematiksel Hata:** Pozisyonun `%50`'si `+1.0R` (`TP1`) seviyesinde kapatılıp kalan `%50`'si girişe (`BE`) çekildiğinde:
  - Fiyat girişe dönerse gerçekleşen brüt kazanç: $0.5 \times (+1.0R) + 0.5 \times 0R = +0.50R$ (`TP1_BE`).
  - Fiyat `+2.0R` (`TP2`) hedefine ulaşırsa gerçekleşen brüt kazanç: $0.5 \times (+1.0R) + 0.5 \times (+2.0R) = \mathbf{+1.50R}$ (`TP2_FULL`) olmak zorundadır — **`+2.00R` DEĞİL!**
- **Nicel Yanılsama:** `evidence/replay_1y/summary_1y.json` içindeki `79 TP, 39 BE, 138 SL` (`256` işlem) kaydında her `TP` işlemine fazladan `+0.50R` eklenerek `79 × 0.50R = +39.50R` hayali kâr yaratılmış ve rapor `+39.5R` pozitif görünmüştür. Doğru kısmi-TP brüt toplamı **`79 × 1.5 + 39 × 0.5 - 138 × 1.0 = 0.00R`** olup işlem maliyetleri düşüldüğünde **`~ -36R`** net zarardır!

---

## 3. Alt Dedektörlerin Nedensellik Denetimi (Bölüm 3.B)

Kapanmış mum dizisi (`filterClosedCandles` doğru `T_open + 15m` ile çağrıldığında) altında çekirdek SMC dedektörleri tek tek incelenmiş ve birim testleriyle (`Test #01, #02, #03, #08, #09, #10, #17`) doğrulanmıştır:

| Bileşen | Dosya | Nedensellik Durumu | Kanıt |
|---|---|---|---|
| Swing Pivot Onayı | `src/swingDetector.ts` | **Nedensel (`PASS`)** | 5-mum fraktalda `confirmedAtIndex = i + 2`; sağdaki 2 mum kapanmadan swing dizisine eklenmez (`Test #01`). |
| `BOS` / `CHoCH` Zamanlaması | `src/structureDetector.ts` | **Nedensel (`PASS`)** | Her bar indeksinde yalnızca `s.confirmedAtIndex <= idx` olan onaylı swing'ler kırılım adayı olabilir (`Test #02`). |
| `FVG` ve `OB` Üretimi | `src/fvgDetector.ts`, `src/obDetector.ts` | **Nedensel (`PASS`)** | `i + 1 < candles.length` şartıyla 3. mum (`c3`) kapanmadan FVG oluşmaz (`Test #03`). OB yalnızca kırılım öncesi mumdan (`leg.startIndex - 1`) alınır. |
| HTF Bias & POI Yaşı | `server/pipeline.ts` | **Nedensel (`PASS` — *`T_close` ile*)** | `analysisTimestamp = bar.timestamp + 15m` verildiğinde HTF bias yalnızca o ana dek kapanmış `1H`/`4H` barlarıyla, POI yaşı ise `curMarketOpenTs - poiFormedTs` ile hesaplanır (`Test #04, #08`). |
| `assertCandidateIsCausal` | `src/historicalMarketReplay.ts` | **Kısmi (`Off-by-one`)** | Gelecek timestamp'li POI/event'i yakalar, ancak `candle.timestamp` (açılış zamanı) kullandığı için `Hata #1`'deki 1-bar gecikmeyi fark etmez. |
| Tekilleştirme (`Deduplication`) | `server/setupFamilyGuard.ts`, `server/notifiedStore.ts` | **Canlıda Tam / Replay'de Eksik** | Canlı `poller.ts` `SetupFamilyGuard` ile aynı impulse spamını önlerken `HistoricalMarketReplay` bunu atlamaktaydı; kanonik `B0` replay'de bu fark giderilerek `8` ikiz sinyal ayıklanmıştır (`410 -> 402`). |

---

## 4. Eski Benchmark Betikleri Karşılaştırma Matrisi (Bölüm 3.C)

Farklı protokollere sahip eski betiklerin hiçbiri tek bir baseline altında birleştirilmemiştir:

| Betik / Kaynak | Sembol Evreni | Tarih Aralığı | Giriş Modu / Pencere | Tutma / Hedef / BE | `1M` Onay | Maliyet Modeli | Bütünlük Hükmü |
|---|---|---|---|---|---|---|---|
| `run_comprehensive_backtest.js` (`summary_1y.json`) | 9 Sembol (`replay_1year`) | 1 Yıl (`2025-10` – `2026-10`) | `midpoint`, 48 bar | `2.0R` + `%50 BE` (**Hatalı `+2.0R/+0.5R` çift sayım!**) | Yok | **`0.00R` (Sıfır maliyet)** | **GEÇERSİZ** *(Muhasebe şişirmesi + sıfır maliyet)* |
| `run1YearParallelReplay.ts` (`replay_1year` raporu) | 9 Sembol (`replay_1year`) | 1 Yıl | `HistoricalMarketReplay` | `SignalOutcomeTracker` | Yok | Sıfır maliyet | **BOŞ (`0` aday)** *(`SignalValidationGate` `Date.now()` hatası)* |
| `run_fast_benchmark.js` | Değişken kök `data/` | `500` bar (~5 gün) | `midpoint` | `2.0R` | Opsiyonel (sızıntılı) | Sıfır / sabit | **GEÇERSİZ** *(`analysisTimestamp` yok + açık HTF mum sızıntısı)* |
| `run_multi_period_benchmark.js` | Seçili semboller | Çoklu dilim | `midpoint` / `zone_touch` | Değişken | Sızıntılı `[t_open..]` | Sabit / sıfır | **GEÇERSİZ** *(Açık `1H`/`4H` ve sinyal-içi `1M` look-ahead)* |
| `run_fast_multi_period.js` | 9 Sembol | 1 Yıl | Hızlı ön-hesaplamalı | `2.0R` | Sızıntılı | Sabit varsayım | **GEÇERSİZ** *(Satır 89–91 tam-yıl gelecekte swing/BOS ön-hesaplaması!)* |
| **Kanonik Araştırma Motoru (`run_ct_research_suite.ts`)** | **9 Sembol (`replay_1year`) + `USDCAD 1M`** | **Kilitli 1 Yıl (`Train/Val/OOS`)** | **Ayrık Kohortlar (`Midpoint`, `ZoneTouch`, `1M`)** | **Dürüst `Plan B` (`+1.5R/+0.5R/-1R`) & `Plan A` (`+2R/-1R`)** | **Sıkı `t_1m >= t_close_15m`** | **Varlık-sınıfı `1.0x..2.0x` stres** | **GEÇERLİ KANONİK REFERANS** |
