# ChecklistTrigger — Baseline ve Mevcut Durum Raporu (`Baseline Report`)

- **Denetim Tarihi:** `2026-12-09`
- **Repository:** `Piardian/ChecklistTriger`
- **Korunan Yerel Ana Dizin (Salt-Okunur):** `C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core`
- **Aktif Branch (`swing-bos-core`):** `main`
- **Başlangıç `HEAD` Commit SHA:** `6ef998a79cbce1ec0ecf9557dd452bdad49873fe` *(GitHub `main` referans commit'i ile birebir eşleşmektedir)*
- **İzole Araştırma Worktree:** `C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research` (Branch: `research/smc-positive-edge-recovery`)

---

## 1. Repository Doğrulaması ve İzolasyon Durumu

1. **Git ve Kirli Çalışma Ağacı (`Dirty Working Tree`) Tespiti:**
   - Ana dizin `C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core`, referans commit `6ef998a79cbce1ec0ecf9557dd452bdad49873fe` üzerindedir ancak kullanıcının commit edilmemiş **55 adet `git status --short` kaydı** (`38` değiştirilmiş takip edilen dosya + `17` takip edilmeyen dosya/klasör; alt dosyalarla birlikte toplam `60` kaynak/veri öğesi) bulunmaktadır.
   - Bu yerel değişiklikler; `poiTtlHours` değerinin `120` saatten `48` saate çekilmesi (`src/smcAdmissionRulebook.ts`), `UserShadowStateMachine` (`1M` gölge pusu motoru — `src/userShadowExecutionEngine.ts`, `server/userShadowPortfolioTracker.ts`), `/shadow/scorecard` uç noktası (`server/webhookServer.ts`), `SetupFamilyGuard` ve çeşitli eski benchmark scriptlerini (`run_fast_benchmark.js`, `run_multi_period_benchmark.js`, `run_comprehensive_backtest.js`) içermektedir.
2. **Tam İzolasyon ve Güvenlik Uygulaması:**
   - `swing-bos-core` üzerinde **hiçbir dosya değiştirilmemiş, silinmemiş, commit/merge yapılmamıştır**.
   - `git worktree add -b research/smc-positive-edge-recovery` ile `C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research` oluşturulmuş ve kullanıcının yerel (dirty/untracked) kod durumu `.env` hariç birebir izole worktree'ye yansıtılarak yerel kod esas alınmıştır.
   - Tüm deneyler `ENABLE_TELEMETRY=false`, `ENABLE_EVIDENCE_RECORDER=false`, sıfır ağ çağrısı, sıfır broker/MT5/Binance/TwelveData isteği ve sıfır Telegram/Task Scheduler temasıyla tamamen çevrimdışı yürütülmüştür.

---

## 2. Mimari Özeti (Mevcut Üretim SMC Motoru)

Mevcut üretim sinyal hattı (`server/poller.ts` -> `server/pipeline.ts:runPipeline`) aşağıdaki katmanlardan oluşmaktadır:

1. **Çoklu-Timeframe Veri ve Kapanmış Mum Filtresi:** `CandleStore` üzerinden `4h`, `1h`, `15m` mumları okunur; `filterClosedCandles(candles, barDurationMs, analysisTimestamp)` yalnızca `c.timestamp + barDurationMs <= analysisTimestamp` koşulunu sağlayan kapanmış mumları geçirir.
2. **Yapı ve Likidite Dedektörleri:**
   - `detectSwings` (`src/swingDetector.ts`): 5-mum fraktal pivot (`left=2, right=2`, `confirmedAtIndex = formedAtIndex + 2`).
   - `detectStructure` (`src/structureDetector.ts`): Yalnızca onaylanmış swing'leri kullanarak gövde kapanışıyla `BOS` ve `CHoCH` tespiti.
   - `findDisplacementLeg` & `scoreDisplacementQuality`: ATR çarpanı, gövde oranı, ardışık mum ve FVG varlığıyla displacement puanlaması (`güçlü=+2`, `orta=+1`).
   - `detectAllOrderBlocks` & `detectAllFVGs`: Yapı kırılım bacağından üretilen `15m` (ve engel kontrolü için `1h`) OB ve FVG bölgeleri.
   - `detectSweeps` & `detectSwingSweeps`: Aralık ve swing likidite süpürmeleri (`BSL`/`SSL`).
3. **Aday Filtreleme ve Derecelendirme (Dual V1 + V2 Gate):**
   - `MAX_POI_AGE_MS = 48h` TTL, `9h` ters-15M bayatlık filtresi, `isDistanceExcessive` mesafe tavanı, `isBoxTooNarrow` ve `isRiskBelowAtrNoiseFloor` mikro-kutu filtreleri, `isPoiInvalidated` + `isPoiHistoricallyInvalidated` kırılmış bölge kontrolü.
   - `evaluateApproachVelocity` & `detectMarketRegime` (`EXPANSION_LIQUIDATION` freni), `evaluateLiquidityRunway` (engel/hedef koridoru) ve `detectInducementMagnet` (yakın swing tuzağı).
   - **V1 Derecelendirme (`src/gradeCalculator.ts`):** HTF Bias/PD + Displacement + Structure + Sweep + POI Quality toplam puanı (`A+ >= 8`, `A >= 6`) ve sert blok kuralları (`entryAllowed`).
   - **V2 Kalite Kuralları (`src/setupQualityRules.ts` & `src/setupAssessment.ts`):** `HardReject`, `GradeCap` ve `SoftPenalty` kuralları; `isV2AssessmentAdmissible` yalnızca `A+`, `A`, `A-` derecelerini geçirir.
4. **Poller Sonrası Kapılar (`server/poller.ts`):**
   - `consolidateCandidates` (çakışan OB+FVG birleştirme), `SetupFamilyGuard` (aynı impulse tekrarını engelleme), `NotifiedStore` (`3` saatlik sembol cooldown + impulse tekilleştirme) ve `evaluateSignalValidationGate` (`src/signalValidationGate.ts`).

---

## 3. Önceki Benchmark ve Canlı Kayıt İddialarının Denetimi

Repository içinde daha önce üretilmiş dört farklı performans kaydı incelenmiş ve hiçbirinin doğrudan "doğrulanmış pozitif edge" kanıtı olmadığı tespit edilmiştir:

| Mevcut Kayıt / Rapor | İddia Edilen / Ham Görünüm | Bağımsız Denetim Bulgusu |
|---|---|---|
| `evidence/replay_1y/summary_1y.json` (`run_comprehensive_backtest.js`) | `619` sinyal, `256` fill (`79 TP, 39 BE, 138 SL`), **`+39.5R`** net kâr | **Muhasebe Hatası + Sıfır Maliyet:** `50%` pozisyon `+1.0R`'de kapatılıp kalan `%50` BE'ye çekildiği halde `TP` işlemlerine `+1.50R` yerine tam **`+2.00R`** yazılmış (`79 × 0.5R = +39.5R` hayali ek kâr!). Dürüst kısmi-TP brüt sonucu **`0.00R`** olup maliyet sonrası **`~ -35R`** negatiftir. |
| `evidence/replay_1year/historical-market-replay-1year-report.json` | `9` sembol 1 yıllık resmi replay: **`0` aday, `0` işlem** | **Duvar Saati (`Date.now()`) Hatası:** `replaySymbolWorker.ts` içindeki `SignalValidationGate`, `2025–2026` tarihsel mumlarını `Date.now() - marketDataTimestamp > 30 dk` kuralıyla %100 `STALE` sayıp reddettiği için motor tek bir sinyal bile değerlendirememiştir. |
| `run_fast_benchmark.js` / `run_multi_period_benchmark.js` / `run_fast_multi_period.js` | Kısa dönemli pozitif / yüksek R testleri | **Ağır Look-Ahead (Gelecek Verisi Sızıntısı):** `runPipeline`'a `analysisTimestamp` geçilmemiş (`Date.now()` varsayılanı kapanmamış mum filtresini devre dışı bırakmış) ve açık mum damgalı `1H`/`4H` barları `c.timestamp <= curTime` ile filtrelenerek her adımda `45 dk` ila `3s 45dk` gelecek fiyat hareketi sızdırılmıştır. `run_fast_multi_period.js` tüm yılın swing/BOS dizisini döngüden önce tam seri üzerinde hesaplamıştır! |
| `evidence/outcomes/outcome-evidence.jsonl` (Canlı Mekanik Takip) | `1,190` satır kayıt | `1,067` satırı sentetik Jest test kirliliğidir. Gerçek **`121` benzersiz canlı sinyalde**: `61` fill (`12 TP, 8 BE, 41 SL`), `60 EXPIRED` -> dürüst brüt beklenti **`-0.311R / işlem`** (negatif). |
| `docs/SMC_JOURNAL.md` (Kullanıcı Günlüğü) | `42` R-kayıtlı manuel işlemde `+17.59R` | İnsan operatörün `1M` takdiriyle 29 sinyali pas geçmesi ve değişken hedefler kullanmasıyla oluşmuştur. Aynı günlükteki `#70`–`#126` resmi bot karşılaştırmasında mekanik bot `5 TP, 1 BE, 16 SL` (**`-0.364R / işlem`** brüt) üretmiştir. |

---

## 4. Mevcut Test Paketi Başlangıç Durumu (`Baseline Jest Suite`)

Çalıştırılan komut:
```powershell
node .\node_modules\jest\bin\jest.js --runInBand --no-coverage
```
- **Toplam Test Paketi:** `109` suite (`600` test)
- **Başarılı:** `106` suite / **`597` test PASS**
- **Başarısız (Kullanıcının Kirli Çalışma Ağacındaki Ön-Mevcut Uyumsuzluklar):** `3` suite / **`3` test FAIL**
  1. `tests/smcAdmissionRulebook.test.ts` (`poiTtlHours`: kodda `48` saate indirilmiş, eski test hâlâ `120` saat / `432,000,000 ms` bekliyor).
  2. `tests/smc2Rules.test.ts` (`MAX_POI_AGE_MS`: kodda `48` saat, eski test `120` saat bekliyor).
  3. `tests/webhookServer.test.ts` (`/shadow/scorecard`: `server/webhookServer.ts` yanıt şeması `{ all_time, monthly, user_shadow }` hiyerarşisine taşınmış, eski test düz `{ total_candidates }` bekliyor).

*(Bölüm 10 talimatı uyarınca mevcut hiçbir test silinmemiş veya zayıflatılmamıştır; bu 3 ön-mevcut hata şeffaf biçimde raporlanmış ve üzerine 20 yeni bütünlük testi eklenerek `20/20 PASS` ile doğrulanmıştır).*
