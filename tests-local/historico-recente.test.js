// historico-recente.test.js — 29/12: as mensagens têm ID aleatório e o servidor lia "as 100 primeiras" como se fossem as últimas.
var test = require('node:test');
var assert = require('node:assert');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

function sb(falhaQuery) {
  var s = makeSandbox({ props: {} }); s._pedidos = [];
  loadGasFile('Firestore.js', s);
  s._fsDocBase = function () { return 'BASE/documents'; };
  var docs = []; for (var i = 0; i < 158; i++) docs.push({ name: 'x/' + ((i * 97) % 158), fields: { ts: { integerValue: String(i) } } });
  s._fsRequest = function (m, url, body) {
    s._pedidos.push({ url: url, body: body });
    if (m === 'post') {
      if (falhaQuery) return { code: 500, json: null, text: 'fora' };
      var q = body.structuredQuery;
      return { code: 200, json: docs.slice().sort(function (a, b) { return b.fields.ts.integerValue - a.fields.ts.integerValue; }).slice(0, q.limit).map(function (d) { return { document: d }; }) };
    }
    return { code: 200, json: { documents: docs } };
  };
  return s;
}

test('recentes pede ao banco as mais novas, na subcoleção certa', function () {
  var s = sb(), r = s.Firestore.recentes('usuarios/u1/conversas/c1/mensagens', 'ts', 30);
  assert.strictEqual(r.length, 30);
  assert.strictEqual(Number(r[0].dados.ts), 157); assert.strictEqual(Number(r[29].dados.ts), 128);
  assert.strictEqual(s._pedidos[0].url, 'BASE/documents/usuarios/u1/conversas/c1:runQuery');
  assert.strictEqual(s._pedidos[0].body.structuredQuery.from[0].collectionId, 'mensagens');
});

test('consulta fora do ar: lê tudo e ordena, sem perder as últimas', function () {
  var r = sb(true).Firestore.recentes('usuarios/u1/conversas/c1/mensagens', 'ts', 5);
  assert.strictEqual(r.map(function (x) { return Number(x.dados.ts); }).join(), '157,156,155,154,153');
});
