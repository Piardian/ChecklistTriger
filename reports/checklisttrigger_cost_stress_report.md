# ChecklistTrigger — İşlem Maliyeti ve Stres Analizi Raporu (`Cost & Microstructure Stress Report`)

- **Denetim Tarihi:** `2026-12-09`
- **Kaynak Veri ve İstatistik Dosyası:** `reports/ct_artifacts/ct_statistical_summary.json`
- **Kapsam:** Varlık sınıfına özgü maliyet modeli (`FX`, `Metal`, `Major Crypto`, `Alt Crypto`) ve 4 stres çarpanı (`Base 1.0x`, `Conservative 1.25x`, `1.5x Stress`, `2.0x Stress`) altında tüm execution kohortlarının ve `H1`–`H5` hipotez kollarının dayanıklılık testi.

---

## 1. Varlık Sınıfına Özgü Maliyet Varsayımları ve Şeffaflık Beyanı

Yerel JSON dosyalarında tarihsel `bid/ask` veya gerçek broker komisyon/slippage kaydı bulunmadığından, **gerçek broker maliyeti iddiasında bulunulmamış**; her varlık sınıfının tipik likidite yapısına uygun açık round-trip (giriş + çıkış toplam spread + komisyon + kayma) fiyat birimi varsayımları tanımlanmıştır:

| Varlık Sınıfı | Semboller | `Base (1.0x)` | `Conservative (1.25x)` | `1.5x Stress` | `2.0x Stress` | Kanonik `B0` Ortalama `1.0x` Maliyet (`R/işlem`) |
|---|---|---|---|---|---|---:|
| **FX Ana Majör** | `EURUSD` | `1.2 pip` (`0.00012`) | `1.5 pip` | `1.8 pip` | `2.4 pip` | `0.1622R` |
| **FX Diğer Majörler** | `GBPUSD`, `USDCAD` | `1.6 pip` (`0.00016`) | `2.0 pip` | `2.4 pip` | `3.2 pip` | `0.1819R` – `0.1884R` |
| **FX JPY** | `USDJPY` | `1.6 pip` (`0.016`) | `2.0 pip` | `2.4 pip` | `3.2 pip` | `0.1588R` |
| **Spot Altın (Metal)** | `XAUUSD` | `$0.45` | `$0.5625` | `$0.675` | `$0.90` | `0.0659R` |
| **Kripto Majör** | `BTCUSD`, `ETHUSD` | `8 bps` (`%0.08`) | `10 bps` (`%0.10`) | `12 bps` (`%0.12`) | `16 bps` (`%0.16`) | `0.1683R` – `0.2253R` |
| **Kripto Yüksek Beta** | `SOLUSD`, `LTCUSD` | `12 bps` (`%0.12`) | `15 bps` (`%0.15`) | `18 bps` (`%0.18`) | `24 bps` (`%0.24`) | `0.1809R` – `0.3114R` |

> **Neden `R` Cinsinden Maliyet Kritik?** `15M` OB/FVG kutularının `%50` midpoint girişinde stop mesafesi (`riskDistance`) kutunun yarısı + küçük tampon kadar olduğundan (FX'te çoğunlukla `7`–`12 pip`), `1.6 pip` gibi mütevazı bir round-trip maliyet bile işlem başına **`~0.17R`** tutmaktadır. `1M` mikro-yapı girişlerinde (`H5`) stop mesafesi `3`–`4 pip`'e indiğinde aynı `1.6 pip` maliyet işlem başına **`0.40R – 0.52R`** seviyesine çıkmaktadır!

---

## 2. Kanonik Baseline (`B0`) Kohortlarının Maliyet Stres Matrisi (9 Sembol, 1 Yıl)

| Execution Kohortu & Muhasebe Planı | Dolmuş İşlem | Brüt `E[R]` (`0.0x`) | **`Base 1.0x`** Net `E[R]` (PF) | **`Conservative 1.25x`** Net `E[R]` (PF) | **`1.5x Stress`** Net `E[R]` (PF) | **`2.0x Stress`** Net `E[R]` (PF) | `1.5x` / `2.0x` Ayakta Kaldı mı? |
|---|---:|---:|---|---|---|---|---|
| `MECHANICAL_15M_MIDPOINT` (`Plan B`: Kısmi-TP+BE) | 201 | `-0.0025R` | **`-0.1732R`** (`0.731`) | **`-0.2159R`** (`0.676`) | **`-0.2586R`** (`0.626`) | **`-0.3439R`** (`0.536`) | **HAYIR (`FAILED`)** |
| `MECHANICAL_15M_MIDPOINT` (`Plan A`: Saf 2.0R) | 201 | `+0.0856R` | **`-0.0852R`** (`0.886`) | **`-0.1278R`** (`0.835`) | **`-0.1705R`** (`0.787`) | **`-0.2559R`** (`0.701`) | **HAYIR (`FAILED`)** |
| `MECHANICAL_15M_ZONE_TOUCH` (`Plan B`: Kısmi-TP+BE) | 246 | `+0.0194R` | **`-0.0870R`** (`0.838`) | **`-0.1136R`** (`0.793`) | **`-0.1402R`** (`0.751`) | **`-0.1934R`** (`0.671`) | **HAYIR (`FAILED`)** |
| `MECHANICAL_15M_ZONE_TOUCH` (`Plan A`: Saf 2.0R) | 246 | `-0.0796R` | **`-0.1860R`** (`0.753`) | **`-0.2126R`** (`0.725`) | **`-0.2392R`** (`0.697`) | **`-0.2924R`** (`0.646`) | **HAYIR (`FAILED`)** |

**Önemli Gözlem (`Zone Touch` vs `Midpoint`):** `Zone Touch` kohortunda stop mesafesi tam kutu genişliği olduğu için işlem başına maliyet `0.1707R` yerine **`0.1064R`**'ye düşmektedir; ancak kazanma/ödül dengesi zayıf kaldığından `Base 1.0x` dahil tüm maliyet senaryolarında beklenti yine negatiftir (`-0.0870R` -> `2.0x`'te `-0.1934R`).

---

## 3. Tüm Hipotez Kollarının (`H1` – `H5`) Maliyet Stres Tablosu (`Plan B`)

| Hipotez Kolu | Dolmuş (`Filled`) | Brüt `E[R]` | **`Base 1.0x`** Net `E[R]` (`%95 GA`) | **`Conservative 1.25x`** Net `E[R]` | **`1.5x Stress`** Net `E[R]` (`%95 GA`) | **`2.0x Stress`** Net `E[R]` (`%95 GA`) | `1.5x` ve `2.0x` Dayanıklılık |
|---|---:|---:|---|---:|---|---|---|
| **`B0_CTRL_ON`** (Tüm Filtreler Açık) | 203 | `+0.0074R` | **`-0.1634R`** (`[-0.297, -0.033]`) | `-0.2060R` | **`-0.2487R`** (`[-0.383, -0.118]`) | **`-0.3341R`** (`[-0.469, -0.203]`) | **ÇÖKTÜ (`0` / `4`)** |
| **`H1_HTF_OFF`** (HTF Filtresi Kapalı) | 595 | `+0.1067R` | **`-0.0695R`** (`[-0.152, +0.014]`) | `-0.1136R` | **`-0.1576R`** (`[-0.242, -0.072]`) | **`-0.2457R`** (`[-0.332, -0.159]`) | **ÇÖKTÜ (`0` / `4`)** |
| **`H2_PD_STRICT`** (Katı P/D) | 26 | `-0.0962R` | **`-0.2872R`** (`[-0.739, +0.234]`) | `-0.3350R` | **`-0.3828R`** (`[-0.835, +0.142]`) | **`-0.4783R`** (`[-0.931, +0.050]`) | **ÇÖKTÜ (`0` / `4`)** |
| **`H2_PD_OFF`** (P/D Kapalı) | 500 | `+0.0220R` | **`-0.1528R`** (`[-0.249, -0.058]`) | `-0.1965R` | **`-0.2402R`** (`[-0.338, -0.145]`) | **`-0.3276R`** (`[-0.428, -0.232]`) | **ÇÖKTÜ (`0` / `4`)** |
| **`H3_SWEEP_REQUIRED_ALL`** (Tam Sweep) | 202 | `+0.0124R` | **`-0.1580R`** (`[-0.292, -0.026]`) | `-0.2006R` | **`-0.2432R`** (`[-0.378, -0.111]`) | **`-0.3284R`** (`[-0.465, -0.195]`) | **ÇÖKTÜ (`0` / `4`)** |
| **`H3_SWEEP_OFF_ALL`** (Sweep Kapalı) | 203 | `+0.0074R` | **`-0.1634R`** (`[-0.297, -0.033]`) | `-0.2060R` | **`-0.2487R`** (`[-0.383, -0.118]`) | **`-0.3341R`** (`[-0.469, -0.203]`) | **ÇÖKTÜ (`0` / `4`)** |
| **`H4_FRESH_DEDUP_OFF`** (Tazelik/Dedup Kapalı) | 342 | `+0.0502R` | **`-0.1226R`** (`[-0.221, -0.022]`) | `-0.1658R` | **`-0.2090R`** (`[-0.307, -0.108]`) | **`-0.2954R`** (`[-0.395, -0.194]`) | **ÇÖKTÜ (`0` / `4`)** |
| **`H5_UNICORN_1M`** (`USDCAD` Geniş Havuz) | 2 | `-0.2500R` | **`-0.7710R`** *(maliyet `0.52R`)* | `-0.9013R` | **`-1.0315R`** *(maliyet `0.78R`)* | **`-1.2920R`** *(maliyet `1.04R`)* | **ÇÖKTÜ (`0` / `4`)** |
| **`H5_USER_SHADOW_1M`** (`USDCAD` Geniş Havuz) | 4 | `0.0000R` | **`-0.3965R`** *(maliyet `0.40R`)* | `-0.4957R` | **`-0.5948R`** *(maliyet `0.59R`)* | **`-0.7931R`** *(maliyet `0.79R`)* | **ÇÖKTÜ (`0` / `4`)** |

---

## 4. Stres Analizi Sonucu

1. **Hiçbir hipotez kolu (`B0`, `H1`..`H5`) `Base 1.0x`, `Conservative 1.25x`, `1.5x Stress` veya `2.0x Stress` maliyet senaryolarının hiçbirinde pozitif net beklenti üretememiştir.**
2. Brüt beklentisi sıfırın az üzerinde görünen en geniş kol bile (`H1_HTF_OFF`: brüt `+0.1067R/işlem`), yalnızca `1.0x` baz maliyette (`0.1762R/işlem`) doğrudan `-0.0695R/işlem` zarara geçmekte; `1.5x` streste `-0.1576R/işlem` (`-93.8R` net kayıp) ve `2.0x` streste `-0.2457R/işlem` (`-146.2R` net kayıp) üretmektedir.
3. Maliyet katkı oranı (`Cost Contribution`), mevcut `15M` ve `1M` SMC kurulumlarının brüt sinyal-gürültü oranından katbekat büyüktür: sistem işlem maliyetlerini karşılayacak düzeyde brüt fiyat avantajı (`gross edge`) üretmemektedir.
