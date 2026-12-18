// comprovante-colado.test.js — comprovante colado no chat vira proposta de gasto, não "saldo do voucher" (25/11/2026).
var test = require('node:test');
var assert = require('node:assert');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

function sb(o) {
  o = o || {};
  var s = makeSandbox({ props: Object.assign({ FIN_API_URL: 'https://caderneta.exemplo.dev', FIN_API_TOKEN: 'a'.repeat(40) }, o.props || {}) });
  var hoje = o.hoje || '2026-11-25';
  var hojeMs = Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10), 15);
  s.Utilities.formatDate = function (d, tz, p) {
    // dias para trás contados a partir do relógio REAL (o código usa Date.now()), aplicados sobre o "hoje" fixo do teste
    var atras = Math.max(0, Math.round((Date.now() - d.getTime()) / 86400000));
    var dd = new Date(hojeMs - atras * 86400000);
    var iso = dd.toISOString().slice(0, 10);
    return p === 'yyyy-MM-dd' ? iso : (p === 'd' ? String(+iso.slice(8)) : (p === 'H' ? '12' : iso));
  };
  var realNow = Date.now; s.Date = Date;
  if (!s.Utilities.getUuid) s.Utilities.getUuid = function () { return 'abcd1234-ef56-7890-abcd-ef1234567890'; };
  s._posts = [];
  s.UrlFetchApp = { fetch: function (url, opt) {
    s._posts.push({ url: url.replace(/^.*\/api\/jarvis/, ''), corpo: JSON.parse(opt.payload) });
    return { getResponseCode: function () { return 200; }, getContentText: function () { return JSON.stringify({ ok: true, criado: true }); } };
  } };
  s.Firestore = { getDoc: function () { return null; }, setDoc: function () {}, updateDoc: function () {}, listDocs: function () { return []; } };
  loadGasFile('Financas.js', s);
  loadGasFile('Code.js', s);
  return s;
}
var J = function (x) { return JSON.parse(JSON.stringify(x)); };

// texto REAL colado no chat em 24-25/11 (o nome é de um estabelecimento, como veio do app do Mercado Pago)
var REAL = 'Registre essa compra no aplicativo caderneta:\n\n\nComprovante de pagamento24/novembro/2026 às 18:23:40.R$ 31 BRL20CRISTINA GONCALVES DE M\n\nDébito no cartão mercado pago';

test('o comprovante real NÃO vira saldo do voucher (antes: voucher R$ 24, mobilidade R$ 2026)', function () {
  var s = sb();
  assert.strictEqual(s._interpretarFinanceiro(REAL), null);
  // a declaração de saldo de verdade continua funcionando
  var d = J(s._interpretarFinanceiro('registra o saldo: voucher 40,38 e mobilidade 5,38'));
  assert.deepStrictEqual([d.tipo, d.voucher, d.mobilidade], ['definir', 40.38, 5.38]);
});

test('o comprovante real vira proposta de gasto: R$ 31,20, Cristina Goncalves de M, débito, ontem; o sim grava com origem mp', function () {
  var s = sb();
  var r = J(s.Financas.conversar(REAL));
  assert.ok(/^Confirma o gasto de R\$ 31,20 em Cristina Goncalves de M, no débito, categoria \w+, ontem\? Diga sim ou não\.$/.test(r.resp), r.resp);
  var ok = J(s.Financas.conversar('sim'));
  assert.ok(/Registrei o gasto/.test(ok.resp), ok.resp);
  var c = s._posts[0].corpo;
  assert.deepStrictEqual([s._posts[0].url, c.origem, c.valor, c.meio, c.data], ['/gasto', 'mp', 31.2, 'Pix / débito', '2026-11-24']);
});

test('outros formatos: "R$ 19,98", data dd/mm/aaaa, crédito, sem forma de pagamento pergunta', function () {
  var s = sb();
  var r = J(s.Financas.conversar('Comprovante de pagamento 20/11/2026 R$ 19,98 DROGARIA ARAUJO S A Crédito'));
  assert.ok(/R\$ 19,98 em Drogaria Araujo S A, no crédito, .*em 20\/11\?/.test(r.resp), r.resp);
  var q = sb();
  var r2 = J(q.Financas.conversar('Comprovante de pagamento 25/11/2026 R$ 50,00 LOJA EXEMPLO'));
  assert.ok(/Foi no débito, no crédito ou no pix\?$/.test(r2.resp), r2.resp);
  var v = sb();
  assert.ok(/fora dos últimos 45 dias/.test(J(v.Financas.conversar('Comprovante de pagamento 01/06/2026 R$ 10,00 LOJA X Débito')).resp));
});

test('Pix enviado falado/escrito (o Mercado Pago não notifica Pix enviado): mandei/fiz/enviei um pix e transferi viram proposta de gasto', function () {
  var casos = [['mandei um pix de 40 para o Joao', /R\$ 40,00 em Joao, no pix/], ['fiz um pix de 60 pro Pedro', /R\$ 60,00 em Pedro, no pix/],
               ['enviei 28 reais no pix para o Paulo', /R\$ 28,00 em Paulo, no pix/], ['transferi 13 reais para o Paulo Henrique', /R\$ 13,00 em Paulo Henrique\. Foi no débito/]];
  casos.forEach(function (c) { var r = J(sb().Financas.conversar(c[0])); assert.ok(c[1].test(r.resp), c[0] + ' => ' + r.resp); });
  // transferência para as próprias contas não é gasto
  ['transferi 500 para o mercado pago', 'mandei um pix de 200 pra mim no itau', 'fiz um pix de 100 para o cofrinho'].forEach(function (f) {
    var r = sb().Financas.conversar(f); assert.ok(!r || !/Confirma o gasto/.test(r.resp || ''), f);
  });
});
