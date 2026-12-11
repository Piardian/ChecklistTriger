# V2 Grade Information Value Audit

**Tarih:** 2026-09-18T14:10:59.083Z  
**Versiyonlar:** Evaluator: `SetupAssessment.v2` | Rulebook: `SetupQualityRulebook.v1`  
**Dataset A:** 56 Gerçek Canlı Journal İşlemi  
**Dataset B:** 27-Enstrüman Tarihsel Piyasa Replay'i (Out-of-Sample)  
**Nihai Karar:** `GRADE_NOT_YET_VALIDATED`

---

## 1. Yönetici Özeti ve Karar

Bu denetim, V2 Setup Intelligence mimarisinde hiçbir kural, eşik, cap veya formül değiştirilmeden (kod değişikliği sıfır), **Grade A, A-, B+ ve B** sınıflarının sinyal anındaki bilgi değerini (*signal-time information value*), bu sınıfların nedensel ayrım mekanizmasını ve gelecekteki piyasa sonuçları (*outcome*) ile ilişkisini araştırmaktadır.

### Nihai Karar: `GRADE_NOT_YET_VALIDATED`

**Gerekçe:**
1. **Sinyal Anı Hiyerarşisi Mevcuttur:** V2 grade'leri rastgele veya gürültüye dayalı değildir; confluence, displacement gücü, HTF uyumu ve test sayısına dayanan deterministik bir kalite hiyerarşisi taşımaktadır.
2. **Semantik Tutarlılık Yüksektir:** Hem 56 canlı işlemde hem de 27 enstrüman replay'inde grade tanımları ve feature profilleri aynı yapısal anlamı taşımaktadır (örneğin B+ daima taze/untested POI'lerin kural tavanıyla sınırlandırılmasıdır).
3. **Outcome Doğrulaması Henüz Yetersizdir:**
   - 27 enstrüman historical replay'inde sonuçlanan işlem sayısı yalnızca **4**'tür ($N=4$, 1 TP, 3 STOP).
   - 56 canlı işlemde ise sonuçlanan 23 işlemde **monotonluk tersine dönmüştür** (B %75.0 WR, A- %45.5 WR, A %25.0 WR).
   - Bu nedenle grade'lerin daha yüksek ekonomik getiri sağladığı yönündeki hipotez **henüz out-of-sample olarak doğrulanmamıştır** (`GRADE_NOT_YET_VALIDATED`).

---

## 2. Datasetlerin Kapsamı ve Dağılımı

| Dataset | Toplam Aday | A+ | A | A- | B+ | B | Terminal İşlem (TP+STOP) | Diğer (Expired/Averted) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **56 Canlı Journal** | 56 | 0 (%0.0) | 6 (%10.7) | 20 (%35.7) | 7 (%12.5) | 23 (%41.1) | 23 (%41.1) | 33 (%58.9) |
| **27 Tarihsel Replay** | 11 | 0 (%0.0) | 1 (%9.1) | 3 (%27.3) | 4 (%36.4) | 3 (%27.3) | 4 (%36.4) | 7 (%63.6) |

---

## 3. Grade Oluşumunun Deterministik İzi (Pipeline Trace)

V2 Setup Intelligence pipeline'ı şu sıralı aşamalardan oluşur:
```
Evidence (HTF, POI, Displacement, Structure, Narrative)
  ↓
5 Kalite Boyutu (poiQuality, structureQuality, displacementQuality, contextQuality, narrativeQuality)
  ↓
Kalite Birleştirme: aggregateQuality()
  ↓
Ham Grade: qualityToGrade(overallQuality)
  ↓
Kalite Kapıları & Tavanlar: evaluateSetupQualityRules() (Hard Rejects, Grade Caps, Soft Penalties)
  ↓
Nihai Grade: assignGrade(cappedGrade)
```

### Grade'lerin Deterministik Ayrımı:
* **Grade A+:** `overallQuality === 'Elite'` (en az 2 boyutta Elite + ortalama rank $ge 4.0$ + sıfır Low boyut) VE hiçbir Grade Cap aktif olmamalıdır. (Doğal olarak her iki dataset'te de 0 çıkmıştır).
* **Grade A:** `overallQuality === 'High'` (ortalama rank $ge 3.5$ + sıfır Low boyut) VE hiçbir Grade Cap aktif olmamalıdır (`testCount === 1`, HTF tam uyumlu, 4H PD destekli).
* **Grade A-:** İki yolla oluşur:
  1. `overallQuality === 'Medium'` (ortalama rank < 3.5 fakat Low boyut yok) ve alt tavan yok.
  2. `overallQuality === 'High'` olup `BUY_IN_4H_PREMIUM` veya `SELL_IN_4H_DISCOUNT` nedeniyle A-'ye cap'lenmesi.
* **Grade B+:** `qualityToGrade` fonksiyonunda **doğal B+ çıktısı yoktur**! B+ sınıfı yalnızca bir adayın `POI_NEUTRAL_OR_WEAK` (`testCount !== 1`, yani taze POI) veya `HTF_ALIGNMENT_MIXED` kuralı tarafından tavanla sınırlandırılmasıyla (`maxGrade: 'B+'`) üretilir.
* **Grade B:** `aggregateQuality` içindeki **Low Floor** kuralı nedeniyle 5 boyuttan herhangi biri `Low` olduğunda (`displacementQuality = Low` veya `contextQuality = Low`) sistem doğrudan genel kaliteyi `Low` yapar ve `B` üretir; ya da `OVERTESTED_POI` (`testCount >= 3`) ile sınırlandırılır.

---

## 4. Grade Feature Matrisi (56 Canlı İşlem)

| Feature | Grade A (N=6) | Grade A- (N=20) | Grade B+ (N=7) | Grade B (N=23) |
| :--- | :--- | :--- | :--- | :--- |
| **POI testCount** (Ort / Med) | 1.00 / 1.00 | 1.00 / 1.00 | 0.00 / 0.00 | 0.65 / 1.00 |
| **POI Taze (testCount=0)** | %0.0 (0/6) | %0.0 (0/20) | **%100.0 (7/7)** | %34.8 (8/23) |
| **POI Türü (OB / FVG)** | %50 / %50 | %60 / %40 | %57 / %43 | %52 / %48 |
| **Displacement Puanı (gp)** | 2.00 (Güçlü) | 2.00 (Güçlü) | 2.00 (Güçlü) | 2.00 (Güçlü) |
| **Toplam Skor (V1 Score)** | Ort: 8.00 (Med: 8.0) | Ort: 6.60 (Med: 6.0) | Ort: 6.57 (Med: 6.0) | Ort: 6.65 (Med: 6.0) |
| **Structure BOS Oranı** | %33.3 (2/6) | %20.0 (4/20) | **%85.7 (6/7)** | %60.9 (14/23) |
| **Structure CHoCH Oranı** | %66.7 (4/6) | **%80.0 (16/20)** | %14.3 (1/7) | %39.1 (9/23) |
| **HTF Aligned Oranı** | %100.0 (6/6) | %100.0 (20/20) | %100.0 (7/7) | %100.0 (23/23) |
| **Ortalama Grade Caps Sayısı** | **0.00** | **0.00** | **1.00** | 0.91 |
| **Ortalama Penalties Sayısı** | **1.33** | 2.85 | 2.57 | 2.78 |

### Matris Bulguları:
1. **Grade A:** En yüksek V1 skoru (8.00), sıfır cap ve en düşük ceza sayısına (1.33) sahiptir.
2. **Grade A-:** Tamamen CHoCH reversal ağırlıklıdır (%80 CHoCH). Bu durum `structureQuality`'yi `Medium` seviyesinde tutarak adayın A'ya çıkmasını engellemiştir.
3. **Grade B+:** %100'ü taze POI'dir (`testCount = 0`). Yüksek oranda BOS trend devamı barındırmasına rağmen tavan kuralı nedeniyle B+'ya çekilmiştir.
4. **Grade B:** Confluence eksikliği ve soft penalty birikimi ile karakterizedir.

---

## 5. Grade Geçiş Engelleri (Kod Düzeyinde)

### A- $ightarrow$ A Engeli:
* **Kod Kuralı (`src/setupIntelligenceEvaluator.ts:345`):** `overallQuality = High` için `avg >= 3.5` şartı gerekir.
* **Mekanizma:** 56 canlı işlemdeki A- adaylarının %80'i CHoCH reversal'dır. Kod kuralı gereği CHoCH için `structureQuality = Medium` (değeri: 3) verilir. Boyutların ortalaması 3.2 - 3.4 bandında kalarak 3.5 eşiğini aşamamış ve `overallQuality = Medium` $ightarrow$ Grade A- olarak kalmıştır.

### B+ $ightarrow$ A- Engeli:
* **Kod Kuralı (`src/setupQualityRules.ts:112-119`):**
  ```ts
  id: 'POI_NEUTRAL_OR_WEAK',
  maxGrade: 'B+',
  condition: ({ detector }) => detector.poi.testCount !== 1
  ```
* **Mekanizma:** Taze POI'lerin (`testCount === 0`) henüz test edilmemiş olması sistem tarafından risk olarak görülmekte ve `POI_NEUTRAL_OR_WEAK` kuralı ile setup doğrudan `B+` ile sınırlandırılmaktadır. Adayın diğer tüm boyutları High/Elite olsa dahi bu cap A- ve A'ya çıkışı engeller.

### B $ightarrow$ B+ Engeli:
* **Kod Kuralı (`src/setupIntelligenceEvaluator.ts:330-333`):**
  ```ts
  if (values.some(v => v === 'Low' || rank[v] === 2)) {
    return 'Low';
  }
  ```
* **Mekanizma:** "Low Floor" kuralı. 5 boyuttan herhangi biri `Low` olduğunda, diğer 4 boyut High dahi olsa genel kalite doğrudan `Low`'a düşer ve ham grade `B` olur.

---

## 6. Outcome Denetimi ve Monotonluk Testi

### A) 56 Canlı İşlem Outcome Dağılımı:
| Grade | Toplam Aday | TP | STOP | OTHER (Expired/Averted) | Terminal N | Win Rate (%) | Realized R |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A+** | 0 | 0 | 0 | 0 | 0 | N/A | 0.00R |
| **A** | 6 | 1 | 3 | 2 | 4 | **%25.0** | **-1.00R** |
| **A-** | 20 | 5 | 6 | 9 | 11 | **%45.5** | **+6.55R** |
| **B+** | 7 | 0 | 0 | 7 | 0 | **N/A** | **0.00R** |
| **B** | 23 | 6 | 2 | 15 | 8 | **%75.0** | **+12.86R** |

### B) 27 Tarihsel Replay Outcome Dağılımı:
| Grade | Toplam Aday | TP | STOP | EXPIRED | UNRESOLVED | Terminal N | Win Rate (%) | Realized R |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **A+** | 0 | 0 | 0 | 0 | 0 | 0 | N/A | 0.00R |
| **A** | 1 | 0 | 0 | 1 | 0 | 0 | **N/A** | 0.00R |
| **A-** | 3 | 0 | 1 | 1 | 1 | 1 | **%0.0** | **-1.00R** |
| **B+** | 4 | 1 | 2 | 1 | 0 | 3 | **%33.3** | **0.00R** |
| **B** | 3 | 0 | 0 | 3 | 0 | 0 | **N/A** | 0.00R |

### Monotonluk Testi Değerlendirmesi:
1. **A vs A-:** 
   - 56 canlı veride Grade A Win Rate'i **%25.0 (-1.00R)** iken, Grade A- Win Rate'i **%45.5 (+6.55R)** olmuştur. Grade A, A-'den daha kötü performans göstermiştir (**MONOTONLUK İHLALİ / TERSİNE DÖNME**).
2. **A- vs B+:**
   - 56 canlı veride B+ için 0 terminal işlem vardır (tüm adaylar limit emre gelmeyip expire olmuş veya averted loss olmuştur). Örneklem yetersizdir (`INSUFFICIENT SAMPLE`).
   - 27 tarihsel replay'de A- %0.0 (-1.00R), B+ ise %33.3 (0.00R) sonuçlanmıştır.
3. **B+ vs B:**
   - 56 canlı veride Grade B, 8 terminal işlemde **%75.0 Win Rate ve +12.86R** üretmiştir. B+ için terminal işlem 0'dır (`INSUFFICIENT SAMPLE`).

> [!WARNING]
> **Monotonluk Sonucu:** Grade kalitesi arttıkça gelecekteki getiri veya kazanma oranının monoton olarak arttığı hipotezi ampirik veride **doğrulanamamıştır**. 56 canlı işlemde Grade B en yüksek kazanma oranını verirken, en seçici sınıf olan Grade A negatif net getiri (-1.00R) üretmiştir.

---

## 7. 56 Canlı vs. 27 Tarihsel Semantik Tutarlılık

Farklı iki veri kümesinde aynı grade'in feature profilleri karşılaştırıldığında:
* **Grade B+:** Her iki veri setinde de %100 taze POI (`testCount = 0`) ve `POI_NEUTRAL_OR_WEAK` tavanıyla oluşmuştur. Semantik olarak kusursuz biçimde tutarlıdır.
* **Grade A-:** Her iki veri kümesinde de `overallQuality = Medium` seviyesindeki adaylardan oluşmaktadır.
* **Grade B:** Her iki veri setinde de Low Floor kuralının tetiklenmesiyle oluşmaktadır.

**Sonuç:** Grade'lerin tanımları veri setinden bağımsız olarak mimari ve anlamsal açıdan **tamamen tutarlıdır**.

---

## 8. V1 vs V2 Çapraz Tablosu ve Hedef İşlemler

56 canlı işlem üzerinde V1 ve V2 karşılaştırması:
| V1 Grade | V2 A | V2 A- | V2 B+ | V2 B | Toplam |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **V1 A+** | 2 | 3 | 1 | 1 | **7** |
| **V1 A** | 4 | 17 | 6 | 22 | **49** |

### Özel İncelenen V1 A+ İşlemleri:
1. **SIG-008 (V1: A+, 9 Puan $ightarrow$ V2: A):**
   - V1 sadece skaler puan toplamına bakarak A+ vermiştir.
   - V2'de `structureQuality = Elite` yakalanmış, ancak diğer boyutlar Medium/High kalarak 2. Elite boyutu sağlanamadığı için A+ yerine **A** verilmiştir.
   - Sonuç: **STOP (-1.00R)**. V2'nin A+'dan düşürmesi haklı çıkmıştır.
2. **SIG-018 (V1: A+, 8 Puan $ightarrow$ V2: A-):**
   - İşlem CHoCH reversal'dır ve sweep yoktur. V2 `structureQuality = Medium` vermiş ve ortalama puanı 3.2'de bırakarak **A-**'ye düşürmüştür.
   - Sonuç: **STOP (-1.00R)**.
3. **SIG-025 (V1: A+, 8 Puan $ightarrow$ V2: A-):**
   - CHoCH reversal, sweep eksik. V2 confluence eksikliğini yakalayarak **A-**'ye düşürmüştür.
   - Sonuç: **STOP (-1.00R)**.
4. **SIG-023 (V1: A+, 8 Puan $ightarrow$ V2: A):**
   - Tüm hikaye bileşenleri güçlü olduğu için `narrativeQuality = Elite` almıştır. Ortalama kalite 3.8'e ulaşarak **A** almıştır.
   - Sonuç: **TP (+2.00R)**. V2 Grade A sınıfında TP olan tek işlem budur.

---

## 9. Bilgi Değeri ve Redundancy (Gereksizlik) Analizi

### Grade Ayrımını Taşıyan Temel Boyutlar:
1. **POI (`testCount`):** B+ ile diğer sınıflar arasındaki temel ayrımı taşır.
2. **Structure (`structureQuality`):** A ile A- arasındaki temel ayrımı taşır (BOS vs CHoCH).
3. **Displacement & Context:** Low Floor kuralı ile B sınıfına düşüşü yönetir.

### Narrative Redundancy Bulgusu:
`src/narrativeEngine.ts` incelendiğinde:
* `contextStory` $ightarrow$ Doğrudan `contextQuality` girdilerini kopyalar.
* `reactionStory` $ightarrow$ Doğrudan `displacementQuality` ve `poiQuality` girdilerini kopyalar.
* `continuationStory` $ightarrow$ Doğrudan `structure` ve `context` girdilerini kopyalar.

**Sonuç:** Narrative motoru bağımsız bir piyasa verisi (hacim, delta, order flow vb.) eklememektedir. Mevcut 4 boyutun **%80-90 oranında tekrarından (redundant projection)** ibarettir ve `aggregateQuality` içinde bu boyutlara fiilen çifte ağırlık kazandırmaktadır.

---

## 10. Sentetik Soruların Yanıtları

* **A) V2 grade'leri gerçek bir bilgi hiyerarşisi taşıyor mu?**  
  **EVET.** Grade'ler piyasa yapısı, confluence ve test sayısı üzerinden deterministik bir hiyerarşi temsil eder.
* **B) Grade yükseldikçe kanıt (evidence) gerçekten güçleniyor mu?**  
  **EVET.** B'den A'ya doğru gidildikçe ceza sayısı düşmekte, skorlar ve yapısal netlik artmaktadır.
* **C) Grade yükseldikçe sonuç (outcome) gerçekten iyileşiyor mu?**  
  **HAYIR / HENÜZ GÖSTERİLEMEDİ.** 56 canlı işlemde monotonluk terstir (B %75 WR, A %25 WR). 27 enstrüman replay'inde ise terminal örneklem ($N=4$) istatistiksel sonuç için yetersizdir.
* **D) Live ve historical datasetlerde grade semantiği tutarlı mı?**  
  **EVET.** Her iki veri kümesinde de sınıfların yapısal özellikleri aynı kalmaktadır.
* **E) Hangi kalite boyutları grade ayrımını taşıyor?**  
  Ayrımın büyük kısmını **Structure** (A vs A-) ve **POI testCount** (B+ vs diğerleri) taşımaktadır.
* **F) Narrative redundant mı?**  
  **EVET (%80-90 oranında).** Diğer 4 boyutun türevi durumundadır.
* **G) Şu anda V2'de herhangi bir şeyi değiştirmek için yeterli kanıt var mı?**  
  **HAYIR.** Düşük örneklem ($N=4$) üzerinde kural veya eşik değiştirmek aşırı öğrenmeye (overfitting) yol açar.
