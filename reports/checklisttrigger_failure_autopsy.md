# ChecklistTrigger — SMC Hata Otopsisi (`SMC Failure Autopsy: Journal vs Current Code`)

- **Denetim Tarihi:** `2026-12-09`
- **Karşılaştırılan Kaynaklar:**
  - `docs/SMC_JOURNAL.md` (`H1`–`H5` ve `#1`–`#126`)
  - `docs/audit/SMC_MATHEMATICAL_AUDIT_REPORT.md`
  - Güncel yerel kaynak kod (`src/gradeCalculator.ts`, `src/gradeRulebook.ts`, `src/setupQualityRules.ts`, `src/signalValidationGate.ts`, `src/smcAdmissionRulebook.ts`, `src/poiValidity.ts`, `src/poiTestCounter.ts`, `src/poiConsolidator.ts`, `src/entryMechanics.ts`, `server/pipeline.ts`, `server/poller.ts`, `server/setupFamilyGuard.ts`)

---

## 1. Özet Sınıflandırma Tablosu

Her tarihsel hata türü, güncel yerel çalışma ağacındaki gerçek kod akışıyla satır satır doğrulanarak `FIXED`, `PARTIALLY_FIXED`, `STILL_PRESENT` veya `NOT_REPRODUCIBLE` olarak sınıflandırılmıştır:

| Kategori | Alt Hata Modu (Journal Örnekleri) | Güncel Kod Doğrulama Yeri | Durum | Özet Teknik Kanıt |
|---|---|---|---|---|
| **A. Counter-Trend** | A1. `4H` ana trendine ters işlem (`H4`, `#4`, `#14`) | `server/pipeline.ts:330-339`, `src/gradeCalculator.ts:287`, `src/setupQualityRules.ts:66`, `src/signalValidationGate.ts:184` | **`FIXED`** | `4H` bias `bullish/bearish` değilse veya `tradeDirection` ile çelişiyorsa 4 ayrı katmanda kesin olarak reddediliyor (`entryAllowed = false`). |
| **A. Counter-Trend** | A2. `1H` trendine ters sinyallerin A/A+ alması (`#19`, `#39`, `#88`) | `src/gradeCalculator.ts:245, 261-268`, `src/setupQualityRules.ts:76, 144`, `server/pipeline.ts:849, 1775` | **`PARTIALLY_FIXED`** | V1 `GradeCalculator` hâlâ `model1_reversal + sweep` durumunda `1H` ters yönüne `A` (`A+` değil) verebiliyor; ancak V2 `SetupQualityRules` (`HTF_ALIGNMENT_MIXED`) notu `B+`'ya tavanlayıp `isV2AssessmentAdmissible` üzerinden canlı sinyali engelliyor. V1/V2 arasında mimari çelişki mevcut. |
| **B. Premium / Discount** | B1. Çift gün-içi ters bölge (`1H + 15M` ikisi birden Premium'da Long / Discount'ta Short — `H1`, `H2`, `#28`) | `src/gradeCalculator.ts:270-272, 300`, `src/setupQualityRules.ts:115`, `src/signalValidationGate.ts:201` | **`FIXED`** | Hem `GradeCalculator` (`B+` cap + blockReason), hem `PD_TERRITORY_CONFLICT`, hem `SignalValidationGate` kesin reddediyor. |
| **B. Premium / Discount** | B2. Trend Continuation istisnasıyla `4H Premium + 1H Premium` tepesinde `15M` küçük geri çekilmeyle Long açılması (`#47`, `#73`, `#104`) | `server/pipeline.ts:1360-1443` (`shouldAllowTrendContinuationPD`), `src/setupQualityRules.ts:133` (`BUY_IN_4H_PREMIUM` maxGrade `A-`), `server/pipeline.ts:1775` | **`STILL_PRESENT`** | `shouldAllowTrendContinuationPD`, `4H+1H` hizalı ve `güçlü` displacement varsa `15M discount/eq` şartıyla `4H Premium` + `1H Premium` ikilisini serbest bırakıyor! V2 kuralı `BUY_IN_4H_PREMIUM` notu yalnızca `A-` seviyesine düşürüyor ve `isV2AssessmentAdmissible` `A-` notunu **kabul ediyor** (`A+`, `A`, `A-`). |
| **B. Premium / Discount** | B3. `4H Discount + 15M Discount` iken **`1H Premium`** bölgesinde Long açılması (`#59`, `#61`, `#62` ardışık stop serisi) | `src/gradeCalculator.ts:297-302`, `src/setupQualityRules.ts:192` (`NON_IDEAL_1H_PD` SoftPenalty), `src/signalValidationGate.ts:201-218` | **`STILL_PRESENT`** | `4H` ideal (`discount`) ve `15M` ideal (`discount`) olduğunda tek başına `1H Premium` hiçbir kapıda engellenmiyor (`GradeCalculator` yalnızca `4H eq` veya `4H opposite` veya `15M opposite` varsa blokluyor; V2 yalnızca `SoftPenalty` veriyor). `A` notuyla geçmeye devam ediyor. |
| **C. Liquidity** | C1. Sweep olmayan `CHoCH` reversal sinyalleri (`H3`, `#11`, `#33`) | `src/modelDeterminer.ts:55-96`, `src/setupQualityRules.ts:99` (`CHOCH_WITHOUT_SWEEP`) | **`FIXED`** | `CHoCH` olayında doğrulanmış `triggeringSweep` yoksa `CHOCH_WITHOUT_SWEEP` (`HardReject`) devreye giriyor. |
| **C. Liquidity** | C2. **Sweep olmadan `A+` üretilebilen Continuation (`BOS`) sinyalleri** (`#52`, `#84`, `#112`) | `src/gradeCalculator.ts:135-137` (`scoreSweep`), `src/gradeCalculator.ts:237` (`isSweepConfirmed`) | **`STILL_PRESENT`** | **Kritik Kod Hatası Doğrulandı:** `scoreSweep`, `model2_continuation` için koşulsuz `+2` döndürüyor. Satır `237`'deki `const isSweepConfirmed = sweep > 0 || (input.modelState.triggeringSweep !== null)` ifadesinde `sweep > 0` (`2 > 0`) **her zaman `true`** olduğundan, `GRADE_RULES.aPlus.requireSweepConfirmation = true` kuralı tamamen baypas ediliyor ve **hiçbir likidite alımı (`triggeringSweep === null`) olmayan BOS sinyalleri `A+` alıyor!** (`tests/researchIntegrityAudit20.test.ts` Test #13 ile kanıtlandı). |
| **C. Liquidity** | C3. Liquidity Magnet (`EQH/EQL` hedefi) ile Inducement (POI önündeki tuzak likidite) ayrımı (`#44`, `#79`) | `src/liquidityMagnetDetector.ts:165-285`, `server/pipeline.ts:696-768` | **`FIXED`** | POI ile hedef arasındaki yakın swing tuzağı `detectInducementMagnet` ile yakalanıp reddediliyor; karşı taraf hedef havuzu `evaluateLiquidityRunway` ile ayrıştırılıyor. |
| **D. POI Quality** | D1. Çok eski ("5 günlük hayalet") OB/FVG seviyeleri (`H5`, `#6`, `#21`) | `src/smcAdmissionRulebook.ts:6` (`poiTtlHours: 48`), `server/pipeline.ts:627, 1474` (`MAX_POI_AGE_MS = 48h` + `9h` ters-15M koruması) | **`FIXED`** | Maksimum POI ömrü `120` saatten `48` saate indirilmiş; ayrıca 15M yapısı tersine döndüyse `9` saatten eski POI'ler reddediliyor. *(Not: Bu değişiklik `smcAdmissionRulebook.test.ts` ve `smc2Rules.test.ts` içindeki eski `120h` beklentisini kırmıştır).* |
| **D. POI Quality** | D2. `2+` kez test edilmiş (bayat/tüketilmiş) POI'lerden giriş (`#23`, `#58`) | `src/poiTestCounter.ts:35-120`, `src/gradeCalculator.ts:257, 306`, `src/gradeRulebook.ts:56` (`maxPoiTests: 1`) | **`FIXED`** | `poiTestCount >= 2` hem `B+`'ya tavanlanıyor hem `minEntry.maxPoiTests = 1` nedeniyle `entryAllowed = false` alıyor. |
| **D. POI Quality** | D3. Aynı impulse içinde çoklu OB + FVG sinyal spamı (`#17/#18`, `#30/#31`, `#35/#36`) | `src/poiConsolidator.ts`, `server/setupFamilyGuard.ts`, `server/notifiedStore.ts:hasImpulseOrNewerBeenNotified`, `src/historicalMarketReplay.ts:325-348` | **`PARTIALLY_FIXED`** | Canlı `poller.ts` içinde `consolidateCandidates` + `SetupFamilyGuard` + `hasImpulseOrNewerBeenNotified` üçlüsü aynı impulse spamını engelliyor. **Ancak** `src/historicalMarketReplay.ts` (`runHistoricalMarketReplay`) `SetupFamilyGuard` ve sembol cooldown katmanlarını **çağırmıyor**, bu da canlı bot ile `HistoricalMarketReplay` arasında yapısal sapma üretiyor. |
| **D. POI Quality** | D4. Kırılmış ve geçersizleşmiş (zombie) seviyelerin fiyat geri döndüğünde tekrar sinyal üretmesi (`#49`, `#67`) | `src/poiValidity.ts:24-66` (`isPoiHistoricallyInvalidated`), `server/pipeline.ts:668-678` | **`FIXED`** | Yalnızca son mumun kapanışı değil, kırılım mumundan (`breakCandleIndex + 1`) cari muma kadar tüm ara mumlarda bölgenin ters yönde gövde kapanışıyla kırılıp kırılmadığı taranıyor. |
| **E. Entry Quality** | E1. Fiyat POI'den çok uzaklaştıktan sonra üretilen ("bayat kovalamaca") sinyaller (`#16`, `#53`) | `src/smcAdmissionRulebook.ts:8-14`, `server/pipeline.ts:650-660` (`isDistanceExcessive`) | **`FIXED`** | FX major/cross `35 pip`, JPY `50 pip`, XAUUSD `25 USD`, Kripto `%1.5` mesafe tavanı aktif (`ENABLE_DISTANCE_FILTER !== 'false'`). |
| **E. Entry Quality** | E2. Dar mikro-kutu / spread gürültüsüne yem olan mikro-stoplar (`#81`, `#95`) | `src/assetMetrics.ts:isBoxTooNarrow`, `src/entryMechanics.ts:isRiskBelowAtrNoiseFloor` | **`FIXED`** | Minimum kutu genişliği (`7 pip` FX) ve `0.7x ATR15m` gürültü tabanı aktif. |
| **E. Entry Quality** | E3. `1M` onayı (`SFP + Breaker/CHoCH + iFVG/FVG`) olmadan doğrudan `15M` mekanik limit bildirim gönderilmesi (`#70`–`#126` bot SL serisi) | `server/poller.ts`, `server/userShadowPortfolioTracker.ts`, `src/entryMechanics.ts:evaluate1mUnicornSniperEntry` | **`STILL_PRESENT`** | Canlı üretim (`poller.ts`) sinyali `15M` mum kapanışında doğrudan Telegram'a gönderiyor ve resmi mekanik sonucu `15M Midpoint` limit emriyle izliyor. `1M` onay motoru (`UserShadowStateMachine`) yalnızca arka planda gölge (`shadow`) modda çalışıyor; ana üretim kapısı değildir. |

---

## 2. Kritik Otopsi Detayları

### 2.1. Neden `Continuation A+` Sweep Kuralı Hâlâ Deliniyor? (`STILL_PRESENT`)

`src/gradeRulebook.ts` satır `48` açıkça `aPlus.requireSweepConfirmation: true` kuralını tanımlar. Ancak `src/gradeCalculator.ts` içinde iki fonksiyonun etkileşimi bu kuralı etkisiz hale getirmektedir:

1. Satır `135–137`:
   ```ts
   if (modelState.model === 'model2_continuation') {
     return 2; // triggeringSweep null olsa bile +2 puan verir!
   }
   ```
2. Satır `237`:
   ```ts
   const isSweepConfirmed = sweep > 0 || (input.modelState.triggeringSweep !== undefined && input.modelState.triggeringSweep !== null);
   ```
   `model2_continuation` için `sweep` değişkeni her zaman `2` (`> 0`) olduğundan `isSweepConfirmed` **her zaman `true`** çıkmaktadır. Sonuç olarak hiçbir likidite süpürmesi (`sweep`) içermeyen sıradan trend devam (`BOS`) sinyalleri `A+` etiketini almaya devam etmektedir. Bu davranış `H3` hipotez deneyinde (`H3_SWEEP_REQUIRED_ALL` vs `B0`) doğrudan izole edilerek marjinal etkisi ölçülmüştür.

### 2.2. Neden `Premium` Tepesinde Long / `Discount` Dibinde Short Hâlâ Geçebiliyor? (`STILL_PRESENT`)

Günlükte en sık tekrarlanan zarar kalıbı (`#59`, `#61`, `#62`, `#73`, `#104`), güçlü bir yükseliş hareketinin ardından fiyatın `1H Premium` (veya `4H+1H Premium`) bölgesinde tükenmişken `15M` üzerinde son bir küçük `BOS` yapıp sinyal üretmesidir:

- **Senaryo 1 (`4H Discount + 1H Premium + 15M Discount`):** Fiyat 1H dalgasının tepesindedir (`1H Premium`), ancak daha geniş 4H aralığının alt yarısında (`4H Discount`) ve son küçük 15M aralığının alt yarısında (`15M Discount`) görünmektedir. `GradeCalculator` (satır `297–302`) `1H` ters P/D'yi **yalnızca** `4H === 'eq'`, `4H opposite` veya `15M opposite` ile birleştiğinde reddeder. `SignalValidationGate` (satır `201–218`) de aynı şekilde `1H` ters P/D'yi tek başına reddetmez.
- **Senaryo 2 (`4H Premium + 1H Premium + 15M Discount`):** `shouldAllowTrendContinuationPD` (`server/pipeline.ts:1360-1443`), `4H` ve `1H` trend yönü aynıysa ve `15M` kırılımı `güçlü` ise `allowTrendContinuationPD = true` döndürerek hem `4H Premium` hem `1H Premium` engelini kaldırır! V2 `SetupQualityRules` bu duruma `BUY_IN_4H_PREMIUM` (`maxGrade: 'A-'`) uygular, fakat `pipeline.ts:1775` `A-` notunu geçerli (`admissible`) kabul ettiği için sinyal canlıya çıkar. Bu istisnanın gerçek performansa etkisi `H2` hipotez deneyinde (`H2_PD_STRICT` vs `B0` vs `H2_PD_OFF`) test edilmiştir.
