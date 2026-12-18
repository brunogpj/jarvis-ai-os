// medir_modelos.js — chama o ler_debug com um corpo JSON e imprime a resposta. Só leitura/medição (18/12/2026).
// Uso: node medir_modelos.js '{"decisoes":true}'
// A URL do /exec e o token vêm de diagnostico.js (no .gitignore): este arquivo não guarda segredo nenhum.
const fs = require('fs');
const path = require('path');
const raw = fs.readFileSync(path.join(__dirname, 'diagnostico.js'), 'utf8');
const base = raw.match(/"(https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec)/)[1];
const token = raw.match(/token=([A-Za-z0-9_-]+)/)[1];
const extra = JSON.parse(process.argv[2] || '{}');
const tentativas = Number(process.argv[3] || 3);   // medições longas gastam dinheiro: repetir só se o /exec perder a resposta

(async () => {
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ action: 'ler_debug', token, n: 1 }, extra)), redirect: 'follow', signal: AbortSignal.timeout(380000) });
      const t = await r.text();
      if (!/^\s*</.test(t)) { const j = JSON.parse(t); delete j.eventos; console.log(JSON.stringify(j, null, 1)); return; }
      console.error('tentativa ' + (i + 1) + ': HTML (' + r.status + ')');
    } catch (e) { console.error('tentativa ' + (i + 1) + ': ' + e.message); }
    await new Promise((z) => setTimeout(z, 5000));
  }
  process.exit(1);
})();
