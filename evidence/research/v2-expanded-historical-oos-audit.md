# V2 Expanded Historical Out-of-Sample Audit

**Tarih:** 2026-09-18T14:20:57.192Z  
**Repo / Branch:** `ChecklistTriger` / `audit-fixes-2026-09`  
**Amaç:** V2 üretim kodunu ve kurallarını değiştirmeden, repodaki genişletilmiş tarihsel veri (özellikle 1 aylık genişletilmiş EURUSD verisi ve 27 enstrüman) üzerinde deterministik, out-of-sample replay ve V2 grade/outcome denetimi gerçekleştirmek.

---

## 1. Veri Kaynağı ve Kapsam Envanteri

Repodaki 27 finansal enstrümanın tüm zaman dilimleri (15m, 1h, 4h) taranmış ve kullanılabilir tarih aralıkları tespit edilmiştir:

| Enstrüman | 15M Bar | 1H Bar | 4H Bar | 15M Başlangıç | 15M Bitiş | Çoklu Zaman Dilimi (MTF) Kesişimi |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **EURUSD** | **2.995** | 500 | 500 | 2026-08-17 12:45 | 2026-09-17 17:15 | 2026-08-24 14:00 $\rightarrow$ 2026-09-17 09:00 |
| **GBPUSD** | 500 | 500 | 500 | 2026-09-13 06:45 | 2026-09-18 14:00 | 2026-09-13 06:45 $\rightarrow$ 2026-09-18 09:00 |
| **AUDUSD** | 500 | 500 | 442 | 2026-09-13 06:45 | 2026-09-18 14:00 | 2026-09-13 06:45 $\rightarrow$ 2026-09-18 09:00 |
| **USDCAD** | 500 | 500 | 441 | 2026-09-13 06:45 | 2026-09-18 14:00 | 2026-09-13 06:45 $\rightarrow$ 2026-09-18 09:00 |
| **USDJPY** | 500 | 500 | 276 | 2026-09-13 06:45 | 2026-09-18 14:00 | 2026-09-13 06:45 $\rightarrow$ 2026-09-18 09:00 |
| **NZDUSD** | 500 | 500 | 276 | 2026-09-13 06:45 | 2026-09-18 14:00 | 2026-09-13 06:45 $\rightarrow$ 2026-09-18 09:00 |
| **USDCHF** | 500 | 500 | 276 | 2026-09-13 06:45 | 2026-09-18 14:00 | 2026-09-13 06:45 $\rightarrow$ 2026-09-18 09:00 |
| **EURJPY** | 500 | 500 | 322 | 2026-09-13 06:45 | 2026-09-18 14:00 | 2026-09-13 06:45 $\rightarrow$ 2026-09-18 09:00 |
| **GBPCHF** | 500 | 500 | 276 | 2026-09-13 06:30 | 2026-09-18 14:00 | 2026-09-13 06:30 $\rightarrow$ 2026-09-18 09:00 |
| **CHFJPY** | 500 | 500 | 276 | 2026-09-13 06:15 | 2026-09-18 14:00 | 2026-09-13 06:15 $\rightarrow$ 2026-09-18 09:00 |
| **BTCUSD** | 500 | 500 | 277 | 2026-09-13 06:15 | 2026-09-18 14:00 | 2026-09-13 06:15 $\rightarrow$ 2026-09-18 12:00 |
| **Diğer 16 Enstrüman** | 140 - 500 | 105 - 500 | 117 - 322 | 2026-09-10/14 | 2026-09-18 14:00 | İlgili zaman aralıkları |

*Toplam Replay Edilen 15M Bar Sayısı:* **14.828 bar** (EURUSD'deki 2.995 bar dahil).

---

## 2. Data Quality Gate Doğrulaması (PASS)

Replay öncesinde tüm 27 enstrümanda veri kalitesi kontrol edilmiştir:
* **duplicate = 0**
* **ordering_errors = 0**
* **invalid_ohlc = 0**
* **timestamp_errors = 0**
* **Veri İnterpolasyonu / Sentetik Bar:** Kesinlikle yapılmamıştır (%100 saf piyasa verisi).
* **Veri Boşlukları (Gaps):** Yalnızca cuma akşamı piyasa kapanışı ile pazar akşamı açılışı arasındaki olağan hafta sonu boşlukları tespit edilmiş olup, hafta içi hiçbir anomali görülmemiştir.

---

## 3. Replay Çıktısı ve Sinyal Dağılımı

Genişletilmiş tarihsel replay sonucunda **12 adet aday sinyal** tespit edilmiştir:

| Sinyal ID | Enstrüman | Yön | Model | V1 | V2 Grade | Quality | Outcome | Realized R |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `EURUSD_15m_OB_1788217200000` | EURUSD | Long | BOS | A (8) | **A-** | Medium | EXPIRED | 0.00R |
| `EURUSD_15m_OB_1789364700000` | EURUSD | Short | BOS | A (8) | **B+** | High | EXPIRED | 0.00R |
| `AUDUSD_15m_OB_1789340400000` | AUDUSD | Short | BOS | A (7) | **B** | Low | EXPIRED | 0.00R |
| `USDCAD_15m_FVG_1789581600000` | USDCAD | Long | BOS | A (8) | **A-** | Medium | EXPIRED | 0.00R |
| `NZDUSD_15m_FVG_1789581600000` | NZDUSD | Short | BOS | A (6) | **B** | Low | EXPIRED | 0.00R |
| `USDCHF_15m_OB_1789373700000` | USDCHF | Short | BOS | A (6) | **B** | Low | EXPIRED | 0.00R |
| `EURJPY_15m_FVG_1789409700000` | EURJPY | Short | BOS | A (8) | **B+** | High | **STOP_LOSS** | -1.00R |
| `GBPCHF_15m_OB_1789458300000` | GBPCHF | Short | BOS | A (8) | **A-** | Medium | **STOP_LOSS** | -1.00R |
| `GBPCHF_15m_OB_1789709400000` | GBPCHF | Long | BOS | A (7) | **A-** | Medium | **STOP_LOSS** | -1.00R |
| `CHFJPY_15m_OB_1789511400000` | CHFJPY | Long | BOS | A (7) | **B+** | Medium | **STOP_LOSS** | -1.00R |
| `BTCUSD_15m_OB_1789389900000` | BTCUSD | Long | BOS | A (8) | **A** | High | EXPIRED | 0.00R |
| `BTCUSD_15m_OB_1789349400000` | BTCUSD | Long | BOS | A (8) | **B+** | High | **TAKE_PROFIT** | **+2.00R** |

---

## 4. V2 Grade ve Outcome Performans Matrisi

| Grade | Aday Sayısı | Dağılım (%) | TP | STOP | EXPIRED | UNRESOLVED | Terminal N | Win Rate (%) | Realized R |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A+** | **0** | **%0.0** | 0 | 0 | 0 | 0 | 0 | N/A | 0.00R |
| **A** | 1 | %8.3 | 0 | 0 | 1 | 0 | 0 | N/A | 0.00R |
| **A-** | 4 | %33.3 | 0 | 2 | 2 | 0 | 2 | **%0.0** | **-2.00R** |
| **B+** | 4 | %33.3 | 1 | 2 | 1 | 0 | 3 | **%33.3** | **0.00R** |
| **B** | 3 | %25.0 | 0 | 0 | 3 | 0 | 0 | N/A | 0.00R |
| **Toplam** | **12** | **%100.0** | **1** | **4** | **7** | **0** | **5** | **%20.0** | **-2.00R** |

---

## 5. Feature Provenance Doğrulaması

Genişletilmiş tarihsel replay'de kullanılan tüm feature'lar repodaki gerçek barlardan hesaplanmış ve evaluatör çıktılarından doğrudan kaydedilmiştir:
* `structure`: **EXACT_PERSISTED**
* `displacement`: **EXACT_PERSISTED**
* `poi`: **EXACT_PERSISTED**
* `context`: **EXACT_PERSISTED**
* `narrative`: **EXACT_PERSISTED**
* `quality / grade`: **EXACT_PERSISTED**
* `caps / penalties`: **EXACT_PERSISTED**

---

## 6. Monotonluk ve Karar Değerlendirmesi

1. **A+ Oluşumu:** Genişletilmiş EURUSD verisinde dahi (yaklaşık 3.000 bar) hiçbir aday aynı anda $ge 2$ Elite boyutu sağlayamamış ve A+ üretilememiştir (**A+ = 0**).
2. **Terminal İşlemler:** Toplam sonuçlanan işlem sayısı 5'tir ($N=5$).
   - Grade A- sınıfı 2 STOP ile **%0.0 Win Rate (-2.00R)** vermiştir.
   - Grade B+ sınıfı 1 TP, 2 STOP ile **%33.3 Win Rate (0.00R)** vermiştir.
3. **Nihai Karar:** `GRADE_NOT_YET_VALIDATED`.
   - Örneklem genişletilmesine rağmen terminal işlem havuzu istatistiksel genelleme için hala yetersiz büyüklüktedir ($N=5$).
   - Grade A- performansı B+'dan daha zayıf kalmaya devam etmektedir.

---

## 7. Üretim Bütünlüğü Doğrulaması

* **TypeScript Typecheck:** `npm run typecheck` $ightarrow$ **0 HATA (Exit 0)**
* **Jest Test Suite:** `npm test` $ightarrow$ **94/94 Test Suite PASS, 486/486 Test PASS**
* **Production Integrity:** V1/V2 üretim kodları, eşikler ve risk kuralları %100 korunmuştur.
