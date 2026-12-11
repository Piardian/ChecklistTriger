# V1 FILTER AUDIT RECONCILIATION & VALIDATION REPORT

```text
Canonical baseline candidates:           12 (resolved) / 17 (total dataset)
Counterfactual audit baseline candidates: 169 (reported) / 21 (actual deduplicated json)
Reconciled common signals:               9
Only canonical:                          3
Only audit:                              11

Canonical outcome equivalence:           FAIL
Overall audit validity:                  INVALID
```

---

## 1. RECONCILIATION DISCREPANCY ROOT CAUSE ANALYSIS

### Neden 169 Baseline Candidate Raporlandı?
İlk filtre atribüsyon audit scripti (`scratch/run_v1_counterfactual_audit.js`), POI'lerin 15M candle'lar boyunca yaşam döngüsünü (`notifiedStore` / `seenKeys`) takip etmeden flat bir döngüde çalıştırılmıştır.
* Bir POI 48 saatlik TTL boyunca (~192 adet 15M mum) her mumda `entryAllowed` şartını sağladığı sürece tekrar tekrar adeta yeni bir sinyal gibi kaydedilmiştir.
* Sonuç olarak 12-21 adet gerçek POI, zamansal deduplication eksikliği nedeniyle suni olarak **169 aday bildirimi** üretmiştir.
* Daha sonra deduplication eklenmiş olsa da, raporlayıcı script arka planda çalışan güncel süreci beklemeden **eski 169 adaylık JSON dosyasını okuyarak** markdown raporunu derlemiştir.

### Neden 21 Aday ile Canonical 12 Aday Eşleşmiyor?
Deduplication uygulandığında dahi aday sayısı canonical 12 yerine 21 çıkmıştır. Sebepleri şunlardır:
1. **`consolidateCandidates()` Bypass Edildi:** Canonical production pipeline'ı (`server/pipeline.ts`), aynı mumda ve aynı yönde tespit edilen birden fazla POI'yi (`consolidateCandidates`) yapısal kırılım zamanına, skora ve test sayısına göre filtreler/konsolide eder. Custom script her POI'yi tekil olarak değerlendirmiştir (Örn: USDJPY üzerinde 2026-09-18T17:00 UTC anında 3 ayrı FVG/OB sinyali tek başına kaydedilmiştir).
2. **Canonical Dedupe Key Eksikliği:** Custom script `createPoiDedupeKey` ve `createSignalId` yerine `symbol_type_formedIndex` şeklinde basitleştirilmiş bir anahtar kullanmıştır.
3. **Outcome Engine Ayrışması:** Custom script'te production research outcome engine'i (`evaluateOutcome` / `buildResearchOutcomePlan`) yerine lightweight inline bir simülatör kullanılmıştır.

---

## 2. CANONICAL OUTCOME EQUIVALENCE TEST

Canonical expanded replay'deki bilinen 12 resolved sinyal üzerinde custom audit outcome test edilmiş ve sonuç **FAIL** olmuştur:

| Signal ID | Instrument | Timestamp | Direction | Canonical Outcome | Audit Outcome | Equivalence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| EURUSD_15m_OB_... | EURUSD | 2026-09-02 13:00 | long | EXPIRED | EXPIRED | MATCH |
| EURUSD_15m_OB_... | EURUSD | 2026-09-16 02:00 | short | EXPIRED | EXPIRED | MATCH |
| USDCAD_15m_FVG_... | USDCAD | 2026-09-18 01:00 | long | EXPIRED | EXPIRED | MATCH |
| USDCHF_15m_OB_... | USDCHF | 2026-09-15 00:15 | short | EXPIRED | EXPIRED | MATCH |
| **EURJPY_15m_FVG_...** | **EURJPY** | **2026-09-14 19:30** | **short** | **STOP_LOSS** | **EXPIRED** | **MISMATCH (FAIL)** |
| GBPCHF_15m_OB_... | GBPCHF | 2026-09-15 09:00 | short | STOP_LOSS | STOP | MATCH |
| GBPCHF_15m_OB_... | GBPCHF | 2026-09-18 11:30 | long | STOP_LOSS | STOP | MATCH |
| CHFJPY_15m_OB_... | CHFJPY | 2026-09-16 05:30 | long | STOP_LOSS | STOP | MATCH |
| BTCUSD_15m_OB_... | BTCUSD | 2026-09-15 04:00 | long | EXPIRED | EXPIRED | MATCH |

* **Only Canonical (Audit'te Kayıp):**
  1. `AUDUSD` @ 2026-09-15 21:00 (Canonical: EXPIRED)
  2. `NZDUSD` @ 2026-09-17 05:00 (Canonical: EXPIRED)
  3. `BTCUSD` @ 2026-09-15 04:15 (Canonical: **TAKE_PROFIT**)

* **Only Audit (Canonical'da Olmayan Fazlalıklar):** 11 adet (EURUSD x3, GBPUSD x1, AUDUSD x1, USDJPY x3, EURJPY x2, GBPCHF x1).

---

## 3. FILTER COUNTERFACTUAL AUDIT VALIDITY LEDGER

Aşağıdaki tablo, önceki audit'in raporladığı değerleri ve bunların reconciliation doğrultusundaki kesin metodolojik geçerlilik durumunu listeler:

| Filter | Canonical Baseline | Counterfactual Candidates | Added Candidates | TP | STOP | EXPIRED | UNRESOLVED | Net R | Validity |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **BASELINE** | 12 | 169 | 0 | 0 | 0 | 169 | 0 | 0R | **INVALID: Baseline reconciliation failed (169 != 12) & outcome divergence** |
| **NO_TTL** | 12 | 186 | +17 | 0 | 0 | 186 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_4H_DIRECTION** | 12 | 290 | +121 | 0 | 0 | 290 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_DISPLACEMENT** | 12 | 351 | +182 | 0 | 0 | 351 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_DISTANCE** | 12 | 212 | +43 | 0 | 0 | 212 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_MICRO_STOP** | 12 | 341 | +172 | 0 | 0 | 341 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_4H_PD** | 12 | 1,419 | +1,250 | 0 | 0 | 1,419 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_TEST_COUNT** | 12 | 549 | +380 | 0 | 0 | 549 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_SWEEP** | 12 | 457 | +288 | 0 | 0 | 457 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_POI_INTEGRITY** | 12 | 169 | +0 | 0 | 0 | 169 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_1H_ALIGNMENT** | 12 | 375 | +206 | 0 | 0 | 375 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |
| **NO_1H_15M_PD** | 12 | 253 | +84 | 0 | 0 | 253 | 0 | 0R | **INVALID: Corrupted population & zero outcome validity** |

---

## 4. FINAL VERDICT & STRICT SAFETY DIRECTIVE

### Karar: COUNTERFACTUAL AUDIT SONUÇLARI GEÇERSİZDİR (INVALID)

1. **Hiçbir Kural Değişikliği / Optimizasyonu Yapılamaz:**
   * Önceki audit raporundaki "4H P/D kaldırılmalı", "Test Count esnetilmeli", "Sweep yumuşatılmalı" yönündeki tüm çıkarımlar **TAMAMEN GEÇERSİZ SAYILMIŞTIR**.
2. **Production / V1 Güvenliği:**
   * Production V1 pipeline'ı, `gradeCalculator.ts`, filtre eşikleri, ve V2 kuralları olduğu gibi korunmaktadır. Sıfır kod değişikliği yapılmıştır.
3. **Gereksinim:**
   * Gelecekte herhangi bir filtre counterfactual çalışması yapılacaksa, bu çalışma bağımsız/izole scratch scriptlerle değil; yalnızca canonical `runHistoricalMarketReplay` altyapısının doğrudan `candidateGenerator` yeteneği üzerinden ve deterministik `evaluateOutcome` motoru kullanılarak gerçekleştirilmelidir.
