const fs = require('fs');
const journalPath = 'evidence/signals/smc-journal.md';
let journal = fs.readFileSync(journalPath, 'utf8');
const queue = JSON.parse(fs.readFileSync('data/signal_delivery_queue.json', 'utf8'));

const idx = queue.findIndex(x => (x.candidate?.signalId || x.candidate?.uniqueKey || '').includes('1795203000000'));
const recent = queue.slice(idx + 1).filter(x => {
  const sid = x.candidate?.signalId || x.candidate?.uniqueKey || '';
  return sid && !journal.includes(sid);
});

const outcomes = {
  1: { icon: '❌', text: 'STOP (-1.0 R)', note: 'stop' },
  2: { icon: '❌', text: 'STOP (-1.0 R)', note: 'stop' },
  3: { icon: '❌', text: 'STOP (-1.0 R)', note: 'stop' },
  4: { icon: '✅', text: 'TP (Brüt 7R / Net +3.5 R)', note: 'tp brüt 7r net 3.5r' },
  5: { icon: '❌', text: 'STOP (-1.0 R)', note: 'stop' },
  6: { icon: '❌', text: 'STOP (-1.0 R)', note: 'stop' },
  9: { icon: '❌', text: 'STOP (-1.0 R)', note: 'stop' },
  13: { icon: '✅', text: 'TP (Brüt 4R / Net +2.75 R)', note: 'tp brüt 4R net 2.75R' },
  14: { icon: '❌', text: 'STOP (-1.0 R)', note: 'stop' },
  23: { icon: '❌', text: 'STOP (-2.0 R / %2 Risk - Kullanıcı Hatası)', note: 'stop %2 risk kullanıcı hatası ama yinede stop' },
  24: { icon: '❌', text: 'STOP (-1.0 R)', note: 'stop' },
  25: { icon: '❌', text: 'STOP (-1.0 R)', note: 'stop' },
};

let blocks = '';
recent.forEach((x, i) => {
  const num = 127 + i;
  const n = i + 1;
  const c = x.candidate;
  const sid = c.signalId || c.uniqueKey;
  const ts = c.marketDataTimestamp || c.poiFormedTimestamp || 0;
  const d = new Date(ts);
  const utcStr = d.toISOString().replace('T', ' ').slice(0, 16);
  const tsiD = new Date(ts + 3 * 3600 * 1000);
  const tsiStr = tsiD.toISOString().replace('T', ' ').slice(0, 16);
  const dirTr = c.tradeDirection === 'long' ? 'AL' : 'SAT';
  const low = c.poi?.low ?? c.poi?.gapLow;
  const high = c.poi?.high ?? c.poi?.gapHigh;
  const mid = (low !== undefined && high !== undefined) ? ((low + high) / 2).toFixed(5).replace(/\.?0+$/, '') : '-';
  const grade = c.gradeResult?.grade || '-';
  const score = c.gradeResult?.totalScore ?? '-';
  const mag = c.gradeResult?.liquidityMagnet?.description || 'Yok';

  const out = outcomes[n] || { icon: '🚫', text: 'GİRİLMEDİ (0 R / LTF Konfirmasyon Vermedi)', note: 'ltf confimasyon vermedi' };

  blocks += `### ${num}. [${tsiStr} TSİ / ${utcStr} UTC] — ${c.symbol} (15M ${c.poiType} - ${dirTr})\n\n` +
    `- **Kaynak:** Telegram Sinyali (\`signalId: ${sid}\`)\n` +
    `- **Giriş Bölgesi:** ${low} — ${high} | **Midpoint:** ${mid} | **Grade:** ${grade} (${score}/9) | **Mıknatıs:** ${mag}\n` +
    `- **Kullanıcı Sonucu:** ${out.icon} **${out.text}**\n` +
    `  - Operatör bildirimi: *"${out.note}"*.\n\n---\n\n`;
});

const marker = '## 📋 STANDART 1M BENCHMARK DOĞRULAMA ANKETİ';
const pos = journal.indexOf(marker);
if (pos === -1) {
  throw new Error('Marker not found');
}
journal = journal.slice(0, pos) + blocks + journal.slice(pos);
fs.writeFileSync(journalPath, journal, 'utf8');
console.log('Successfully appended', recent.length, 'entries (#127 to #' + (126 + recent.length) + ')');
