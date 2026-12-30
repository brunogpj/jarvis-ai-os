// correcoes-2026-12-29.test.js — falhas achadas na revisão dos logs de 24 a 29/12.
// (1) O modelo disse "Registrado como gasto…" sem gravar nada. (2) O pedido de registro do comprovante anexado virava extrato do Swile.
// (3) Os gatilhos pararam 2h30 e ninguém soube. (4) Aviso do player lido em voz alta.
var test = require('node:test');
var assert = require('node:assert');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

function sbJarvis() { var s = makeSandbox({ props: {} }); loadGasFile('Jarvis.js', s); return s.Jarvis; }

test('(1) afirmação de registro na caderneta sem ferramenta de ação é falsa, mesmo com consultas no turno', function () {
  var f = sbJarvis()._registroFinanceiroFalso, leu = [{ tool: 'consultarSaldo', ok: true }];
  assert.strictEqual(f('Registrado como gasto de transporte no valor de R$ 80,00.', leu), true);
  assert.strictEqual(f('Pronto! Registrei o gasto de R$ 80,00 na caderneta.', []), true);
  assert.strictEqual(f('**Anotado!** Lancei a despesa em Transporte.', []), true);
});

test('(1) não acusa oferta, negação, leitura nem ação que rodou', function () {
  var f = sbJarvis()._registroFinanceiroFalso;
  assert.strictEqual(f('Não registrei o gasto de R$ 80,00.', []), false);
  assert.strictEqual(f('Posso registrar esse gasto de R$ 80,00?', []), false);
  assert.strictEqual(f('O maior gasto registrado foi de R$ 80,00 em transporte.', []), false);
  assert.strictEqual(f('Registrei a tarefa de comprar pão.', []), false);
  assert.strictEqual(f('Anotei o gasto de R$ 80,00 na wiki.', [{ tool: 'escreverWiki', ok: true }]), false);
});

function sbFin(cache) {
  var s = makeSandbox({ props: { FIN_API_URL: 'https://caderneta.exemplo.dev', FIN_API_TOKEN: 'a'.repeat(40) } }), mem = {};
  s.CacheService = { getScriptCache: function () { return { get: function (k) { return k in mem ? mem[k] : null; }, put: function (k, v) { mem[k] = v; }, remove: function (k) { delete mem[k]; } }; } };
  s.Utilities.formatDate = function (d, tz, p) { var iso = new Date(d.getTime() - 3 * 3600e3).toISOString(); return p === 'yyyy-MM-dd' ? iso.slice(0, 10) : iso.slice(11, 16); };
  if (!s.Utilities.getUuid) s.Utilities.getUuid = function () { return 'abcd1234-ef56-7890-abcd-ef1234567890'; };
  s._posts = [];
  s.UrlFetchApp = { fetch: function (url, opt) { s._posts.push({ url: url, corpo: opt && opt.payload ? JSON.parse(opt.payload) : null });
    return { getResponseCode: function () { return 200; }, getContentText: function () { return JSON.stringify({ ok: true, criado: true }); } }; } };
  s.Firestore = { getDoc: function () { return null; }, setDoc: function () {}, updateDoc: function () {}, listDocs: function () { return []; } };
  loadGasFile('Financas.js', s); loadGasFile('Code.js', s);
  return s;
}
function ontem() { var d = new Date(Date.now() - 3 * 3600e3 - 86400e3).toISOString(); return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4); }

test('(2) comprovante lido + "Registre essa recarga como transporte na caderneta" → propõe, e só o sim grava', function () {
  var s = sbFin();
  assert.strictEqual(s.Financas.lembrarComprovante('É um comprovante de Pix.\nValor: R$ 80,00\nData: ' + ontem() + '\nFavorecido: Empresa de Onibus\nDeseja registrar?'), true);
  var r = s.Financas.conversar('Registre essa recarga como transporte na caderneta');
  assert.match(r.resp, /R\$\s?80,00 em Empresa de Onibus, no pix, categoria Transporte, ontem\? Diga sim ou não/);
  assert.strictEqual(s._posts.length, 0);
  assert.match(s.Financas.conversar('sim').resp, /Registrei o gasto/);
  var p = s._posts.filter(function (x) { return x.corpo; })[0].corpo;
  assert.strictEqual(p.valor, 80); assert.strictEqual(p.categoria, 'Transporte');
});

test('(2) sem comprovante guardado pede os dados; pedido de outra coisa passa direto', function () {
  var s = sbFin();
  assert.match(s.Financas.conversar('Registre essa recarga como transporte na caderneta').resp, /preciso do valor/);
  assert.ok(!s.Financas.conversar('anota essa tarefa para amanhã'));
  assert.ok(!s.Financas.conversar('registre isso na wiki'));
});

test('(2) pedido de registro não vira extrato do Swile; pergunta continua', function () {
  var s = sbFin();
  assert.strictEqual(s._interpretarFinanceiro('Registre no meu controle financeiro dos meus gastos'), null);
  assert.ok(s._interpretarFinanceiro('quanto gastei no swile essa semana'));
});

function sbAlertas(alertas) {
  var s = makeSandbox({ props: { ALERTAS_VOZ: JSON.stringify(alertas), ALERTA_TOLERANCIA_MIN: '10' } });
  s.Utilities.formatDate = function (d, tz, p) { var x = new Date(d.getTime() - 3 * 3600e3), i = x.toISOString();
    return p === 'yyyy-MM-dd' ? i.slice(0, 10) : p === 'u' ? String(x.getUTCDay() || 7) : p === 'H' ? String(x.getUTCHours()) : p === 'm' ? String(x.getUTCMinutes()) : i.slice(11, 16); };
  s._ev = []; s._av = [];
  s.Jarvis.registrarEvento = function (e) { s._ev.push(e); };
  s._avisarDono = function (o) { s._av.push(o); };
  loadGasFile('AlertasVoz.js', s);
  return s;
}
var T = function (h) { return new Date('2026-12-28T' + h + ':00-03:00').getTime(); };
var LISTA = [
  { id: 'a', hora: 21, minuto: 0, tag: 'briefing_noite', texto: 'x', ativo: true },
  { id: 'b', hora: 20, minuto: 0, data: '2026-12-28', texto: 'Aviso de teste', ativo: true },
  { id: 'c', hora: 18, minuto: 0, texto: 'antes', ativo: true },
  { id: 'd', hora: 21, minuto: 28, texto: 'ainda sai', ativo: true },
  { id: 'e', hora: 20, minuto: 30, texto: 'desligado', ativo: false }];

test('(3) buraco de 2h30 nos gatilhos: registra e avisa o que não saiu', function () {
  var s = sbAlertas(LISTA), r = s.AlertasVoz.verificarLacuna(T('19:03'), T('21:32'));
  assert.strictEqual(r.perdidos.length, 2);
  assert.match(r.perdidos[0], /^20:00/); assert.match(r.perdidos[1], /^21:00 briefing/);
  assert.strictEqual(s._ev[0].tool, 'gatilhos:lacuna'); assert.strictEqual(s._av.length, 1);
});

test('(3) intervalo normal não gera nada; buraco sem alerta perdido só registra', function () {
  var s = sbAlertas(LISTA);
  assert.strictEqual(s.AlertasVoz.verificarLacuna(T('19:03'), T('19:06')), null);
  assert.strictEqual(s.AlertasVoz.verificarLacuna(0, T('19:06')), null);
  s.AlertasVoz.verificarLacuna(T('18:30'), T('19:30'));
  assert.strictEqual(s._ev.length, 1); assert.strictEqual(s._av.length, 0);
});
