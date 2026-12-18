# ChecklistTrigger — Kontrollü Hipotez Deneyleri Raporu (`Controlled Hypothesis Results: H1–H5`)

- **Denetim Tarihi:** `2026-12-09`
- **Ön-Kayıt Protokolü:** `reports/checklisttrigger_preregistration.md` (SHA-256: `7DD680E1BC1245E8DDFFBBE962093890790A133839B6EF03630178374AEBF9C6`)
- **Çalıştırılan Motor ve Analiz Betikleri:**
  - `research/run_ct_research_suite.ts` (`dist_research/research/run_ct_research_suite.js` olarak derlenip 9 sembol × tüm kollar için deterministik yürütüldü)
  - `research/analyze_ct_results.py` (`B = 10,000` haftalık ISO-takvim kümesi block bootstrap, `seed = 20261209`, Holm-Bonferroni çoklu test düzeltmesi)
- **Birleştirilmiş Çıktı Dosyaları:** `reports/ct_artifacts/hypothesis_arms_h1_h4.json`, `reports/ct_artifacts/hypothesis_h5_usdcad_1m.json`, `reports/ct_artifacts/h1_h5_complete_stats.json`

---

## 1. Deney Mimarisi ve Kilitli Dönem Sınırları

- **Sembol Evreni (`H1`–`H4`, 9 Sembol):** `EURUSD`, `GBPUSD`, `USDCAD`, `USDJPY`, `XAUUSD`, `BTCUSD`, `ETHUSD`, `SOLUSD`, `LTCUSD` (`2025-10-10T08:00:00Z` – `2026-10-10T04:15:00Z`).
- **`H5` (`1M` Onay) Evreni:** Yerel diskte derin `1M` verisi bulunan tek sembol `USDCAD` (`95,000` adet gerçek `1M` mum: `2026-07-13T00:13:00Z` – `2026-10-13T10:32:00Z`, sıkı nedensellik şartı `t_1m >= t_open_15m + 15m`).
- **Kronolojik Veri Bölünmesi (`60% / 20% / 20%`):**
  - `TRAIN`: `2025-10-10T00:00:00Z` – `2026-05-16T23:59:59Z`
  - `VAL`: `2026-05-17T00:00:00Z` – `2026-07-28T23:59:59Z`
  - `LOCKED OOS`: `2026-07-29T00:00:00Z` – `2026-10-10T23:59:59Z`
- **Tek-Bileşen İzolasyonu:** Her deneyde yalnızca test edilen bileşen değiştirilmiş; aynı semboller, aynı tarih sınırları, aynı Killzone/market-window, aynı mesafe/mikro-kutu gürültü tabanı, aynı `MECHANICAL_15M_MIDPOINT` (`Plan B`: `%50 TP1@1.0R + BE`, `%50 TP2@2.0R`, `STOP_LOSS_FIRST`) ve aynı varlık-sınıfı `Base 1.0x` maliyet modeli sabit tutulmuştur.

---

## 2. Ana Ablasyon Özeti (`B0_CTRL_ON` vs `H1`–`H4`, Tam 1 Yıl, `Base 1.0x` Maliyet)

| Deney Kolu | Sinyal | Tekil Aile | Dolmuş (`Filled`) | `EXPIRED` / İptal | Aktif Hafta | Brüt `E[R]` / İşlem | Maliyet `R` / İşlem | **Net `E[R]` / İşlem** | **Net `E[R]` / Sinyal** | PF | WR (%) | Max DD (`R`) | Haftalık Bootstrap `%95 GA` | Tek-Yönlü `p(E[R]>0)` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|
| **`B0_CTRL_ON`** *(Referans: Tüm Filtreler Açık)* | 404 | 404 | 203 (`%50.3`) | 157 / 43 | 51 | `+0.0074R` | `0.1707R` | **`-0.1634R`** | `-0.0821R` | `0.743` | `%45.8` | `36.82R` | `[-0.2965, -0.0326]` | `0.9930` |
| **`H1_HTF_OFF`** *(4H/1H Trend Filtresi Kapalı)* | 1,177 | 1,177 | 595 (`%50.6`) | 458 / 121 | 52 | `+0.1067R` | `0.1762R` | **`-0.0695R`** | `-0.0351R` | `0.876` | `%52.6` | `55.48R` | `[-0.1523, +0.0143]` | `0.9479` |
| **`H2_PD_STRICT`** *(Continuation P/D İstisnası Kapalı, Katı P/D)* | 53 | 53 | 26 (`%49.1`) | 23 / 4 | 20 | `-0.0962R` | `0.1911R` | **`-0.2872R`** | `-0.1409R` | `0.575` | `%42.3` | `7.47R` | `[-0.7388, +0.2341]` | `0.8623` |
| **`H2_PD_OFF`** *(Tüm P/D Kısıtları Kapalı)* | 990 | 990 | 500 (`%50.5`) | 375 / 113 | 52 | `+0.0220R` | `0.1748R` | **`-0.1528R`** | `-0.0772R` | `0.741` | `%49.6` | `85.16R` | `[-0.2492, -0.0584]` | `0.9994` |
| **`H3_SWEEP_REQUIRED_ALL`** *(Hem CHoCH Hem BOS İçin Sweep Zorunlu)* | 402 | 402 | 202 (`%50.2`) | 156 / 43 | 51 | `+0.0124R` | `0.1704R` | **`-0.1580R`** | `-0.0794R` | `0.751` | `%46.0` | `35.58R` | `[-0.2921, -0.0256]` | `0.9900` |
| **`H3_SWEEP_OFF_ALL`** *(Sweep Zorunluluğu Her İki Modelde Kapalı)* | 404 | 404 | 203 (`%50.3`) | 157 / 43 | 51 | `+0.0074R` | `0.1707R` | **`-0.1634R`** | `-0.0821R` | `0.743` | `%45.8` | `36.82R` | `[-0.2965, -0.0326]` | `0.9930` |
| **`H4_FRESH_DEDUP_OFF`** *(48s TTL, Test<=1 ve Aile Tekilleştirme Kapalı)* | 719 | 561 | 342 (`%47.6`) | 298 / 78 | 51 | `+0.0502R` | `0.1728R` | **`-0.1226R`** | `-0.0583R` | `0.793` | `%49.4` | `50.57R` | `[-0.2206, -0.0223]` | `0.9913` |

---

## 3. Dönem Bazlı (`TRAIN` / `VAL` / `LOCKED OOS`) Tutarlılık Tablosu (`Base 1.0x`)

| Deney Kolu | `TRAIN` Sinyal / Fill | `TRAIN` Net `E[R]` (`%95 GA`) | `VAL` Sinyal / Fill | `VAL` Net `E[R]` (`%95 GA`) | `OOS` Sinyal / Fill | `OOS` Net `E[R]` (`%95 GA`) |
|---|---:|---|---:|---|---:|---|
| **`B0_CTRL_ON`** | `259 / 136` | **`-0.2263R`** (`[-0.387, -0.076]`) | `73 / 35` | **`-0.0211R`** (`[-0.273, +0.252]`) | `72 / 32` | **`-0.0517R`** (`[-0.417, +0.406]`) |
| **`H1_HTF_OFF`** | `759 / 393` | **`-0.1042R`** (`[-0.216, +0.004]`) | `224 / 110` | **`-0.0478R`** (`[-0.235, +0.117]`) | `194 / 92` | **`+0.0529R`** (`[-0.070, +0.187]`) |
| **`H2_PD_STRICT`** | `29 / 13` | **`-0.0769R`** (`[-0.722, +0.579]`) | `15 / 8` | **`-0.6862R`** (`[-1.201, +0.349]`) | `9 / 5` | **`-0.1958R`** (`[-1.150, +1.235]`) |
| **`H2_PD_OFF`** | `637 / 331` | **`-0.2286R`** (`[-0.346, -0.115]`) | `184 / 90` | **`+0.0595R`** (`[-0.125, +0.255]`) | `169 / 79` | **`-0.0773R`** (`[-0.283, +0.137]`) |
| **`H3_SWEEP_REQUIRED_ALL`** | `258 / 136` | **`-0.2263R`** (`[-0.387, -0.076]`) | `72 / 34` | **`+0.0148R`** (`[-0.257, +0.321]`) | `72 / 32` | **`-0.0517R`** (`[-0.417, +0.406]`) |
| **`H3_SWEEP_OFF_ALL`** | `259 / 136` | **`-0.2263R`** (`[-0.387, -0.076]`) | `73 / 35` | **`-0.0211R`** (`[-0.273, +0.252]`) | `72 / 32` | **`-0.0517R`** (`[-0.417, +0.406]`) |
| **`H4_FRESH_DEDUP_OFF`** | `468 / 233` | **`-0.1828R`** (`[-0.291, -0.087]`) | `128 / 60` | **`+0.0197R`** (`[-0.231, +0.286]`) | `123 / 49` | **`-0.0105R`** (`[-0.310, +0.354]`) |

> **Walk-Forward Disiplini Kanıtı:** Hiçbir hipotez kolu `TRAIN + VAL` aşamasında pozitif net beklenti veya `>0` alt güven sınırı üretememiştir (`TRAIN` döneminde **7 kolun 7'si de negatiftir**). Dolayısıyla Bölüm 8 ve Bölüm 9 kuralları uyarınca hiçbir kol OOS sonrası geriye dönük optimize edilmemiş veya "kurtarılmış" aday olarak seçilmemiştir.

---

## 4. Marjinal Katkı ($\Delta \mathbb{E}[R]$) Eşleştirilmiş Haftalık Block Bootstrap ve Holm-Bonferroni Sonuçları

Aynı takvim haftalarındaki eşzamanlı piyasa şoklarını koruyan eşleştirilmiş haftalık küme bootstrap testi ($H_0: \Delta \mathbb{E}[R] = \mathbb{E}[R_{\text{Filtre Açık}}] - \mathbb{E}[R_{\text{Filtre Kapalı}}] \le 0$):

| Hipotez Karşılaştırması | `TRAIN+VAL` Hafta | `TRAIN+VAL` $\Delta \mathbb{E}[R]$ (`%95 GA`) | `TRAIN+VAL` Ham `p` | **Holm `p` (`TRAIN+VAL`)** | Tam 1Y $\Delta \mathbb{E}[R]$ (`%95 GA`) | **Holm `p` (1Y)** | İstatistiksel Yorum |
|---|---:|---|---:|---:|---|---:|---|
| **`H1`: HTF Trend Uyumu (`ON - OFF`)** | 42 | **`-0.0924R`** (`[-0.2166, +0.0286]`) | `0.9290` | **`1.0000`** | **`-0.0938R`** (`[-0.2099, +0.0245]`) | **`1.0000`** | **Ters Etki (Negatif Marjinal Katkı):** `4H+1H` tam trend uyumu zorunluluğu işlem başına net beklentiyi iyileştirmemiş, aksine `-0.0695R`'den `-0.1634R`'ye düşürmüştür (geç trend tepesinde mean-reversion tuzağı). |
| **`H2a`: Üretim P/D (`PROD - OFF`)** | 42 | **`-0.0172R`** (`[-0.1598, +0.1158]`) | `0.5985` | **`1.0000`** | **`-0.0105R`** (`[-0.1359, +0.1127]`) | **`1.0000`** | **Sıfır Marjinal Katkı:** Mevcut P/D filtresi sinyal sayısını `990`'dan `404`'e indirirken işlem başı beklentiyi hiç değiştirmemiştir (`-0.153R` vs `-0.163R`). |
| **`H2b`: Katı P/D (`STRICT - PROD`)** | 41 | **`-0.1247R`** (`[-0.6574, +0.4684]`) | `0.6613` | **`1.0000`** | **`-0.1239R`** (`[-0.5870, +0.4025]`) | **`1.0000`** | **Başarısız:** `shouldAllowTrendContinuationPD` istisnasını kapatıp katı P/D uygulamak örneklemeyi `26` işleme çökertmiş ve beklentiyi `-0.2872R`'ye kötüleştirmiştir. |
| **`H3`: Sweep Zorunluluğu (`REQ_ALL - OFF_ALL`)** | 41 | **`+0.0062R`** (`[0.0000, +0.0217]`) | `0.3696` | **`1.0000`** | **`+0.0053R`** (`[0.0000, +0.0184]`) | **`1.0000`** | **İhmal Edilebilir Fark (`2` sinyal):** Diğer sıkı filtreler (`runway`, `displacement`, `inducement`) varken `B0` içindeki `404` sinyalin zaten `402` adedinde arka plan sweep mevcuttur; kalan `2` sweepsiz BOS sinyalini elemek beklentiyi yalnızca `+0.005R` oynatmış ve toplam beklenti `-0.1580R`'de negatif kalmıştır. |
| **`H4`: POI Tazelik & Dedup (`ON - OFF`)** | 41 | **`-0.0429R`** (`[-0.1364, +0.0449]`) | `0.8273` | **`1.0000`** | **`-0.0407R`** (`[-0.1247, +0.0399]`) | **`1.0000`** | **Risk/Drawdown Azaltıcı, Ancak Edge Üretmiyor:** `48s` TTL + `SetupFamilyGuard` aynı impulse spamını önleyip toplam maksimum erimeyi (`Max DD`) **`50.57R`'den `36.82R`'ye** düşürmüştür; fakat tek başına pozitif beklenti yaratmamaktadır. |

---

## 5. Hipotez Bazlı Derinlemesine Bulgular (`H1` – `H5`)

### H1 — HTF Trend Alignment (`Durum: FAILED`)
- **Neden Marjinal Avantaj Sağlamadı?** `4H` ve `1H` üzerinde 5-mum fraktal `BOS` ikisi birden aynı yöne döndüğünde hareketin büyük kısmı zaten tamamlanmış olmaktadır. Bu noktada `15M` devam (`CONTINUATION`) sinyalleri aşırı uzamış dalgaların sonuna denk gelmektedir:
  - `B0_CTRL_ON` içinde **`CONTINUATION` (`BOS`)** kolu: `218` sinyal / `108` fill -> **`-0.2222R / işlem`**!
  - `B0_CTRL_ON` içinde **`REVERSAL` (`CHoCH`)** kolu: `186` sinyal / `95` fill -> **`-0.0964R / işlem`**.
  - HTF filtresi kapatıldığında (`H1_HTF_OFF`), `REVERSAL` işlemleri `372` doluma çıkıp brüt pozitif ama maliyet sonrası `-0.0400R`'de kalmıştır. Yani HTF filtresi işlem kalitesini artırmamakta, yalnızca sinyal puanını şişirip örneklemeyi daraltmaktadır.

### H2 — Premium / Discount Alignment (`Durum: FAILED`)
- Hem `REVERSAL` hem `CONTINUATION` kollarında P/D hizalaması pozitif beklenti üretememiştir:
  - `H2_PD_OFF`: `REVERSAL = -0.0958R` (`n=218`), `CONTINUATION = -0.1969R` (`n=282`).
  - `B0_CTRL_ON` (Üretim P/D): `REVERSAL = -0.0964R` (`n=95`), `CONTINUATION = -0.2222R` (`n=108`).
  - `H2_PD_STRICT` (Katı P/D): `REVERSAL = -0.3415R` (`n=20`), `CONTINUATION = -0.1065R` (`n=6`).
- Fraktal swing aralığına göre hesaplanan statik `%50` Fibonacci P/D bölgesi, maliyet sonrası anlamlı bir yön tahmin gücü taşımamaktadır.

### H3 — Liquidity Sweep Confirmation (`Durum: FAILED`)
- `H2_PD_OFF` geniş havuzunda (`500` dolmuş işlem) sweep bulunan (`n=480`, `-0.1523R`) ve bulunmayan (`n=20`, `-0.1658R`) kurulumlar arasında anlamlı fark yoktur.
- `B0_CTRL_ON` dar havuzunda sweepsiz geçen `1` dolmuş continuation işlemi `-1.2419R` zarar yazmış, onun elenmesi (`H3_SWEEP_REQUIRED_ALL`) beklentiyi `-0.1634R`'den `-0.1580R`'ye taşımıştır (`Holm p = 1.0000`). Sweep şartı hiçbir model ailesini pozitif bölgeye geçirememektedir.

### H4 — POI Freshness and Integrity (`Durum: FAILED` — *Operasyonel Risk Kontrolü Olarak Faydalı, Edge Kaynağı Değil*)
- Tazelik ve tekilleştirme kapatıldığında (`H4_FRESH_DEDUP_OFF`), `561` benzersiz aileden `719` sinyal (`158` kopya/ikiz sinyal!) üretilmiş ve kümülatif net kayıp `-33.16R`'den **`-41.93R`**'ye, maksimum drawdown **`36.82R`'den `50.57R`'ye** büyümüştür.
- Dolayısıyla `SetupFamilyGuard` ve `poiTestCount <= 1` kuralları sinyal spamını ve sermaye erimesini sınırlamakta başarılıdır; ancak alttaki giriş sinyali negatif beklentili olduğu için pozitif edge üretmemektedir.

### H5 — 1M Entry Confirmation (`USDCAD`, 95,000 Gerçek `1M` Mum, `2026-07-13` – `2026-10-13`) (`Durum: INCONCLUSIVE / FAILED`)
15M sinyal mumu kapandıktan **sonra** (`t_1m >= t_close_15m`) başlayan nedensel `1M` mumları üzerinde üç ayrı mekanik kohort karşılaştırılmıştır:

| Aday Havuzu (`USDCAD` 92 Gün) | Execution Kohortu | Sinyal | Dolmuş (`Filled`) | Ortalama Maliyet (`R`/İşlem) | Brüt `E[R]` / İşlem | **Net `E[R]` / İşlem (`Base 1.0x`)** | Net `E[R]` (`1.5x` Stres) | Sonuç Dağılımı |
|---|---|---:|---:|---:|---:|---:|---:|---|
| **Üretim Adayları (`PRODUCTION_CANDIDATES`)** | `MECHANICAL_15M_MIDPOINT` | 3 | 1 | `0.1975R` | `+1.5000R` | `+1.3025R` *(sığ temas belirsiz!)* | `+1.2037R` | `1 TP2`, `2 EXPIRED` (`n=1`, yetersiz örneklem) |
| **Üretim Adayları (`PRODUCTION_CANDIDATES`)** | `ONE_MINUTE_UNICORN_SNIPER` | 3 | 1 | **`0.2723R`** | `-1.0000R` | **`-1.2723R`** | `-1.4085R` | `1 SL`, `2 NO_1M_UNICORN` |
| **Üretim Adayları (`PRODUCTION_CANDIDATES`)** | `USER_SHADOW_1M_AMBUSH` | 3 | 2 | **`0.3988R`** | `-0.5000R` | **`-0.8988R`** | `-1.0981R` | `1 SL`, `1 OPEN (0R)`, `1 RR<2` |
| **Geniş 15M Yapısal Havuz (`BROAD_15M`)** | `MECHANICAL_15M_MIDPOINT` | 6 | 0 | `0.0000R` | `0.0000R` | `0.0000R` | `0.0000R` | `6 EXPIRED` |
| **Geniş 15M Yapısal Havuz (`BROAD_15M`)** | `ONE_MINUTE_UNICORN_SNIPER` | 6 | 2 | **`0.5210R`** | `-0.2500R` | **`-0.7710R`** | `-1.0315R` | `1 TP1_BE`, `1 SL`, `3 NO_1M`, `1 NO_TOUCH` |
| **Geniş 15M Yapısal Havuz (`BROAD_15M`)** | `USER_SHADOW_1M_AMBUSH` | 6 | 4 | **`0.3965R`** | `0.0000R` | **`-0.3965R`** | `-0.5948R` | `2 TP1_BE`, `1 SL`, `1 OPEN`, `1 RR<2`, `1 ARMED` |

- **Kritik Mikro-Yapı Bulgusu (`1M` Spread Vergisi):** `15M Midpoint` girişlerinde ortalama işlem maliyeti **`0.17R – 0.20R`** iken, `1M` onay motorları (`Unicorn` ve `UserShadow`) stop mesafesini `3`–`4 pip` seviyesine daralttığı için `1.6 pip` round-trip `USDCAD` maliyeti işlem başına **`0.39R – 0.52R`** (`1.5x` streste **`0.60R – 0.78R`**!) seviyesine fırlamaktadır! Ayrıca yerel `1M` verisi yalnızca tek sembolde (`USDCAD`, `92` gün, `n <= 4` dolum) mevcut olduğundan `H5` örneklem büyüklüğü açısından **`INCONCLUSIVE`**, mevcut mekanik mikro-stop maliyet yapısı açısından ise negatif beklentilidir.
