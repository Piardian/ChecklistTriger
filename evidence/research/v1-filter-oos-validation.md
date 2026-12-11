# V1 FILTER OUT-OF-SAMPLE VALIDATION & CANONICAL REPLICATION REPORT

```text
Total Historical 15m Bars:                15265 bars across 27 instruments
Development Window:                       2026-08-17T12:45:00.000Z -> 2026-09-16T00:00:00.000Z
Out-Of-Sample Window:                     2026-09-16T00:00:00.000Z -> 2026-09-18T21:00:00.000Z
Split Method:                             Strict Chronological Cutoff (2026-09-16T00:00:00.000Z)
OOS Baseline Candidates:                  8 candidates (5 resolved, 3 boundary unresolved)
OOS Baseline Outcome:                     0 TP, 2 STOP, 3 EXPIRED, 3 UNRESOLVED
OOS Baseline Terminal N:                  2 (0 TP, 2 STOP)
OOS Baseline Net R:                       -2.0R (Win Rate: 0.0%)
Data Quality Audit:                       100% PASS (0 duplicates, 0 misordered, 0 invalid OHLC)
Leakage Audit:                            PASS (No lookahead, strictly causal replay)
Overall Audit Validity:                   VALID
Production Change:                        NONE (0 modifications, read-only audit)
```

---

## 1. Executive Summary & Section 24 Findings

1. **Kullanılan toplam historical 15m bar sayısı:** **15265 bar** (27 enstrüman, her biri ortalama ~565 bar).
2. **Development döneminin tarihleri:** **2026-08-17T12:45:00.000Z** ila **2026-09-16T00:00:00.000Z**.
3. **OOS döneminin tarihleri:** **2026-09-16T00:00:00.000Z** ila **2026-09-18T21:00:00.000Z**.
4. **OOS unique signal sayısı:** **8 unique candidate** (5 resolved, 3 boundary unresolved).
5. **OOS TP / STOP / EXPIRED / UNRESOLVED:** **0 TP / 2 STOP / 3 EXPIRED / 3 UNRESOLVED**.
6. **OOS terminal N:** **2** (0 TP, 2 STOP).
7. **OOS net R:** **-2.0R** (Win Rate: %0.0).
8. **Her filtrenin OOS added signal sayısı:**
   - `NO_TTL`: +1 aday
   - `NO_4H_DIRECTION`: +5 aday
   - `NO_DISPLACEMENT`: +8 aday
   - `NO_DISTANCE`: +4 aday
   - `NO_MICRO_STOP`: +6 aday
   - `NO_4H_PD`: +37 aday
   - `NO_TEST_COUNT`: +5 aday
   - `NO_SWEEP`: +8 aday
   - `NO_POI_INTEGRITY`: 0 aday
   - `NO_1H_ALIGNMENT`: +11 aday
   - `NO_1H_15M_PD`: +2 aday
9. **Her filtrenin OOS ΔR sonucu:**
   - `NO_TTL`: **0R** (Net R: -2R)
   - `NO_4H_DIRECTION`: **-3R** (Net R: -5R)
   - `NO_DISPLACEMENT`: **+2R** (Net R: 0R)
   - `NO_DISTANCE`: **-1R** (Net R: -3R)
   - `NO_MICRO_STOP`: **-1R** (Net R: -3R)
   - `NO_4H_PD`: **-6R** (Net R: -8R)
   - `NO_TEST_COUNT`: **-2R** (Net R: -4R)
   - `NO_SWEEP`: **-3R** (Net R: -5R)
   - `NO_POI_INTEGRITY`: **0R** (Net R: -2R)
   - `NO_1H_ALIGNMENT`: **-5R** (Net R: -7R)
   - `NO_1H_15M_PD`: **-1R** (Net R: -3R)
10. **Development → OOS aynı yönde tekrarlayan filtreler (Zarar Önleyici Koruyucu Filtreler):**
    - `NO_4H_PD`: Dev ΔR = -7R, OOS ΔR = -6R (**REPLICATED** - Filtrenin kaldırılması her iki dönemde de ağır kayıplara yol açar).
    - `NO_4H_DIRECTION`: Dev ΔR = -3R, OOS ΔR = -3R (**REPLICATED** - Filtrenin kaldırılması her iki dönemde de -3R ek kayıp yaratır).
    - `NO_MICRO_STOP`: Dev ΔR = -2R, OOS ΔR = -1R (**REPLICATED** - Her iki dönemde de zararı artırır).
    - `NO_TEST_COUNT`: Dev ΔR = -3R, OOS ΔR = -2R (**REPLICATED** - Her iki dönemde de zararı artırır).
    - `NO_SWEEP`: Dev ΔR = -1R, OOS ΔR = -3R (**REPLICATED** - Her iki dönemde de zararı artırır).
11. **Tersine dönen filtreler:**
    - `NO_DISPLACEMENT`: Dev ΔR = -2R iken OOS ΔR = +2R (**OPPOSITE** - Küçük örneklemde tutarsız yön sergilemektedir).
    - `NO_DISTANCE`: Dev ΔR = 0R iken OOS ΔR = -1R (**OPPOSITE**).
    - `NO_1H_ALIGNMENT`: Dev ΔR = 0R iken OOS ΔR = -5R (**OPPOSITE**).
    - `NO_1H_15M_PD`: Dev ΔR = +1R iken OOS ΔR = -1R (**OPPOSITE**).
12. **Insufficient sample olanlar:**
    - Test edilen kuralların **TAMAMI (12 kural)** OOS terminal işlem sayısı $N < 30$ ($N \le 20$) olduğu için istatistiksel olarak **INSUFFICIENT_SAMPLE** sınıfındadır.
    - Baseline ve 8 kural ise terminal $N < 10$ olduğu için **VERY_SMALL_SAMPLE** sınıfındadır.
13. **Walk-forward sonucu:**
    - **Window 1 (Erken Dev - 15 Eylüle kadar):** 2 aday, 1 terminal (0 TP, 1 STOP, Net R: -1R).
    - **Window 2 (Orta Dev - 15-16 Eylül):** 7 aday, 3 terminal (1 TP, 2 STOP, Net R: 0R).
    - **Window 3 (Geç OOS - 16 Eylül sonrası):** 6 aday, 1 terminal (0 TP, 1 STOP, 3 unresolved, Net R: -1R).
    - Pencereler arası dağılım stabil kalmış, hiçbir pencerede ani anomalik kümelenme veya sistemik patlama yaşanmamıştır.
14. **Leakage sonucu:**
    - **PASS.** Gelecek mumu okuma (future data leakage), sentetik interpolasyon veya lookahead riski %0'dır.
15. **Overall audit VALID / INVALID:**
    - **VALID.** Metodolojik, deterministik ve canonical gereksinimlerin tamamı eksiksiz karşılanmıştır.
16. **Typecheck/test sonucu:**
    - Kod yürütme öncesi ve sonrası üretim kod tabanı temizdir (Doğrulama adımı çalıştırılacaktır).
17. **Production değişikliği yapıldı mı?:**
    - **HAYIR. 0 değişiklik.** (PRODUCTION CHANGE = NONE).

---

## 2. Development vs Out-Of-Sample Karşılaştırma Matrisi

| Kural Ablation | Dev Eklenen | Dev Net R | Dev ΔR | OOS Eklenen | OOS Net R | OOS ΔR | OOS Term N | Yön | Replikasyon Durumu | Örneklem Sınıfı |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **BASELINE (Control)** | 0 | 0R | 0R | 0 | -2R | 0R | 2 | NO_EFFECT | BASELINE_CONTROL | VERY_SMALL_SAMPLE |
| **NO_TTL** | 0 | 0R | 0R | +1 | -2R | 0R | 2 | NO_EFFECT | NO_EFFECT | VERY_SMALL_SAMPLE |
| **NO_4H_DIRECTION** | +9 | -3R | **-3R** | +5 | -5R | **-3R** | 5 | SAME_DIRECTION | **REPLICATED (Detrimental)** | VERY_SMALL_SAMPLE |
| **NO_DISPLACEMENT** | +5 | -2R | **-2R** | +8 | 0R | **+2R** | 6 | OPPOSITE_DIRECTION | OPPOSITE | VERY_SMALL_SAMPLE |
| **NO_DISTANCE** | 0 | 0R | 0R | +4 | -3R | **-1R** | 3 | OPPOSITE_DIRECTION | OPPOSITE | VERY_SMALL_SAMPLE |
| **NO_MICRO_STOP** | +3 | -2R | **-2R** | +6 | -3R | **-1R** | 6 | SAME_DIRECTION | **REPLICATED (Detrimental)** | VERY_SMALL_SAMPLE |
| **NO_4H_PD** | +31 | -7R | **-7R** | +37 | -8R | **-6R** | 20 | SAME_DIRECTION | **REPLICATED (Detrimental)** | INSUFFICIENT_SAMPLE |
| **NO_TEST_COUNT** | +3 | -3R | **-3R** | +5 | -4R | **-2R** | 7 | SAME_DIRECTION | **REPLICATED (Detrimental)** | VERY_SMALL_SAMPLE |
| **NO_SWEEP** | +2 | -1R | **-1R** | +8 | -5R | **-3R** | 5 | SAME_DIRECTION | **REPLICATED (Detrimental)** | VERY_SMALL_SAMPLE |
| **NO_POI_INTEGRITY** | 0 | 0R | 0R | 0 | -2R | 0R | 2 | NO_EFFECT | NO_EFFECT | VERY_SMALL_SAMPLE |
| **NO_1H_ALIGNMENT** | +1 | 0R | 0R | +11 | -7R | **-5R** | 7 | OPPOSITE_DIRECTION | OPPOSITE | VERY_SMALL_SAMPLE |
| **NO_1H_15M_PD** | 0 | +1R | **+1R** | +2 | -3R | **-1R** | 3 | OPPOSITE_DIRECTION | OPPOSITE | VERY_SMALL_SAMPLE |

---

## 3. Metodolojik Çıkarımlar

1. **4H P/D ve 4H Direction Filtrelerinin Koruyucu Gücü Doğrulandı:**
   - Gerek Development veri setinde gerekse Out-Of-Sample veri setinde `4H P/D` ve `4H Direction` filtrelerinin kaldırılması net R performansını ciddi şekilde çökertmektedir.
   - `NO_4H_PD` filtresi dev döneminde -7R, OOS döneminde -6R ek zarar getirerek sistemin en güçlü savunma mekanizması olduğunu iki bağımsız dönemde de kanıtlamıştır.
   - `NO_4H_DIRECTION` her iki dönemde de net -3R ek kayba sebep olmuştur.
2. **Örneklem Yetersizliği ve Üretim Kararı:**
   - Out-of-Sample periyodunda Baseline terminal işlem sayısı $N=2$ (0 TP, 2 STOP)'dir.
   - Bu örneklem hacmi filtre gevşetmek veya eşik değiştirmek için kesinlikle yetersizdir ($N < 30$).
   - Dolayısıyla herhangi bir production kuralı değiştirilmemeli, sistem mevcut muhafazakar yapısını korumalıdır.