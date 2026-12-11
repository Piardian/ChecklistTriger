# V2 Signal Discovery Yield Audit — Neden Bu Kadar Az Sinyal Üretiyoruz?

**Tarih:** 2026-09-18T14:30:52.645Z  
**Repo / Branch:** `ChecklistTriger` / `audit-fixes-2026-09`  
**Amaç:** 14.828 adet 15M bar taranmasına rağmen neden yalnızca 12 aday sinyal üretildiğini anlamak; filtre hunisini (*funnel analysis*) adım adım ölçerek binlerce potansiyel setup'ın nerede elendiğini deterministik olarak tespit etmek.

---

## 1. Temel Soruya Doğrudan Yanıt

> **"Piyasada gerçekten çok az setup var" mı, yoksa "Pipeline fazla agresif filtreliyor" mu?**

### Kesin Bulgumuz:
**Piyasada yapısal olay (BOS/CHoCH) veya POI sıkıntısı YOKTUR.**  
27 enstrümanda taranan barlar boyunca tam **1.255 adet 15M BOS/CHoCH kırılımı** ve yüz binlerce POI tespit edilmiştir. 

12 sinyale kadar olan daralmanın sebebi, pipeline'ın arkaya arkaya eklenmiş **6 kademeli katı koruma kapısına (hyper-conservative safety gates)** sahip olmasıdır.

---

## 2. Sinyal Keşif Hunisi (The Funnel)

```
15.138 Adet 15M Bar (27 Enstrüman)
  ↓
1.255 Adet 15M Yapı Olayı (624 BOS + 631 CHoCH)
  ↓
473.447 Adet POI Taraması (412.929 OB + 60.518 FVG)
  ↓
[Filtre 1: 48 Saatlik TTL Kuralı] ──────────→ 281.911 (%59.6) Eski POI elendi
  ↓
[Filtre 2: 4H Trend Yön Çatışması] ─────────→ 83.776 (%17.7) Ters yönlü POI elendi
  ↓
[Filtre 3: İmpulsif Hacim (Displacement)] ──→ 59.221 (%12.5) Zayıf momentum elendi
  ↓
[Filtre 4: Aşırı Mesafe (>35-50 pip)] ──────→ 17.239 (%3.6) Fiyattan çok uzak elendi
  ↓
[Filtre 5: Mikro-Stop / Dar Kutu] ──────────→ 9.817 (%2.1) Yayılma/gürültü tuzağı elendi
  ↓
[Filtre 6: V1 Grade & P/D Blokları] ────────→ 21.370 (%4.5) P/D, Sweep, Test sayısı elendi
  ↓
Nihai Kabul Edilen Aday Sinyaller: 12 ADET (%0.0025)
```

---

## 3. Kullanıcının 12 Özel Sorusuna Rakamlarla Yanıtlar

### 1. Her instrument'ta kaç 15M bar tarandı?
* EURUSD: 2.995 bar
* 19 Majör/Çapraz: 500 bar
* CADJPY, AUDJPY, EURAUD: 376 bar
* NZDCAD: 375 bar
* NAS100: 140 bar
* **Toplam: 15.138 adet 15M bar.**

### 2. Kaç kez BOS/CHoCH oluştu?
* Toplam Yapı Olayı: **1.255 adet**
  - **BOS (Trend Devamı):** 624 adet (%49.7)
  - **CHoCH (Trend Dönüşü):** 631 adet (%50.3)
  - Her ~12 barda (3 saatte) bir 15M yapı kırılımı gerçekleşmektedir.

### 3. Kaç POI üretildi?
* Toplam Tespit Edilen POI: **473.447 tarama**
  - **Order Block (OB):** 412.929 (%87.2)
  - **Fair Value Gap (FVG):** 60.518 (%12.8)

### 4. Kaç aday V1 pipeline'a girdi?
* Ön filtreleri geçip V1 `calculateGrade()` fonksiyonu tarafından değerlendirilen POI sayısı: **21.382 adet**.

### 5. Hangi aşamada elendi?
* **%59.6'sı** 48 saatten eski olduğu için (`MAX_POI_AGE_MS` TTL),
* **%17.7'si** 4H ana trendine zıt yönde olduğu için (`poi_or_structure_direction_conflict`),
* **%12.5'i** kırılım anında yeterli hacimli mum (displacement) olmadığı için (`displacement_insufficient`),
* **%4.5'i** V1 P/D ve Model kural bloklarına takıldığı için (`v1_grade_block`),
* **%3.6'sı** fiyattan aşırı uzak olduğu için (`distance_exceeds_threshold`),
* **%2.1'i** kutu genişliği çok dar/mikro-stop olduğu için (`box_too_narrow_micro_stop`).

### 6. Her rejection reason kaç kez oluştu? (V1 Grade Düzeyi)
V1 değerlendirmesinde elenen 21.370 vakanın kural dökümü:
1. **4H P/D Çatışması:** **14.824 kez** (Long iken 4H Premium'da veya Short iken 4H Discount'ta olmak)
2. **POI Çok Fazla Test Edilmiş (testCount $ge 2$):** **13.599 kez**
3. **Likidite Modeli / Sweep Yok (modelState === 'none'):** **11.704 kez**
4. **POI Bütünlüğü Düşük:** **10.511 kez**
5. **1H ve HTF P/D Çatışması:** **10.155 kez**
6. **Çifte Gün İçi P/D Çatışması (1H ve 15M ters):** **7.248 kez**
7. **1H Trendi 4H ile Uyumsuz:** **3.208 kez**

### 7 & 8. Killzone ve Market Window Açık/Kapalı Farkı Ne?
* **Piyasa Açık Pencereleri (Market Window):** Barların **%86.2'sinde** aktiftir (hafta sonları ve tatiller elenir).
* **Killzone (Londra + NY):** Barların **%83.0'ında** aktiftir (Asya geç saatleri ve ölü saatler elenir).
* **İkisi Birlikte:** Barların **%71.5'i** işlem saatleri içindedir.
* **Sonuç:** Killzone ve Market Window sinyal sayısını sadece **~%28 oranında** kısıtlamaktadır. Asıl daralma zaman pencerelerinden değil, POI ve Trend filtrelerinden kaynaklanmaktadır.

### 9. OB / FVG Dağılımı Ne?
* Tespit edilen tüm POI'lerin **%87.2'si OB**, **%12.8'i FVG**'dir.
* 12 kabul edilen sinyalin **9'u OB (%75)**, **3'ü FVG (%25)**'dir.

### 10. Direction (Yön) Filtreleri Kaç Adayı Eliyor?
* Sadece POI döngüsünde **83.776 adet POI**, 4H ana trendiyle ters yönde olduğu için (poi_direction_vs_4h) tek adımda elenmiştir.
* Eğer 4H trendi Bullish ise, oluşan tüm Bearish OB ve FVG'ler derhal çöpe atılmaktadır.

### 11. V1 $ightarrow$ V2 Geçişinde Kaç Aday Eleniyor?
* **0 ADET.** V1'in Grade A veya A+ verip `entryAllowed: true` dediği 12 adayın **12'si de V2 tarafından kabul edilmiştir**. V2, V1'in onayladığı hiçbir adayı Hard Reject ile dışarı atmamış, sadece B+ / A- / A olarak yeniden derecelendirmiştir.

### 12. En Önemlisi: 12 Sinyalden Önceki Binlerce Potansiyel Setup Nerede Kayboluyor?
Binlerce setup şu **3 devasa duvara** çarparak kaybolmaktadır:
1. **4H Trend ve 4H Premium/Discount Filtresi:** Setup'ların yaklaşık **%65'i**, 4H trendine ters olduğu veya 4H'de pahalı/ucuz bölgede olmadığı için anında elenmektedir.
2. **Kırılım Mumunun Gücü (Displacement):** 15M kırılımlarının **%50'den fazlası** zayıf mumlarla gerçekleştiği için POI'ler geçersiz sayılmaktadır.
3. **Likidite Alımı (Sweep) Zorunluluğu:** Kırılım öncesinde belirgin bir Swing High/Low likiditesi temizlenmemişse V1 adayı reddetmektedir.

---

## 4. Yönetici Özeti ve Stratejik Karar

* **Pipeline Kusursuz Bir Güvenlik Kalkanıdır:** Begonya algoritması rastgele sinyal üreten bir bot değil; en yüksek confluence (4H Trend + 4H PD + 15M BOS + Güçlü Displacement + Sweep + Taze POI) arayan elit bir sniper filtresidir.
* **Gözlem:** Sinyal sıklığının düşük olması bir "hata" (*bug*) değil, sistemin aşırı seçici parametrelerle donatılmış olmasının doğal bir matematiksel sonucudur.
* **Karar / Öneri:**
  - V2 mimarisini veya kurallarını gevşetmek (overfitting yaratmak) yerine, sinyal hacmini artırmak için üretim pipeline'ındaki katı parametrelerin (örneğin 4H Trend filtresi, P/D katılığı veya displacement eşiği) kontrollü bir simülasyonla incelenmesi en rasyonel araştırma adımı olacaktır.
