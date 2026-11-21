import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '..', '.env') });
process.env.ENABLE_OVERLAY_RENDERER = 'true';

import { captureLightweightChartWithMetadata } from '../server/tvChartCapture';
import { buildOverlayInput } from '../server/overlayMetadata';
import { renderOverlay, ChartMetadata } from '../server/overlayRenderer';
import { sendTelegramMessage, sendTelegramPhoto } from '../server/telegramSender';
import { NotificationCandidate } from '../server/pipeline';
import { StoredCandle } from '../server/candleStore';

function visibleRangeFromMetadata(metadata: ChartMetadata): { from: number; to: number } {
  return {
    from: Math.max(0, Math.floor(metadata.firstVisibleLogical)),
    to: Math.max(0, Math.floor(metadata.lastVisibleLogical)),
  };
}

function mapCandidateToTimeframe(candidate: NotificationCandidate, candles: StoredCandle[]): NotificationCandidate {
  const nearestIndex = (timestamp: number): number => {
    let best = 0;
    let distance = Number.POSITIVE_INFINITY;
    candles.forEach((candle, index) => {
      const current = Math.abs(candle.timestamp - timestamp);
      if (current < distance) {
        distance = current;
        best = index;
      }
    });
    return best;
  };

  const poi = { ...candidate.poi } as any;
  if (candidate.poiType === 'OB') {
    poi.formedAtIndex = nearestIndex(candidate.poiFormedTimestamp);
  } else {
    poi.middleCandleIndex = nearestIndex(candidate.poiFormedTimestamp);
  }
  if (poi.relatedEvent) {
    poi.relatedEvent = {
      ...poi.relatedEvent,
      breakCandleIndex: nearestIndex(poi.relatedEvent.breakTimestamp),
    };
  }

  return {
    ...candidate,
    poi,
    currentPrice: candles[candles.length - 1]?.close ?? candidate.currentPrice,
  } as NotificationCandidate;
}

async function renderAndSendChart(
  symbol: string,
  timeframe: '15m' | '1h',
  candidate: NotificationCandidate,
  candles: StoredCandle[]
): Promise<boolean> {
  console.log(`[Render] Generating ${symbol} ${timeframe} chart (${candles.length} candles)...`);
  const mappedCandidate = mapCandidateToTimeframe(candidate, candles);
  const capturedChart = await captureLightweightChartWithMetadata(
    candles,
    mappedCandidate,
    timeframe,
    1000,
    600,
    100,
    1
  );

  console.log(`[Render] Chart captured, building overlay for ${symbol} ${timeframe}...`);
  const overlayInput = buildOverlayInput(
    candles,
    mappedCandidate,
    capturedChart.metadata.imageWidth,
    capturedChart.metadata.imageHeight,
    timeframe,
    { visibleRange: visibleRangeFromMetadata(capturedChart.metadata) }
  );

  let renderedBuffer = capturedChart.screenshotPng;
  if (overlayInput && overlayInput.annotations?.length > 0) {
    console.log(`[Render] Applying ${overlayInput.annotations.length} annotations to overlay...`);
    renderedBuffer = await renderOverlay({
      screenshotPng: capturedChart.screenshotPng,
      metadata: capturedChart.metadata,
      annotations: overlayInput.annotations,
    });
  }

  const caption = `RC-5.1 ${timeframe.toUpperCase()} • ${symbol}`;
  console.log(`[Telegram] Sending ${caption} (${renderedBuffer.length} bytes)...`);
  const ok = await sendTelegramPhoto(renderedBuffer, caption, {
    signalId: candidate.signalId ?? candidate.uniqueKey,
  });
  console.log(`[Telegram] ${caption} result: ${ok ? 'SUCCESS' : 'FAILED'}`);
  return ok;
}

async function main() {
  const queuePath = path.join(__dirname, '..', 'data', 'signal_delivery_queue.json');
  const queueData = JSON.parse(fs.readFileSync(queuePath, 'utf8'));

  const gbpItem = queueData.find((x: any) =>
    (x.candidate?.signalId || x.candidate?.uniqueKey || '').includes('GBPUSD_15m_OB_1794581100000')
  );
  const audItem = queueData.find((x: any) =>
    (x.candidate?.signalId || x.candidate?.uniqueKey || '').includes('AUDJPY_15m_OB_1794786300000')
  );

  if (!gbpItem) {
    console.error('GBPUSD candidate not found in queue data!');
  }
  if (!audItem) {
    console.error('AUDJPY candidate not found in queue data!');
  }

  // 1. Deliver AUDJPY signal message first (since it was missed earlier)
  if (audItem) {
    console.log('\n=== DELIVERING AUDJPY MISSED SIGNAL MESSAGE ===');
    const audMessage = `━━━━━━━━━━━━━━━━━━━━━━
SİNYAL ÖZETİ
━━━━━━━━━━━━━━━━━━━━━━
ÖZET
Parite                : AUDJPY
Yön                   : SAT
Grade                 : A (6/9)
Önerilen Risk         : Defansif Risk (%0.75R - %1.0R)
Şimdi ne yapmalıyım?  : Fiyat giriş bölgesine gelince 1 dakikalık manuel onay bekle.

DURUM
Durum özeti           : Fiyat hâlâ giriş bölgesinin dışında.
Giriş bölgesi         : 108.241 - 108.352
Giriş (Orta)          : 108.296
Anlık fiyat           : 107.826
Mesafe                : 41.5 point giriş bölgesinin altında
Stop                  : 108.362 (-1.0R / 6.5 pip risk - Bölge Üstü)
TP1 (+1.0R / %50 Kâr + BE): 108.231 (+1.0R | Stop Maliyete / BE)
TP2 (+2.0R / Kalan %50 Hedef): 108.166 (+2.0R | 1:2R Ana Hedef)
TP3 (Mıknatıs)        : 107.675 (EQL Mıknatısı (9.5R))
Asgari Risk/Kazanç    : 1:2.0R (Min 2.0R Onaylı)

NE YAPMALIYIM?
Aksiyon               : Giriş bölgesine geri çekilmeyi (retest) bekle. Bölgeye dönmeden kesinlikle işlem yok.
Onay                  : Fiyat giriş bölgesinde değil; önce geri çekilme (retest), sonra 1 dakikalık manuel onay.
1M Sniper             : 15M kutusunda 1M SFP + Breaker + iFVG teyidi bekle; dinamik 0.5 Fib seviyesine emir at.
Kâr Yönetimi          : TP1 (108.231) seviyesinde Stop Girişe (BE) çekilir ve %50 kâr alınır. Kalan pozisyon 1:2R Ana Hedef TP2 (108.166) veya TP3 Mıknatısına sürülür.

NEDEN?
Kısa sebep            : SAT yönü destekleniyor; giriş bölgesi aktif. Aşağı / Ucuz / OB uyumu Yüksek.
HTF uyumu             : Aşağı / Aşağı
Bölge tipi            : OB (Düşüş)
P/D                   : 4H Ucuz | 1H Ucuz | 15M Pahalı
Mıknatıs              : EQL (Esit Dipler - SSL Miknatisi): 2 dip @ 107.6748 (15.2 pip asagida)

KISA ÖZET
SAT yönü destekleniyor; giriş bölgesi aktif. Aşağı / Ucuz / OB uyumu Yüksek.

ANLATI
Bağlam                : Güçlü
Likidite              : Güçlü
Reaksiyon             : Nötr
Devam                 : Güçlü
Genel                 : Yüksek

━━━━━━━━━━━━━━━━━━━━━━`;

    const sentAudText = await sendTelegramMessage(audMessage, {
      signalId: audItem.candidate.signalId ?? audItem.candidate.uniqueKey,
    });
    console.log(`[Telegram] AUDJPY text message sent: ${sentAudText}`);

    const aud15mCandles: StoredCandle[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'data', 'AUDJPY_15m.json'), 'utf8')
    );
    const aud1hCandles: StoredCandle[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'data', 'AUDJPY_1h.json'), 'utf8')
    );

    await renderAndSendChart('AUDJPY', '15m', audItem.candidate, aud15mCandles);
    await renderAndSendChart('AUDJPY', '1h', audItem.candidate, aud1hCandles);
  }

  // 2. Deliver GBPUSD 15m and 1h photos
  if (gbpItem) {
    console.log('\n=== DELIVERING GBPUSD 15M & 1H REQUESTED PHOTOS ===');
    const gbp15mCandles: StoredCandle[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'data', 'GBPUSD_15m.json'), 'utf8')
    );
    const gbp1hCandles: StoredCandle[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'data', 'GBPUSD_1h.json'), 'utf8')
    );

    await renderAndSendChart('GBPUSD', '15m', gbpItem.candidate, gbp15mCandles);
    await renderAndSendChart('GBPUSD', '1h', gbpItem.candidate, gbp1hCandles);
  }

  console.log('\n=== ALL REQUESTED DELIVERIES COMPLETED ===');
}

main().catch(err => {
  console.error('Fatal delivery error:', err);
  process.exit(1);
});
