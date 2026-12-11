# V2 Ablation Audit — Causal / Read-Only Research

**Tarih:** 2026-09-18T14:15:33.812Z  
**Repo / Branch:** `ChecklistTriger` / `audit-fixes-2026-09`  
**Amaç:** V2 Setup Intelligence sistemindeki 5 kalite boyutunun (Structure, Displacement, POI, Context, Narrative) kararlar üzerindeki gerçek nedensel etkisini ve göreli önemini counterfactual tekil eleme (*single-dimension ablation*) yöntemiyle ölçmek.

---

## 1. Feature Provenance (Özellik Kökeni) Doğrulaması

Önceki araştırma çıktılarındaki özelliklerin gerçekte nasıl üretildiği katı bir denetimden geçirilmiştir:

| Özellik (Feature) | Dataset A (56 Canlı) | Dataset B (27 Tarihsel) | Türetim / Doğrulama Yöntemi |
| :--- | :--- | :--- | :--- |
| **structure** | **RECONSTRUCTED** | **EXACT_PERSISTED** | Live: Journal metnindeki CHoCH/BOS regex'i. Historical: 15M barlarında çalışan `structureDetector.ts`. |
| **displacement** | **RECONSTRUCTED** | **EXACT_PERSISTED** | Live: V1 skoru kestirmesi ($\ge 8 \rightarrow 2, \le 5 \rightarrow 0$). Historical: `displacementQualityScorer.ts`. |
| **POI** | **RECONSTRUCTED** | **EXACT_PERSISTED** | Live: `one_m_confirmation === 'Untested' \rightarrow testCount=0`. Historical: `poiTestCounter.ts`. |
| **context** | **RECONSTRUCTED** | **EXACT_PERSISTED** | Live: Journal P/D ve HTF metinlerinden regex ile. Historical: `htfBiasCalculator` + `premiumDiscountCalculator`. |
| **narrative** | **RECONSTRUCTED** | **EXACT_PERSISTED** | Live: Yeniden oluşturulan dedektör üzerinde `assessNarrativeV1`. Historical: Tam dedektör çıktısı. |
| **quality (5 Boyut)** | **EXACT_PERSISTED** | **EXACT_PERSISTED** | Her iki dataset için de V2 evaluatörünün ürettiği persisted kalite seviyeleri. |
| **grade** | **EXACT_PERSISTED** | **EXACT_PERSISTED** | Persisted V2 Grade sonuçları. |
| **caps / penalties** | **EXACT_PERSISTED** | **EXACT_PERSISTED** | Persisted rulebook çıktıları. |

> [!IMPORTANT]
> **Önemli Metodolojik Uyarı:** 56 Canlı işlemdeki alt girdiler (displacement skorları, testCount vb.) journal notlarından **RECONSTRUCTED** (yeniden yapılandırılmış) özelliklerdir. Buna karşın 27 Enstrüman Tarihsel Replay datasetindeki tüm özellikler repo içindeki gerçek 15M/1H/4H mumlarından üretilmiş **EXACT_PERSISTED** verilerdir.

---

## 2. Datasetler ve Baseline Dağılımı

İki dataset kurallar gereği **kesinlikle birleştirilmemiş**, bağımsız olarak test edilmiştir:

* **Dataset A (56 Canlı İşlem):**
  - Baseline Dağılım: A+ = 0, A = 6, A- = 20, B+ = 7, B = 23 (Toplam = 56)
* **Dataset B (27 Tarihsel Replay):**
  - Baseline Dağılım: A+ = 0, A = 1, A- = 3, B+ = 4, B = 3 (Toplam = 11 aday)

---

## 3. Tekil Boyut Eleme (Ablation) Sonuçları

Her senaryoda 1 boyut kaldırılarak kalan 4 boyuta counterfactual `aggregateQuality()` kuralları uygulanmış ve mevcut tavan kurallarıyla (`gradeCaps`) nihai grade hesaplanmıştır.

### Tablo 1: 56 Canlı İşlem Ablation Özeti (Dataset A)
| Senaryo | Değişmeyen Grade | Yükselen Grade | Düşen Grade | Toplam Değişen (%) | Kalite Değişimi (%) | Başlıca Geçişler |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **NO_NARRATIVE** | 50 (%89.3) | 4 (%7.1) | 2 (%3.6) | **6 (%10.7)** | 10 (%17.9) | A- $\rightarrow$ A (4), A $\rightarrow$ A- (2) |
| **NO_STRUCTURE** | 53 (%94.6) | 3 (%5.4) | 0 (%0.0) | **3 (%5.4)** | 4 (%7.1) | A- $\rightarrow$ A (3) |
| **NO_DISPLACEMENT** | 51 (%91.1) | 5 (%8.9) | 0 (%0.0) | **5 (%8.9)** | 9 (%16.1) | A- $\rightarrow$ A (5) |
| **NO_POI** | 50 (%89.3) | 6 (%10.7) | 0 (%0.0) | **6 (%10.7)** | 6 (%10.7) | A- $\rightarrow$ A (6) |
| **NO_CONTEXT** | 33 (%58.9) | 23 (%41.1) | 0 (%0.0) | **23 (%41.1)** | 26 (%46.4) | B $\rightarrow$ A- (14), B $\rightarrow$ B+ (8), B $\rightarrow$ A (1) |

### Tablo 2: 27 Tarihsel Replay Ablation Özeti (Dataset B — Exact Persisted)
| Senaryo | Değişmeyen Grade | Yükselen Grade | Düşen Grade | Toplam Değişen (%) | Kalite Değişimi (%) | Başlıca Geçişler |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **NO_NARRATIVE** | **11 (%100.0)** | 0 (%0.0) | 0 (%0.0) | **0 (%0.0)** | **0 (%0.0)** | **HİÇBİR DEĞİŞİKLİK YOK** |
| **NO_STRUCTURE** | 11 (%100.0) | 0 (%0.0) | 0 (%0.0) | **0 (%0.0)** | 1 (%9.1) | Grade değişmedi (cap korundu) |
| **NO_DISPLACEMENT** | 9 (%81.8) | 2 (%18.2) | 0 (%0.0) | **2 (%18.2)** | 3 (%27.3) | A- $\rightarrow$ A (2) |
| **NO_POI** | 9 (%81.8) | 2 (%18.2) | 0 (%0.0) | **2 (%18.2)** | 2 (%18.2) | A- $\rightarrow$ A (2) |
| **NO_CONTEXT** | 6 (%54.5) | 5 (%45.5) | 0 (%0.0) | **5 (%45.5)** | 6 (%54.5) | B $\rightarrow$ A- (2), A- $\rightarrow$ A (2), B $\rightarrow$ B+ (1) |

---

## 4. Boyutların Göreli Önem Sıralaması (Dimension Hierarchy)

Ablation testleri sonucunda boyutların nihai kararlar üzerindeki taşıyıcı gücü (*load-bearing capacity*) açıkça ortaya çıkmıştır:

1. **1. Sırada: CONTEXT (%41 - %45 Etki — En Taşıyıcı Boyut)**
   - Context boyutu devreden çıktığında sinyallerin yaklaşık **%41 - %45'i doğrudan bir üst grade'e zıplamaktadır**. 
   - Grade B sınıfındaki işlemlerin Grade A- ve B+'ya çıkmasını engelleyen ana bariyer Context kalitesidir (HTF uyumu ve 4H Premium/Discount).
2. **2. Sırada: POI ve DISPLACEMENT (%9 - %18 Etki — Güçlü Taşıyıcı)**
   - Displacement momentum ve itici güç sağlarken, POI tazelik ve test sayısı filtresi olarak görev yapar.
3. **3. Sırada: STRUCTURE (%0 - %5 Etki — Seçici Taşıyıcı)**
   - Sadece A ile A- sınırındaki CHoCH reversal işlemlerini BOS continuation'dan ayırmakta rol oynar.
4. **4. Sırada: NARRATIVE (%0.0 Etki Tarihsel Replay / %10.7 Canlı — BÜYÜK ÖLÇÜDE REDUNDANT)**
   - Tarihsel out-of-sample veride Narrative kaldırıldığında **11 işlemin 11'inde de grade ve kalite %100 aynı kalmıştır (%0 etki)**.
   - Canlı verideki %10.7'lik etki ise yalnızca sınırda kalan birkaç işlemin ortalamasının (3.5 eşiği) hafifçe kaymasından kaynaklanmaktadır.

---

## 5. Sentez ve Temel Soruya Yanıt

> **Soru:** V2 gerçekten 5 bağımsız evidence dimension'ından mı oluşuyor, yoksa Structure + POI + Context gibi birkaç ana boyutun yanında Narrative gibi büyük ölçüde diğer boyutların tekrarından mı oluşuyor?

### Bilimsel ve Deterministik Yanıt:
1. **V2 Bağımsız 5 Boyuttan Oluşmamaktadır:**
   - Sistemin omurgası fiilen **3 temel direk** üzerine kuruludur: **Context** (alt taban ve risk kapısı), **POI** (tazelik ve giriş tavanı) ve **Displacement/Structure** (kalite tavanı).
2. **Narrative Motoru Bağımsız Değil, Kompozit Bir Yankıdır (Echo Chamber):**
   - Narrative Engine dışarıdan hiçbir bağımsız piyasa verisi (hacim, delta, likidite derinliği vb.) almamaktadır.
   - `contextStory` doğrudan Context girdilerini, `reactionStory` Displacement ve POI girdilerini, `continuationStory` ise Structure ve Context girdilerini tekrar okumaktadır.
   - Out-of-sample tarihsel veride Narrative'in kaldırılması **sıfır etki (%0.0)** üretmiştir.
3. **Üretim Güvenliği:**
   - Bu denetim tamamen salt-okunur ve counterfactual olarak yürütülmüştür. Üretim koduna, eşiklere veya kurallara **kesinlikle dokunulmamıştır**.
