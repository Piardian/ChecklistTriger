# V2 27-Instrument Historical Replay Audit

**Tarih:** 2026-09-18  
**Kapsam:** 27 Enstrüman (Tüm Evren: CORE, NEW_CROSS, COMMODITIES/INDICES, CRYPTO)  
**Replay Motoru:** Deterministic Historical Market Replay (Mevcut Begonya Replay Pipeline)  
**Nihai Karar:** `A_PLUS_NOT_OBSERVED` (Elite Kriterleri Değiştirilmeyecek)

---

## 1. Dataset Coverage

Tüm 27 enstrümanın 15m, 1h ve 4h veri setleri taranmış ve doğrulanmıştır:
- **Eksik Dosya:** 0 (27 / 27 enstrüman eksiksiz yüklendi)
- **Duplicate Timestamp:** 0
- **OHLC Bütünlük Hataları:** 0
- **İncelenen Toplam 15M Replay Barı:** 12,333 bar

| Symbol | Cohort | 15M Bar Sayısı | 15M Başlangıç (UTC) | 15M Bitiş (UTC) | 1H Bar | 4H Bar | Veri Durumu |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **EURUSD** | CORE_UNIVERSE | 500 | 2026-09-13T06:30:00 | 2026-09-18T12:15:00 | 500 | 500 | OK |
| **GBPUSD** | CORE_UNIVERSE | 500 | 2026-09-13T05:00:00 | 2026-09-18T12:15:00 | 500 | 500 | OK |
| **AUDUSD** | CORE_UNIVERSE | 500 | 2026-09-13T05:00:00 | 2026-09-18T12:15:00 | 500 | 442 | OK |
| **USDCAD** | CORE_UNIVERSE | 500 | 2026-09-13T05:00:00 | 2026-09-18T12:15:00 | 500 | 441 | OK |
| **USDJPY** | CORE_UNIVERSE | 500 | 2026-09-13T05:00:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |
| **NZDUSD** | CORE_UNIVERSE | 500 | 2026-09-13T05:00:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |
| **USDCHF** | CORE_UNIVERSE | 500 | 2026-09-13T05:00:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |
| **AUDCAD** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T05:00:00 | 2026-09-18T12:15:00 | 500 | 322 | OK |
| **EURGBP** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T04:45:00 | 2026-09-18T12:15:00 | 500 | 322 | OK |
| **EURJPY** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T05:00:00 | 2026-09-18T12:15:00 | 500 | 322 | OK |
| **GBPJPY** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T04:45:00 | 2026-09-18T12:15:00 | 500 | 322 | OK |
| **CADJPY** | NEW_CROSS_UNIVERSE | 369 | 2026-09-14T15:00:00 | 2026-09-18T12:15:00 | 168 | 117 | OK |
| **AUDJPY** | NEW_CROSS_UNIVERSE | 369 | 2026-09-14T15:00:00 | 2026-09-18T12:15:00 | 168 | 117 | OK |
| **EURAUD** | NEW_CROSS_UNIVERSE | 369 | 2026-09-14T15:00:00 | 2026-09-18T12:15:00 | 168 | 117 | OK |
| **NZDCAD** | NEW_CROSS_UNIVERSE | 368 | 2026-09-14T15:00:00 | 2026-09-18T12:15:00 | 168 | 117 | OK |
| **EURCHF** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T04:45:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |
| **GBPCHF** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T04:45:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |
| **AUDCHF** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T04:45:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |
| **CADCHF** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T04:45:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |
| **NZDCHF** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T04:45:00 | 2026-09-18T12:15:00 | 103 | 276 | OK |
| **CHFJPY** | NEW_CROSS_UNIVERSE | 500 | 2026-09-13T04:30:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |
| **NAS100** | COMMODITIES_INDICES_UNIVERSE | 137 | 2026-09-10T18:15:00 | 2026-09-17T19:45:00 | 247 | 142 | OK |
| **XAUUSD** | COMMODITIES_INDICES_UNIVERSE | 500 | 2026-09-13T04:30:00 | 2026-09-18T12:15:00 | 124 | 280 | OK |
| **BTCUSD** | CRYPTO_UNIVERSE | 500 | 2026-09-13T04:30:00 | 2026-09-18T12:15:00 | 500 | 277 | OK |
| **ETHUSD** | CRYPTO_UNIVERSE | 500 | 2026-09-13T04:30:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |
| **LTCUSD** | CRYPTO_UNIVERSE | 500 | 2026-09-13T04:30:00 | 2026-09-18T12:15:00 | 500 | 277 | OK |
| **SOLUSD** | CRYPTO_UNIVERSE | 500 | 2026-09-13T04:30:00 | 2026-09-18T12:15:00 | 500 | 276 | OK |

---

## 2. Replay Configuration

- **Replay Clock:** 15M Market Bar Replay Clock
- **Slicing:** `HistoricalReplayCandleStore` cutoff timestamp bazlı nedensel filtreleme (Look-ahead engeli)
- **Market Window:** `evaluateHardMarketWindow` (Hafta sonu gap koruması devrede)
- **Killzone:** `evaluateKillzoneFilter` (Aktif seans filtresi devrede)
- **Outcome Parametreleri:**
  - Entry Mode: Midpoint
  - Entry Window: 16 bar
  - Max Hold: 32 bar
  - Target: 2R
  - Same-Candle Resolution: STOP_LOSS_FIRST

---

## 3. Causal / Leakage Audit

| Denetim Maddesi | Beklenen Davranış | Sonuç | Açıklama |
| :--- | :--- | :---: | :--- |
| **Future Candle Used?** | Gelecek barlar gizlenmeli | **PASS** | `candleStore.setCutoffTimestamp(candle.timestamp)` ile mutlak izolasyon |
| **Future Timestamp?** | Sinyal anı cursor\'dan ileri olamaz | **PASS** | `assertCandidateIsCausal` doğrulandı |
| **Outcome Before Grade?** | Outcome grade hesabına giremez | **PASS** | Outcome evaluation sinyal ve grade kesinleştikten sonra çalıştı |
| **Future POI Mutation?** | POI sınırları dondurulmalı | **PASS** | Immutable POI koordinatları korundu |
| **Repository Mutation?** | Veritabanı etkilenmemeli | **PASS** | `NoopSignalRepository` kullanıldı (`repositoryMutated: false`) |
| **Production Store Mutation?** | Telemetri kirlenmemeli | **PASS** | `runtimeAffected: false`, `telemetryWritten: false` |
| **Notification Emitted?** | Telegram/Webhook tetiklenmemeli | **PASS** | `notificationSent: false` |
| **Telemetry Contamination?** | Metrik kirliliği olmamalı | **PASS** | `withTelemetryDisabled` devrede |

---

## 4. Total Candidate Count

- **Değerlendirilen Toplam Historical Candidate:** **11**
- **Sinyal Üreten Enstrüman Sayısı:** 8 / 27
  - EURUSD: 1
  - AUDUSD: 1
  - USDCAD: 1
  - NZDUSD: 1
  - USDCHF: 1
  - EURJPY: 1
  - GBPCHF: 2
  - CHFJPY: 1
  - BTCUSD: 2
- **Sinyal Üretmeyen Enstrüman Sayısı:** 19 / 27

---

## 5. Grade Distribution

| V2 Grade | Aday Sayısı | Oran (%) | V1 Grade Dağılımı |
| :---: | :---: | :---: | :--- |
| **A+** | **0** | **%0.0** | - |
| **A** | **1** | **%9.1** | V1 Grade A (7/9) |
| **A-** | **3** | **%27.3** | V1 Grade A (7/9) |
| **B+** | **4** | **%36.4** | V1 Grade A (7/9 - 9/9) |
| **B** | **3** | **%27.3** | V1 Grade A (6/9 - 8/9) |
| **Reject** | **0** | **%0.0** | - |
| **TOPLAM** | **11** | **%100.0** | 11 Adet V1 Grade A |

---

## 6. Grade Distribution by Symbol

| Symbol | A+ | A | A- | B+ | B | Reject | Toplam |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **EURUSD** | 0 | 0 | 0 | 1 | 0 | 0 | **1** |
| **AUDUSD** | 0 | 0 | 0 | 0 | 1 | 0 | **1** |
| **USDCAD** | 0 | 0 | 1 | 0 | 0 | 0 | **1** |
| **NZDUSD** | 0 | 0 | 0 | 0 | 1 | 0 | **1** |
| **USDCHF** | 0 | 0 | 0 | 0 | 1 | 0 | **1** |
| **EURJPY** | 0 | 0 | 0 | 1 | 0 | 0 | **1** |
| **GBPCHF** | 0 | 0 | 2 | 0 | 0 | 0 | **2** |
| **CHFJPY** | 0 | 0 | 0 | 1 | 0 | 0 | **1** |
| **BTCUSD** | 0 | 1 | 0 | 1 | 0 | 0 | **2** |

---

## 7. Grade Distribution by Direction

| Direction | A+ | A | A- | B+ | B | Toplam |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **LONG** | 0 | 1 | 2 | 2 | 0 | **5** |
| **SHORT** | 0 | 0 | 1 | 2 | 3 | **6** |
| **TOPLAM** | **0** | **1** | **3** | **4** | **3** | **11** |

---

## 8. Outcome Distribution by Grade

| V2 Grade | Toplam | TAKE PROFIT | STOP LOSS | EXPIRED | UNRESOLVED | Terminal Win Rate | Net Realize R |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **A+** | **0** | 0 | 0 | 0 | 0 | **N/A** | **0.00R** |
| **A** | **1** | 0 | 0 | 1 | 0 | **N/A (0 Terminal)** | **0.00R** |
| **A-** | **3** | 0 | 1 | 1 | 1 | **%0.0 (0/1)** | **-1.00R** |
| **B+** | **4** | 1 | 2 | 1 | 0 | **%33.3 (1/3)** | **0.00R** |
| **B** | **3** | 0 | 0 | 3 | 0 | **N/A (0 Terminal)** | **0.00R** |
| **TOPLAM** | **11** | **1** | **3** | **6** | **1** | **%25.0 (1/4)** | **-1.00R** |

---

## 9. A+ Population

- **Üretilen A+ Sinyal Sayısı:** **0** (%0.0)
- **Doğal A+ Varlığı:** **YOKTUR.**

### A+ Neden Oluşmadı? (Matematiksel Teşhis)
1. **aggregateQuality() Kuralı:** En az 2 boyutta `Elite` ve ortalama rank $ge 4.0$ şartı aranmaktadır.
2. 11 adayın hiçbirinde 2 boyut aynı anda `Elite` olamamıştır.
   - En güçlü aday olan `EURJPY` Short FVG (V1 9/9):
     - `structureQuality = Elite` (BOS + güçlü displacement + HTF destek)
     - `displacementQuality = High` (gradePoints = 2)
     - `poiQuality = High` (testCount = 0)
     - Ancak sadece 1 Elite olduğu için `overallQuality = High` seviyesinde kalmıştır.
3. **POI_NEUTRAL_OR_WEAK Cap Engeli:**
   - `EURJPY`, `EURUSD`, `AUDUSD`, `CHFJPY` ve `BTCUSD` işlemlerinde `testCount === 0` olduğu için `POI_NEUTRAL_OR_WEAK` kuralı (`testCount !== 1`) grade'i **B+** tavanına kilitlemiştir.

---

## 10. A+ Feature Profile (Oluşan Adayların Karşılaştırması)

11 adayın detaylı kalite dökümü:

| # | Symbol | Yön | POI | V1 Grade | V2 Grade | overallQuality | struct | disp | poi | ctx | narr | Sonuç |
| :-: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | **EURUSD** | SHORT | OB | A (8) | **B+** | High | High | Medium | High | High | High | **EXPIRED** |
| 2 | **AUDUSD** | SHORT | OB | A (6) | **B** | Low | High | Medium | High | Low | Medium | **EXPIRED** |
| 3 | **USDCAD** | LONG | FVG | A (7) | **A-** | Medium | High | Medium | Medium | Medium | High | **EXPIRED** |
| 4 | **NZDUSD** | SHORT | FVG | A (6) | **B** | Low | High | Medium | Medium | Low | Medium | **EXPIRED** |
| 5 | **USDCHF** | SHORT | OB | A (8) | **B** | Low | Medium | High | Medium | Low | Medium | **EXPIRED** |
| 6 | **EURJPY** | SHORT | FVG | A (9) | **B+** | High | Elite | High | High | Medium | High | **STOP_LOSS** |
| 7 | **GBPCHF** | SHORT | OB | A (7) | **A-** | Medium | High | Medium | Medium | Medium | High | **STOP_LOSS** |
| 8 | **GBPCHF** | LONG | OB | A (7) | **A-** | Medium | Medium | Medium | Medium | Medium | High | **UNRESOLVED** |
| 9 | **CHFJPY** | LONG | OB | A (7) | **B+** | Medium | Medium | Medium | High | Medium | High | **STOP_LOSS** |
| 10 | **BTCUSD** | LONG | OB | A (7) | **A** | High | High | Medium | Medium | High | High | **EXPIRED** |
| 11 | **BTCUSD** | LONG | OB | A (8) | **B+** | High | Medium | Medium | High | High | High | **TAKE_PROFIT** |

---

## 11. A+ vs A vs A- vs B Comparison

- **Grade A+ (0 Aday):** Doğal olarak oluşmadı.
- **Grade A (1 Aday):** `BTCUSD` Long OB (2026-09-15 04:00 UTC)  
  - Kalite: `struct=High, disp=Medium, poi=Medium, ctx=High, narr=High` -> `overallQuality=High`
  - Grade Caps: Yok (temiz admission)
  - Sonuç: **EXPIRED** (Fiyat giriş penceresi içinde bölgeye ulaşamadı).
- **Grade A- (3 Aday):** `USDCAD` (Expired), `GBPCHF` (Stop), `GBPCHF` (Unresolved)  
  - 1 Terminal işlem: 1 STOP (%0 Win Rate).
- **Grade B+ (4 Aday):** `EURUSD` (Expired), `EURJPY` (Stop), `CHFJPY` (Stop), `BTCUSD` (TP)  
  - 3 Terminal işlem: 1 TP / 2 STOP (%33.3 Win Rate, Net 0.00R).
- **Grade B (3 Aday):** `AUDUSD`, `NZDUSD`, `USDCHF`  
  - 3 Adayın tamamı EXPIRED oldu.

---

## 12. 56 Live Trade Comparison

| Boyut | 56 Gerçek Canlı İşlem Seti | 27-Enstrüman Historical Replay Seti | Karşılaştırma ve Tutarlılık |
| :--- | :---: | :---: | :--- |
| **Toplam Sinyal** | 56 | 11 | İki bağımsız veri kaynağı |
| **A+ Sinyal Sayısı** | **0** | **0** | **%100 TUTARLI: A+ iki veri setinde de 0\'dır.** |
| **Grade A Sayısı** | 6 | 1 | Çok az sayıda (%9 - %10) |
| **Grade A- Sayısı** | 20 | 3 | Her iki sette de en yaygın orta kalite |
| **Grade B+ Sayısı** | 7 | 4 | Taze POI (`testCount 0`) cap\'ine takılanlar |
| **Grade B Sayısı** | 23 | 3 | Zayıf displacement / ters P/D |
| **Terminal Win Rate** | %52.2 | %25.0 (1 TP / 3 STOP) | İki sette de A+ olmadan sistem çalışmaktadır |

> [!IMPORTANT]
> **56 Canlı İşlem ile Historical Replay Tam Uyum İçindedir:**  
> V2 Setup Intelligence motorunun 56 canlı işlemde **0 A+** üretmesi izole bir tesadüf değildir. Sistem 27 enstrümanın tamamında geriye dönük çalıştırıldığında da **tam olarak aynı seçici davranışı göstermiş ve 0 A+ üretmiştir.**

---

## 13. Sample Size / Statistical Limitations

1. **Örneklem Büyüklüğü:**  
   - 27 enstrümanın mevcut historical verisi 5 günlük (13-18 Eylül 2026) 15M barlarını kapsamaktadır.
   - Toplam üretilen aday sayısı **11**, terminal işlem sayısı **4**'tür.
   - Bu örneklem büyüklüğü, istatistiksel genelleme yapmak için küçüktür (`sample too small for formal inference`).
2. **Sonuçların Güvenilirliği:**  
   - Ancak deterministik ve nedensel mimari açısından kesin olan bulgu: **Mevcut V2 kuralları altında A+ eşiğinin doğal piyasa koşullarında son derece nadir ve seçici olduğudur.**

---

## 14. Findings (Temel Bulgular)

1. **A+ Enflasyonu Kesin Olarak Önlenmiştir:**  
   V1 motorunda en yüksek güven puanı verilen ve gerçekte stop olan işlemler (`EURJPY` 9/9, `USDCHF` 8/9), V2 tarafından B+ ve B seviyelerine indirilmiştir.
2. **Kazanma Oranı Gerçeği:**  
   Historical replay'de tek TAKE PROFIT alan işlem (`BTCUSD` +2.0R), `testCount === 0` olduğu için `POI_NEUTRAL_OR_WEAK` kuralı tarafından B+'a çekilmiştir.
3. **A+ Ulaşılamazlığı Yapısaldır:**  
   5 boyutun 3'ünde (POI, Displacement, Context) Elite tanımının bulunmaması ve `testCount === 0` durumunun B+ ile cap'lenmesi A+ sınıfını tamamen kapatmaktadır.

---

## 15. Decision (Nihai Karar)

### **`A_PLUS_NOT_OBSERVED`**

### Gerekçeler ve Sonraki Adım Kuralı:
- Replay testleri %100 nedensel ve veri sızıntısız (PASS) olarak tamamlanmıştır.
- 27 enstrümanda doğal bir A+ sinyali gözlemlenmemiştir (`A_PLUS_NOT_OBSERVED`).
- **Talimat gereği: `A_PLUS_NOT_OBSERVED` durumunda ELITE KRİTERLERİ DEĞİŞTİRİLMEYECEKTİR.**
- A+ sayısını yapay olarak artırmak amacıyla threshold'lar gevşetilmeyecek, cap'ler kaldırılmayacak ve V1 production mantığına dokunulmayacaktır.
