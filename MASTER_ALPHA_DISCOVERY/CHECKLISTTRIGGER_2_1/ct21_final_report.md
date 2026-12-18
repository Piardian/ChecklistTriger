# ChecklistTrigger 2.1 — Final Research Report

## Direct Answers to Mandatory Questions
1. **Kaç gerçek deney yapıldı?** **115 deney** (tümü `ct21_results.json` ve `ct21_research_results.csv` içinde tek kaynaktan üretildi).
2. **Kaç deney yeterli örnekleme sahip?** **114 / 115** (`>= 50` dolmuş işlem ve `>= 8` hafta; yalnızca `1` deney `INCONCLUSIVE`).
3. **4H × 1H P/D hücrelerinden hangileri gerçekten test edildi?** **18 / 18 hücrenin tamamı** (`ct21_pd_matrix.csv`, `0` `UNKNOWN`). En iyi hücre `PD9_PREMIUM_DISCOUNT_BULLISH` (`+0.0063R`, `1.5x = -0.1825R`).
4. **Hangi kombinasyonlar pozitif expectancy gösterdi?** **13** kombinasyon `1.0x` maliyette pozitif (`INT_PD_SESS_ALIGNED_BEAR`: `+0.1166R`, `INT_PD_SESS_ALIGNED_BULL`: `+0.1099R`, `POI_FRESH_0_TOUCH`: `+0.0483R`, `VOL_HIGH`: `+0.0295R`, vb.).
5. **Hangileri OOS ve maliyet stresini geçti?** **0** (`INT_PD_SESS_ALIGNED_BEAR` ve `INT_PD_SESS_ALIGNED_BULL` OOS ve 95% GA'yı geçti ancak `1.5x` maliyet stresinde `-0.0242R` / `-0.0277R` ile negatife düştü).
6. **MEGALORD'a aktarılabilecek bağımsız alpha adayı var mı?** **Hayır (0)**. Yalnızca `VOL_HIGH + Session P/D` filtre adayı canlı Bid/Ask spread doğrulaması için önerildi.
