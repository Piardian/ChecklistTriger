# ChecklistTrigger — Test ve Doğrulama Raporu (`Test & Verification Report`)

- **Denetim Tarihi:** `2026-12-09`
- **Çalışma Ortamı:** `C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research` (`research/smc-positive-edge-recovery`)
- **Başlangıç Referans Commit:** `6ef998a79cbce1ec0ecf9557dd452bdad49873fe` (`main`)

---

## 1. Genel Test Özeti

Bölüm 10 kuralları uyarınca mevcut test paketinden **hiçbir test silinmemiş, değiştirilmemiş veya zayıflatılmamıştır**. Mevcut test paketinin tamamı çalıştırılmış, kullanıcının yerel kirli çalışma ağacındaki (`dirty working tree`) 3 ön-mevcut uyumsuzluk şeffaf biçimde belgelenmiş ve istenen **20 zorunlu bütünlük/nedensellik testi** yeni `tests/researchIntegrityAudit20.test.ts` dosyasında eksiksiz uygulanarak **`20/20 PASS`** ile doğrulanmıştır.

| Test Kümesi | Çalıştırılan Komut | Suite Sonucu | Test Sonucu | Durum |
|---|---|---|---|---|
| Mevcut Baseline Jest Paketi | `node .\node_modules\jest\bin\jest.js --runInBand --no-coverage` | `106 PASS` / `3 FAIL` (`109` toplam) | `597 PASS` / `3 FAIL` (`600` toplam) | **Raporlandı** *(3 ön-mevcut dirty-tree sapması)* |
| Yeni Bölüm 10 Bütünlük Paketi (`20` Zorunlu Test) | `node .\node_modules\jest\bin\jest.js tests/researchIntegrityAudit20.test.ts --no-coverage` | `1 PASS` / `0 FAIL` (`1` toplam) | **`20 PASS` / `0 FAIL` (`20` toplam)** | **`%100 PASS`** |
| **Birleşik Toplam** | Tüm Jest Paketi | **`107 PASS` / `3 FAIL` (`110` toplam)** | **`617 PASS` / `3 FAIL` (`620` toplam)** | **Doğrulandı** |

---

## 2. Mevcut Test Paketindeki 3 Ön-Mevcut Başarısızlığın Kök Neden Analizi

Korunan yerel repository (`C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core`) üzerindeki 38 değiştirilmiş dosyada kullanıcı tarafından daha önce yapılmış ancak ilgili birim testleri güncellenmemiş iki değişiklik bulunmaktadır:

1. **`tests/smcAdmissionRulebook.test.ts` (Satır 13):**
   - **Hata:** `Expected: 432000000` (`120` saat), `Received: 172800000` (`48` saat).
   - **Kök Neden:** `src/smcAdmissionRulebook.ts:6` içinde `poiTtlHours` değeri `120`'den `48`'e düşürülmüş ("5 günlük hayalet POI" düzeltmesi), fakat eski birim test sabiti `120` saatte bırakılmıştır.
2. **`tests/smc2Rules.test.ts` (Satır 41):**
   - **Hata:** `Expected: 432000000`, `Received: 172800000`.
   - **Kök Neden:** `server/pipeline.ts` `MAX_POI_AGE_MS` değerini doğrudan `smcAdmissionRulebook` üzerinden (`48` saat) aldığı için aynı TTL güncellemesinin ikinci yansımasıdır.
3. **`tests/webhookServer.test.ts` (Satır 157 — `/shadow/scorecard`):**
   - **Hata:** Düz `res.body.total_candidates` alanı beklenirken yanıt `{ all_time: {...}, monthly: {...}, user_shadow: {...} }` iç içe şemasıyla dönmektedir.
   - **Kök Neden:** `server/webhookServer.ts` ve `scripts/get_scorecard.py` yeni üç bölmeli (`all_time`, `monthly`, `user_shadow`) şemaya yükseltilmiş ancak eski HTTP şema testi güncellenmemiştir.

---

## 3. Yeni Eklenen 20 Zorunlu Araştırma Bütünlüğü Testi (`tests/researchIntegrityAudit20.test.ts`)

Dosya: `C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research/tests/researchIntegrityAudit20.test.ts`

| # | Zorunlu Test Başlığı (Bölüm 10) | Doğrulanan Davranış / Yakalanan Hata | Sonuç |
|---:|---|---|---|
| 1 | **Swing confirmation index** | `formedAtIndex = 2` olan 5-mum fraktal pivotun `idx = 3` iken mevcut olmadığı, yalnızca `confirmedAtIndex = 4` (`i + 2`) mum kapandığında üretildiği doğrulandı. | `PASS` |
| 2 | **BOS/CHoCH causal timing** | `detectStructure` içindeki tüm kırılım olaylarında `ev.brokenSwing.confirmedAtIndex <= ev.breakCandleIndex` nedensellik şartı kanıtlandı. | `PASS` |
| 3 | **FVG future candle exclusion** | 3-mum FVG formasyonunun orta mum (`c2`) anında üretilmediği, yalnızca 3. mum (`c3`) kapanmış diziye girdiğinde tespit edildiği doğrulandı. | `PASS` |
| 4 | **Closed 1H/4H candle enforcement** | `08:30 UTC` karar anında `08:00` açılış damgalı `1H` (`09:00` kapanışlı) ve `08:00` açılış damgalı `4H` (`12:00` kapanışlı) mumlarının `filterClosedCandles` tarafından dışlandığı kanıtlandı. | `PASS` |
| 5 | **Current 15M bar exclusion where incomplete** | `08:15` açılışlı `15M` mumunun `08:22`'de dışlandığı, tam `08:30` kapanışında dahil edildiği doğrulandı. | `PASS` |
| 6 | **1M same-timestamp ambiguity** | `08:15` açılışlı (`08:30` kapanışlı) 15M sinyali için `[08:15..08:29]` aralığındaki 15 adet `1M` mumun sinyal-içi olduğu ve nedensel `1M` onay diliminin `08:30`'dan başlaması gerektiği kanıtlandı. | `PASS` |
| 7 | **Same-candle SL/TP collision** | Tek bir 15M mumunda hem `SL` hem `TP2` seviyesine değildiğinde `SignalOutcomeTracker`'ın `sameCandleConflict = true` ve muhafazakâr `STOP_LOSS (-1R)` döndürdüğü doğrulandı. | `PASS` |
| 8 | **POI stale age** | `MAX_POI_AGE_MS === 48h` sınırı ve tersine dönmüş 15M trendinde `>9h` (`isStaleWithReversed15mTrend`) reddi doğrulandı. | `PASS` |
| 9 | **POI retest count** | `countOBTests` ayrık ziyaret sayımı ve `poiTestCount >= 2` olduğunda `GradeCalculator`'ın notu `B+`'ya çekip `entryAllowed = false` yaptığı doğrulandı. | `PASS` |
| 10 | **Duplicate impulse/setup prevention** | `SetupFamilyGuard`'ın aynı `breakTimestamp` kırılım bacağından gelen ikiz `OB` + `FVG` adaylarından ikincisini blokladığı doğrulandı. | `PASS` |
| 11 | **Counter-trend grade cap** | `4H` ters bias durumunda diğer tüm gün-içi konfluanslar tam puan olsa dahi `entryAllowed = false` üretildiği doğrulandı. | `PASS` |
| 12 | **Premium/Discount direction consistency** | Continuation istisnası kapalıyken `4H Premium` + `1H/15M Premium` bölgesinde Long sinyalin `B+` ile bloklandığı doğrulandı. | `PASS` |
| 13 | **Reversal vs continuation sweep behavior** | `CHoCH` + sweepsiz kurulumun V2 `CHOCH_WITHOUT_SWEEP` ile reddedildiği; buna karşılık `model2_continuation` (`BOS`) kolunda `scoreSweep = +2` nedeniyle `triggeringSweep === null` iken bile `A+` verildiği (Otopsi Bulgusu C2 reproducer) kanıtlandı. | `PASS` |
| 14 | **1M confirmation chronology** | `evaluate1mUnicornSniperEntry` motorunun yalnızca `15M POI teması -> 1M kırılım + FVG -> 1M retrace` kronolojik sırasıyla dolum ürettiği doğrulandı. | `PASS` |
| 15 | **Signal/outcome identity matching** | `createSignalId` anahtarının sembol, timeframe, POI tipi, oluşum zamanı ve kırılım zamanını çakışmasız ayırdığı doğrulandı. | `PASS` |
| 16 | **Data gap detection** | Cuma `20:45 UTC` -> Pazar `21:00 UTC` normal FX hafta sonu köprüsü ile hafta içi `3` saatlik (`11` kayıp 15M bar) gerçek veri kesintisinin birbirinden ayrıldığı doğrulandı. | `PASS` |
| 17 | **No future OHLC access** | `HistoricalReplayCandleStore` cutoff koruması ve `HistoricalMarketReplay`'deki `analysisTimestamp = candle.timestamp` (açılış zamanı) kaynaklı 1-bar gecikme / off-by-one davranışı (`candle.timestamp + 15m` düzeltmesiyle karşılaştırmalı) kanıtlandı. | `PASS` |
| 18 | **Fill uncertainty handling** | Yarı-spread (`0.6 pip`) altındaki sığ fitil temaslarının (`0.2 pip` penetrasyon) `FILL_UNCERTAIN`, derin geçişlerin (`2.0 pip`) yüksek güvenilirlikli dolum olarak ayrıştırıldığı doğrulandı. | `PASS` |
| 19 | **Cost accounting** | Eski `summary_1y.json` (`79 TP, 39 BE, 138 SL`) üzerinde `TP = +2.0R` çift sayımının yarattığı `+39.5R` yanılsamasının dürüst `%50 TP1@1R + %50 TP2@2R` (`+1.50R`) muhasebesinde brüt **`0.00R`** ve maliyetler sonrası **`< -35.0R`** olduğu matematiksel olarak kanıtlandı. | `PASS` |
| 20 | **Deterministic replay reproducibility** | `runHistoricalMarketReplay` aynı veri seti üzerinde iki kez çalıştırıldığında birebir aynı `replaySessionId` hash'ini ve aynı işlem vektörünü (`repositoryMutated = false`, `notificationSent = false`) ürettiği doğrulandı. | `PASS` |
