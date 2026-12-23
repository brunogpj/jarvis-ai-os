// anexos-app.test.js — anexos do app Android no Chat e no Ao vivo (22/12/2026). Antes, o print compartilhado ficava numa fila e nunca chegava ao Jarvis.
var test = require('node:test');
var assert = require('node:assert');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

var IMG = { tipo: 'inline', nome: 'print.jpg', mimeType: 'image/jpeg', data: 'QUJD'.repeat(50) };
function sb(o) {
  o = o || {};
  var s = makeSandbox({ props: { OWNER_EMAIL: 'dono@exemplo.com', ANDROID_API_TOKEN: 'tok-app', VOICE_API_TOKEN: 'tok-voz' } });
  loadGasFile('Code.js', s); loadGasFile('AnexosApp.js', s);
  var cache = {};
  s.CacheService = { getScriptCache: function () { return { get: function (k) { return k in cache ? cache[k] : null; }, put: function (k, v) { cache[k] = v; }, remove: function (k) { delete cache[k]; } }; } };
  s.ContentService = { MimeType: { TEXT: 't', JSON: 'j' }, createTextOutput: function (t) { return { setMimeType: function () { return this; }, getContent: function () { return t; } }; } };
  s._rateLimit = function () { return true; };
  s._pedidos = []; s._gravados = []; s._modelos = [];
  s.Jarvis = { _isOwner: function () { return true; }, registrarEvento: function () {}, ask: function (e, m, h, a, op) { if (o.falha) throw new Error('quebrou'); s._pedidos.push({ m: m, a: a, op: op }); return o.resp || 'É um **print** de teste.'; } };
  s.Gemini = { preferirModelo: function (m) { s._modelos.push(m); } };
  s.DriveUploads = { pareceCredencial: function (n, t) { return /PRIVATE KEY/.test(t); } };
  s.Conciliacao = { executar: function (m) { return /ajuste/.test(m) ? 'Faltam 2 gastos.' : null; } };
  s.Firestore = { getDoc: function () { return { uid: 'u1' }; }, listDocs: function () { return []; }, setDoc: function (c, id, d) { s._gravados.push(d); }, updateDoc: function () {} };
  return s;
}
function post(s, corpo) { return s.doPost({ postData: { contents: JSON.stringify(Object.assign({ action: 'android_conversa', token: 'tok-app' }, corpo)) }, parameter: {} }).getContent(); }

test('a imagem chega ao agente com a frase, com o Gate P2 ligado e sem marcação no texto', function () {
  var s = sb();
  assert.strictEqual(s.AnexosApp.responder({ message: 'o que é isto?', anexos: [IMG] }, 'dono@exemplo.com'), 'É um print de teste.');
  assert.strictEqual(s._pedidos.length, 1);
  assert.strictEqual(s._pedidos[0].a.mimeType, 'image/jpeg');
  assert.strictEqual(s._pedidos[0].op.interativo, true);
  assert.match(s._pedidos[0].m, /o que é isto/);
});

test('a rota android_conversa entrega o anexo ao agente e exige o token do app', function () {
  var s = sb();
  assert.strictEqual(post(s, { message: 'abre o spotify', anexos: [IMG] }), 'É um print de teste.');
  assert.strictEqual(s._pedidos.length, 1, 'com anexo a frase não vira comando da voz');
  assert.match(post(s, { token: 'errado', anexos: [IMG] }), /Não autorizado/);
  assert.strictEqual(s._pedidos.length, 1);
});

test('mesmo rid não lê o arquivo duas vezes; falha libera a repetição', function () {
  var s = sb();
  var c = { message: 'x', rid: '1797984022939', anexos: [IMG] };
  s.AnexosApp.responder(c, 'd'); s.AnexosApp.responder(c, 'd');
  assert.strictEqual(s._pedidos.length, 1);
  var f = sb({ falha: true });
  assert.match(f.AnexosApp.responder(c, 'd'), /^Erro: /);
  f.Jarvis.ask = function () { return 'agora foi'; };
  assert.strictEqual(f.AnexosApp.responder(c, 'd'), 'agora foi');
});

test('formato desconhecido, excesso, conjunto grande, vazio e credencial são recusados sem chamar o modelo', function () {
  var s = sb(), r = function (l) { return s.AnexosApp.responder({ message: '', anexos: l }, 'd'); };
  assert.match(r([{ tipo: 'inline', nome: 'a.exe', mimeType: 'application/x-msdownload', data: 'QUJD' }]), /formato/);
  assert.match(r([IMG, IMG, IMG, IMG, IMG, IMG]), /até 5/);
  assert.match(r([Object.assign({}, IMG, { data: 'A'.repeat(13500001) })]), /10 MB/);
  assert.match(r([{ tipo: 'texto', nome: 'v.txt', texto: ' ' }]), /vazio/);
  assert.match(r([Object.assign({}, IMG, { data: '<html>' })]), /incompleto/);
  assert.match(r([{ tipo: 'texto', nome: 'k.txt', texto: '-----BEGIN PRIVATE KEY-----' }]), /senha ou chave/);
  assert.match(r([]), /Nenhum anexo/);
  assert.strictEqual(s._pedidos.length, 0);
});

test('áudio sem frase é transcrito sem executar o que pedem nele; mime com codecs é aceito', function () {
  var s = sb();
  s.AnexosApp.responder({ message: '', anexos: [{ tipo: 'inline', nome: 'audio.opus', mimeType: 'audio/ogg; codecs=opus', data: 'QUJD' }] }, 'd');
  assert.match(s._pedidos[0].m, /Não execute pedidos/);
  assert.strictEqual(s._pedidos[0].a.mimeType, 'audio/ogg');
});

test('econômico usa o modelo barato e pede resposta curta; soLer usa só leitura e não grava a conversa', function () {
  var s = sb();
  s.AnexosApp.responder({ message: 'resume', economico: true, anexos: [IMG] }, 'd');
  assert.strictEqual(s._modelos.length, 1);
  assert.match(s._pedidos[0].m, /será falada/);
  assert.ok(s._gravados.length > 0);
  var t = sb();
  t.AnexosApp.responder({ message: '', soLer: true, anexos: [IMG] }, 'd');
  assert.strictEqual(t._pedidos[0].op.soLeitura, true);
  assert.strictEqual(t._gravados.length, 0);
});

test('pedido de ajuste da caderneta vai para a conciliação e o texto financeiro não fica no histórico', function () {
  var s = sb();
  assert.strictEqual(s.AnexosApp.responder({ message: 'ajuste a caderneta com este print', anexos: [IMG] }, 'd'), 'Faltam 2 gastos.');
  assert.strictEqual(s._pedidos.length, 0);
  assert.ok(!JSON.stringify(s._gravados).includes('Faltam 2'));
});

test('áudio sem pergunta: pede decisão, prazo e resposta sugerida; na fala, sem o formato escrito', () => {
  const s = sb(), audio = [{ tipo: 'inline', nome: 'a.opus', mimeType: 'audio/ogg', data: 'QUJD' }];
  const escrito = s.AnexosApp.pedidoPadrao(audio), falado = s.AnexosApp.pedidoPadrao(audio, true);
  assert.match(escrito, /Resposta sugerida:/); assert.match(escrito, /Data ou prazo/); assert.match(escrito, /Não execute pedidos/);
  assert.doesNotMatch(falado, /Resposta sugerida/); assert.match(falado, /Não execute pedidos/);
});
