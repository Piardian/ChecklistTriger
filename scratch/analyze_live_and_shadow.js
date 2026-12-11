const fs = require('fs');
const readline = require('readline');
const path = require('path');

async function run() {
  console.log('=== STEP 1: PARSING TELEGRAM DELIVERED SIGNALS ===');
  const tgLines = fs.readFileSync('telemetry/telegram.jsonl', 'utf8').trim().split('\n');
  const nov20Iso = '2026-11-20T00:00:00.000Z';
  const recentTg = [];
  
  for (const line of tgLines) {
    if (!line.trim()) continue;
    try {
      const parsed = JSON.parse(line);
      const ts = parsed.timestamp || parsed.requestTimestamp;
      if (ts >= nov20Iso) {
        recentTg.push(parsed);
      }
    } catch(e) {}
  }
  console.log(`Telegram signals sent between Nov 20 and Nov 27: ${recentTg.length}`);
  
  // Look up signal details from notified_pois.json or signal_delivery_queue.json
  let notifiedPois = {};
  if (fs.existsSync('data/notified_pois.json')) {
    notifiedPois = JSON.parse(fs.readFileSync('data/notified_pois.json', 'utf8'));
  }
  
  let deliveryQueue = [];
  if (fs.existsSync('data/signal_delivery_queue.json')) {
    try {
      deliveryQueue = JSON.parse(fs.readFileSync('data/signal_delivery_queue.json', 'utf8'));
    } catch (e) {}
  }

  console.log('\n--- DELIVERED TELEGRAM SIGNALS (NOV 20 - NOV 27) ---');
  const deliveredSignalIds = new Set();
  recentTg.forEach(tg => {
    deliveredSignalIds.add(tg.signalId);
    console.log(`- [${tg.timestamp}] SignalId: ${tg.signalId} (success: ${tg.success})`);
  });

  // Let's inspect the active_outcomes or ledger for these exact delivered signals!
  const ledger = JSON.parse(fs.readFileSync('data/shadow_cohort_ledger.json', 'utf8'));
  const entries = Array.isArray(ledger) ? ledger : Object.values(ledger);

  console.log(`\n=== STEP 2: TRACKING OUTCOMES FOR DELIVERED SIGNALS ===`);
  const matchedDelivered = [];
  for (const sigId of deliveredSignalIds) {
    // Check if in ledger
    // signalId format: XAUUSD_15m_OB_1795685400000_1795688100000
    // ledger recordId format: SHADOW:NAS100:short:OB:... or similar
    const parts = sigId.split('_');
    const symbol = parts[0];
    const poiType = parts[2];
    const formedTs = parts[3];
    
    const match = entries.find(e => {
      if (e.recordId && e.recordId.includes(sigId)) return true;
      if (e.symbol === symbol && e.poiType === poiType && e.formedTimestamp && Math.abs(e.formedTimestamp - formedTs) < 100000) return true;
      return false;
    });

    matchedDelivered.push({
      signalId: sigId,
      symbol,
      poiType,
      matchedInLedger: !!match,
      ledgerEntry: match
    });
  }

  matchedDelivered.forEach(m => {
    if (m.ledgerEntry) {
      console.log(`Delivered: ${m.signalId} -> Status: ${m.ledgerEntry.status}, Outcome: ${m.ledgerEntry.outcome}, RealizedR: ${m.ledgerEntry.realizedR}, Reason: ${m.ledgerEntry.exitReason}, MFE: ${m.ledgerEntry.maximumFavorableExcursion}, MAE: ${m.ledgerEntry.maximumAdverseExcursion}`);
    } else {
      console.log(`Delivered: ${m.signalId} -> Not in shadow ledger (Live-only or in active_outcomes)`);
    }
  });

  console.log('\n=== STEP 3: ANALYZING ALL RESOLVED TRADES IN LEDGER (EXIT >= NOV 20, 2026) ===');
  const nov20Ms = new Date('2026-11-20T00:00:00.000Z').getTime();
  const nov27Ms = new Date('2026-11-27T23:59:59.000Z').getTime();

  const exitedRecent = entries.filter(e => {
    return (e.exitTimestamp && e.exitTimestamp >= nov20Ms && e.exitTimestamp <= nov27Ms) ||
           (e.entryTriggeredAt && e.entryTriggeredAt >= nov20Ms);
  });

  console.log(`Total trades entered or exited in the last 7 days (Nov 20 - Nov 27): ${exitedRecent.length}`);

  // Filter filled trades
  const filled = exitedRecent.filter(e => e.entryTriggeredAt !== null);
  console.log(`Filled trades: ${filled.length}`);

  let sl = 0, tp = 0, be = 0, active = 0, totalR = 0;
  const symStats = {};
  const dirStats = { long: { win: 0, loss: 0, r: 0 }, short: { win: 0, loss: 0, r: 0 } };
  const reasonStats = {};
  const cohortStats = {};
  const mfeList = [];

  filled.forEach(f => {
    const sym = f.symbol;
    const dir = (f.tradeDirection || 'unknown').toLowerCase();
    const out = f.outcome || f.status;
    const r = f.realizedR !== undefined ? f.realizedR : 0;
    const cohort = f.cohort || 'OTHER';
    const reason = f.exitReason || 'UNKNOWN';

    if (!symStats[sym]) symStats[sym] = { filled: 0, tp: 0, sl: 0, be: 0, r: 0 };
    symStats[sym].filled++;

    if (!cohortStats[cohort]) cohortStats[cohort] = { filled: 0, tp: 0, sl: 0, r: 0 };
    cohortStats[cohort].filled++;

    reasonStats[reason] = (reasonStats[reason] || 0) + 1;

    if (f.maximumFavorableExcursion !== undefined) {
      mfeList.push({
        symbol: sym,
        mfe: f.maximumFavorableExcursion,
        mae: f.maximumAdverseExcursion,
        outcome: out,
        r: r
      });
    }

    if (out === 'TP') {
      tp++;
      totalR += r;
      symStats[sym].tp++;
      symStats[sym].r += r;
      cohortStats[cohort].tp++;
      cohortStats[cohort].r += r;
      if (dirStats[dir]) { dirStats[dir].win++; dirStats[dir].r += r; }
    } else if (out === 'SL') {
      sl++;
      totalR += r;
      symStats[sym].sl++;
      symStats[sym].r += r;
      cohortStats[cohort].sl++;
      cohortStats[cohort].r += r;
      if (dirStats[dir]) { dirStats[dir].loss++; dirStats[dir].r += r; }
    } else if (out === 'BE') {
      be++;
      symStats[sym].be++;
    } else {
      active++;
    }
  });

  console.log(`\nResults of FILLED trades (Nov 20 - Nov 27):`);
  console.log(`Filled: ${filled.length}`);
  console.log(`TP: ${tp} (${filled.length ? ((tp/filled.length)*100).toFixed(1) : 0}%)`);
  console.log(`SL: ${sl} (${filled.length ? ((sl/filled.length)*100).toFixed(1) : 0}%)`);
  console.log(`BE: ${be} (${filled.length ? ((be/filled.length)*100).toFixed(1) : 0}%)`);
  console.log(`Active: ${active}`);
  console.log(`Total R: ${totalR.toFixed(2)} R`);

  console.log(`\nDirection Performance:`);
  console.log('LONG :', dirStats.long);
  console.log('SHORT:', dirStats.short);

  console.log(`\nCohort Breakdown:`);
  console.log(cohortStats);

  console.log(`\nExit Reasons:`);
  console.log(reasonStats);

  console.log(`\nTop Symbol Results:`);
  Object.entries(symStats)
    .sort((a,b) => a[1].r - b[1].r)
    .forEach(([sym, s]) => {
      console.log(`${sym.padEnd(10)} | Filled: ${s.filled.toString().padEnd(4)} | TP: ${s.tp.toString().padEnd(3)} | SL: ${s.sl.toString().padEnd(3)} | Net R: ${s.r.toFixed(1)} R`);
    });

  // Check MFE distribution for losing trades
  const losingMfes = mfeList.filter(m => m.outcome === 'SL');
  console.log(`\nMFE distribution on ${losingMfes.length} SL trades:`);
  const blowouts = losingMfes.filter(m => m.mfe < 0.2);
  const reached1R = losingMfes.filter(m => m.mfe >= 1.0);
  const reachedHalfR = losingMfes.filter(m => m.mfe >= 0.5 && m.mfe < 1.0);
  console.log(`- Direct blowout (MFE < 0.2R - immediate stop without reaction): ${blowouts.length} (${losingMfes.length ? ((blowouts.length/losingMfes.length)*100).toFixed(1) : 0}%)`);
  console.log(`- Weak bounce (0.2R <= MFE < 1.0R): ${losingMfes.length - blowouts.length - reached1R.length}`);
  console.log(`- Significant move (MFE >= 1.0R - reached +1R but reversed to SL without trailing/BE protection): ${reached1R.length} (${losingMfes.length ? ((reached1R.length/losingMfes.length)*100).toFixed(1) : 0}%)`);
}

run().catch(console.error);
