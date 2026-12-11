# V2 A+ ONLY — 56 LIVE TRADE REPLAY AUDIT

Bu denetim, ChecklistTrigger canlı işlem günlüğünde (**`docs/SMC_JOURNAL.md`**) kayıtlı **56 gerçek canlı işlem** üzerinde, sistem dondurularak ($T$ anındaki bağlam ve sıfır look-ahead ile) **yalnızca V2 Grade A+** alan kurulumların **ACCEPT / TRADE**, diğer tüm seviyelerin (**Grade A, A-, B+, B, Hard Reject**) **REJECT** kabul edildiği test karar katmanının sonuçlarını belgeler.

> [!IMPORTANT]
> **Denetim Kuralları:**
> 1. **Mevcut V2 Mantığı Değiştirilmemiştir:** V2'nin puanlama, ceza, cap veya kural setine müdahale edilmemiş; yalnızca `ACCEPT = (Grade === 'A+')` karar filtresi simüle edilmiştir.
> 2. **Sıfır Look-Ahead:** Sinyal anı $T$'den sonra oluşan hiçbir veri feature ve karar hesabına dahil edilmemiştir.
> 3. **Ground Truth Korunumu:** Gerçek TP/STOP/EXPIRED/PROTECTED canlı sonuçları ground truth olarak sabit tutulmuştur.
> 4. **Mevcut Kayıt Dokunulmazlığı:** Önceki `evidence/research/v1-v2-56-live-audit.*` dosyalarının üzerine yazılmamıştır.

---

## 1. 23 Terminal İşlem Analizi (TP & STOP)

V1 canlı operasyonunda 23 terminal işlem gerçekleşmişti (12 TP / 11 STOP).

### A) V2 A+ Kaç İşlem Üretti?
* **0 İşlem (%0.0)**. 56 kaydın hiçbirinde (ve 23 terminal işlemin hiçbirinde) V2 motoru Grade A+ üretmemiştir.

### B) A+ İşlemlerden Kaç TP?
* **0 TP**.

### C) A+ İşlemlerden Kaç STOP?
* **0 STOP**.

### D) A+ Win Rate
* **Tanımsız / 0 İşlem (0 TP / 0 STOP)**.

### E) Gerçek 12 TP'nin Kaçı Korundu?
* **0 / 12 (%0.0 TP Recall)**. 12 gerçek kârlı işlemin 12'si de A+ filtresi tarafından elenmiştir.

### F) Gerçek 11 STOP'un Kaçı Filtrelendi?
* **11 / 11 (%100.0 STOP Rejection Rate)**. 11 zararlı işlemin tamamı filtrelenmiştir.

### G) Kaç Kazanan İşlem Kaçırıldı?
* **12 İşlem (%100 TP Kaybı)**. Toplam **+26.00R** kâr potansiyeli kaçırılmıştır.

### H) Kaç Kaybeden İşlem Engellendi?
* **11 İşlem (%100 STOP Engelleme)**. Toplam **-7.59R** zarar potansiyeli engellenmiştir.

---

## 2. Confusion Matrix (Terminal İşlemler)

```
                    GERÇEK TP (12)      GERÇEK STOP (11)
V2 A+ ACCEPT:              0                   0
V2 REJECT:                12                  11
```

### İstatistiksel Metrikler:
* **Terminal İşlem Sayısı:** 0 (23'ten 0'a düştü, -%100)
* **TP Recall (Duyarlılık):** %0.0 (0 / 12)
* **STOP Rejection Rate:** %100.0 (11 / 11)
* **Precision (Kesinlik):** Tanımsız (0 / 0)
* **Win Rate (Kazanma Oranı):** Tanımsız (0 / 0)

---

## 3. V1 vs V2 A+ ONLY Karşılaştırması

| Metrik | V1 Canlı Üretim | V2 A+ ONLY Filtresi | Fark / Değişim |
| :--- | :---: | :---: | :--- |
| **Toplam Terminal İşlem** | 23 | 0 | -23 (%100 Azalma) |
| **Take Profit (TP) Sayısı** | 12 | 0 | -12 (%100 TP Kaybı) |
| **Stop Loss (STOP) Sayısı** | 11 | 0 | -11 (%100 STOP Engelleme) |
| **Win Rate (%)** | %52.2 | Tanımsız (0 işlem) | İşlem üretimi durdu |
| **Realize TP Kazancı** | +26.00R | 0.00R | -26.00R Kaçırılan Kâr |
| **Realize STOP Kaybı** | -7.59R | 0.00R | +7.59R Korunan Zarar |
| **Net Realize Beklenti (PnL)** | **+18.41R** | **0.00R** | **-18.41R Net Değer Kaybı** |

### Özet Karşılaştırma Bulguları:
1. **V1'e göre kaç TP kaybedildi?** 12 TP'nin 12'si de kaybedildi (-%100).
2. **V1'e göre kaç STOP engellendi?** 11 STOP'un 11'i de engellendi (+%100).
3. **Terminal işlem sayısı ne kadar azaldı?** 23 işlemden 0 işleme (%100 düşüş).
4. **Win rate nasıl değişti?** Sistem hiç işlem üretmediği için win rate hesaplanamaz hale geldi. Sistem tamamen kilitlenmiş (paralyzed) durumdadır.

---

## 4. 56 İşlemin Tam Dağılımı (Kategori Bazında)

| Kategori | Toplam Kayıt | V2 A+ ACCEPT | V2 REJECT | Açıklama |
| :--- | :---: | :---: | :---: | :--- |
| **Terminal (TP)** | 12 | 0 | 12 | Tamamı REJECT edildi (6'sı A-, 6'sı B) |
| **Terminal (STOP)** | 11 | 0 | 11 | Tamamı REJECT edildi (9'u A-, 2'si B) |
| **PROTECTED / AVERTED_LOSS** | 17 | 0 | 17 | Tamamı REJECT edildi (10 A-, 6 B, 1 B+) |
| **EXPIRED** | 14 | 0 | 14 | Tamamı REJECT edildi (8 B, 6 B+) |
| **ACTIVE** | 2 | 0 | 2 | Tamamı REJECT edildi (1 A-, 1 B) |
| **TOPLAM** | **56** | **0** | **56** | **56 işlemin 56'sı da REJECT edildi (%100 ret)** |

> [!NOTE]
> Non-terminal işlemler (PROTECTED, EXPIRED, ACTIVE) terminal TP/STOP confusion matrix'ine dahil edilmemiştir.

---

## 5. V1 Grade A+ İşlemlerinin İncelenmesi

V1 motorunun en yüksek güven notu (A+) verdiği 4 canlı işlem:

| Trade ID | Sembol | Yön | V1 Grade | V2 Grade | A+ Filtre Kararı | Gerçek Canlı Sonuç | R Getiri |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **SIG-008** | ETHUSD | AL | A+ (9/9) | **A-** | **REJECT** | **STOP** | -1.00R |
| **SIG-018** | GBPCHF | SAT | A+ (8/9) | **A-** | **REJECT** | **STOP** | -1.00R |
| **SIG-025** | XAUUSD | SAT | A+ (8/9) | **A-** | **REJECT** | **STOP** | -1.00R |
| **SIG-023** | USDCHF | AL | A+ (8/9) | **A-** | **REJECT** | **TP** | +2.00R |

### Değerlendirme:
* V2 bu 4 işlemin tamamına **Grade A-** vermiştir.
* "A+ ONLY" filtresi uygulandığında 4 işlemin 4'ü de **REJECT** edilmiştir.
* Bu 4 işlem özelinde: 3 adet STOP (-3.00R) engellenmiş, 1 adet TP (+2.00R) kaçırılmıştır. Bu 4 işlem özelinde net +1.00R pozitif koruma sağlanmıştır.

---

## 6. V2'nin Grade B'ye İndirdiği Gerçek TP'ler (Maliyet Analizi)

Önceki denetimde tespit edildiği üzere, V2'nin taze POI'leri cezalandırması (`POI_NEUTRAL_OR_WEAK`) veya sweep yokluğu nedeniyle Grade B'ye düşürdüğü 6 gerçek TP:

| Trade ID | Sembol | Yön | V1 Grade | V2 Grade | A+ Filtresi | Gerçek Sonuç | Realize R | Kaçırma Nedeni |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **SIG-009** | ETHUSD | AL | A (7/9) | **B** | **REJECT** | **TP** | +2.00R | Zayıf displacement ve sweep eksikliği |
| **SIG-015** | BTCUSD | SAT | A (8/9) | **B** | **REJECT** | **TP** | +2.30R | POI testCount = 0 ve sweep yokluğu |
| **SIG-017** | BTCUSD | SAT | A (6/9) | **B** | **REJECT** | **TP** | +2.00R | POI testCount = 0 ve sweep yokluğu |
| **SIG-030** | SOLUSD | SAT | A (7/9) | **B** | **REJECT** | **TP** | +4.00R | POI testCount = 0 ve sweep yokluğu |
| **SIG-035** | NZDUSD | SAT | A (6/9) | **B** | **REJECT** | **TP** | +2.00R | Zayıf displacement ve sweep eksikliği |
| **SIG-052** | NZDUSD | SAT | A (7/9) | **B** | **REJECT** | **TP** | +1.40R | Sweep yokluğu ve zayıf likidite hikayesi |

### Bu 6 İşlemin A+ Filtresi Maliyeti:
* 6 kazanan işlemin tamamı elenmiştir.
* Kaçırılan net kâr: **+13.70R**.

---

## 7. V2'nin Grade A-'de Tuttuğu Gerçek TP'ler (Maliyet Analizi)

V2'nin Grade A- seviyesinde tuttuğu diğer 6 gerçek TP de A+ filtresi nedeniyle REJECT edilmiştir:

| Trade ID | Sembol | Yön | V1 Grade | V2 Grade | A+ Filtresi | Gerçek Sonuç | Realize R |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **SIG-004** | BTCUSD | AL | A (7/9) | **A-** | **REJECT** | **TP** | +2.00R |
| **SIG-010** | EURUSD | SAT | A (7/9) | **A-** | **REJECT** | **TP** | +2.30R |
| **SIG-019** | XAUUSD | SAT | A (7/9) | **A-** | **REJECT** | **TP** | +2.00R |
| **SIG-022** | BTCUSD | SAT | A (7/9) | **A-** | **REJECT** | **TP** | +2.00R |
| **SIG-023** | USDCHF | AL | A+ (8/9) | **A-** | **REJECT** | **TP** | +2.00R |
| **SIG-024** | CHFJPY | SAT | A (7/9) | **A-** | **REJECT** | **TP** | +2.00R |

### Bu 6 İşlemin A+ Filtresi Maliyeti:
* 6 kazanan işlemin tamamı elenmiştir.
* Kaçırılan net kâr: **+12.30R**.

---

## 8. Neden V2 Hiç Grade A+ Üretemiyor? (Mimari Kök Neden)

Kod tabanındaki (`src/setupIntelligenceEvaluator.ts`) mevcut implementasyon incelendiğinde:
1. `analyzeQuality` fonksiyonunda yapı kalitesi (`structureQuality`) BOS ve CHoCH için sabit olarak `'Medium'` olarak kodlanmıştır:
   ```typescript
   const structureQuality: QualityLevel =
     detector.structure.eventType === 'BOS' || detector.structure.eventType === 'CHoCH'
       ? 'Medium'
       : 'Invalid';
   ```
2. Genel kalite (`overallQuality`), tüm bileşenlerin en zayıfı (`weakestQuality`) olarak seçilmektedir:
   ```typescript
   const overallQuality = weakestQuality([poiQuality, structureQuality, displacementQuality, contextQuality, narrativeQuality]);
   ```
3. `structureQuality` en fazla `'Medium'` olabildiği için, `overallQuality` hiçbir zaman `'Medium'` değerini aşamamaktadır.
4. `qualityToGrade('Medium')` fonksiyonu en yüksek `'A-'` üretmektedir.
5. Dolayısıyla, mevcut V2 algoritmasında **Grade A ve Grade A+ matematiksel olarak ulaşılamaz birer tavandır (unreachable ceiling)**.
6. Bu sebeple "Yalnızca V2 A+ Kabul Et" filtresi, fiilen **"%100 İşlem Durdurma / Tam Blokaj"** filtresine dönüşmektedir.

---

## 9. Net Cevap ve Sınıflandırma

### Soru:
**"56 gerçek canlı işlem üzerinde yalnızca V2 A+ işlemlerini almak, V1'in 12 TP / 11 STOP sonucuna kıyasla gerçekten ne değiştirdi?"**

### Sınıflandırma:
**B) A+ filtresi çok fazla gerçek TP'yi eliyor ve yeterli STOP filtrelemiyor (Aslında tüm portföyü felç ediyor).**  
*(Aynı zamanda mimari olarak **C** boyutu da mevcuttur: V2'deki yapısal kısıt nedeniyle Grade A+ popülasyonu 0 olduğu için, A+ etiketinin canlı işlemler üzerinde seçici/ayrıştırıcı bir performans sinyali üretmesi imkansızdır).*

### Ayrıntılı Değerlendirme:
1. **Sistemin Kilitlenmesi:** V1 canlıda 23 terminal işlem ile +18.41R net getiri sağlarken, "V2 A+ ONLY" filtresi işlem sayısını 0'a indirmiştir.
2. **Kârın Tamamen İmhası:** 12 gerçek TP'nin tamamı (%100 TP Recall kaybı) elenmiş, +26.00R realize kazanç kaçırılmıştır.
3. **Zarar Engelleme Yanılsaması:** 11 STOP engellenmiş gibi görünse de, bu durum seçici bir filtreleme başarısı değil, sistemin hiçbir işlem açmamasının doğal bir sonucudur.
4. **Sonuç:** V2 Setup Intelligence'ın mevcut versiyonunda "A+ ONLY" bir işlem stratejisi olarak **asla kullanılamaz**.

---

## 10. Test Doğrulama Sonuçları (`npm.cmd test`)

Bu araştırma çalışması boyunca production koduna ve test paketlerine herhangi bir müdahalede bulunulmamış; tüm test paketleri çalıştırılarak doğrulanmıştır:

```text
Test Suites: 94 passed, 94 total
Tests:       474 passed, 474 total
Snapshots:   0 total
Time:        15.064 s
Ran all test suites.
```

* **Sonuç:** %100 Başarılı (474/474 test geçti, 0 hata, 0 regresyon).

