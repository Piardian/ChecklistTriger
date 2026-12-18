# ChecklistTrigger — Nihai Araştırma ve Kabul Kararı Raporu (`Final Research Decision`)

- **Karar Tarihi:** `2026-12-09`
- **Proje:** `Piardian/ChecklistTriger` (`HEAD` = `6ef998a79cbce1ec0ecf9557dd452bdad49873fe`)
- **İzole Araştırma Worktree:** `C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research` (`research/smc-positive-edge-recovery`)
- **Ön-Kayıt SHA-256:** `7DD680E1BC1245E8DDFFBBE962093890790A133839B6EF03630178374AEBF9C6`
- **Nihai Hüküm:** **`CONFIRMED_POSITIVE_EDGE: NONE`**

---

## 1. Hipotez ve Baseline Sınıflandırma Tablosu (Bölüm 12)

Bölüm 9'daki istatistiksel kabul kriterleri (tüm maliyetler sonrası pozitif expectancy, `>= 50` dolmuş işlem ve `>= 8` aktif takvim haftası, haftalık block-bootstrap `%95 GA` alt sınırının `> 0` olması, `1.0x` ve `1.5x` stres maliyetinde pozitiflik, en az iki bağımsız dönemde tutarlılık, Holm çoklu test düzeltmesi sonrası anlamlılık ve look-ahead/fill belirsizliği bulunmaması) çerçevesinde tüm kolların nihai statüsü:

| Kod | Hipotez / Model Tanımı | Sinyal / Dolmuş İşlem | `Base 1.0x` Net `E[R]` / İşlem (`R` / Sinyal) | `1.5x` Stres Net `E[R]` | Haftalık Bootstrap `%95 GA` (`1.0x`) | Holm `p` | **Nihai Statü** |
|---|---|---:|---|---:|---|---:|---|
| **`B0`** | **Kanonik Üretim SMC Motoru** (`15M Midpoint`, `Plan B`) | `402 / 201` (`51` hf) | **`-0.1732R`** (`-0.0866R`) | `-0.2586R` | `[-0.3083R, -0.0397R]` | `1.0000` | **`FAILED`** |
| **`B0-ZT`** | **Kanonik Üretim SMC Motoru** (`15M Zone Touch`, `Plan B`) | `402 / 246` (`51` hf) | **`-0.0870R`** (`-0.0532R`) | `-0.1402R` | `[-0.2171R, +0.0408R]` | `1.0000` | **`FAILED`** |
| **`H1`** | **HTF (`4H+1H`) Trend Uyumu** (`ON` vs `OFF` marjinal katkı) | `404 / 203` vs `1177 / 595` | $\Delta = \mathbf{-0.0938R}$ (`-0.163R` vs `-0.070R`) | `-0.2487R` | $\Delta$ `[-0.2099R, +0.0245R]` | `1.0000` | **`FAILED`** |
| **`H2`** | **Premium / Discount Uyumu** (`PROD` & `STRICT` vs `OFF`) | `404 / 203` & `53 / 26` vs `990 / 500` | $\Delta_{\text{prod}} = \mathbf{-0.0105R}$, $\Delta_{\text{strict}} = \mathbf{-0.1239R}$ | `-0.2487R` / `-0.3828R` | `[-0.1359R, +0.1127R]` | `1.0000` | **`FAILED`** |
| **`H3`** | **Liquidity Sweep Onayı** (`Reversal` vs `Continuation`) | `402 / 202` vs `404 / 203` | $\Delta = \mathbf{+0.0053R}$ (mutlak `-0.1580R`) | `-0.2432R` | Mutlak `[-0.2921R, -0.0256R]` | `1.0000` | **`FAILED`** |
| **`H4`** | **POI Tazelik (`48s`, `Test<=1`) & Impulse Dedup** | `404 / 203` vs `719 / 342` | $\Delta = \mathbf{-0.0407R}$ *(MaxDD `50.6R -> 36.8R`)* | `-0.2487R` | Mutlak `[-0.2965R, -0.0326R]` | `1.0000` | **`FAILED`** *(Spam/DD kontrolü başarılı, ancak pozitif edge yok)* |
| **`H5`** | **`1M` Giriş Onayı (`Unicorn` & `UserShadow`)** (`USDCAD` 95k `1M` bar) | `6 / 2` (`Unicorn`) & `6 / 4` (`Shadow`) | **`-0.7710R`** & **`-0.3965R`** | `-1.0315R` & `-0.5948R` | `[-1.4211R, +0.1057R]` (`3` hf) | `1.0000` | **`INCONCLUSIVE`** *(Yerel `1M` verisi tek sembol/92 gün ile sınırlı; mevcut mikro-stop maliyet etkisi negatif)* |

---

## 2. Bölüm 12'deki 12 Zorunlu Araştırma Sorusuna Net Yanıtlar

1. **ChecklistTrigger'ın mevcut baseline expectancy değeri nedir?**
   - Kanonik nedensel 1 yıllık (`9` sembol, `51` aktif hafta) üretim baseline (`B0`) değeri `MECHANICAL_15M_MIDPOINT` (`Plan B`: `%50 TP1@1R + BE`, `%50 TP2@2R`) kohortunda brüt **`-0.0025R / işlem`**, `Base 1.0x` maliyetler sonrası **`-0.1732R / dolmuş işlem`** (haftalık block-bootstrap `%95 GA: [-0.3083R, -0.0397R]`, `PF = 0.7306`) ve **`-0.0866R / sinyal`**'dir. `MECHANICAL_15M_ZONE_TOUCH` kohortunda ise `Base 1.0x` net beklenti **`-0.0870R / işlem`** (`-0.0532R / sinyal`, `PF = 0.8377`), saf `2.0R` (`Plan A`) midpoint kohortunda **`-0.0852R / işlem`**'dir. Canlı `outcome-evidence.jsonl` (`121` gerçek sinyal / `61` dolmuş işlem) kaydı da bununla uyumlu biçimde maliyet öncesi brüt **`-0.311R / işlem`** negatiftir.

2. **Kaç benzersiz sinyal ve kaç gerçek dolmuş işlem değerlendirildi?**
   - **Kanonik 1-Yıllık `B0` Replay (`9` Sembol):** **`402` benzersiz sinyal (`402` ayrı impulse ailesi)** değerlendirildi; bunların `Midpoint` kohortunda **`201` adedi (`%50.0`)** doldu (`157 EXPIRED`, `43` prior-SL/slice iptali, `1` dönem sonu açık; dolanların `38`'i sığ fitil teması `FILL_UNCERTAIN`), `Zone Touch` kohortunda **`246` adedi (`%61.2`)** doldu.
   - **Kontrollü Hipotez Deneyleri (`H1`–`H4`):** Aynı 1 yıllık pencerede toplam **`402` ila `1,177` benzersiz sinyal** ve **`26` ila `595` dolmuş işlem** değerlendirildi.
   - **Canlı Mekanik Kanıt (`outcome-evidence.jsonl`):** `1,067` sentetik test satırı temizlendikten sonra **`121` benzersiz canlı sinyal** ve **`61` dolmuş işlem** değerlendirildi.
   - **Manuel Gözlem Günlüğü (`SMC_JOURNAL.md`):** `126` canlı başlık (`123` benzersiz setup ailesi) içinden **`49` tekil manuel işlem** (`42`'si açık `R` kayıtlı, `7`'si yalnızca dolar kayıtlı `UNKNOWN R`) ayrıştırıldı.

3. **Manuel ve mekanik execution sonuçları birbirinden ayrıldı mı?**
   - **Evet, %100 izole edildi.** `MANUAL_1M_CONFIRMATION` (`SMC_JOURNAL.md`), `MECHANICAL_15M_MIDPOINT`, `MECHANICAL_15M_ZONE_TOUCH` ve `ONE_MINUTE_UNICORN_SNIPER` / `USER_SHADOW_1M_AMBUSH` hiçbir tabloda karıştırılmadı. Günlükteki `#70`–`#126` eşleşmeli kayıtlarda insan operatör `1M` takdiriyle 29 sinyali pas geçip pozitif R beyan ederken, aynı sinyallerde resmi mekanik 15M botun `5 TP, 1 BE, 16 SL, 31 EXPIRED` (**brüt `-0.364R / işlem`**) ürettiği kanıtlandı. Alınmayan sinyaller işlem sayılmadı ve `EXPIRED` sinyaller stop/zarar sayılmadı.

4. **HTF trend filtresi (`H1`) gerçekten marjinal avantaj sağlıyor mu?**
   - **Hayır (`FAILED`).** `4H + 1H` tam yön uyumu zorunluluğu işlem başına net beklentiyi iyileştirmemiş, aksine **`-0.0695R`'den (`H1_HTF_OFF`, `n=595`) `-0.1634R`'ye (`B0_CTRL_ON`, `n=203`) düşürmüştür** ($\Delta \mathbb{E}[R] = -0.0938R$, `Holm p = 1.0000`). İki üst zaman diliminde birden 5-bar fraktal `BOS` tamamlandığında impulsun büyük kısmı tükenmiş olmakta ve özellikle `15M CONTINUATION` girişleri (`-0.2222R / işlem`) dalga tepesinde tersine dönüşe yakalanmaktadır. Bu filtre gerçek edge üretmemekte, yalnızca sinyal puanını (`Grade A/A+`) artırmaktadır.

5. **Premium / Discount uyumu (`H2`) gerçekten katkı sağlıyor mu?**
   - **Hayır (`FAILED`).** P/D kurallarının tamamen kapatılması (`H2_PD_OFF`: `-0.1528R`, `n=500`), üretim P/D kuralları (`B0_CTRL_ON`: `-0.1634R`, `n=203`, $\Delta = -0.0105R$) ve `shouldAllowTrendContinuationPD` istisnasının kapatıldığı katı P/D kuralı (`H2_PD_STRICT`: `-0.2872R`, `n=26`, $\Delta = -0.1239R$) arasında pozitif yönlü hiçbir anlamlı katkı yoktur (`Holm p = 1.0000`). Hem `REVERSAL` hem `CONTINUATION` alt kolları maliyet sonrası negatiftir.

6. **Sweep filtresi (`H3`) hangi model ailesinde işe yarıyor?**
   - **Hiçbir model ailesini pozitif beklentiye taşıyamıyor (`FAILED`).** Kod denetiminde `gradeCalculator.ts:135, 237` içinde `model2_continuation` sinyallerinin gerçek bir `triggeringSweep` olmadan koşulsuz `+2` puan alıp `A+` alabildiği doğrulanmıştır. Ancak bu açığı kapatıp hem `REVERSAL` hem `CONTINUATION` için gerçek sweep zorunlu tutulduğunda (`H3_SWEEP_REQUIRED_ALL`), net beklenti yalnızca `-0.1634R`'den `-0.1580R`'ye (`+0.0053R` fark, `Holm p = 1.0000`) değişmiş; `REVERSAL` (`-0.0964R`) ve `CONTINUATION` (`-0.2127R`) ailelerinin ikisi de negatif kalmıştır.

7. **POI freshness ve duplicate kontrolü (`H4`) performansı etkiliyor mu?**
   - **Sinyal spamını ve kümülatif drawdown'u azaltıyor, ancak pozitif edge üretmiyor (`FAILED`).** `48s` TTL, `poiTestCount <= 1` ve `SetupFamilyGuard` açıkken `158` kopya/bayat sinyal elenmiş ve maksimum sermaye erimesi (`Max Drawdown`) **`50.57R`'den `36.82R`'ye** (`-13.75R` iyileşme) düşmüştür. Buna karşın kalan tekil işlemlerin birim beklentisi (`-0.1634R/işlem`) negatif kalmaya devam etmiştir.

8. **`1M` confirmation (`H5`) giriş maliyetini veya net expectancy'yi iyileştiriyor mu?**
   - **Mevcut mekanik formülasyonda (`Unicorn` ve `UserShadow`) iyileştirmiyor; daralan stop yüzünden işlem başına `R` maliyetini 2.5–3 kat artırıyor (`INCONCLUSIVE` / negatif).** Yerel diskte derin `1M` verisi bulunan tek sembol olan `USDCAD` (`95,000` bar, `92` gün, kesin `t_1m >= t_close_15m`) üzerinde `15M Midpoint` işlem maliyeti ortalama **`0.19R`** iken, `1M` mikro-yapı stoplarında aynı `1.6 pip` spread/slippage maliyeti işlem başına **`0.40R – 0.52R`** yük bindirmiş ve net beklenti `Unicorn`'da **`-0.7710R`** (`n=2`), `UserShadow`'da **`-0.3965R`** (`n=4`) olarak gerçekleşmiştir. Canlı `user_shadow_portfolio.json` (`33` sinyal -> `1` kapanan işlem = `-1.0R`) da aynı aşırı seyrelme ve mikro-stop kırılganlığını doğrulamaktadır.

9. **Hangi varsayımlar başarısız?**
   - *"Konfluans puanı (`Grade A / A+`) arttıkça post-cost beklenti pozitife döner"* varsayımı başarısızdır (kurallar sinyal sayısını azaltmakta ama brüt beklentiyi `~0.00R` bandından yukarı taşıyamamaktadır).
   - *"Eski 1 yıllık backtestteki (`summary_1y.json`) `+39.5R` gerçek bir kârdır"* varsayımı başarısızdır (`%50` kısmi TP sonrası `TP2`'ye `+1.50R` yerine `+2.00R` yazılmasından kaynaklanan tam `+39.5R` muhasebe hatası + sıfır maliyet yanılsamasıdır).
   - *"OHLC fitil teması = kesin limit emir dolumu"* varsayımı başarısızdır (`38` sığ temas çıkarıldığında net beklenti `-0.1732R`'den `-0.2502R`'ye düşmektedir — ters seçilim).
   - *"`1M` mikro-stop her zaman daha yüksek net R üretir"* varsayımı sabit spread altında başarısızdır (dar stopta spread `0.40R+` vergiye dönüşmektedir).

10. **Maliyetler `1.5x` ve `2x` olduğunda hangi hipotez ayakta kalıyor?**
    - **Hiçbiri (`0 / 6`).** Hem `Base 1.0x`, hem `Conservative 1.25x`, hem `1.5x Stress` (`B0 = -0.2586R/işlem`), hem de `2.0x Stress` (`B0 = -0.3439R/işlem`) senaryolarında tüm kohortlar ve tüm hipotez kolları negatiftir.

11. **Temiz OOS kanıtı var mı?**
    - Kilitli kronolojik `OOS` penceresi (`2026-07-29` – `2026-10-10`) model seçimine hiç sızdırılmadan korunmuş ve tek sefer değerlendirilmiştir; ancak zaten hiçbir hipotez `TRAIN + VAL` elemesini geçemediği gibi kilitli `OOS` penceresinde de kanonik `B0` net beklentisi **`-0.0517R / işlem`** (`n=32`, `%95 GA: [-0.4165R, +0.4058R]`) ile negatiftir. Ayrıca `1M` çoklu-sembol tarihsel OOS verisi yerel diskte mevcut değildir.

12. **Doğrulanmış pozitif edge bulundu mu?**
    - **Hayır.**
    - **`CONFIRMED_POSITIVE_EDGE: NONE`**

---

## 3. Üretim Koduna Müdahale Kararı ve İleriye Dönük Gölge (`Shadow`) Araştırma Planı (Bölüm 8 & Bölüm 9)

- **Üretim Motoruna Müdahale Edilmedi:** Bölüm 8 talimatı (*"Yalnızca gerçek kanıtla desteklenen değişiklikleri uygula. Production filtrelerini sırf backtest sonucunu iyileştirmek için değiştirme"*) uyarınca hiçbir bileşen `TRAIN + VAL` üzerinde maliyet sonrası pozitif beklenti kanıtı üretmediğinden korunan üretim dizinine (`swing-bos-core`) ve canlı servislere **dokunulmamıştır**.
- **Gelecek Araştırma İçin Pasif Shadow Veri Toplama ve Düzeltme Planı *(Canlı Servis Başlatılmadan / Değiştirilmeden Belgelendi)*:**
  1. **Replay & Muhasebe Hatalarının İzole Düzeltilmesi:** İleride yapılacak her backtestte `analysisTimestamp = candle.timestamp + 15 * 60_000` (kapanış zamanı), `SignalValidationGate` içinde duvar saati yerine `replayTimestamp` kullanımı ve kısmi-TP için `+1.50R / +0.50R / -1.00R` ağırlıklı muhasebe zorunlu tutulmalıdır.
  2. **Gerçek Bid/Ask Spread Kaydı (`Shadow Quote Logging`):** OHLC ters seçilimini (`FILL_UNCERTAIN`) ortadan kaldırmak ve `1M` onay stratejilerini güvenilir biçimde test edebilmek için en az `9` ana sembolde `1M` mumlarıyla birlikte sinyal ve dolum anındaki canlı `bid/ask` spread genişliği ayrı bir salt-okunur shadow JSONL dosyasına (`shadow-quotes.jsonl`) kaydedilmelidir (test ortamı kanıt dosyalarından tamamen ayrılmış olarak).
  3. **Minimum Stop Mesafesi Tabanı (`Cost-to-Risk Cap`):** Herhangi bir yeni `1M` veya `15M` aday stratejide `roundTripSpreadCost / riskDistance <= 0.12R` sınırı ön-kayıtlı kural olarak konulmadan mikro-stop girişleri değerlendirilmemelidir.
  4. **Yapısal Hipotez Yönü:** Mevcut SMC kuralları (`4H+1H` geç trend onayı + dar OB/FVG limit emri) fiyatın bölgeye geri döndüğü anlarda çoğunlukla trendin kırıldığı (adverse selection) işlemlere dolmaktadır. Yeni bir araştırma döngüsü açılacaksa mevcut SMC puanlama eşiklerini oynamak yerine, geniş stop / düşük maliyet oranlı kırılım-devam veya likidite süpürmesi sonrası piyasa/kapanış onaylı (limit ters seçiliminden arındırılmış) tamamen ayrı bir hipotez ailesi sıfırdan ön-kayıtla test edilmelidir.
