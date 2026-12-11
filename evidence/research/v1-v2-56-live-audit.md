# V1 vs V2 — 56 LIVE TRADE REPLAY AUDIT

Bu çalışma, ChecklistTrigger sisteminin canlı işlem günlüğünde (**`docs/SMC_JOURNAL.md`**) kayıtlı **56 gerçek canlı işlem** üzerinde, sistem dondurularak (snapshot anı T) V1 üretim motoru ile V2 Setup Intelligence (Shadow/Research) motorunun karşılaştırmalı replay denetimidir.

> [!IMPORTANT]
> **Araştırma İlkeleri:**
> 1. Sıfır Look-Ahead: Sinyal anı $T$'den sonra oluşan hiçbir bar, grade veya context hesabında kullanılmamıştır.
> 2. Gerçek Sonuç İzolasyonu: Gerçek outcome verisi V2 değerlendirmesine kesinlikle girdi olarak verilmemiştir.
> 3. Production Dokunulmazlığı: V1 production mantığı değiştirilmemiş, V2 izole shadow modunda çalıştırılmıştır.
> 4. Canlı Veri Bütünlüğü: Canlı `evidence/` arşivi mutasyona uğratılmamış, çıktı `evidence/research/` altına kaydedilmiştir.

---

## 1. Veri Kapsamı

| Veri Kategorisi | Kayıt Sayısı | Oran | Açıklama |
| :--- | :---: | :---: | :--- |
| **Toplam İncelenen Canlı Kayıt** | **56** | %100.0 | `docs/SMC_JOURNAL.md` ve `real_56_signals_feature_matrix.json` |
| **Replay Edilebilir / Doğrulanan Kayıt** | **56** | %100.0 | Tüm 56 işlemin sinyal anı parametreleri eksiksiz çıkarılmıştır |
| **Terminal İşlemler (TP / STOP)** | **23** | %41.1 | Kesin kâr veya zarar ile sonuçlanan gerçek işlemler |
| — Gerçek TAKE PROFIT (TP) | 12 | %21.4 | +1.4R ile +4.0R arası realize kazanç |
| — Gerçek STOP LOSS (STOP) | 11 | %19.6 | -0.5R ile -1.0R arası stop kayıpları |
| **Non-Terminal / Yönetilen İşlemler** | **33** | %58.9 | Terminal TP/STOP vurulmadan sonuçlananlar |
| — PROTECTED / AVERTED_LOSS | 17 | %30.4 | 1M LTF onayı vermeden delindiği için işlemden kaçınılan (sermaye korunan) kayıtlar |
| — EXPIRED | 14 | %25.0 | Giriş penceresinde fiyata ulaşılmadığı için zaman aşımına uğrayan emirler |
| — ACTIVE | 2 | %3.6 | Günlük kapanışında henüz açık olan işlemler |
| **Eksik Veri / Veri Problemi** | **0** | %0.0 | 56 kaydın 56'sı da kurallara uygun olarak işlenmiştir |

---

## 2. V1 Sonuçları

V1 motoru canlı operasyonda üretilen 56 sinyalin tamamına **ACCEPT (Giriş İzni)** vermiştir.

### V1 Terminal İşlem Performansı (23 İşlem)
* **Toplam Terminal İşlem:** 23
* **TP Sayısı:** 12 (%52.2)
* **STOP Sayısı:** 11 (%47.8)
* **V1 Grade Dağılımı:**
  * **Grade A:** 19 işlem -> **11 TP / 8 STOP** (%57.9 Win Rate)
  * **Grade A+:** 4 işlem -> **1 TP / 3 STOP** (**%25.0 Win Rate!**)

> [!WARNING]
> **V1 Grade Paradoksu Kesin Olarak Doğrulandı:**
> V1 motorunda en yüksek güven puanını ifade eden **Grade A+** etiketi, Grade A'ya kıyasla bariz şekilde daha kötü (%25.0 vs %57.9) sonuç vermiştir. V1'de puanlama heuristiği (sweep yokluğuna ve P/D uyumsuzluklarına rağmen yüksek skor verilmesi) en zayıf işlemleri "A+" olarak maskelemiştir.

---

## 3. V2 Sonuçları

V2 Setup Intelligence motoru, 56 canlı işlemin tamamını olay anındaki bağlamıyla yeniden değerlendirmiştir.

### V2 Terminal İşlem Dağılımı (23 İşlem)
* **V2 Grade Dağılımı:**
  * **Grade A+:** 0 işlem (%0.0)
  * **Grade A:** 0 işlem (%0.0)
  * **Grade A-:** 15 işlem -> **6 TP / 9 STOP** (%40.0 Win Rate)
  * **Grade B+:** 0 işlem (%0.0)
  * **Grade B:** 8 işlem -> **6 TP / 2 STOP** (**%75.0 Win Rate**)
  * **Grade Reject:** 0 işlem (%0.0)

### V2 Karar (Decision) Seviyesi
* V2 motorunun doğrudan **HardReject** tetiklediği işlem: **0**
* V2 motorunun **ACCEPT** kabul ettiği işlem: **23 / 23 (%100.0)**
  *(Gerekçe: 56 canlı işlemin tamamında 4H trend kilidi zaten devredeydi; 4H zıt yönlü işlem bulunmuyordu, POI zone sınırları geçerliydi ve yapı kırılımı mevcuttu).*

---

## 4. V1 → V2 Değişiklikleri

56 canlı işlemin tamamında V1 grade'leri V2 tarafından aşağı çekilmiş (downgrade), hiçbir işlemde grade artışı olmamıştır.

| V1 Grade | V2 Grade | İşlem Sayısı | Oran | Tipik Neden |
| :---: | :---: | :---: | :---: | :--- |
| **A+** | **A-** | 5 | %8.9 | Likidite sweep eksikliği, 1H P/D non-ideal ceza |
| **A+** | **B+** | 1 | %1.8 | POI test sayısı = 0, sweep eksikliği |
| **A+** | **B** | 1 | %1.8 | 4H P/D çelişkisi (`BUY_IN_4H_PREMIUM` cap) |
| **A** | **A-** | 21 | %37.5 | Sweep zayıflığı, CHoCH teyit ihtiyacı cezası |
| **A** | **B+** | 6 | %10.7 | POI test count = 0 (POI_NEUTRAL_OR_WEAK cap) |
| **A** | **B** | 22 | %39.3 | Weak displacement + sweep yokluğu + P/D uyumsuzluğu |

---

## 5. TP Korunumu

| Soru | Sonuç | Açıklama |
| :--- | :---: | :--- |
| **V2 gerçek TP'lerden kaçını kabul etti?** | **12 / 12 (%100.0)** | Hiçbir gerçek TP hard-reject ile elenmemiştir. |
| **V2 gerçek TP'lerden kaçını downgrade etti?** | **12 / 12 (%100.0)** | 1 adet A+ -> A-, 5 adet A -> A-, 6 adet A -> B. |
| **V2 gerçek TP'lerden kaçını reject etti?** | **0 / 12 (%0.0)** | Sıfır regression (doğrudan red anlamında). |

---

## 6. STOP Filtreleme

| Soru | Sonuç | Açıklama |
| :--- | :---: | :--- |
| **V2 gerçek STOP'lardan kaçını kabul etti?** | **11 / 11 (%100.0)** | Doğrudan hard-reject ile filtrelenen STOP olmamıştır. |
| **V2 gerçek STOP'lardan kaçını downgrade etti?** | **11 / 11 (%100.0)** | 3 adet A+ -> A-, 6 adet A -> A-, 2 adet A -> B. |
| **V2 gerçek STOP'lardan kaçını reject etti?** | **0 / 11 (%0.0)** | Sert ret filtresi (HardReject) tetiklenmemiştir. |

### Confusion Matrix (Terminal İşlemler)

```
                    GERÇEK TP (12)      GERÇEK STOP (11)
V2 ACCEPT (A- / B):       12                  11
V2 HARD REJECT:            0                   0
```

* **TP Acceptance Rate:** %100.0
* **TP Rejection Rate (Sert Regression):** %0.0
* **STOP Rejection Rate (Sert Filtreleme):** %0.0
* **STOP Acceptance Rate:** %100.0

---

## 7. Grade A / A+ Analizi

### V1 Paradoksunun Çözülmesi
* **V1'deki Durum:** 4 adet Grade A+ işlemin 3'ü STOP, yalnızca 1'i TP olmuştu (%25 Win Rate).
* **V2'nin Müdahalesi:** V2, bu 4 işlemin **tamamından A+ unvanını geri almıştır**. V2'nin katı kural seti gereği:
  - Sweep olmayan (`Likidite: Nötr`),
  - 1H Premium/Discount konumu ters olan,
  - Ya da CHoCH dönüşlerinde ek onay barındırmayan hiçbir kuruluma **A+ verilmemiştir**.
* **Sonuç:** V2'de **0 adet Grade A+** üretilmiş, dolayısıyla "A+ işlem stop oluyor" anomalisi altyapısal olarak engellenmiştir.

---

## 8. Özellik Bazlı Analiz (Feature Breakdown)

### A. Yapısal Kırılım Türü (Structure Event) — En Güçlü Ayrıştırıcı!
* **BOS (Trend Devamı):** 9 TP / 4 STOP -> **%69.2 Win Rate**
* **CHoCH (Trend Dönüşü):** 3 TP / 7 STOP -> **%30.0 Win Rate**
* **Bulgu:** Canlı piyasa koşullarında devam yönlü BOS işlemleri, dönüş arayan CHoCH işlemlerine kıyasla **2.3 kat daha yüksek başarı oranına** sahiptir. V2'nin `CHoCH_REQUIRES_NARRATIVE_CONFIRMATION` kuralı son derece isabetlidir.

### B. Premium / Discount Uyumu
* **4H Dengede / EQ:** 5 TP / 1 STOP -> **%83.3 Win Rate**
* **4H Ucuz / Discount (Long için ideal):** 3 TP / 3 STOP -> **%50.0 Win Rate**
* **4H Pahalı / Premium (Short için ideal):** 4 TP / 7 STOP -> **%36.4 Win Rate**
* **Bulgu:** 4H'de satıcıların çok derinleştirdiği ve pahalı bölgeye ittiği paritelerde açılan short'lar (%36.4) beklenen devamı sağlamakta zorlanmıştır.

### C. Likidite / Sweep Varlığı
* **Sweep Bulunmayan (No Sweep):** 10 TP / 8 STOP -> %55.6 Win Rate
* **Sweep Bulunan (Sweep Present):** 2 TP / 3 STOP -> %40.0 Win Rate
* **Bulgu:** 23 terminal işlemde sweep varlığı win-rate'i tek başına artırmamıştır; bu durum sweep tespitinin kalitesinin (inducement sweep vs küçük wick) kritik olduğunu göstermektedir.

---

## 9. En Önemli 10 Değişiklik

| # | Trade ID | Sembol | Yön | V1 Grade | V2 Grade | Gerçek Sonuç | Değişimin Temel Nedeni |
| :-: | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | **SIG-008** | ETHUSD | AL | **A+ (9/9)** | **A-** | **STOP (-1.0R)** | Sweep yokluğu (`Likidite: Nötr`) ve 15M Pahalı bölge; V2 haksız A+'ı düşürdü. |
| 2 | **SIG-018** | GBPCHF | SAT | **A+ (8/9)** | **A-** | **STOP (-1.0R)** | 1H Discount çelişkisi ve sweep yokluğu; V2 haksız A+'ı düşürdü. |
| 3 | **SIG-025** | XAUUSD | SAT | **A+ (8/9)** | **A-** | **STOP (-1.0R)** | Sweep yokluğu ve CHoCH kararsızlığı; V2 haksız A+'ı düşürdü. |
| 4 | **SIG-023** | USDCHF | AL | **A+ (8/9)** | **A-** | **TP (+2.0R)** | 1H Pahalı konumu ve CHoCH teyit cezası nedeniyle A-'ye çekildi (Kazanç korundu). |
| 5 | **SIG-009** | ETHUSD | AL | **A (7/9)** | **B** | **TP (+2.0R)** | Zayıf displacement ve sweep eksikliği nedeniyle B'ye düşürüldü. |
| 6 | **SIG-017** | BTCUSD | SAT | **A (6/9)** | **B** | **TP (+2.0R)** | Sweep yokluğu ve POI test count = 0 cezasıyla B'ye çekildi. |
| 7 | **SIG-035** | NZDUSD | SAT | **A (6/9)** | **B** | **TP (+2.0R)** | Sweep yokluğu nedeniyle B'ye düşürülen temiz trend devamı. |
| 8 | **SIG-012** | LTCUSD | SAT | **A (7/9)** | **B** | **STOP (-0.16R)**| Zayıf displacement ve sweep yokluğu; V2 zayıf setup'ı B'ye indirerek risk uyarısı verdi. |
| 9 | **SIG-040** | NAS100 | AL | **A (6/9)** | **B** | **STOP (-1.0R)** | 4H Premium bölgesinde AL arayışı (`BUY_IN_4H_PREMIUM` kuralı) ile doğru şekilde cezalandırıldı. |
| 10 | **SIG-049** | GBPCHF | SAT | **A (8/9)** | **A-** | **STOP (-1.0R)** | CHoCH dönüş yapısı ve 4.5 piplik aşırı dar kutu zaafı nedeniyle A-'ye indirildi. |

---

## 10. Regression Listesi (Yanlış Filtreleme Riski)

Doğrudan **HardReject** edilen hiçbir gerçek TP olmamıştır (0 Hard Reject).

Ancak **Kalite Bandı İndirgeme Riski (B-Tier Downgrade)**:
Eğer gelecekte üretim stratejisinde "Yalnızca Grade A/A- işlemleri al, Grade B'leri alma" şeklinde bir filtre uygulanırsa, aşağıdaki **6 gerçek TP kaçırılmış olacaktır**:
1. `SIG-009` (ETHUSD, AL, TP +2.0R) -> V2 Grade B
2. `SIG-015` (BTCUSD, SAT, TP +2.3R) -> V2 Grade B
3. `SIG-017` (BTCUSD, SAT, TP +2.0R) -> V2 Grade B
4. `SIG-030` (SOLUSD, SAT, TP +4.0R) -> V2 Grade B
5. `SIG-035` (NZDUSD, SAT, TP +2.0R) -> V2 Grade B
6. `SIG-052` (NZDUSD, SAT, TP +1.4R) -> V2 Grade B

> [!CAUTION]
> **Kritik Mimari Tespit:**
> Bu 6 TP işleminin ortak özelliği, **güçlü bir trend yönünde oluşan taze devam BOS'ları** olmalarıdır. Fiyat henüz bölgeyi test etmediği için (`testCount = 0`) V2'nin `POI_NEUTRAL_OR_WEAK` kuralı bu işlemleri haksız yere B bandına hapsetmiştir.

---

## 11. Improvement Listesi (Doğru Teşhis ve İyileştirmeler)

1. **A+ Enflasyonunun Sıfırlanması:** V1'de 4 adet A+ işlemden 3'ü stop olurken (%25 Win Rate), V2 bu sahte güveni tamamen ortadan kaldırmıştır.
2. **Kötü Bağlamın Cezalandırılması:** `SIG-040` (NAS100) gibi 4H Pahalı bölgede tepeden long arayan veya `SIG-018` gibi 1H ucuzda short arayan işlemlere Grade Cap vurulmuştur.
3. **CHoCH Dönüş Zaafının Tespiti:** CHoCH işlemlerindeki %30 düşük kazanma oranı V2'nin `CHoCH_REQUIRES_NARRATIVE_CONFIRMATION` cezasını matematiksel olarak doğrulamıştır.

---

## 12. Conclusion (Sonuç Değerlendirmesi)

**Sınıflandırma: C) 56 kayıt ile nihai karar vermek için kanıt yetersiz; ancak V2'nin olumlu ayrıştırma sinyalleri ve spesifik kalibrasyon ihtiyaçları tespit edilmiştir.**

### Gerekçeler:
1. **Olumlu Sinyaller (V1 Paradoksunun Çözümü):**
   V2, V1'in en büyük tasarım hatası olan **"kötü bağlamda sahte A+ üretme"** sorununu kusursuz biçimde çözmüştür. Gerçek STOP olan `SIG-008`, `SIG-018` ve `SIG-025` işlemlerinin A+ maskesi düşürülmüştür.
2. **Kalibrasyon İhtiyacı (B-Tier Dağılımı):**
   V2 mevcut haliyle hiçbir işlemi HardReject etmemiş; ancak `testCount = 0` olan taze trend devamı POI'lerini Grade B'ye itmiştir. Terminal işlemlerde Grade B'nin %75 (6 TP / 2 STOP) kazanma oranına sahip olması, `POI_NEUTRAL_OR_WEAK` kuralının `testCount === 0` durumunu "zayıf" değil "taze/fresh" olarak algılayacak şekilde ince ayara ihtiyaç duyduğunu kanıtlamaktadır.
3. **Tavsiye:**
   V1 production'da kalmaya devam etmelidir. V2 shadow modunda veri toplamayı sürdürmeli; `testCount === 0` taze POI kuralı kalibre edilmeden sert filtreleme kararları alınmamalıdır.
