const fs = require('fs');
const content = fs.readFileSync('server/index.ts', 'utf8');
const lines = content.split('\n');
lines.forEach((l, i) => {
  if (l.includes('sendTelegramPhoto') || l.includes('capture') || l.includes('renderCandidateChart') || l.includes('sendTelegramSignalNotification')) {
    console.log((i+1) + ': ' + l.trim());
  }
});
