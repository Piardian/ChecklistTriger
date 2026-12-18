# ChecklistTrigger — Veri Bütünlüğü ve Envanter Raporu (`Data Integrity Report`)

- **Denetim Tarihi:** `2026-12-09`
- **Kaynak Veri Dizini (Salt-Okunur Korunan):** `C:/Users/piard/.gemini/antigravity/scratch/swing-bos-core/data` ve `evidence/`
- **İzole Araştırma Worktree:** `C:/Users/piard/Documents/antigravity/calm-mendeleev/checklisttrigger-research`
- **Başlangıç Referans Commit SHA:** `6ef998a79cbce1ec0ecf9557dd452bdad49873fe` (`main`)
- **Tam Envanter Manifestosu:** `ct_inventory.json` (`269` adet kök `data/*.json` dosyası + `27` adet `data/replay_1year/*.json` dosyası + JSONL kanıt dosyaları)

---

## 1. Veri Kaynakları ve Zaman Damgası (Timestamp) Semantiği

Yerel kod (`server/binanceClient.ts`, `server/twelveDataClient.ts`, `server/download1YearDataset.ts`) ve gerçek OHLC serileri üzerinde yapılan çapraz doğrulama ile aşağıdaki yapısal gerçekler kesinleşmiştir:

1. **Veri Sağlayıcıları:**
   - **Kripto Pariteler (`BTCUSD`, `ETHUSD`, `SOLUSD`, `LTCUSD`, vb.):** Binance Spot REST klines (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `LTCUSDT` eşlemesiyle).
   - **FX, Metal ve Endeksler (`EURUSD`, `GBPUSD`, `USDCAD`, `USDJPY`, `XAUUSD`, `NAS100`, vb.):** Twelve Data `time_series` API'si (UTC zaman diliminde normalize edilmiş unix milisaniye).
2. **Mum Zaman Damgaları `OPEN` (Açılış) Zamanıdır:**
   - `100/100` rastgele ve ardışık `1H` mumunun `open`, `high`, `low`, `close` değerleri, `[T, T+15m, T+30m, T+45m]` açılış damgalı dört `15M` mumunun bileşimiyle (`open = first.open`, `high = max(high)`, `low = min(low)`, `close = last.close`) **%100 birebir eşleşmektedir**.
   - Dolayısıyla `timestamp = T` taşıyan bir mum; `15m` için `T + 15dk`, `1h` için `T + 60dk`, `4h` için `T + 240dk` ve `1m` için `T + 1dk` anında kapanır.
3. **Gerçek Tarihsel Spread / Tick / Bid-Ask Verisi Yoktur:**
   - Tüm JSON dosyaları yalnızca `{ timestamp, open, high, low, close }` alanlarını içerir (`bid/ask`, gerçek spread veya komisyon sütunu mevcut değildir). Bu nedenle OHLC temasları doğrudan kesin broker fill kanıtı sayılamaz ve işlem maliyetleri varlık sınıfına özgü senaryo/stres modeliyle (`1.0x`, `1.25x`, `1.5x`, `2.0x`) test edilmek zorundadır.

---

## 2. Birincil Araştırma Evreni: `data/replay_1year/` (9 Sembol × 3 Timeframe = 27 Dosya)

Tarihsel 1 yıllık çoklu-timeframe (`15m`, `1h`, `4h`) tam kapsam yalnızca aşağıdaki **9 sembol** için yerel diskte mevcuttur. Tüm 27 dosyada **0 duplicate mum**, **0 bozuk OHLC (`high < low`, `NaN`, negatif fiyat)** ve **%100 kesin artan (`strictly_monotonic = true`)** zaman sıralaması doğrulanmıştır.

| Sembol | TF | Kaynak | İlk Timestamp (UTC) | Son Timestamp (UTC) | Mum Sayısı | Dup | Bozuk OHLC | Sıralı | Hafta İçi / Takvim Boşluğu Notu | SHA-256 (İlk 16 Karakter) |Tam SHA-256 Özeti |
|---|---|---|---|---|---:|---:|---:|---|---|---|
| `BTCUSD` | `15m` | Binance | `2025-10-10T04:30:00Z` | `2026-10-10T04:15:00Z` | 35,040 | 0 | 0 | Evet | `0` boşluk (7/24 kesintisiz) | `e4dd61d7819fd3b3...` |
| `BTCUSD` | `1h` | Binance | `2025-10-10T05:00:00Z` | `2026-10-10T04:00:00Z` | 8,760 | 0 | 0 | Evet | `0` boşluk | `8c492833591d833c...` |
| `BTCUSD` | `4h` | Binance | `2025-10-10T08:00:00Z` | `2026-10-10T04:00:00Z` | 2,190 | 0 | 0 | Evet | `0` boşluk | `9faee23e80604f6f...` |
| `ETHUSD` | `15m` | Binance | `2025-10-10T04:30:00Z` | `2026-10-10T04:15:00Z` | 35,040 | 0 | 0 | Evet | `0` boşluk (7/24 kesintisiz) | `faf8483dc6efa67e...` |
| `ETHUSD` | `1h` | Binance | `2025-10-10T05:00:00Z` | `2026-10-10T04:00:00Z` | 8,760 | 0 | 0 | Evet | `0` boşluk | `d1c85a532ee6d290...` |
| `ETHUSD` | `4h` | Binance | `2025-10-10T08:00:00Z` | `2026-10-10T04:00:00Z` | 2,190 | 0 | 0 | Evet | `0` boşluk | `9ea6a59ef409cd21...` |
| `SOLUSD` | `15m` | Binance | `2025-10-10T04:30:00Z` | `2026-10-10T04:15:00Z` | 35,040 | 0 | 0 | Evet | `0` boşluk (7/24 kesintisiz) | `f51d2d20a89e92e2...` |
| `SOLUSD` | `1h` | Binance | `2025-10-10T05:00:00Z` | `2026-10-10T04:00:00Z` | 8,760 | 0 | 0 | Evet | `0` boşluk | `8ea60882fb2d9330...` |
| `SOLUSD` | `4h` | Binance | `2025-10-10T08:00:00Z` | `2026-10-10T04:00:00Z` | 2,190 | 0 | 0 | Evet | `0` boşluk | `b3b4d390b8d1257e...` |
| `LTCUSD` | `15m` | Binance | `2025-10-10T04:30:00Z` | `2026-10-10T04:15:00Z` | 35,040 | 0 | 0 | Evet | `0` boşluk (7/24 kesintisiz) | `9e1ee4fe170c7bfe...` |
| `LTCUSD` | `1h` | Binance | `2025-10-10T05:00:00Z` | `2026-10-10T04:00:00Z` | 8,760 | 0 | 0 | Evet | `0` boşluk | `7ac8d0f142645b64...` |
| `LTCUSD` | `4h` | Binance | `2025-10-10T08:00:00Z` | `2026-10-10T04:00:00Z` | 2,190 | 0 | 0 | Evet | `0` boşluk | `0be6972983cb9d26...` |
| `EURUSD` | `15m` | TwelveData | `2025-10-10T04:45:00Z` | `2026-10-10T04:15:00Z` | 32,247 | 0 | 0 | Evet | Normal FX hafta sonu kapanışları (`max_gap=48.75s`, `>72s` gap=`0`) | `091e2dc5cff12425...` |
| `EURUSD` | `1h` | TwelveData | `2025-10-10T05:00:00Z` | `2026-10-10T04:00:00Z` | 8,066 | 0 | 0 | Evet | Normal FX hafta sonu (`max_gap=49.0s`, `>72s` gap=`0`) | `a5e686336a8d5900...` |
| `EURUSD` | `4h` | TwelveData | `2025-10-10T08:00:00Z` | `2026-10-10T04:00:00Z` | 2,033 | 0 | 0 | Evet | Normal FX hafta sonu (`max_gap=48.0s`, `>72s` gap=`0`) | `f413abd33673611d...` |
| `GBPUSD` | `15m` | TwelveData | `2025-10-10T04:45:00Z` | `2026-10-10T04:15:00Z` | 32,218 | 0 | 0 | Evet | Normal FX hafta sonu (`max_gap=48.75s`, `>72s` gap=`0`) | `17855e8439ee1601...` |
| `GBPUSD` | `1h` | TwelveData | `2025-10-10T05:00:00Z` | `2026-10-10T04:00:00Z` | 8,064 | 0 | 0 | Evet | Normal FX hafta sonu (`max_gap=49.0s`, `>72s` gap=`0`) | `31b24b7af6a8c0ae...` |
| `GBPUSD` | `4h` | TwelveData | `2025-10-10T08:00:00Z` | `2026-10-10T04:00:00Z` | 2,033 | 0 | 0 | Evet | Normal FX hafta sonu (`max_gap=48.0s`, `>72s` gap=`0`) | `9ac726c2f3de157e...` |
| `USDCAD` | `15m` | TwelveData | `2025-10-01T00:00:00Z` | `2026-10-15T00:00:00Z` | 25,825 | 0 | 0 | Evet | 54 FX hafta sonu + 2 tatil (`max_gap=48.25s`, `>72s` gap=`0`) | `ebe935bc1916a4a8...` |
| `USDCAD` | `1h` | TwelveData | `2025-10-01T00:00:00Z` | `2026-10-15T00:00:00Z` | 6,457 | 0 | 0 | Evet | Normal FX hafta sonu (`max_gap=49.0s`, `>72s` gap=`0`) | `1e2803dd6e1991ab...` |
| `USDCAD` | `4h` | TwelveData | `2025-10-01T00:00:00Z` | `2026-10-15T00:00:00Z` | 1,615 | 0 | 0 | Evet | Normal FX hafta sonu (`max_gap=52.0s`, `>72s` gap=`0`) | `1b68d793a6f6e584...` |
| `USDJPY` | `15m` | TwelveData | `2025-10-01T00:00:00Z` | `2026-10-15T00:00:00Z` | 25,825 | 0 | 0 | Evet | 54 FX hafta sonu + 2 tatil (`max_gap=48.25s`, `>72s` gap=`0`) | `2e3798d6ba5a0063...` |
| `USDJPY` | `1h` | TwelveData | `2025-10-01T00:00:00Z` | `2026-10-15T00:00:00Z` | 6,457 | 0 | 0 | Evet | Normal FX hafta sonu (`max_gap=49.0s`, `>72s` gap=`0`) | `b0fa6b70f722a662...` |
| `USDJPY` | `4h` | TwelveData | `2025-10-01T00:00:00Z` | `2026-10-15T00:00:00Z` | 1,615 | 0 | 0 | Evet | Normal FX hafta sonu (`max_gap=52.0s`, `>72s` gap=`0`) | `2bbb0378379fd5f2...` |
| `XAUUSD` | `15m` | TwelveData | `2025-10-10T04:45:00Z` | `2026-10-10T04:15:00Z` | 33,604 | 0 | 0 | Evet | Günlük CME bakım + hafta sonu (`max_gap=34.0s`, `>72s` gap=`0`) | `7299ae1912ae40e0...` |
| `XAUUSD` | `1h` | TwelveData | `2025-10-10T05:00:00Z` | `2026-10-10T04:00:00Z` | 8,405 | 0 | 0 | Evet | Normal metal piyasa molaları (`max_gap=34.0s`, `>72s` gap=`0`) | `2935fc0f4be810b3...` |
| `XAUUSD` | `4h` | TwelveData | `2025-10-10T08:00:00Z` | `2026-10-10T04:00:00Z` | 2,115 | 0 | 0 | Evet | Normal metal piyasa molaları (`max_gap=32.0s`, `>72s` gap=`0`) | `36304382022921b6...` |

### Tam 64-Karakter SHA-256 Veri Dondurma Tablosu (`replay_1year`)
- `BTCUSD`: `15m=e4dd61d7819fd3b3f056304708b891b9ab66445c913156f9d286706937d79dfd`, `1h=8c492833591d833cd80a14146ea95e112e8296ad2cbcc4b23f7037f62a9dad3b`, `4h=9faee23e80604f6fd88dd0023b800a3304e5db66770ce45eca7bdb1f1b20700e`
- `ETHUSD`: `15m=faf8483dc6efa67e2d18f6aa5e02ca55423d055332c70e5add1f14eebab1e12f`, `1h=d1c85a532ee6d2903c441c8db96fa6ac8b2380442e3b947478367dc3531920b1`, `4h=9ea6a59ef409cd21b637cc1626dd22fdd9adf0fec761f15953b3e0e40761c75c`
- `SOLUSD`: `15m=f51d2d20a89e92e2b7872cde3c70f6c58a19553130bf198fb5567c0dacafb10d`, `1h=8ea60882fb2d9330483ffb5b770aff719be6b86ea89a73170a40099f4778d12d`, `4h=b3b4d390b8d1257e52349bebfc362ca716d46a432dabc7f32fc40f3e449b3e4d`
- `LTCUSD`: `15m=9e1ee4fe170c7bfed930a9c9126d0193f4dc46aa87cb0be961b829100cc38e5e`, `1h=7ac8d0f142645b64715b0344e164443eb1d1dff36bf9cadc259c17b225fa0905`, `4h=0be6972983cb9d26847e59b343fb8fdab928ab04931399f1450f084116de19ad`
- `EURUSD`: `15m=091e2dc5cff12425a6d0504760e2dbb78bf814073dd01df3d432c1288d04e863`, `1h=a5e686336a8d5900ee7e353da3f2957ca70f5319dc306961bb2d2f212ca58b74`, `4h=f413abd33673611da94a1821cce14f0b901078b514402cf99eca67713c2daedd`
- `GBPUSD`: `15m=17855e8439ee1601335e291bc26c72e937637e057dba60defecb3d66022bb0b6`, `1h=31b24b7af6a8c0ae5e1cc98dd657bab44c26ae0c8e3c1b3425535af9f4e1efbc`, `4h=9ac726c2f3de157ec0ee40ae757033127467ab6448470d5e120118866e034f5f`
- `USDCAD`: `15m=ebe935bc1916a4a8aaabf4bd96f012919737a14bdc8728dd956b88cd74080ec1`, `1h=1e2803dd6e1991abd0c4096bd1b144ab1feb6eb7167d8c90e9431453e420a8ab`, `4h=1b68d793a6f6e5845354fed34a504140546774c26dcd093394599d8acc088399`
- `USDJPY`: `15m=2e3798d6ba5a00635a764c1ad4cdadefe8077b8c5c30b92c57e763f4ee8df845`, `1h=b0fa6b70f722a6624f61847ead677394c507416af1759037f478d4039111b8d2`, `4h=2bbb0378379fd5f218fade6fc279a69fa31f852e3afa672d3e4dc723f4367d1b`
- `XAUUSD`: `15m=7299ae1912ae40e0b7d4489e2d4c71f5211d3fb5eee2f7c87ea01f30ecc10da7`, `1h=2935fc0f4be810b3575d6b03233cb14edd988a7091fc76f08111bb5bc70ca3d6`, `4h=36304382022921b60c88f109694db0b9568901699f083fd59f0e3102efe782dc`

**Ortak Kilitli Tarih Aralığı (`9 Sembol`):** `2025-10-10T08:00:00Z` – `2026-10-10T04:15:00Z` (`364.8` gün).

---

## 3. `1M` OHLC ve Kök `data/` Dizini (`62 Sembol`, `269 Dosya`) Bulguları

Kök `data/` dizinindeki 269 dosya incelendiğinde kritik bir kapsam sınırı tespit edilmiştir:

1. **Tek Derin Tarihsel `1M` Veri Seti (`USDCAD_1m.json`):**
   - **Dosya:** `data/USDCAD_1m.json`
   - **SHA-256:** `aa2a62780ee70159738de403918ac6687790f0cd337479905e45e1d1e5d56956`
   - **Kapsam:** `2026-07-13T00:13:00Z` – `2026-10-13T10:32:00Z` (**`95,000` adet `1M` mum**, `92.43` gün, `0` duplicate, `0` bozuk OHLC, kesin artan timestamp, `>72` saatlik hafta içi kesinti `0`).
   - Bu dosya `data/replay_1year/USDCAD_{15m,1h,4h}.json` (`2025-10-01` – `2026-10-15`) ile **92 gün boyunca tam örtüşmektedir**. Dolayısıyla `H5` (`1M Entry Confirmation`) deneyi hiçbir dış indirme yapılmadan yalnızca `USDCAD` üzerinde nedensel olarak yürütülebilir.
2. **Diğer Tüm `*_1m.json` Dosyaları Yetersizdir (`DATA_INSUFFICIENT_FOR_1M_BACKTEST`):**
   - Kök `data/` içindeki diğer 48 sembolün `*_1m.json` dosyaları, canlı `CandleStore` döngüsel tamponu (`MAX_CANDLES = 500`) nedeniyle yalnızca **`200` – `500` bar** (~3–8 saatlik kesik pencere; çoğu `gaps_gt_72h >= 1` taşıyan eski on-demand anlık çekimler) içermektedir. Örneğin `EURUSD_1m.json` 500 barda `407.65` saatlik tekil boşluk, `XAUUSD_1m.json` 500 barda `628.85` saatlik boşluk içermektedir. Bu dosyalar tarihsel `1M` backtest için **kesinlikle kullanılamaz** ve raporda `EXCLUDED_INSUFFICIENT_LOCAL_1M_HISTORY` olarak işaretlenmiştir.
3. **Kök `data/*_{15m,1h,4h}.json` Canlı Tampon Dosyaları (`53 Ek Sembol`, örn. `NAS100`, `AUDCAD`, `GBPJPY`):**
   - `replay_1year` dışındaki 53 sembolün (`NAS100`, `SPX500`, `US30`, çapraz FX ve altcoinler) kök `data/` dosyaları `500` mumla sınırlıdır (`15m` için yalnızca `5.2` gün: `2026-12-04` – `2026-12-09`; `1h` için `20.8` gün; `4h` için `83–93` gün).
   - `NAS100` dahil bu 53 sembolün 1 yıllık tarihsel verisi yerel diskte bulunmadığından ve kurallar gereği dış veri indirmek yasak olduğundan, bu semboller 1 yıllık tarihsel araştırmaya dahil edilmemiştir (`DATA_MISSING_1Y_LOCAL`).

---

## 4. Kanıt (`evidence/`), Benchmark ve Günlük Dosyaları Envanteri

| Dosya Yolu | Durum | Kayıt / Boyut | SHA-256 | Bütünlük Bulgusu |
|---|---|---:|---|---|
| `evidence/signals/signal-evidence.jsonl` | **YOK** | `0` | — | Canlı `poller.ts` içinde `ENABLE_EVIDENCE_RECORDER` varsayılanı kapalı olduğundan sinyal JSONL dosyası oluşmamıştır. |
| `evidence/outcomes/outcome-evidence.jsonl` | Mevcut | `1,190` satır (`1,224,811` B) | `b65aa3859aa76f77...` | `0` bozuk satır. Ancak `1,190` satırın **`1,067` adedi** Jest testlerinin (`2024-06-03` sentetik test sinyalleri) gerçek dosyaya yaptığı tekrarlı eklemelerdir! Tekilleştirilmiş gerçek canlı sinyal sayısı **`121`**'dir (`12 TP`, `8 BE`, `41 SL`, `60 EXPIRED`). |
| `evidence/replay/signals/signal-evidence.jsonl` | Mevcut | `17` satır (`326,297` B) | `253c2c3532dc1291...` | Kısa 5 günlük (`2026-11-27` – `2026-12-02`) tekil replay denemesi. |
| `evidence/replay/outcomes/outcome-evidence.jsonl` | Mevcut | `13` satır (`14,642` B) | `feb2afb31e18d70b...` | Kısa replay sonucu (`5 TP`, `8 SL`). |
| `evidence/replay_1year/historical-market-replay-1year-report.json` | Mevcut | `9` sembol özeti | — | **Bozuk / Boş Sonuç (`totalCandidates: 0`):** `SignalValidationGate` tarihsel mum timestamp'ini gerçek duvar saati `Date.now()` ile kıyaslayıp `>30 dk` bayat veri saydığı için 1 yıllık paralel replay **0 sinyal** üretmiştir. |
| `evidence/replay_1y/summary_1y.json` | Mevcut | `619` sinyal / `256` fill | — | Eski `run_comprehensive_backtest.js` çıktısı; **sıfır maliyet** ve **hatalı kısmi TP muhasebesi** (`TP=+2.0R` ve `BE=+0.5R` çift sayımı) içerir. |
| `data/user_shadow_portfolio.json` | Mevcut | `33` sinyal | — | Canlı `UserShadowPortfolioTracker` (`1M` CHoCH+FVG pususu): `17 EXPIRED`, `4 CANCELLED_RR_BELOW_2R`, `11` açık/izlemede, `1 CLOSED` (`1 SL = -1.0R`). |
| `data/shadow_analytics_report.json` | Mevcut | `50,858` tamamlanan POI | — | Ham POI gölge izleme özeti: `expectancyR = -0.64R`. |
| `docs/SMC_JOURNAL.md` | Mevcut | `131` başlık (`H1..H5` + `1..126`) | — | Kullanıcı manuel gözlem ve işlem günlüğü (`123` benzersiz impulse ailesi, `49` tekil manuel işlem). Mekanik benchmark kanıtı olarak **kullanılamaz**; ayrı gözlemsel kohort olarak ayrıştırılmıştır. |
