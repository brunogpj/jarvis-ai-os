// insight-oferta.test.js — 18/12/2026: o dono pediu para o Jarvis parar de oferecer ideias ao chegar em casa.
// A oferta saía no mesmo minuto da chegada (15, 16 e 18/12). Agora só com INSIGHT_OFERTA_VOZ=sim; a ideia sai quando ele pede.
var test = require('node:test');
var assert = require('node:assert');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

function sb(props) {
  var s = makeSandbox({ props: props || {} });
  s.LockService = { getScriptLock: function () { return { tryLock: function () { return true; }, releaseLock: function () {} }; } };
  loadGasFile('Code.js', s);
  s.insightPendente = function () { return { id: 'i1', tema: 'activity log pattern', status: 'pendente' }; };
  s._insForaDoTurno = function () { return true; };
  s._falados = [];
  s._falarProativo = function (chave, txt) { s._falados.push(txt); return { falou: true }; };
  return s;
}

test('chegar em casa com ideia pendente NÃO oferece a ideia por padrão', function () {
  var s = sb();
  var r = s._avaliarEntregaInsight('casa', {});
  assert.strictEqual(r.ofereceu, false);
  assert.match(r.motivo, /INSIGHT_OFERTA_VOZ/);
  assert.strictEqual(s._falados.length, 0);
});

test('INSIGHT_OFERTA_VOZ=sim volta a oferecer em casa, fora do expediente', function () {
  var s = sb({ INSIGHT_OFERTA_VOZ: 'sim' });
  var r = s._avaliarEntregaInsight('casa', {});
  assert.strictEqual(r.ofereceu, true);
  assert.match(s._falados[0], /tenho uma ideia sobre activity log pattern/);
});
