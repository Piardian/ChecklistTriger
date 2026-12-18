const fs = require('fs');
const readline = require('readline');
const path = require('path');

async function deepDive() {
  console.log('=====================================================');
  console.log('       CLT DEEP DIVE: STOP-OUT ROOT CAUSE AUDIT       ');
  console.log('=====================================================\n');

  // 1. Analyze Telegram messages (live signals sent to user)
  const telegramFile = path.resolve('telemetry/telegram.jsonl');
  let telegramSignals = [];
  if (fs.existsSync(telegramFile)) {
    const rl = readline.createInterface({
      input: fs.createReadStream(telegramFile),
      crlfDelay: Infinity
    });
    for await (const line of rl) {
      if (!line.trim()) continue;
      try {
        const item = JSON.parse(line);
        // We are interested in signals sent between Nov 19 and Nov 27
        const t = new Date(item.timestamp || item.sentAt || item.createdAt);
        if (t >= new Date('2026-11-19T00:00:00Z')) {
          telegramSignals.push(item);
        }
      } catch (e) {}
    }
  }
  console.log(`Live Telegram signals since Nov 19: ${telegramSignals.length}`);
  
  // Parse signal details from telegram messages
  const telegramTrades = [];
  for (const sig of telegramSignals) {
    const text = sig.text || sig.message || (sig.payload && sig.payload.text) || '';
    const matchSymbol = text.match(/(?:Symbol|Parite|Pair|Asset):\s*([A-Z0-9]+)/i) || text.match(/\b([A-Z]{6}|[A-Z]{3}USD)\b/);
    const matchDir = text.match(/\b(BUY|SELL|LONG|SHORT)\b/i);
    const matchTF = text.match(/\b(15m|1h|4h|5m)\b/i);
    const matchPoi = text.match(/\b(OB|FVG|Sweep)\b/i);
    telegramTrades.push({
      timestamp: sig.timestamp || sig.sentAt,
      symbol: matchSymbol ? matchSymbol[1] : (sig.symbol || 'UNKNOWN'),
      direction: matchDir ? matchDir[1].toUpperCase() : (sig.direction || 'UNKNOWN'),
      timeframe: matchTF ? matchTF[1] : '15m',
      poi: matchPoi ? matchPoi[1] : 'UNKNOWN',
      fullText: text.slice(0, 200).replace(/\n/g, ' ')
    });
  }
  console.log('Recent Telegram Signal Samples:');
  telegramTrades.slice(-10).forEach(t => {
    console.log(`[${t.timestamp}] ${t.symbol} ${t.direction} (${t.poi}) - ${t.fullText.slice(0, 80)}...`);
  });

  // 2. Read shadow_cohort_ledger.json in full
  const ledgerFile = path.resolve('data/shadow_cohort_ledger.json');
  const ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
  const entries = Array.isArray(ledger) ? ledger : Object.values(ledger);
  console.log(`\nTotal entries in shadow_cohort_ledger: ${entries.length}`);

  // Filter entries in the last 7 days (>= 2026-11-20)
  const nov20 = new Date('2026-11-20T00:00:00Z').getTime();
  const recent = entries.filter(e => {
    const t = e.entryTimestamp || e.createdAt || e.timestamp || (e.context && e.context.createdAtMs);
    return t >= nov20;
  });
  console.log(`Entries created/entered since 2026-11-20: ${recent.length}`);

  // Breakdown metrics
  let totalTrades = 0;
  let filledTrades = 0;
  let tpCount = 0;
  let slCount = 0;
  let beCount = 0;
  let expiredCount = 0;
  let activeCount = 0;
  let totalR = 0;

  const symbolStats = {};
  const directionStats = { LONG: { total: 0, wins: 0, losses: 0, r: 0 }, SHORT: { total: 0, wins: 0, losses: 0, r: 0 } };
  const poiStats = {};
  const cohortTypeStats = {};
  const mfeDistribution = { zeroToHalfR: 0, halfToOneR: 0, oneToTwoR: 0, twoRPlus: 0 };
  const hourDistribution = {};

  recent.forEach(e => {
    totalTrades++;
    const sym = e.symbol || (e.context && e.context.symbol) || 'UNKNOWN';
    const rawDir = e.direction || (e.context && e.context.direction) || (e.candidate && e.candidate.tradeDirection) || 'UNKNOWN';
    const dir = rawDir.toUpperCase().includes('BUY') || rawDir.toUpperCase().includes('LONG') ? 'LONG' : 
                rawDir.toUpperCase().includes('SELL') || rawDir.toUpperCase().includes('SHORT') ? 'SHORT' : 'UNKNOWN';
    const poi = e.poiType || (e.context && e.context.poiType) || (e.candidate && e.candidate.poiType) || 'OTHER';
    const cohort = e.cohort || e.cohortType || 'GENERAL';
    const r = e.realizedR !== undefined ? e.realizedR : 0;
    const outcome = e.outcome || e.status;
    const mfe = e.mfeR || e.mfe || 0;

    // Symbol stats init
    if (!symbolStats[sym]) symbolStats[sym] = { total: 0, filled: 0, tp: 0, sl: 0, be: 0, totalR: 0 };
    symbolStats[sym].total++;

    if (!poiStats[poi]) poiStats[poi] = { total: 0, tp: 0, sl: 0, totalR: 0 };
    poiStats[poi].total++;

    if (!cohortTypeStats[cohort]) cohortTypeStats[cohort] = { total: 0, tp: 0, sl: 0, totalR: 0 };
    cohortTypeStats[cohort].total++;

    const entryTime = e.entryTimestamp || e.createdAt || (e.context && e.context.createdAtMs);
    if (entryTime) {
      const hour = new Date(entryTime).getUTCHours();
      if (!hourDistribution[hour]) hourDistribution[hour] = { total: 0, sl: 0, tp: 0 };
      hourDistribution[hour].total++;
    }

    if (outcome === 'TP' || outcome === 'WIN') {
      tpCount++;
      filledTrades++;
      totalR += r;
      symbolStats[sym].tp++;
      symbolStats[sym].filled++;
      symbolStats[sym].totalR += r;
      poiStats[poi].tp++;
      poiStats[poi].totalR += r;
      cohortTypeStats[cohort].tp++;
      cohortTypeStats[cohort].totalR += r;
      if (directionStats[dir]) { directionStats[dir].total++; directionStats[dir].wins++; directionStats[dir].r += r; }
    } else if (outcome === 'SL' || outcome === 'LOSS') {
      slCount++;
      filledTrades++;
      totalR += r;
      symbolStats[sym].sl++;
      symbolStats[sym].filled++;
      symbolStats[sym].totalR += r;
      poiStats[poi].sl++;
      poiStats[poi].totalR += r;
      cohortTypeStats[cohort].sl++;
      cohortTypeStats[cohort].totalR += r;
      if (directionStats[dir]) { directionStats[dir].total++; directionStats[dir].losses++; directionStats[dir].r += r; }

      // Check MFE on losing trades
      if (mfe < 0.5) mfeDistribution.zeroToHalfR++;
      else if (mfe < 1.0) mfeDistribution.halfToOneR++;
      else if (mfe < 2.0) mfeDistribution.oneToTwoR++;
      else mfeDistribution.twoRPlus++;

      if (entryTime) {
        const hour = new Date(entryTime).getUTCHours();
        hourDistribution[hour].sl++;
      }
    } else if (outcome === 'BE') {
      beCount++;
      filledTrades++;
      symbolStats[sym].be++;
      symbolStats[sym].filled++;
    } else if (outcome === 'EXPIRED' || outcome === 'CANCELLED') {
      expiredCount++;
    } else {
      activeCount++;
    }
  });

  console.log('\n--- OVERALL PERFORMANCE (Since Nov 20, 2026) ---');
  console.log(`Total Tracked Candidates: ${totalTrades}`);
  console.log(`Total Filled Trades: ${filledTrades}`);
  console.log(`Take Profit (TP): ${tpCount} (${filledTrades > 0 ? ((tpCount/filledTrades)*100).toFixed(1) : 0}%)`);
  console.log(`Stop Loss (SL): ${slCount} (${filledTrades > 0 ? ((slCount/filledTrades)*100).toFixed(1) : 0}%)`);
  console.log(`Break Even (BE): ${beCount} (${filledTrades > 0 ? ((beCount/filledTrades)*100).toFixed(1) : 0}%)`);
  console.log(`Active / Monitoring: ${activeCount}`);
  console.log(`Expired / No Fill: ${expiredCount}`);
  console.log(`Total Realized R: ${totalR.toFixed(2)} R`);
  console.log(`Expectancy per filled trade: ${filledTrades > 0 ? (totalR/filledTrades).toFixed(2) : 0} R`);

  console.log('\n--- DIRECTION BREAKDOWN ---');
  console.log('LONG :', directionStats.LONG);
  console.log('SHORT:', directionStats.SHORT);

  console.log('\n--- POI TYPE BREAKDOWN ---');
  console.log(poiStats);

  console.log('\n--- COHORT TYPE BREAKDOWN ---');
  console.log(cohortTypeStats);

  console.log('\n--- MFE BEFORE SL (Did price bounce before SL?) ---');
  console.log(`MFE < 0.5R (Direct blast through SL)  : ${mfeDistribution.zeroToHalfR} (${slCount > 0 ? ((mfeDistribution.zeroToHalfR/slCount)*100).toFixed(1) : 0}%)`);
  console.log(`MFE 0.5R - 1.0R (Small bounce, failed): ${mfeDistribution.halfToOneR}`);
  console.log(`MFE 1.0R - 2.0R (Could have taken TP1): ${mfeDistribution.oneToTwoR}`);
  console.log(`MFE >= 2.0R (Reversed from near TP)   : ${mfeDistribution.twoRPlus}`);

  console.log('\n--- TOP 15 WORST BLEEDING SYMBOLS ---');
  const sortedSymbols = Object.entries(symbolStats)
    .filter(([_, s]) => s.filled > 0)
    .sort((a,b) => a[1].totalR - b[1].totalR);
  
  sortedSymbols.slice(0, 15).forEach(([sym, s]) => {
    const wr = s.filled > 0 ? ((s.tp / s.filled) * 100).toFixed(0) : 0;
    console.log(`${sym.padEnd(10)} | Filled: ${s.filled.toString().padEnd(4)} | TP: ${s.tp.toString().padEnd(3)} | SL: ${s.sl.toString().padEnd(3)} | WR: ${wr.toString().padEnd(3)}% | Total R: ${s.totalR.toFixed(1)} R`);
  });

  console.log('\n--- TOP PROFITABLE SYMBOLS (IF ANY) ---');
  sortedSymbols.reverse().slice(0, 5).forEach(([sym, s]) => {
    if (s.totalR > 0) {
      console.log(`${sym.padEnd(10)} | Filled: ${s.filled} | TP: ${s.tp} | SL: ${s.sl} | Total R: +${s.totalR.toFixed(1)} R`);
    }
  });

  console.log('\n--- HOURLY DISTRIBUTION (UTC) ---');
  Object.keys(hourDistribution).sort((a,b)=>Number(a)-Number(b)).forEach(h => {
    const s = hourDistribution[h];
    const lossPct = s.total > 0 ? ((s.sl / s.total) * 100).toFixed(0) : 0;
    console.log(`UTC ${h.toString().padStart(2, '0')}:00 | Total: ${s.total} | SL: ${s.sl} | TP: ${s.tp} | Loss Rate: ${lossPct}%`);
  });
}

deepDive().catch(console.error);
