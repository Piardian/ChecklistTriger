# ChecklistTrigger — SMC Pozitif Edge Kurtarma Ön-Kayıt Protokolü (`checklisttrigger_preregistration.md`)

> **KİLİTLEME BEYANI:** Bu protokol, ChecklistTrigger izole araştırma çalışma alanında (`C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research`, branch `research/smc-positive-edge-recovery`) kanonik replay ve H1–H5 kontrollü hipotez deneyleri çalıştırılmadan **önce** oluşturulmuş ve SHA-256 özeti alınarak kilitlenmiştir. Üretim koduna (`C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core`) ve canlı servise hiçbir şekilde dokunulmamıştır.

- **Referans Commit (`HEAD`):** `6ef998a79cbce1ec0ecf9557dd452bdad49873fe` + yerel çalışma ağacı durumu (38 modified + 17 untracked dosya birebir izole worktree'ye yansıtıldı).
- **Veri Kaynağı (Salt Okunur):** `C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core/data/replay_1year/` (9 sembol × `{15m, 1h, 4h}`) ve `data/USDCAD_1m.json` (`95,000` adet 1M mum, `2026-07-13` .. `2026-10-13`).

---

## 1. Sembol Evreni ve Kronolojik Veri Bölmesi (Train / Validation / Kilitli OOS)

### A. Ana 15M/1H/4H Sembol Evreni (`data/replay_1year/`, 9 Sembol)
1. **FOREX (3):** `EURUSD`, `GBPUSD`, `USDCAD`
2. **FOREX_JPY (1):** `USDJPY`
3. **COMMODITY (1):** `XAUUSD`
4. **CRYPTO (4):** `BTCUSD`, `ETHUSD`, `SOLUSD`, `LTCUSD`

> **Eksik Veri Notu:** `NAS100` ve diğer çapraz pariteler (`GBPJPY`, `EURJPY`, `AUDUSD`, `GBPCHF` vb.) kök `data/` dizininde yalnızca ~5 günlük (`500` adet 15M bar) canlı önbelleğe sahiptir; 1 yıllık `data/replay_1year/` içinde yer almadıkları ve dış veri indirmek yasak olduğu için ana 1 yıllık mekanik evrene dahil edilmemiş, veri eksikliği olarak raporlanmıştır.

### B. 1M Onay (`H5`) Sembol Evreni
- Yerel diskte 3 aylık derinliğe (`95,000` bar, `2026-07-13T00:13:00Z` .. `2026-10-13T10:32:00Z`) sahip **tek sembol `USDCAD`**'dır. Diğer 8 sembolün `data/*_1m.json` dosyaları yalnızca 200–500 bar (~3–8 saat) içerdiğinden `H5` 1M onay hipotezi yalnızca `USDCAD` 92 günlük penceresinde test edilecek ve örneklem kısıtı açıkça denetlenecektir.

### C. Kronolojik Bölme Sınırları (Önceden Kilitli)
Ortak 1 yıllık pencere: `2025-10-10T00:00:00Z` – `2026-10-10T00:00:00Z` (365 gün):
- **Train (%60 — ~219 gün):** `2025-10-10T00:00:00Z` $\le t_{\text{decision}} <$ `2026-05-17T00:00:00Z`
- **Validation (%20 — ~73 gün):** `2026-05-17T00:00:00Z` $\le t_{\text{decision}} <$ `2026-07-29T00:00:00Z`
- **Kilitli OOS (%20 — ~73 gün / ~10.4 hafta):** `2026-07-29T00:00:00Z` $\le t_{\text{decision}} \le$ `2026-10-10T00:00:00Z`

> **Önemli Tarihsel Sızıntı / Örtüşme Beyanı:** Bu 1 yıllık veri seti daha önce depodaki `run_comprehensive_backtest.js` (`evidence/replay_1y/summary_1y.json`) tarafından incelenmiş olduğundan, OOS bölmesi hipotez seçiminden tamamen korunsa bile **daha önce projede görülmüş tarihsel dönemdir**; bu durum nihai kararda açıkça dikkate alınacaktır.

---

## 2. Nedensel (Causal) Zaman Damgası ve Replay Kuralı

`server/twelveDataClient.ts`, `server/binanceClient.ts` ve 15M-1H bar eşleşmesiyle kanıtlandığı üzere **tüm OHLC `timestamp` alanları mum AÇILIŞ zamanıdır (`open_time`)**:
- `[t, t + 15m)` aralığını temsil eden `15m` mumu **`t_decision = t + 15 * 60_000`** anında kapanır.
- Kanonik nedensel replay her adımda `candleStore.setCutoffTimestamp(candle15m.timestamp)` ve **`analysisTimestamp = candle15m.timestamp + 15 * 60_000`** kullanır:
  - `15m` filtresi: `c.timestamp + 15m <= t_decision` $\iff$ `c.timestamp <= candle15m.timestamp` (mevcut kapanmış 15m mumu dahil, gelecekteki mumlar hariç).
  - `1h` filtresi: `c.timestamp + 1h <= t_decision` (yalnızca tamamen kapanmış 1H mumları; örn. `10:15` karar anında `10:00` 1H mumu henüz kapanmadığı için **hariç tutulur**).
  - `4h` filtresi: `c.timestamp + 4h <= t_decision` (yalnızca tamamen kapanmış 4H mumları).
  - `1m` onayı (`H5`): Yalnızca `c1m.timestamp >= t_decision` olan (15M sinyal mumu kapandıktan **sonra** başlayan) ve kendi kapanışı tamamlanmış 1M mumları kullanılır.
- Ayrıca mevcut `HistoricalMarketReplay`'in kusurlu `replayTimestamp = candle15m.timestamp` davranışı ("Off-By-One Bug") ayrı bir tanısal koşu ile ölçülerek raporda kanıtlanacaktır.

---

## 3. Kanonik Execution Protokolü, Fill Belirsizliği ve Maliyet Modeli

### A. Execution Kohortları (Birbirine Karıştırılmaz)
1. **`MECHANICAL_15M_MIDPOINT` (Birincil Kanonik Baseline):**
   - Giriş: POI `%50` orta noktası (`midpoint`), `entryWindowBars = 48` (12 piyasa saati, haftasonu hariç; ayrıca üretim varsayılanı `288` bar = 72 saat duyarlılığı raporlanır), `dynamicBuffer = true` (`calculateDynamicStopBuffer` + minimum risk kalkanı), `requireReaction = true` (`isSliceThroughCandle` kesip-geçme iptali), `SetupFamilyGuard` + `SignalValidationGate` aktif (canlı `poller.ts` ile tam eşdeğer!).
   - Çıkış: `maxHoldBars = 96` (24 saat), `targetRMultiple = 2.0`, `breakEvenTriggerR = 1.0` (`+1.0R`'da `%50` kısmi TP = `+0.5R` kilitlenir ve kalan `%50` stopu girişe çekilir; `+2.0R` tam TP'de `0.5 * 1.0R + 0.5 * 2.0R = +1.50R` brüt R veya saf 2R hedef karşılaştırması açıkça ayrılır — **Dikkat:** Eski `run_comprehensive_backtest.js` hem `BE = +0.5R` sayıp hem `TP = +2.0R` sayarak kısmi kapama matematiğini çarpıtmıştır! Kanonik protokolde **tutarlı ağırlıklı muhasebe** uygulanır:
     - **Plan A (Sabit Tam Pozisyon 2R, BE Yok):** `TP = +2.0R`, `SL = -1.0R`, `TIME_EXIT = mark-to-market R`.
     - **Plan B (Kademeli %50 TP1@1R + BE, %50 TP2@2R):** `TP1+BE = +0.50R`, `TP1+TP2 = +1.50R`, `SL = -1.00R`. Her iki muhasebe de şeffaf biçimde ayrı raporlanır; ana hipotez testlerinde Plan B (kademeli) ve Plan A (saf 2R) çarpıtmasız hesaplanır).
   - Aynı mum çakışması: `STOP_LOSS_FIRST` + çakışan veya tam sınır temaslı işlemler ayrıca **`FILL_UNCERTAIN` / `SAME_BAR_COLLISION`** sayacıyla işaretlenir. Limit fiyatına tam milimetrik (`low == entryPrice` veya `high == entryPrice`, penetrasyon `< 0.5 * spread`) temas eden işlemler **`FILL_UNCERTAIN` (Penetrasyon Şartlı Duyarlılık)** altında ayrıca sınanır.
2. **`MECHANICAL_15M_ZONE_TOUCH`:**
   - Giriş: Kutu yakın kenarı (`zoneHigh` Long / `zoneLow` Short), stop kutu uzak kenarı + dinamik buffer.
3. **`ONE_MINUTE_UNICORN_SNIPER` (`evaluate1mUnicornSniperEntry` & `UserShadowStateMachine`):**
   - Yalnızca gerçek 1M verisi bulunan `USDCAD` üzerinde `t_1m >= t_decision` nedensel 1M mumlarıyla ayrı kohort olarak ölçülür.
4. **`MANUAL_1M_CONFIRMATION` (`SMC_JOURNAL.md`):**
   - Yalnızca gözlemsel karşılaştırma kohortu olarak raporlanır; mekanik OOS kanıtı sayılmaz.

### B. Varlık Sınıfına Özel Gerçekçi Maliyet ve Stres Modeli (Tekil Sabit Pip Kullanılmaz!)
Yerel JSON mum dosyalarında tarihsel bid/ask spread sütunu bulunmadığından maliyetler **varlık sınıfına özgü fiyat/pip cinsinden round-trip (spread + komisyon + slippage)** olarak modellenmiş ve her işlemin kendi `riskDistance` değerine bölünerek gerçek işlem bazlı R maliyetine ($\text{Cost}_R = \frac{\text{Cost}_{\text{price}}}{\text{riskDistance}}$) dönüştürülmüştür:

| Varlık Sınıfı | Semboller | Base (`1.0x`) Round-Trip | Conservative (`1.25x`) | `1.5x` Stress | `2.0x` Stress |
|---|---|---|---|---|---|
| **FOREX Major** | `EURUSD`, `GBPUSD`, `USDCAD` | `1.2 pip` (`EURUSD`), `1.6 pip` (`GBPUSD`/`USDCAD`) | `1.5 / 2.0 pip` | `1.8 / 2.4 pip` | `2.4 / 3.2 pip` |
| **FOREX JPY** | `USDJPY` | `1.6 pip` (`0.016`) | `2.0 pip` (`0.020`) | `2.4 pip` (`0.024`) | `3.2 pip` (`0.032`) |
| **COMMODITY (Gold)** | `XAUUSD` | `$0.45` (`4.5 pip`) | `$0.60` | `$0.675` | `$0.90` |
| **CRYPTO Major** | `BTCUSD`, `ETHUSD` | `8 bps` (`0.08%` fiyat = maker+taker+slip) | `11 bps` (`0.11%`) | `12 bps` (`0.12%`) | `16 bps` (`0.16%`) |
| **CRYPTO Alt** | `SOLUSD`, `LTCUSD` | `12 bps` (`0.12%` fiyat) | `15 bps` (`0.15%`) | `18 bps` (`0.18%`) | `24 bps` (`0.24%`) |

> Dar stoplu işlemlerde `riskDistance` küçüldükçe $\text{Cost}_R$ otomatik büyür; böylece sabit `0.02R` varsayımının gizlediği mikro-stop maliyet yıkımı tam olarak yakalanır.

---

## 4. Kontrollü Hipotez Deneyleri (H1 – H5, Ortak Gevşetilmiş Aday Evreni Üzerinde)

Üretim kodu değiştirilmeden, izole bir araştırma değerlendiricisi üzerinde **her seferinde yalnızca ilgili bileşen** açılıp kapatılarak marjinal katkı ($\Delta \mathbb{E}[R]$) ölçülür:

- **`B0` (Canonical Production Baseline):** Tam üretim kuralları (`runPipeline` + `SetupFamilyGuard` + `SignalValidationGate`, nedensel `t + 15m` kapanış zamanlaması).
- **`H1` — HTF Trend Alignment (`H1_ON` vs `H1_OFF`):**
  - `4H` ve `1H` trend uyum zorunluluğunun marjinal katkısı. `H1_OFF` kolunda 15M yapısal kırılım yönündeki POI'ler 4H/1H trend yönü ters veya `range` olsa dahi aynı diğer kalite kapılarından geçirilerek karşılaştırılır.
- **`H2` — Premium / Discount Alignment (`H2_STRICT_PD` vs `H2_CONTINUATION_PD` vs `H2_NO_PD`):**
  - Yön ve 4H/1H/15M P/D uyumunun net expectancy üzerindeki etkisi; `REVERSAL` (`CHoCH`) ve `CONTINUATION` (`BOS`) kurulumları için ayrı ayrı ölçülür.
- **`H3` — Liquidity Sweep Confirmation (`H3_REVERSAL_SWEEP_ON/OFF` & `H3_CONT_SWEEP_ON/OFF`):**
  - Likidite süpürmesi (`triggeringSweep` / `externalSweep4h`) şartının `model1_reversal` ve `model2_continuation` ailelerindeki ayrı marjinal katkısı.
- **`H4` — POI Freshness & Duplicate Control (`H4_FRESH_GUARD_ON` vs `H4_NO_TTL_TEST_DEDUP`):**
  - POI yaşı (`48h` TTL + `9h` ters-trend), test sayısı (`maxTests <= 1`, `veto >= 3`) ve `SetupFamilyGuard` impulse tekilleştirmesinin performansa ve sinyal şişmesine etkisi.
- **`H5` — 1M Entry Confirmation (`H5_1M_UNICORN` & `H5_1M_USER_SHADOW` vs `H5_15M_MIDPOINT_MATCHED`):**
  - Gerçek 1M verisi bulunan `USDCAD` (Temmuz–Ekim 2026) üzerinde aynı 15M aday kümesinde 1M onay mekanizmalarının 15M mekanik midpoint'e karşı ayrı kohort olarak karşılaştırılması.

---

## 5. İstatistiksel Çıkarım ve Kabul Kriterleri

1. **Haftalık / Setup-Cluster Block Bootstrap:**
   - İşlemler takvim haftası (`ISO Year-Week`) kümelerine ayrılarak haftalık bloklar üzerinden $B = 10{,}000$ tekrarlı (`seed = 20261209`) **Cluster / Weekly Block Bootstrap** uygulanır; `%95` güven aralığı $[CI_{2.5\%}, CI_{97.5\%}]$ ve tek yönlü $p$-değeri hesaplanır.
2. **Çoklu Test Düzeltmesi (Holm-Bonferroni):**
   - Test edilen ana hipotez ailesi ($B_0$ + $H_1\dots H_5$ varyantları) üzerinde **Holm step-down** ($\alpha = 0.05$) düzeltmesi uygulanır.
3. **Kabul Eşikleri (Bölüm 9):**
   - Pozitif edge adayı (`POSITIVE_EDGE_CANDIDATE` / `CONFIRMED_POSITIVE_EDGE`) için: maliyet sonrası $\mathbb{E}[R] > 0$ (`Base` ve `1.5x` stres), en az `50` bağımsız dolmuş işlem, en az `8` bağımsız takvim haftası, haftalık block-bootstrap `%95` CI alt sınırı $> 0$, en az iki bağımsız dönemde (`Train` ve `Val`, ardından kilitli `OOS`) pozitiflik, Holm düzeltmesi sonrası $p_{\text{Holm}} < 0.05$, ve look-ahead / fill belirsizliği bulunmaması şarttır.
   - Bu şartların tamamı sağlanmazsa veya temiz bağımsız OOS kanıtı yoksa **`CONFIRMED_POSITIVE_EDGE: NONE`** verilir.
