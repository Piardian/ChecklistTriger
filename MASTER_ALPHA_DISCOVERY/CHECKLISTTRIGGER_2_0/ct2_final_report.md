# ChecklistTrigger 2.0 — Final Research Report

## Executive Summary (3 Mandatory Answers)
1. **Kaç hipotez gerçekten test edildi?** **110 hipotez** (101 tek-faktörlü / giriş-çıkış deneyi + 9 etkileşim deneyi, 24,536 nedensel setup üzerinde).
2. **Kaç tanesi pozitif, negatif, inconclusive veya blocked çıktı?**
   - `CONFIRMED_POSITIVE_EDGE`: **0**
   - `PROMISING_UNCONFIRMED`: **9** (tümü `1.0x` maliyette pozitif, ancak `1.5x` maliyet stresinde negatif)
   - `NEGATIVE`: **63**
   - `INCONCLUSIVE`: **38** (yetersiz örneklem `< 50` işlem veya `< 8` hafta)
   - `BLOCKED`: **3 veri alanı** (çoklu sembol `1M`/`5M` ve gerçek Bid/Ask tick verisi yok)
3. **MEGALORD'a aktarılmaya değer kaç bağımsız alpha adayı bulundu?** **0** (canlıya hazır bağımsız alpha yok; yalnızca `VOL_HIGH + Session P/D` filtre adayı shadow doğrulama için önerildi).

## Key Findings (17 Questions Summary)
- **Baseline & Coverage:** `B0` (`-0.1732R`, `n=201`) doğrulandı. CT2 ile 24,536 nedensel setup çıkarıldı ve `fillIdx + 1` kuralıyla aynı-mum fill/TP yanlılığı tamamen temizlendi.
- **P/D & MTF Trend:** Tek başına hiçbir P/D anchor (`4H`, `1H`, `15M`, `D1`, `PrevDay`, `W1`, `Session`) veya MTF trend hizalaması `1.0x` maliyet sonrası pozitif edge üretmedi.
- **Structure, POI, Liquidity:** `OB_AND_FVG` ve `POI_FRESH_0_TOUCH` (`+0.0483R`, `n=58`) marjinal iyileşme gösterse de OOS ve maliyet stresini geçemedi. Sweep tek başına veya CHoCH ile birlikte edge üretmedi.
- **Entry & Exit:** Market giriş (`-0.1647R`) ve Zone Touch (`-0.0870R`..`-0.1709R`) negatif; Midpoint + Plan B (`50% @ 1R + BE, 50% @ 2R`) en az kaybettiren mekanik yapı oldu.
- **Session & Volatility Interaction:** `VOL_HIGH` (`ATR pct > 0.67`) + `Session P/D` uyumu (`INT_PD_SESS_ALIGNED_BULL`: `+0.1099R`, `INT_PD_SESS_ALIGNED_BEAR`: `+0.1166R`) hem 95% GA > 0 hem OOS > 0 verdi, ancak `1.5x` maliyet stresinde (`-0.024R` / `-0.028R`) negatife düştüğü için `PROMISING_UNCONFIRMED` olarak sınıflandırıldı.
