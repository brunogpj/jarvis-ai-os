// estorno-banco.test.js — estorno do Mercado Pago tira o gasto que o Jarvis registrou (20/12/2026). Dados INVENTADOS.
var test = require('node:test');
var assert = require('node:assert');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

function sb(docs) {
  var s = makeSandbox({ props: { FIN_API_URL: 'https://caderneta.exemplo.dev', FIN_API_TOKEN: 'a'.repeat(40) } });
  s.Utilities.formatDate = function () { return '2026-12-19'; };
  s._posts = []; s._avisos = []; s._docs = docs || {};
  s.UrlFetchApp = { fetch: function (url, opt) {
    s._posts.push({ url: url.replace(/^.*\/api\/jarvis/, ''), corpo: JSON.parse(opt.payload) });
    var resp = /desfazer/.test(url) ? { ok: true, removido: 1 } : { ok: true, criado: true };
    return { getResponseCode: function () { return 200; }, getContentText: function () { return JSON.stringify(resp); } };
  } };
  s.Firestore = {
    getDoc: function (c, id) { return s._docs[id] || null; },
    setDoc: function (c, id, d) { s._docs[id] = d; },
    listDocs: function () { return Object.keys(s._docs).map(function (k) { return { id: k, dados: s._docs[k] }; }); }
  };
  loadGasFile('Financas.js', s);
  loadGasFile('Code.js', s);
  s._avisarDono = function (a) { s._avisos.push(a); return { ok: true }; };
  return s;
}
var EM = Date.UTC(2026, 11, 19, 21, 56);

test('_bancoParse entende o estorno do Mercado Pago (texto real de 19/12)', function () {
  var s = sb();
  var p = JSON.parse(JSON.stringify(s._bancoParse('Mercado Pago', 'Estornamos R$ 13,60', 'Pelo pagamento a Pedagio Exemplo sa em 19 de dezembro de 2026.')));
  assert.deepStrictEqual([p.estorno, p.valor, p.estabelecimento, p.origem], [true, 13.6, 'Pedagio Exemplo sa', 'mp']);
});

test('estorno desfaz o gasto registrado de mesmo valor e lugar, e marca os dois documentos', function () {
  var s = sb({
    bAAA_2026: { tipo: 'gasto_banco', origem: 'mp', caderneta: 'registrado', valor: 13.6, estabelecimento: 'Pedagio Exemplo sa', em: EM - 5000 },
    bBBB_2026: { tipo: 'gasto_banco', origem: 'mp', caderneta: 'registrado', valor: 13.6, estabelecimento: 'Outro Lugar', em: EM - 4000 }
  });
  var r = s._bancoParaCaderneta({ app: 'Mercado Pago', titulo: 'Estornamos R$ 13,60', texto: 'Pelo pagamento a Pedagio Exemplo sa em 19 de dezembro de 2026.', em: EM });
  assert.strictEqual(r.status, 'estorno_aplicado');
  assert.strictEqual(r.alvo, 'bAAA_2026');
  assert.deepStrictEqual(s._posts.map(function (x) { return [x.url, x.corpo.chave]; }), [['/gasto/desfazer', 'bAAA_2026']]);
  assert.strictEqual(s._docs.bAAA_2026.estornado, true);
  assert.strictEqual(s._docs.bBBB_2026.estornado, undefined);
  assert.ok(/Tirei esse gasto/.test(JSON.stringify(s._avisos)));
});

test('estorno sem gasto achado só avisa; aviso antigo "desconhecido" pode ser reprocessado', function () {
  var s = sb();
  var d = { app: 'Mercado Pago', titulo: 'Estornamos R$ 9,99', texto: 'Pelo pagamento a Loja Exemplo em 19 de dezembro de 2026.', em: EM };
  var id = 'b' + s._notifHash(d.app + '|' + d.titulo + '|' + d.texto) + '_2026-12-19';
  s._docs[id] = { tipo: 'banco_desconhecido', caderneta: 'formato_desconhecido' };
  var r = s._bancoParaCaderneta(d);
  assert.strictEqual(r.status, 'estorno_manual');
  assert.strictEqual(s._posts.length, 0);
  assert.strictEqual(s._docs[id].tipo, 'estorno_banco');
  assert.strictEqual(s._bancoParaCaderneta(d).jaRegistrado, true, 'a segunda vez não reprocessa');
});

test('duas cobranças de texto igual no mesmo dia viram dois gastos quando o app manda a chave; o reenvio da mesma não duplica', function () {
  var s = sb();
  var base = { app: 'Mercado Pago', titulo: 'Você pagou Pedagio Exemplo', texto: 'Debitamos R$ 21,00 da sua conta.', em: EM };
  assert.strictEqual(s._bancoParaCaderneta(Object.assign({ chave: '0|com.mercadopago|1' }, base)).status, 'registrado');
  assert.strictEqual(s._bancoParaCaderneta(Object.assign({ chave: '0|com.mercadopago|2' }, base)).status, 'registrado');
  assert.strictEqual(s._bancoParaCaderneta(Object.assign({ chave: '0|com.mercadopago|2' }, base)).jaRegistrado, true);
  assert.strictEqual(s._posts.filter(function (x) { return x.url === '/gasto'; }).length, 2);
});
