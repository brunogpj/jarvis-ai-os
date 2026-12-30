// recarga-anexo.test.js — recarga do Swile e comprovante pedidos do jeito que o dono fala (30/12/2026). Nomes e valores INVENTADOS.
// Naquele dia o pedido foi com foto (o caminho dos anexos não passava pela caderneta), sem valor e com "Valter" no lugar de "voucher".
var test = require('node:test'), assert = require('node:assert');
var { makeSandbox } = require('./gas-shims'), { loadGasFile } = require('./load');
var J = function (x) { return JSON.parse(JSON.stringify(x)); };

function sb(o) {
  o = o || {};
  var s = makeSandbox({ props: { OWNER_EMAIL: 'd@e.com', FIN_API_URL: 'https://c.dev', FIN_API_TOKEN: 'c'.repeat(40), FIN_NOME_DONO: 'Carlos Exemplo Silva' } }), cache = {}, n = 0;
  s.CacheService = { getScriptCache: function () { return { get: function (k) { return k in cache ? cache[k] : null; }, put: function (k, v) { cache[k] = v; }, remove: function (k) { delete cache[k]; } }; } };
  s.Utilities.formatDate = function (d, tz, p) { return p === 'yyyy-MM-dd' ? '2026-12-30' : '30'; };
  s.Utilities.getUuid = function () { return ('00000000' + (++n)).slice(-8) + '-ef56-7890-abcd-ef1234567890'; };
  s._posts = []; s._pedidos = []; s._avisos = [];
  s.UrlFetchApp = { fetch: function (url, op) { s._posts.push({ url: url.replace(/^.*\/api\/jarvis/, ''), corpo: JSON.parse((op && op.payload) || '{}') });
    return { getResponseCode: function () { return 200; }, getContentText: function () { return JSON.stringify({ ok: true, criado: true }); } }; } };
  s._docs = {};
  s.Utilities.DigestAlgorithm = { SHA_256: 1 }; s.Utilities.Charset = { UTF_8: 1 };
  s.Utilities.computeDigest = function (a, t) { return require('node:crypto').createHash('sha256').update(t).digest(); };
  s.Utilities.base64EncodeWebSafe = function (b) { return Buffer.from(b).toString('base64url'); };
  s.Firestore = { getDoc: function (c, id) { return c === 'emails' ? { uid: 'u1' } : (s._docs[id] || null); }, listDocs: function () { return []; }, recentes: function () { return []; }, setDoc: function (c, id, d) { s._docs[id] = d; }, updateDoc: function () {} };
  ['Financas.js', 'Code.js', 'AnexosApp.js', 'AppExtras.js'].forEach(function (f) { loadGasFile(f, s); });
  s.Jarvis = { _isOwner: function () { return true; }, registrarEvento: function () {}, ask: function (e, m) { s._pedidos.push(m); return o.resp || 'É a tela do Swile com o saldo.'; } };
  s.Gemini = { preferirModelo: function () {} };
  s.DriveUploads = { pareceCredencial: function () { return false; } };
  s.Conciliacao = { executar: function () { return null; } };
  s._avisarDono = function (a) { s._avisos.push(a); return { ok: true }; };
  return s;
}
var IMG = { tipo: 'inline', nome: 'tela.jpg', mimeType: 'image/jpeg', data: 'QUJD'.repeat(50) };
var falar = function (s, m) { var r = s.Financas.conversar(m); return r && r.resp; };
var recargas = function (s) { return s._posts.filter(function (p) { return p.url === '/recarga-voucher'; }).map(function (p) { return [p.corpo.carteira, p.corpo.valor, p.corpo.referencia]; }); };

test('foto da recarga com os valores escritos vira proposta, sem o modelo, e o "sim" grava as duas carteiras', function () {
  var s = sb();
  var r = s.AnexosApp.responder({ message: 'Tem recarga no Swile!\nR$1050,00 de alimentação \nR$230,00 de mobilidade', anexos: [IMG] }, 'd@e.com');
  assert.match(r, /Confirma a recarga de janeiro.*1\.050,00 no voucher e R\$ 230,00 na mobilidade\? Diga sim ou não/);
  assert.strictEqual(s._pedidos.length, 0);
  assert.strictEqual(s._posts.length, 0, 'nada gravado antes do sim');
  assert.match(falar(s, 'sim'), /Registrei a recarga de janeiro/);
  assert.deepStrictEqual(recargas(s), [['voucher', 1050, '2027-01'], ['mobilidade', 230, '2027-01']]);
});

test('foto com pedido de recarga sem valor: o modelo lê a foto e o Jarvis pede os valores; a frase seguinte basta', function () {
  var s = sb();
  assert.match(s.AnexosApp.responder({ message: 'registra essa recarga do swile', anexos: [IMG] }, 'd@e.com'), /tela do Swile[\s\S]*Quanto caiu em cada carteira/);
  assert.match(falar(s, '1050 no voucher e 230 na mobilidade'), /Confirma a recarga/);
});

test('reclamação ou pedido sem valor pergunta quanto caiu, em vez de ir ao modelo', function () {
  ['você não fez o registro do valor do Valter e de alimentação na caderneta', 'como você não consegue registrar o valor que entrou no voucher e na alimentação e na mobilidade',
   'registra a recarga do Swile', 'Registre a recarga do Swile na caderneta', 'quero que você lance a recarga da mobilidade'].forEach(function (f) {
    var s = sb();
    assert.match(String(falar(s, f)), /Quanto caiu em cada carteira/, f);
    assert.strictEqual(falar(s, 'sim') === null || /Quanto caiu/.test(falar(s, 'sim')), true, 'sim sem valor não grava');
    assert.match(falar(s, 'foi 1050 de alimentação e 230 de mobilidade'), /1\.050,00 no voucher e R\$ 230,00 na mobilidade/);
    assert.match(falar(s, 'sim'), /Registrei a recarga/);
    assert.strictEqual(recargas(s).length, 2);
  });
});

test('pedir os valores não prende a conversa: "não" cancela e outra frase segue o caminho dela', function () {
  var s = sb(); falar(s, 'registra a recarga do swile');
  assert.match(falar(s, 'deixa pra lá'), /não registrei nada/);
  s = sb(); falar(s, 'registra a recarga do swile');
  assert.strictEqual(falar(s, 'que horas são'), null);
  assert.match(falar(s, 'gastei 35 reais no mercado no débito'), /Confirma o gasto/);
});

test('variações com valor: "registra 1050 no voucher e 230 na mobilidade" e "caiu 1050 no Valter e 230 na mobilidade"', function () {
  ['registra 1050 no voucher e 230 na mobilidade', 'caiu 1050 no Valter e 230 na mobilidade'].forEach(function (f) { assert.match(String(falar(sb(), f)), /1\.050,00 no voucher e R\$ 230,00 na mobilidade/, f); });
});

test('o que não é recarga continua fora', function () {
  ['quanto tenho no voucher', 'meu saldo é 50 no voucher e 20 na mobilidade', 'quanto gastei no swile essa semana', 'você registrou a compra no voucher?', 'registra a tarefa de ligar para o Valter',
   'o Valter registrou o valor da nota', 'não registre nada do swile', 'onde vejo o registro do voucher'].forEach(function (f) { assert.doesNotMatch(String(falar(sb(), f)), /recarga|Quanto caiu/, f); });
});

test('comprovante lido e "quero que você registre isso como débito nos meus registros" vira proposta', function () {
  var s = sb({ resp: 'Vi o comprovante que você enviou. Ele é de um Pix de R$ 25 feito hoje, 30 de dezembro de 2026, às 12:59, de Carlos Exemplo Silva para Joana Fictícia dos Santos, no Banco X.' });
  s.AnexosApp.responder({ message: 'eu fiz esse pix', anexos: [IMG], economico: true }, 'd@e.com');
  var r = falar(s, 'beleza mas eu quero que você registra isso e como débito na minha nos meus registros');
  assert.match(String(r), /confirma o gasto de R\$ 25,00 em Joana Fictícia.*hoje\? Diga sim ou não/);
  assert.match(falar(s, 'sim'), /Registrei o gasto/);
});

test('a tela do Swile no leitor de comprovantes não vira receita nem gasto', function () {
  var r = sb().AppExtras.lerComprovante('Swile\nOlá\nRefeição e Alimentação\nR$ 1.065,11\nMobilidade\nR$ 230,00');
  assert.strictEqual(r.ok, false); assert.match(r.mensagem, /Swile.*voucher.*mobilidade/s);
  assert.strictEqual(sb().AppExtras.lerComprovante('Swile\nComprovante\nCompra aprovada\nR$ 12,00\nPADARIA MODELO\nRefeição e Alimentação').ok, true, 'compra continua valendo');
});

test('Mercado Pago "Você enviou R$ X | Transferência feita para … pelo seu Cartão de Crédito" é gasto no crédito, nunca entrada', function () {
  var s = sb();
  var p = J(s._bancoParse('Mercado Pago', 'Você enviou R$ 25,90', 'Transferência feita para MP*MP pelo seu Cartão de Crédito Mercado Pago.'));
  assert.deepStrictEqual([p.entrada, p.valor, p.meio, p.auto, p.estabelecimento], [undefined, 25.9, 'Cartão de crédito', true, 'Pix pelo cartão de crédito']);
  var q = J(s._bancoParse('Mercado Pago', 'Você enviou R$ 25,90', 'Transferência feita para Joana Fictícia.'));
  assert.deepStrictEqual([q.entrada, q.meio, q.estabelecimento, q.pixEnviado], [undefined, 'Pix / débito', 'Joana Fictícia', true]);
  assert.strictEqual(J(s._bancoParse('Mercado Pago', 'Joana te enviou R$ 25,90', '')).entrada, true);
});

test('envio lido como entrada e ainda sem resposta pode ser reprocessado uma vez, como gasto', function () {
  var s = sb(), d = { app: 'Mercado Pago', pacote: '', titulo: 'Você enviou R$ 25,90', texto: 'Transferência feita para MP*MP pelo seu Cartão de Crédito Mercado Pago.', chave: 'k1' };
  s._bancoParaCaderneta(d);
  var id = Object.keys(s._docs).filter(function (k) { return /^b/.test(k); })[0];
  s._docs[id] = { tipo: 'entrada_banco', caderneta: 'aguarda_confirmacao' }; s._posts.length = 0;
  assert.strictEqual(s._bancoParaCaderneta(d).status, 'registrado');
  assert.deepStrictEqual(s._posts.filter(function (p) { return p.url === '/gasto'; }).map(function (p) { return [p.corpo.valor, p.corpo.meio]; }), [[25.9, 'Cartão de crédito']]);
  assert.strictEqual(s._bancoParaCaderneta(d).jaRegistrado, true);
});
