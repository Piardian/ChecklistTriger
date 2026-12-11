const fs = require('fs');
const readline = require('readline');
const path = require('path');

async function analyze() {
  console.log('=== 1. ANALYZING TELEGRAM SIGNALS (telemetry/telegram.jsonl) ===');
  const telegramFile = path.resolve('telemetry/telegram.jsonl');
  let telegramLines = [];
  if (fs.existsSync(telegramFile)) {
    const rl = readline.createInterface({
      input: fs.createReadStream(telegramFile),
      crlfDelay: Infinity
    });
    for await (const line of rl) {
      if (!line.trim()) continue;
      try {
        telegramLines.push(JSON.parse(line));
      } catch (e) {}
    }
  }
  console.log('Total Telegram messages recorded:', telegramLines.length);
  if (telegramLines.length > 0) {
    console.log('First Telegram record:', telegramLines[0].timestamp || telegramLines[0].time || telegramLines[0]);
    console.log('Last Telegram record:', telegramLines[telegramLines.length - 1].timestamp || telegramLines[telegramLines.length - 1].time || telegramLines[telegramLines.length - 1]);
  }

  console.log('\n=== 2. ANALYZING ACTIVE OUTCOMES (data/active_outcomes.json) ===');
  const outcomesFile = path.resolve('data/active_outcomes.json');
  if (fs.existsSync(outcomesFile)) {
    const outcomesData = JSON.parse(fs.readFileSync(outcomesFile, 'utf8'));
    console.log('active_outcomes type:', Array.isArray(outcomesData) ? 'Array' : typeof outcomesData);
    const outcomesList = Array.isArray(outcomesData) ? outcomesData : Object.values(outcomesData);
    console.log('Total active_outcomes entries:', outcomesList.length);
    
    // Group outcomes by status / result
    const statusCounts = {};
    const symbolCounts = {};
    outcomesList.forEach(o => {
      const status = o.status || o.outcome || o.result || 'unknown';
      statusCounts[status] = (statusCounts[status] || 0) + 1;
      const sym = o.symbol || (o.context && o.context.symbol) || 'unknown';
      symbolCounts[sym] = (symbolCounts[sym] || 0) + 1;
    });
    console.log('Outcome status counts:', statusCounts);
    console.log('Top symbols in active_outcomes:', Object.entries(symbolCounts).sort((a,b)=>b[1]-a[1]).slice(0, 10));
    
    // Show sample recent outcome
    if (outcomesList.length > 0) {
      console.log('Sample outcome keys:', Object.keys(outcomesList[0]));
      console.log('Sample outcome:', JSON.stringify(outcomesList[0], null, 2).slice(0, 500));
    }
  }

  console.log('\n=== 3. ANALYZING SHADOW COHORT LEDGER (data/shadow_cohort_ledger.json) ===');
  const ledgerFile = path.resolve('data/shadow_cohort_ledger.json');
  if (fs.existsSync(ledgerFile)) {
    const ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
    const entries = Array.isArray(ledger) ? ledger : Object.values(ledger);
    console.log('Total ledger entries:', entries.length);
    
    // Filter for recent entries (last 7 days or sample timestamps)
    let timestamps = entries.map(e => e.entryTimestamp || e.createdAt || e.timestamp || e.exitTimestamp).filter(Boolean);
    timestamps.sort((a,b) => new Date(a).getTime() - new Date(b).getTime());
    console.log('Earliest timestamp in ledger:', timestamps[0]);
    console.log('Latest timestamp in ledger:', timestamps[timestamps.length - 1]);
    
    // Group by outcome
    const cohortOutcomes = {};
    const symBreakdown = {};
    const modelBreakdown = {};
    const dirBreakdown = {};
    let recentEntries = [];

    // Check what date range exists
    // Let's inspect the last 100 completed entries
    const completed = entries.filter(e => e.outcome || e.status === 'COMPLETED' || e.exitPrice || e.realizedR !== undefined);
    console.log('Total completed/evaluated entries in ledger:', completed.length);

    // Let's see recent completed
    completed.slice(-50).forEach(e => {
      const out = e.outcome || (e.realizedR > 0 ? 'WIN' : e.realizedR < 0 ? 'LOSS' : 'BE');
      cohortOutcomes[out] = (cohortOutcomes[out] || 0) + 1;
      const sym = e.symbol || (e.context && e.context.symbol) || 'unknown';
      symBreakdown[sym] = (symBreakdown[sym] || { win: 0, loss: 0, totalR: 0 });
      if (e.realizedR > 0) symBreakdown[sym].win++;
      else if (e.realizedR < 0) symBreakdown[sym].loss++;
      symBreakdown[sym].totalR += (e.realizedR || 0);
    });
    console.log('Last 50 completed outcomes:', cohortOutcomes);
    console.log('Last 50 symbol breakdown:', symBreakdown);
  }
}

analyze().catch(console.error);
