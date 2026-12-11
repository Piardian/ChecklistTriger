import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '..', '.env') });
process.env.ENABLE_OVERLAY_RENDERER = 'true';

import { captureLightweightChartWithMetadata } from '../server/tvChartCapture';
import { buildOverlayInput } from '../server/overlayMetadata';
import { renderOverlay, ChartMetadata } from '../server/overlayRenderer';
import { renderCandidateChart } from '../server/chartRenderer';
import { sendTelegramPhoto } from '../server/telegramSender';
import { StoredCandle } from '../server/candleStore';
import { calculateCeEntry } from '../src/entryMechanics';

function visibleRangeFromMetadata(metadata: ChartMetadata): { from: number; to: number } {
  return {
    from: Math.max(0, Math.floor(metadata.firstVisibleLogical)),
    to: Math.max(0, Math.floor(metadata.lastVisibleLogical)),
  };
}

function mapCandidateToTimeframe(candidate: any, candles: StoredCandle[]): any {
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

  const poi = { ...candidate.poi };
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
  };
}

async function renderAndSendChart(
  symbol: string,
  timeframe: '15m' | '1h',
  candidate: any,
  candles: StoredCandle[]
): Promise<boolean> {
  console.log(`\n--- [Render] Generating ${symbol} ${timeframe} (${candles.length} candles) ---`);
  const mappedCandidate = mapCandidateToTimeframe(candidate, candles);

  const zoneLow = mappedCandidate.poi?.low ?? mappedCandidate.poi?.gapLow;
  const zoneHigh = mappedCandidate.poi?.high ?? mappedCandidate.poi?.gapHigh;

  const plan = calculateCeEntry({
    symbol,
    direction: mappedCandidate.tradeDirection,
    zoneLow,
    zoneHigh,
    atr15mPips: mappedCandidate.atr15mPips,
  });

  mappedCandidate.plan = plan;

  let renderedBuffer: Buffer | null = null;

  try {
    const capturedChart = await captureLightweightChartWithMetadata(
      candles,
      mappedCandidate,
      timeframe,
      1000,
      600,
      100,
      1
    );

    console.log(`[Render] Chart captured via Puppeteer. Building overlay for ${symbol} ${timeframe}...`);
    const overlayInput = buildOverlayInput(
      candles,
      mappedCandidate,
      capturedChart.metadata.imageWidth,
      capturedChart.metadata.imageHeight,
      timeframe,
      { visibleRange: visibleRangeFromMetadata(capturedChart.metadata) }
    );

    if (overlayInput && overlayInput.annotations?.length > 0) {
      console.log(`[Render] Applying ${overlayInput.annotations.length} annotations to overlay...`);
      renderedBuffer = await renderOverlay({
        screenshotPng: capturedChart.screenshotPng,
        metadata: capturedChart.metadata,
        annotations: overlayInput.annotations,
      });
    } else {
      renderedBuffer = capturedChart.screenshotPng;
    }
  } catch (err: any) {
    console.warn(`[Render] Puppeteer/LightweightCharts failed (${err.message}), falling back to enhanced Canvas renderer...`);
    renderedBuffer = renderCandidateChart(candles, mappedCandidate);
  }

  if (!renderedBuffer || renderedBuffer.length === 0) {
    console.error(`[Render] Failed to produce chart buffer for ${symbol} ${timeframe}`);
    return false;
  }

  const decimals = symbol.includes('JPY') ? 3 : symbol.includes('BTC') ? 2 : symbol.includes('ETH') || symbol.includes('SOL') ? 2 : 5;
  const entryStr = plan.entryPrice.toFixed(decimals);
  const stopStr = plan.stopPrice.toFixed(decimals);
  const tp1Str = plan.tp1Price.toFixed(decimals);
  const tp2Str = plan.tp2Price.toFixed(decimals);
  const magnetStr = candidate.gradeResult?.liquidityMagnet?.priceLevel
    ? candidate.gradeResult.liquidityMagnet.priceLevel.toFixed(decimals)
    : plan.tp3Price.toFixed(decimals);

  const caption = `📊 ${symbol} • ${timeframe.toUpperCase()} (SMC Çizimleri & Seviyeler)\n` +
    `• Yön: ${candidate.tradeDirection.toUpperCase()} (${candidate.poiType})\n` +
    `• Giriş Bölgesi: ${zoneLow.toFixed(decimals)} - ${zoneHigh.toFixed(decimals)}\n` +
    `• Giriş (CE 0.5): ${entryStr}\n` +
    `• Stop Loss: ${stopStr} (-1.0R)\n` +
    `• TP1 (+1.0R / BE): ${tp1Str}\n` +
    `• TP2 (+2.0R): ${tp2Str}\n` +
    `• TP3 / Mıknatıs: ${magnetStr}`;

  console.log(`[Telegram] Sending photo (${renderedBuffer.length} bytes)...`);
  const ok = await sendTelegramPhoto(renderedBuffer, caption, {
    signalId: candidate.signalId ?? candidate.uniqueKey,
  });

  console.log(`[Telegram] Delivery result: ${ok ? 'SUCCESS' : 'FAILED'}`);
  return ok;
}

async function main() {
  const queuePath = path.join(__dirname, '..', 'data', 'signal_delivery_queue.json');
  const queueData = JSON.parse(fs.readFileSync(queuePath, 'utf8'));

  // 1. BTCUSD candidate
  const btcItem = queueData.find((x: any) =>
    (x.candidate?.uniqueKey || '').includes('BTCUSD_15m_OB_1795410000000')
  );

  // 2. AUDCHF candidate
  const audItem = queueData.find((x: any) =>
    (x.candidate?.uniqueKey || '').includes('AUDCHF_15m_FVG_1795441500000')
  );

  if (btcItem) {
    console.log('\n=======================================');
    console.log('SENDING BTCUSD CHARTS (15M & 1H)');
    console.log('=======================================');
    const btc15m: StoredCandle[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'data', 'BTCUSD_15m.json'), 'utf8')
    );
    const btc1h: StoredCandle[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'data', 'BTCUSD_1h.json'), 'utf8')
    );

    await renderAndSendChart('BTCUSD', '15m', btcItem.candidate, btc15m);
    await renderAndSendChart('BTCUSD', '1h', btcItem.candidate, btc1h);
  } else {
    console.error('BTC candidate not found in queue!');
  }

  if (audItem) {
    console.log('\n=======================================');
    console.log('SENDING AUDCHF CHARTS (15M & 1H)');
    console.log('=======================================');
    const aud15m: StoredCandle[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'data', 'AUDCHF_15m.json'), 'utf8')
    );
    const aud1h: StoredCandle[] = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'data', 'AUDCHF_1h.json'), 'utf8')
    );

    await renderAndSendChart('AUDCHF', '15m', audItem.candidate, aud15m);
    await renderAndSendChart('AUDCHF', '1h', audItem.candidate, aud1h);
  } else {
    console.error('AUDCHF candidate not found in queue!');
  }

  console.log('\n=======================================');
  console.log('ALL REQUESTED DRAWINGS DISPATCHED!');
  console.log('=======================================');
}

main().catch(err => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
