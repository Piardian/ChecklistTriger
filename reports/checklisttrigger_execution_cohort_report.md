# ChecklistTrigger — Execution Kohort Ayrımı Raporu (`Mechanical vs Manual Execution Cohorts`)

- **Denetim Tarihi:** `2026-12-09`
- **Kaynak Dosyalar (Salt-Okunur):**
  - `docs/SMC_JOURNAL.md` (`131` kayıt başlığı: `H1`–`H5` erken otopsi + `1`–`126` canlı gözlem kaydı)
  - `evidence/outcomes/outcome-evidence.jsonl` (`1,190` ham satır -> `121` benzersiz canlı mekanik sinyal)
  - `data/user_shadow_portfolio.json` (`33` canlı `1M` gölge pusu kaydı)
  - `src/entryMechanics.ts`, `src/signalOutcomeTracker.ts`, `src/userShadowExecutionEngine.ts`
- **Denetim Çıktısı JSON:** `ct_cohorts_audit.json`

---

## 1. Metodolojik İlkeler (Bölüm 4 Kuralları)

Önceki proje özetlerinde ve günlük tartışmalarında **manuel 1M onaylı kullanıcı işlemleri** ile **mekanik 15M bot sinyalleri** aynı başarı anlatısı içinde değerlendirilmekteydi. Bu araştırmada aşağıdaki 5 katı kural uygulanmıştır:

1. **Kesin Kohort İzolasyonu:** Aşağıdaki dört execution modeli birbirinden tamamen ayrılmıştır ve hiçbir tabloda tek bir karma metrik altında birleştirilmemiştir:
   - `MECHANICAL_15M_MIDPOINT` (`%50` CE / Midpoint limit giriş, dinamik SL tamponu, 15M mumlarıyla mekanik izleme)
   - `MECHANICAL_15M_ZONE_TOUCH` (POI yakın kenar limit giriş, dinamik SL tamponu, 15M mumlarıyla mekanik izleme)
   - `MANUAL_1M_CONFIRMATION` (`docs/SMC_JOURNAL.md` içindeki insan/operatör takdirine dayalı `1M` onaylı manuel işlemler — **yalnızca gözlemsel karşılaştırma**, mekanik OOS kanıtı değildir)
   - `ONE_MINUTE_UNICORN_SNIPER` (ve canlı eşleniği `USER_SHADOW_1M_AMBUSH`: 15M sinyal kapanışından **sonra** tamamlanan `1M` mumlarında mekanik `1M` likidite alımı + MSS/CHoCH + FVG retrace girişi)
2. **Alınmayan Sinyaller İşlem Sayılmaz:** Kullanıcının `1M` onayı gelmediği için pas geçtiği (`29` kayıt), fiyatın hiç değmediği (`16` kayıt) veya ekran başında olunmadığı için kaçırılan (`5` kayıt) sinyaller gerçekleşmiş işlem (`filled trade`) paydasına katılmamıştır.
3. **`EXPIRED` Kayıtlar Zarar/Stop Sayılmaz:** Fiyatın POI'ye temas etmeden zaman aşımına uğradığı veya önceden iptal olduğu sinyaller `0R` (`unfilled`) olarak ayrılmış; ancak sinyal seyrelmesini gizlememek için hem `Expectancy (R/trade)` hem `Expectancy (R/signal)` ayrı ayrı raporlanmıştır.
4. **Belirsiz Kayıtlar `UNKNOWN` Sınıflandırılır:** Günlükte kapanışı yazılmamış (`24` açık/bekleyen kayıt) veya yalnızca dolar bazlı PnL yazılıp risk birimi (`R`) doğrulanamayan (`7` işlem: `#9`, `#12`, `#15`, `#25`, `#32`, `#48`, `#54`) kayıtlar tahmin edilmemiş, `UNKNOWN` olarak etiketlenmiştir.
5. **Aynı İmpulse İçindeki OB + FVG Tek Fırsattır (`Setup Family`):** Aynı yapısal kırılım (`symbol + direction + breakTimestamp`) tarafından üretilen çoklu sinyaller `family_id` üzerinden gruplanmıştır (`SMC_JOURNAL.md` içindeki `126` canlı başlık `123` benzersiz setup ailesine karşılık gelmektedir; örn. `#17/#18` AUDJPY, `#30/#31` CADJPY, `#35/#36` EURGBP aynı gün/impulse ikizleridir).

---

## 2. Gözlemsel Manuel Günlük (`docs/SMC_JOURNAL.md`) Ayrıştırması

`docs/SMC_JOURNAL.md` dosyasındaki tüm `131` başlık tek tek ayrıştırılmıştır:

| Alt Grup / Operatör Aksiyonu | Başlık Sayısı | Benzersiz Setup Ailesi | Kohort Ataması | Açıklama ve Kanıt Statüsü |
|---|---:|---:|---|---|
| Erken Bot Hata Otopsisi (`H1`–`H5`) | 5 | 5 | `EARLY_BOT_AUTOPSY` | 20–21 Ağustos 2026 erken dönem kural ihlali otopsisi; kullanıcı işlemi değildir. |
| `1M` Onayı Gelmediği İçin Pas Geçilen | 29 | 29 | `FILTERED_NO_1M_CONFIRMATION` | Fiyat 15M POI'yi delip geçtiği veya 1M CHoCH vermediği için işlem açılmadı (`0` fill). |
| Fiyat POI'ye Değmedi / Dolmadı | 16 | 16 | `NO_TOUCH_UNFILLED` | Fiyat giriş bölgesine dönmeden hedefe gitti veya uzaklaştı (`0` fill). |
| Operatör Tarafından Kaçırılan / Pas | 6 | 6 | `NO_FILL_MISSED` / `PASS` | Gece seansı veya manuel pas (`#41`, `#57`, `#101`, vb. — `0` fill). |
| Günlük Yazım Anında Açık / Bekleyen | 24 | 24 | `UNKNOWN` | Sonucu günlükte güncellenmemiş kayıtlar (`UNKNOWN`, tahminde bulunulmadı). |
| Gerçekleştirilen Manuel İşlem (Ham Başlık) | 51 | **49** | `MANUAL_1M_CONFIRMATION` | İkiz impulse başlıkları tekilleştirildiğinde **49 benzersiz manuel işlem**. |
| — *Bunlardan Açık `R` Değeri Yazılı Olan* | *42* | *42* | `MANUAL_1M_CONFIRMATION` | **21 Kazanç / 21 Kayıp (`%50.0` WR)**, toplam beyan edilen brüt **`+17.59R`** (`+0.419R / işlem`). |
| — *Bunlardan Yalnızca `$` Yazılı (`R` Belirsiz)* | *7* | *7* | `UNKNOWN_R_DOLLAR_ONLY` | `#9 (+$55)`, `#12 (+$34)`, `#15 (+$15.8)`, `#25 (+$70)`, `#32 (-$17)`, `#48 (+$104)`, `#54 (+$60)` — başlangıç risk (`1R` dolar karşılığı) kaydedilmediği için `R` cinsinden tahmin edilmemiştir. |

### Kritik Bulgu: Aynı Sinyallerde Manuel Operatör vs Mekanik 15M Bot Ayrışması (`#70` – `#126`)

Günlüğün `#70` ile `#126` arasındaki **56 ardışık sinyalde**, her sinyalin altında mekanik botun (`15M Midpoint`) resmi sonucu da yan yana kaydedilmiştir:

- **Mekanik 15M Bot (`#70`–`#126`, 56 sinyal):**
  - `5 TP`, `1 BE`, `16 SL`, `31 EXPIRED`, `3 PENDING/UNKNOWN`
  - Dolmuş `22` mekanik işlemde: **`%22.7` TP oranı (`5/22`)**, dürüst kısmi-TP muhasebesiyle (`5 × 1.5R + 1 × 0.5R - 16 × 1.0R`) **brüt `-8.00R` (`-0.364R / işlem`)**, maliyetler sonrası **`~ -0.50R / işlem`**!
- **Aynı Dönemde Manuel Operatör (`MANUAL_1M_CONFIRMATION`):**
  - Mekanik botun `SL` olduğu 16 sinyalin büyük kısmını "`1M CHoCH/onay oluşmadı, fiyat bölgeyi ezdi`" diyerek **hiç açmamış**, buna karşılık girdiği işlemlerde takdiri `1M` dar stop (`3R`–`5R` hedef) veya erken kapatma kullanmıştır.
- **Bilimsel Sonuç:** `SMC_JOURNAL.md` içindeki `+17.59R` manuel performans, **mekanik 15M SMC motorunun pozitif beklentisi değildir**; insan operatörün takdir yetkisiyle yaptığı filtreleme, değişken R hedefleme ve seçici kayıt etkisidir. Bu nedenle manuel günlük sonuçları mekanik OOS kanıtı olarak **kesinlikle kullanılamaz**.

---

## 3. Canlı Mekanik Kanıt Kayıtları (`evidence/` ve `data/`)

Yerel diskte kayıtlı üç ayrı canlı mekanik izleme katmanının tamamı negatif beklenti göstermektedir:

| Canlı Mekanik Kohort Kaynağı | Toplam Kayıt / Sinyal | Tekil Gerçek Sinyal | Dolmuş İşlem (`Filled`) | `EXPIRED` / İptal | Açık / `UNKNOWN` | Sonuç Dağılımı (`Filled`) | Brüt Beklenti (`Plan B`) |
|---|---:|---:|---:|---:|---:|---|---:|
| `evidence/outcomes/outcome-evidence.jsonl` (`MECHANICAL_15M_MIDPOINT` canlı takip) | 1,190 satır *(1,067 test kirliliği ayıklandı)* | **121** | **61** (`%50.4`) | 60 (`EXPIRED`) | 0 | `12 TP`, `8 BE`, `41 SL` | **`-0.311R / işlem`** (`-19.0R` brüt, maliyet öncesi!) |
| `data/user_shadow_portfolio.json` (`USER_SHADOW_1M` canlı 1M CHoCH+Fib50 motoru) | 33 | **33** | **2** (`1` kapandı, `1` açık) | 21 (`17 EXPIRED`, `4 RR<2`) | 11 | `0 TP`, `1 SL` | **`-1.000R / kapanan işlem`** (`n=1`, yetersiz örneklem) |
| `data/shadow_analytics_report.json` (Tüm ham POI gölge izleyici) | 51,613 | **50,858** (tamamlanan) | 50,858 | — | 755 | Tüm ham A+/A/B/C POI'ler | **`-0.640R / POI`** |

> **Önemli Veri Kirliliği Tespiti (`outcome-evidence.jsonl`):** Dosyadaki `1,190` satırın `1,067` adedi (`947` adedi tek başına `2024-06-03` tarihli sentetik Jest birim testi sinyalleri `EURUSD_15m_OB_1717398000000_...`) test çalıştırmaları sırasında canlı kanıt dosyasına append edilmiştir. Bu kirlilik temizlendiğinde kalan `121` benzersiz canlı sinyalin `61`'i dolmuş ve `41 SL` karşısında yalnızca `12 TP` ve `8 BE` üretmiştir.

---

## 4. Tarihsel Araştırma Kohort Tanımları (Bölüm 5 ve Bölüm 7 İçin)

Tarihsel 1 yıllık (`replay_1year`) ve `USDCAD` 95,000 barlık `1M` deneylerinde mekanik kohortlar aşağıdaki kesin kurallarla çalıştırılmıştır:

1. **`MECHANICAL_15M_MIDPOINT`:** `calculateCeEntry(..., entryModel: 'midpoint', dynamicBuffer: true)`, `48` piyasa mumu (`12` saat) giriş geçerlilik süresi, `isSliceThroughCandle` tepkisiz delip-geçme iptali, `96` mum (`24` saat) maksimum tutma süresi, aynı mum çakışmalarında `STOP_LOSS_FIRST`.
2. **`MECHANICAL_15M_ZONE_TOUCH`:** Aynı kurallar, yalnızca `entryModel: 'zone_touch'` (POI yakın kenarından giriş -> daha yüksek dolum oranı, ancak daha geniş stop mesafesi).
3. **`ONE_MINUTE_UNICORN_SNIPER` (`USDCAD` 1M):** 15M sinyal mumu **kapandıktan sonra** (`t_1m >= t_open_15m + 15m`) başlayan `1M` serisi üzerinde `evaluate1mUnicornSniperEntry` (`180` dk bekleme penceresi, 15M POI teması -> `1M` yapı kırılımı + displacement FVG -> `1M` FVG retrace girişi).
4. **`USER_SHADOW_1M_AMBUSH` (`USDCAD` 1M):** `UserShadowStateMachine` (`src/userShadowExecutionEngine.ts`) — 15M POI teması sonrası `1M` CHoCH + displacement + `%50` Fib limit pususu ve `RR >= 2.0` doğrulama kapısı.
