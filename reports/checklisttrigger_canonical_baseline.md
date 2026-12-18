# ChecklistTrigger — Kanonik Baseline Backtest Raporu (`Canonical Production Baseline: B0`)

- **Denetim Tarihi:** `2026-12-09`
- **Ön-Kayıt Protokolü:** `reports/checklisttrigger_preregistration.md` (SHA-256: `7DD680E1BC1245E8DDFFBBE962093890790A133839B6EF03630178374AEBF9C6`)
- **Çalıştırılan Motor:** `research/run_ct_research_suite.ts` -> `runExactProductionPipelineAudit(datasets, useCausalCloseTs=true, applyPollerGuards=true)`
- **İstatistiksel Çıktı:** `reports/ct_artifacts/ct_statistical_summary.json` (`canonical_b0`)

---

## 1. Sabitlenen Kanonik Araştırma Protokolü (`B0`)

Üretim SMC sinyal motorunun (`server/pipeline.ts` + `server/poller.ts` kapıları) davranışı **hiçbir eşik veya kural değiştirilmeden**, yalnızca replay zaman damgası hatası (`analysisTimestamp = barOpenTs + 15m`) ve duvar saati staleness kontrolü düzeltilerek 1 yıllık tarihsel veri üzerinde koşturulmuştur:

- **Sembol Evreni (9 Sembol):** `EURUSD`, `GBPUSD`, `USDCAD`, `USDJPY`, `XAUUSD`, `BTCUSD`, `ETHUSD`, `SOLUSD`, `LTCUSD`.
- **Tarih Aralığı:** `2025-10-10T08:00:00Z` – `2026-10-10T04:15:00Z` (`51` aktif işlem haftası).
- **Veri Bölünmesi:** `TRAIN` (`2025-10-10`..`2026-05-16`), `VAL` (`2026-05-17`..`2026-07-28`), `LOCKED OOS` (`2026-07-29`..`2026-10-10`).
- **Üretim Kapıları:** `evaluateHardMarketWindow` + `evaluateKillzoneFilter` + `runPipeline` (`V1 GradeCalculator` + `V2 SetupQualityRules`) + `SetupFamilyGuard` + `NotifiedStore` (3s sembol cooldown & impulse dedupe) + `SignalValidationGate`.
- **Giriş Geçerliliği ve Tutma:** `48` piyasa mumu (`12` saat) limit emir geçerliliği, `isSliceThroughCandle` tepkisiz delip-geçme iptali, `96` mum (`24` saat) maksimum tutma süresi, aynı mum `SL/TP` çakışmasında muhafazakâr **`STOP_LOSS_FIRST`**.
- **Dürüst Muhasebe Planları:**
  - **`Plan B` (Birincil — Üretim Kısmi-TP + BE):** `%50` pozisyon `+1.0R` (`TP1`)'de kapanır ve kalan `%50` girişe (`BE`) çekilir (`TP2_FULL = +1.50R`, `TP1_BE = +0.50R`, `SL = -1.00R`).
  - **`Plan A` (Saf `2.0R`):** Kısmi kapanış ve BE olmadan `%100` pozisyon `TP2 = +2.00R`, `SL = -1.00R`.
- **Varlık Sınıfına Özgü Round-Trip `Base 1.0x` Maliyet Modeli (Senaryo Bazlı — Gerçek Tarihsel Tick/Spread Olmadığı İçin Açık Varsayım):**
  - `EURUSD`: `1.2 pip` (`0.00012`) | `GBPUSD`, `USDCAD`: `1.6 pip` (`0.00016`) | `USDJPY`: `1.6 pip` (`0.016`) | `XAUUSD`: `$0.45` | `BTCUSD`, `ETHUSD`: `8 bps` (`%0.08`) | `SOLUSD`, `LTCUSD`: `12 bps` (`%0.12`). Her işlemde `costR = roundTripCostPrice / riskDistance` formülüyle tam stop mesafesine oranlanarak düşülmüştür.

---

## 2. Kanonik Baseline (`B0`) Kohort Performans Özeti (Tam 1 Yıl, `Base 1.0x` Maliyet)

| Metrik | `MECHANICAL_15M_MIDPOINT` (`Plan B`: Kısmi-TP+BE) | `MECHANICAL_15M_MIDPOINT` (`Plan A`: Saf 2R) | `MECHANICAL_15M_ZONE_TOUCH` (`Plan B`: Kısmi-TP+BE) | `MECHANICAL_15M_ZONE_TOUCH` (`Plan A`: Saf 2R) |
|---|---:|---:|---:|---:|
| **Toplam Sinyal Sayısı (`Signal Count`)** | **402** | **402** | **402** | **402** |
| **Benzersiz Setup Ailesi (`Unique Setups`)** | **402** | **402** | **402** | **402** |
| **Dolmuş İşlem (`Filled Count`)** | **201 (`%50.00`)** | **201 (`%50.00`)** | **246 (`%61.19`)** | **246 (`%61.19`)** |
| **Zaman Aşımı (`Expired Count`)** | 157 (`%39.05`) | 157 (`%39.05`) | 117 (`%29.10`) | 117 (`%29.10`) |
| **İptal (`Prior SL` + `Slice-Through`)** | 43 (`19 + 24`) | 43 (`19 + 24`) | 38 (`28 + 10`) | 38 (`28 + 10`) |
| **Belirsiz / Dönem Sonu Açık (`Unknown`)** | 1 | 1 | 1 | 1 |
| **Sığ Temas (`FILL_UNCERTAIN` < 0.5×maliyet)** | 38 (`%18.9` fill içinde) | 38 | 42 (`%17.1` fill içinde) | 42 |
| **Aynı Mum SL/TP Çakışması (`Collision`)** | 9 | 9 | 3 | 3 |
| **Çıkış Dağılımı (`TP2 / TP1_BE / SL / Time`)** | `64 / 27 / 110 / 0` | `~73 TP / 128 SL` | `61 / 63 / 119 / 3` | `~77 TP / 169 SL` |
| **Brüt Toplam PnL (`R`)** | `-0.50R` | `+17.20R` | `+4.78R` | `-19.58R` |
| **Toplam Maliyet Katkısı (`Cost Total R`)** | `-34.31R` (`0.1707R/işlem`) | `-34.31R` (`0.1707R/işlem`) | `-26.17R` (`0.1064R/işlem`) | `-26.17R` (`0.1064R/işlem`) |
| **Net Toplam PnL (`R`)** | **`-34.81R`** | **`-17.12R`** | **`-21.39R`** | **`-45.75R`** |
| **Brüt Expectancy (`R / trade`)** | `-0.0025R` | `+0.0856R` | `+0.0194R` | `-0.0796R` |
| **Net Expectancy (`R / trade`)** | **`-0.1732R`** | **`-0.0852R`** | **`-0.0870R`** | **`-0.1860R`** |
| **Net Expectancy (`R / signal`)** | **`-0.0866R`** | **`-0.0426R`** | **`-0.0532R`** | **`-0.1138R`** |
| **Profit Factor (`Net`)** | **`0.7306`** | **`0.8860`** | **`0.8377`** | **`0.7534`** |
| **Win Rate (`Net > 0`)** | `%45.27` | `%36.32` | `%51.22` | `%31.30` |
| **Ortalama Kazanç / Ortalama Kayıp (`R`)** | `+1.0375R / -1.1748R` | `+1.8217R / -1.1727R` | `+0.8766R / -1.0987R` | `+1.8157R / -1.0980R` |
| **Maksimum Drawdown (`Max DD R`)** | **`38.48R`** | **`34.76R`** | **`35.93R`** | **`58.21R`** |
| **Ortalama `MFE` / `MAE` (`R`)** | `1.2434R / 1.0365R` | `1.2434R / 1.0365R` | `1.1872R / 1.0448R` | `1.1872R / 1.0448R` |
| **Ortalama Giriş Gecikmesi (`15M Bar`)** | `21.44` bar (`5.36` saat) | `21.44` bar | `20.20` bar (`5.05` saat) | `20.20` bar |
| **Ortalama Tutma Süresi (`15M Bar`)** | `5.15` bar (`1.29` saat) | `5.15` bar | `13.07` bar (`3.27` saat) | `13.07` bar |
| **Haftalık Block Bootstrap `%95 GA` (`51` hafta)** | **`[-0.3083R, -0.0397R]`** | `[-0.2528R, +0.0863R]` | `[-0.2171R, +0.0408R]` | `[-0.3493R, -0.0280R]` |
| **Tek-Yönlü Bootstrap `p(E[R] > 0)`** | **`0.9946`** *(Negatif)* | `0.8368` *(Negatif)* | `0.9095` *(Negatif)* | `0.9893` *(Negatif)* |

---

## 3. Kritik Baseline Teşhisleri

1. **Brüt Sıfır-Toplam, Maliyet Sonrası Kesin Negatif:**
   - Mevcut üretim SMC motorunun brüt beklentisi `Plan B`'de **`-0.0025R/işlem`** (`64 × 1.5 + 27 × 0.5 - 110 × 1.0 = -0.50R`), yani maliyet öncesi tam anlamıyla **yazı-tura (`0.00R`)** düzeyindedir. İşlem başına ortalama **`0.1707R`** gerçekçi spread/komisyon/slippage maliyeti eklendiğinde strateji istatistiksel olarak anlamlı biçimde para kaybetmektedir (`-0.1732R/işlem`, `%95 GA` üst sınırı dahi `-0.0397R < 0`!).
2. **Dolum Belirsizliği (`FILL_UNCERTAIN`) Hassasiyet Analizi:**
   - OHLC verisinde limit fiyata yarı-spreadden (`< 0.5 × baseCostPrice`) daha sığ değen **`38` şüpheli fitil teması** (`FILL_UNCERTAIN`) dışlandığında, gerçekte yüksek olasılıkla dolacak **`163` işlemde** performans çok daha ağır biçimde çökmektedir:
     - **Tüm Dolumlar (`n = 201`):** Brüt `-0.0025R`, Net **`-0.1732R / işlem`** (`PF = 0.731`).
     - **Yalnızca Derin/Kesin Dolumlar (`n = 163`, sığ temaslar hariç):** Brüt `-0.0890R`, Net **`-0.2502R / işlem`** (`PF = 0.628`, `45 TP2, 24 BE, 94 SL`)!
   - **Nedeni (Adverse Selection / Ters Seçilim):** Sığ dokunuşla dönen limit emirler kazanan işlemleri oluştururken, gerçekten spread'i aşıp emri kesin dolduran fiyat hareketleri çoğunlukla bölgeyi ezip `SL` olmaktadır! Bu bulgu, OHLC temaslarını kesin broker dolumu saymanın backtest sonuçlarını yapay olarak yaklaşık **`+0.08R/işlem`** şişirdiğini kanıtlamaktadır.

---

## 4. Kronolojik Dönem (`TRAIN` / `VAL` / `OOS`) ve Sembol Bazlı Dağılım (`MECHANICAL_15M_MIDPOINT`, `Plan B`, `Base 1.0x`)

### 4.1. Dönem Bazlı Performans
| Dönem | Sinyal | Dolmuş (`Filled`) | `EXPIRED` / İptal | Brüt `E[R]` / İşlem | Net `E[R]` / İşlem | Net `E[R]` / Sinyal | PF | Haftalık `%95 GA` |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **`TRAIN` (60%)** | 257 | 134 (`%52.1`) | 88 / 35 | `-0.0709R` | **`-0.2420R`** | `-0.1262R` | `0.642` | `[-0.4080, -0.0872]` |
| **`VAL` (20%)** | 73 | 35 (`%48.0`) | 33 / 5 | `+0.1429R` | **`-0.0211R`** | `-0.0101R` | `0.963` | `[-0.2725, +0.2518]` |
| **`LOCKED OOS` (20%)** | 72 | 32 (`%44.4`) | 36 / 3 | `+0.1250R` | **`-0.0517R`** | `-0.0230R` | `0.910` | `[-0.4165, +0.4058]` |

*(Her üç dönemde de — `TRAIN`, `VAL` ve `OOS` — maliyet sonrası net beklenti **negatiftir**).*

### 4.2. Sembol Bazlı Performans (`Base 1.0x`)
| Sembol | Sinyal | Dolmuş (`Filled`) | `TP2 / BE / SL` | Maliyet `R`/İşlem | Brüt `E[R]` | **Net `E[R]` / İşlem** | Net Toplam `R` | PF | Haftalık `%95 GA` |
|---|---:|---:|---|---:|---:|---:|---:|---:|---|
| `USDJPY` | 45 | 22 | `9 / 7 / 6` | `0.1588R` | `+0.5000R` | **`+0.3412R`** | `+7.51R` | `2.073` | `[-0.0255, +0.7214]` *(GA 0'ı kesiyor; `n=22`)* |
| `SOLUSD` | 75 | 33 | `14 / 6 / 13` | `0.1809R` | `+0.3333R` | **`+0.1525R`** | `+5.03R` | `1.325` | `[-0.1996, +0.4657]` *(GA 0'ı kesiyor)* |
| `USDCAD` | 8 | 3 | `1 / 1 / 1` | `0.1884R` | `+0.3333R` | **`+0.1449R`** | `+0.43R` | `1.354` | `[-1.2270, +1.3025]` *(`n=3`)* |
| `XAUUSD` | 70 | 48 | `15 / 4 / 29` | `0.0659R` | `-0.0938R` | **`-0.1597R`** | `-7.66R` | `0.751` | `[-0.4286, +0.1215]` |
| `LTCUSD` | 51 | 28 | `10 / 4 / 14` | `0.3114R` | `+0.1071R` | **`-0.2043R`** | `-5.72R` | `0.695` | `[-0.6262, +0.2174]` |
| `EURUSD` | 22 | 9 | `3 / 0 / 6` | `0.1622R` | `-0.1667R` | **`-0.3288R`** | `-2.96R` | `0.578` | `[-0.9673, +0.5191]` |
| `ETHUSD` | 60 | 32 | `8 / 2 / 22` | `0.1683R` | `-0.2812R` | **`-0.4496R`** | `-14.39R` | `0.439` | `[-0.8410, -0.0022]` |
| `GBPUSD` | 23 | 7 | `1 / 1 / 5` | `0.1819R` | `-0.4286R` | **`-0.6105R`** | `-4.27R` | `0.281` | `[-1.1949, +0.1729]` |
| `BTCUSD` | 48 | 19 | `3 / 2 / 14` | `0.2253R` | `-0.4474R` | **`-0.6727R`** | `-12.78R` | `0.263` | `[-1.0875, -0.2881]` |

*(9 sembolün hiçbirinde haftalık block-bootstrap `%95` güven aralığı alt sınırı sıfırın üzerinde değildir; en iyi görünen `USDJPY`'de dahi `n=22` işlemle `%95 GA = [-0.0255R, +0.7214R]` sıfırı kesmekte ve 9 sembol çoklu test düzeltmesi sonrası `Holm p = 0.3024` ile istatistiksel olarak anlamsız kalmaktadır).*
