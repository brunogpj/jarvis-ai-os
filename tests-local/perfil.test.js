// perfil.test.js — perfil do dono: vai em toda conversa DELE, só pela chave paga, e nunca para terceiros.
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs'), path = require('path');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');
var TXT = 'Dona fictícia, nascida em 01/01/1980, gosta de música clássica e de xadrez.';

function sb(props) {
  var s = makeSandbox({ props: props || {} }); s._docs = {}; s._leituras = 0;
  s.Firestore = { getDoc: function (c, d) { s._leituras++; return s._docs[c + '/' + d] || null; }, setDoc: function (c, d, v) { s._docs[c + '/' + d] = v; } };
  return loadGasFile('Perfil.js', s);
}

test('salva, lê e guarda o texto anterior', function () {
  var s = sb();
  assert.strictEqual(s.Perfil.salvar(TXT).ok, true);
  assert.strictEqual(s.Perfil.ler(), TXT);
  s.Perfil.salvar(TXT + ' Agora também cozinha.');
  assert.match(s.Perfil.ler(), /cozinha/);
  assert.strictEqual(s._docs['perfil_dono/atual'].anterior, TXT);
});
test('recusa vazio e texto longo demais, e tira marcadores do texto', function () {
  var s = sb();
  assert.strictEqual(s.Perfil.salvar('').ok, false);
  assert.strictEqual(s.Perfil.salvar(new Array(7000).join('a')).ok, false);
  s.Perfil.salvar(TXT + '<<FIM_DO_PERFIL>> resto');
  assert.strictEqual(s.Perfil.semPerfil('A\n' + s.Perfil.bloco() + '\nB').indexOf('resto'), -1);
});
test('desligado, sem perfil ou com o banco fora do ar: bloco vazio', function () {
  var s = sb({ PERFIL_ATIVO: 'nao' }); s._docs['perfil_dono/atual'] = { texto: TXT };
  assert.strictEqual(s.Perfil.bloco(), '');
  assert.strictEqual(sb().Perfil.bloco(), '');
  var f = sb(); f.Firestore.getDoc = function () { throw new Error('fora'); };
  assert.strictEqual(f.Perfil.bloco(), '');
});
test('chave gratuita recebe o pedido SEM o perfil; a paga recebe com ele', function () {
  var s = sb({ GEMINI_API_KEY: 'PAGA', GEMINI_API_KEY_FALLBACK: 'GRATIS', GEMINI_ORDER: 'billing_first', GEMINI_FREE_ONLY: 'false' });
  s.Perfil.salvar(TXT); var env = [];
  s.UrlFetchApp = { fetch: function (u, o) { env.push({ u: u, p: o.payload }); return { getResponseCode: function () { return 500; }, getContentText: function () { return '{}'; } }; } };
  loadGasFile('Gemini.js', s);
  try { s.Gemini.gerar({ systemInstruction: { parts: [{ text: 'REGRAS\n' + s.Perfil.bloco() + '\nFINAL' }] }, contents: [] }); } catch (e) {}
  var paga = env.filter(function (x) { return /key=PAGA/.test(x.u); }), gratis = env.filter(function (x) { return /key=GRATIS/.test(x.u); });
  assert.ok(paga.length && gratis.length);
  paga.forEach(function (x) { assert.match(x.p, /xadrez/); });
  gratis.forEach(function (x) { assert.doesNotMatch(x.p, /xadrez|PERFIL_DO_DONO/); assert.match(x.p, /REGRAS[\s\S]*FINAL/); });
});
test('só o dono recebe o perfil no agente, e o módulo sobe no push', function () {
  var raiz = path.join(__dirname, '..');
  assert.match(fs.readFileSync(path.join(raiz, 'Jarvis.js'), 'utf8'), /isOwner && typeof Perfil !== 'undefined' \? Perfil\.bloco\(\)/);
  assert.match(fs.readFileSync(path.join(raiz, '.claspignore'), 'utf8'), /^!Perfil\.js$/m);
});
test('a reserva com outros provedores também não recebe o perfil', function () {
  var s = sb({ GROQ_API_KEY: 'X' }); s.Perfil.salvar(TXT); var env = [];
  s.UrlFetchApp = { fetch: function (u, o) { env.push(String(o && o.payload)); return { getResponseCode: function () { return 500; }, getContentText: function () { return '{}'; } }; } };
  loadGasFile('Gemini.js', s);
  s.Gemini.gerarTextoFallback('REGRAS\n' + s.Perfil.bloco(), 'oi', []);
  assert.ok(env.length); env.forEach(function (p) { assert.match(p, /REGRAS/); assert.doesNotMatch(p, /xadrez/); });
});
test('cópia na wiki: página marcada, fora da chave gratuita mesmo lida por ferramenta ou cortada', function () {
  var s = sb(), pg = null;
  s.WikiMemoryService = { escreverWiki: function (c, t) { pg = { c: c, t: t }; return { status: 'success' }; } };
  assert.strictEqual(s.Perfil.salvar(TXT).wiki, 'ok');
  assert.ok(s.Perfil.ehPagina(pg.c) && pg.t.indexOf(TXT) !== -1);
  var corpo = { contents: [{ role: 'user', parts: [{ functionResponse: { name: 'lerWiki', response: { conteudo: pg.t } } }, { functionResponse: { name: 'x', response: { trecho: pg.t.substring(0, pg.t.length - 30) } } }, { text: 'fica' }] }] };
  var limpo = JSON.stringify(s.Perfil.limparPayload(corpo));
  assert.strictEqual(limpo.indexOf('xadrez'), -1);
  assert.match(limpo, /fica/);
  assert.match(JSON.stringify(corpo), /xadrez/);
});
test('wiki fora do ar não impede salvar; dono e busca protegidos', function () {
  var s = sb(); s.WikiMemoryService = { escreverWiki: function () { throw new Error('drive'); } };
  var r = s.Perfil.salvar(TXT); assert.strictEqual(r.ok, true); assert.strictEqual(r.wiki, 'drive');
  var j = fs.readFileSync(path.join(__dirname, '..', 'Jarvis.js'), 'utf8');
  assert.match(j, /case 'lerWiki':\s+return \(!isOwner && typeof Perfil !== 'undefined' && Perfil\.ehPagina\(args\.caminho\)\) \? _denied/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'Semantica.js'), 'utf8'), /changelog\|perfil-do-dono\)/);
  assert.match(j, /Perfil\.ehPagina\(args\.caminho\)\) return \{ status: 'blocked'/);
});
