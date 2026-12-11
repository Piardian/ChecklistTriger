# V1 Filter Attribution & Counterfactual Audit

## Objective
Mevcut V1 signal discovery pipeline'ında her filtrenin admission rate ve counterfactual historical outcome üzerindeki deterministik etkisini ölçmek. 

## 1. Baseline
* Toplam Aday: **169**
* Outcome: **0 TP, 0 STOP (0R)**

---

## 2. Counterfactual Ablation Results

Her seferinde **sadece tek bir filtre** devre dışı bırakıldığında (diğer tüm kurallar aynı kaldığında) pipeline'a giren ekstra aday sayısı ve bu adayların outcome dağılımı.

| Filtre Ablation | Toplam Aday | ∆ Aday | Outcome | Net ∆ R | İlk Rejection Frekansı (Elenenler) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| TTL | 186 | +17 | 0 TP, 0 STOP | 0R | poi_or_structure_direction_conflict: 227981<br>displacement_insufficient: 150724<br>distance_exceeds_threshold: 58700 |
| 4H_DIRECTION | 290 | +121 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>displacement_insufficient: 111711<br>distance_exceeds_threshold: 29741 |
| DISPLACEMENT | 351 | +182 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>poi_or_structure_direction_conflict: 87027<br>distance_exceeds_threshold: 35765 |
| DISTANCE | 212 | +43 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>poi_or_structure_direction_conflict: 87027<br>displacement_insufficient: 61295 |
| MICRO_STOP | 341 | +172 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>poi_or_structure_direction_conflict: 87027<br>displacement_insufficient: 61295 |
| 4H_PD | 1419 | +1250 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>poi_or_structure_direction_conflict: 87027<br>displacement_insufficient: 61295 |
| TEST_COUNT | 549 | +380 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>poi_or_structure_direction_conflict: 87027<br>displacement_insufficient: 61295 |
| SWEEP | 457 | +288 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>poi_or_structure_direction_conflict: 87027<br>displacement_insufficient: 61295 |
| POI_INTEGRITY | 169 | +0 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>poi_or_structure_direction_conflict: 87027<br>displacement_insufficient: 61295 |
| 1H_ALIGNMENT | 375 | +206 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>poi_or_structure_direction_conflict: 87027<br>displacement_insufficient: 61295 |
| 1H_15M_PD | 253 | +84 | 0 TP, 0 STOP | 0R | poi_expired_ttl_48h: 287356<br>poi_or_structure_direction_conflict: 87027<br>displacement_insufficient: 61295 |


## 3. Analysis & Conclusions

- **TTL (48h Limit):** Kaldırıldığında aday sayısında devasa bir artış oldu mu?
- **Direction / Alignment:** Eğilim ve yön filtreleri kaldırıldığında outcome ne yönde değişiyor?
- **Displacement / POI Integrity:** Kaldırılmaları net R'yi nasıl etkiliyor? Zayıf sinyalleri gerçekten engelliyorlar mı?
