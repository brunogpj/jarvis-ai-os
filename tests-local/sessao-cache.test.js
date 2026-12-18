// Cache da sessão (18/12/2026): a 2ª chamada não vai ao Firestore; logout e sessão vencida não usam o cache.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeSandbox } = require('./gas-shims');

function carregar(sessoes, usuarios) {
  const sb = makeSandbox({});
  let leituras = 0;
  sb.Firestore = {
    getDoc: function (col, id) { leituras++; return (col === 'sessoes' ? sessoes : usuarios)[id] || null; },
    deleteDoc: function (col, id) { delete sessoes[id]; },
    setDoc: function () { return true; }
  };
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Auth.js'), 'utf8'), sb);
  return { sb, leituras: () => leituras };
}

test('segunda chamada da sessão vem do cache, sem ler o Firestore', () => {
  const ses = { tk1: { uid: 'u1', expiraEm: Date.now() + 60000 } };
  const t = carregar(ses, { u1: { nome: 'Dono', email: 'dono@exemplo.com' } });
  assert.strictEqual(t.sb.getSessionUser('tk1').nome, 'Dono');
  const antes = t.leituras();
  assert.strictEqual(t.sb.getSessionUser('tk1').email, 'dono@exemplo.com');
  assert.strictEqual(t.leituras(), antes);
});

test('logout apaga o cache: a sessão deixa de valer na hora', () => {
  const ses = { tk2: { uid: 'u1', expiraEm: Date.now() + 60000 } };
  const t = carregar(ses, { u1: { nome: 'Dono', email: 'dono@exemplo.com' } });
  assert.ok(t.sb.getSessionUser('tk2'));
  t.sb.logout('tk2');
  assert.strictEqual(t.sb.getSessionUser('tk2'), null);
});

test('sessão vencida não é servida pelo cache', () => {
  const ses = { tk3: { uid: 'u1', expiraEm: Date.now() - 1 } };
  const t = carregar(ses, { u1: { nome: 'Dono', email: 'dono@exemplo.com' } });
  t.sb.CacheService.getScriptCache().put('sess_tk3', JSON.stringify({ user: { nome: 'Dono' }, expiraEm: Date.now() - 1 }));
  assert.strictEqual(t.sb.getSessionUser('tk3'), null);
});
