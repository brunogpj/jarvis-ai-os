// app-extras.test.js — comprovante pela câmera, Estúdio e gostos (app 0.25). Nomes e valores INVENTADOS.
var test = require('node:test'), assert = require('node:assert');
var { makeSandbox } = require('./gas-shims'), { loadGasFile } = require('./load');
var J = function (x) { return JSON.parse(JSON.stringify(x)); };

function sb(o) {
  o = o || {};
  var posts = [], cache = {};
  var s = makeSandbox({ props: { OWNER_EMAIL: 'd@e.com', FIN_API_URL: 'https://c.dev', FIN_API_TOKEN: 'c'.repeat(40), FIN_NOME_DONO: 'Carlos Exemplo Silva' } });
  ['TypeSafe.js', 'AlertasVoz.js', 'Consultor.js', 'GastoIA.js', 'Financas.js', 'AppExtras.js'].forEach(function (f) { loadGasFile(f, s); });
  s.UrlFetchApp.fetch = function (url, op) {
    if (op && op.payload) posts.push({ url: url, corpo: JSON.parse(op.payload) });
    var c = /lancamentos/.test(url) ? { despesas: o.despesas || [] } : { ok: true, criado: true };
    return { getResponseCode: function () { return 200; }, getContentText: function () { return JSON.stringify(c); } };
  };
  s.CacheService = { getScriptCache: function () { return { get: function (k) { return cache[k] || null; }, put: function (k, v) { cache[k] = v; }, remove: function (k) { delete cache[k]; } }; } };
  // o formatDate do simulador é fixo; aqui a data importa
  s.Utilities.formatDate = function (d, tz, f) {
    var p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date(Number(d))).forEach(function (x) { p[x.type] = x.value; });
    return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
  };
  s.Utilities.DigestAlgorithm = { SHA_256: 1 }; s.Utilities.Charset = { UTF_8: 1 };
  s.Utilities.computeDigest = function (a, t) { return require('node:crypto').createHash('sha256').update(t).digest(); };
  s.Utilities.base64EncodeWebSafe = function (b) { return Buffer.from(b).toString('base64url'); };
  s.LockService = { getScriptLock: function () { return { tryLock: function () { return true; }, releaseLock: function () {} }; } };
  s.Utilities.base64Decode = function (b) { return Buffer.from(b, 'base64'); }; s.Utilities.base64Encode = function (b) { return Buffer.from(b).toString('base64'); };
  s.posts = posts; s.cache = cache;
  return s;
}
function hoje(s) { var d = s.Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'); return [d, d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4)]; }

test('Pix que eu paguei é gasto; que eu recebi é receita; entre contas minhas não é nada', function () {
  var s = sb(), h = hoje(s);
  var pago = s.AppExtras.lerComprovante('Comprovante de Pix\nR$ 45,90\n' + h[1] + ' 14:22\nDe\nCARLOS EXEMPLO SILVA\nCPF ***.111.222-**\nPara\nPadaria Modelo Ltda\nCNPJ 00.000.000/0001-00');
  assert.deepStrictEqual([pago.ok, pago.valor, pago.sentido, pago.nome, pago.data], [true, 45.9, 'gasto', 'Padaria Modelo Ltda', h[0]]);
  var rec = s.AppExtras.lerComprovante('Transferência realizada\nValor: R$ 1.250,00\nData ' + h[1] + '\nDestino\nNome: Carlos E Silva Exemplo\nOrigem\nNome: Joana Fictícia\nInstituição Banco X');
  assert.deepStrictEqual([rec.valor, rec.sentido, rec.nome], [1250, 'receita', 'Joana Fictícia']);
  assert.strictEqual(s.AppExtras.lerComprovante('Pix enviado\nR$ 10,00\nDe: Carlos Exemplo Silva\nPara: Carlos Exemplo Silva').sentido, 'proprio');
  assert.strictEqual(s.AppExtras.lerComprovante('R$ 10,00\nPara: Fulano de Tal').sentido, 'duvida');
  assert.strictEqual(s.AppExtras.lerComprovante('Para sua segurança, confira\nPix enviado\nR$ 7,00\nPara\nR$ 7,00\nLoja Exemplo').nome, 'Loja Exemplo');
});

test('sem valor ou com data velha não registra, e diz por quê', function () {
  var s = sb();
  assert.strictEqual(s.AppExtras.lerComprovante('uma foto qualquer').ok, false);
  assert.match(s.AppExtras.lerComprovante('Pix enviado R$ 10,00 01/01/2020').mensagem, /45 dias/);
  assert.match(s.AppExtras.lerComprovante('Pix enviado\nR$ 10,00\n03 JAN 2020 - 10:11').mensagem, /45 dias/);
});

test('ler nunca grava; registrar grava uma vez, com o mesmo comprovante gerando a mesma chave', function () {
  var s = sb(), h = hoje(s), txt = 'Pix enviado\nR$ 45,90\n' + h[1] + '\nPara: Padaria Modelo\nE12345678202612291422abcdefghijk';
  var a = J(s.AppExtras.documento({ op: 'ler', texto: txt })), b = J(s.AppExtras.documento({ op: 'ler', texto: txt + '\n' }));
  assert.strictEqual(a.chave, b.chave); assert.strictEqual(s.posts.length, 0);
  var r = s.AppExtras.documento(Object.assign({ op: 'registrar' }, a));
  assert.strictEqual(r.criado, true, JSON.stringify(r));
  assert.match(s.posts[0].url, /\/api\/jarvis\/gasto$/);
  assert.deepStrictEqual([s.posts[0].corpo.valor, s.posts[0].corpo.data, s.posts[0].corpo.chave], [45.9, h[0], a.chave]);
});

test('gasto de mesmo valor já lançado pergunta antes; o "mesmo assim" grava', function () {
  var s = sb({ despesas: [{ data: '2026-12-29', valor: 45.9, descricao: 'Padaria' }] });
  var b = { op: 'registrar', sentido: 'gasto', valor: 45.9, data: '2026-12-29', nome: 'Padaria Modelo', chave: 'abcdefghijkl1234' };
  var r = s.AppExtras.documento(b);
  assert.strictEqual(r.repetido, true, JSON.stringify(r)); assert.strictEqual(s.posts.length, 0);
  assert.strictEqual(s.AppExtras.documento(Object.assign({ confirmado: true }, b)).criado, true);
});

test('razão social em várias linhas: nome sem corte feio, categoria Transporte e aviso de repetido já na leitura', function () {
  var s = sb({ despesas: [{ data: hoje(sb())[0], valor: 33, descricao: 'Ônibus' }] }), h = hoje(s);
  var r = s.AppExtras.documento({ op: 'ler', texto: 'Comprovante de Pagamento\n' + h[1] + ', às 06:45\nTotal:\nR$ 33\nDe\nCarlos Exemplo Silva\nCPF: ***.111.222-**\nPara\nCONSORCIO FICTICIO DO SERVICO COLETIVO DE\nPASSAGEIROS POR ONIBUS\nCNPJ: 00.000.000/0001-00' });
  assert.deepStrictEqual([r.valor, r.sentido, r.nome, r.categoria], [33, 'gasto', 'Consorcio Ficticio do Servico Coletivo', 'Transporte']);
  assert.match(r.aviso, /Já existe um gasto desse valor: Ônibus/); assert.strictEqual(s.posts.length, 0);
  s.AppExtras.documento(Object.assign({ op: 'registrar', confirmado: true }, J(r)));
  assert.strictEqual(s.posts[0].corpo.categoria, 'Transporte');
});

test('registrar recusa dado torto', function () {
  var s = sb(), ok = { op: 'registrar', sentido: 'gasto', valor: 5, data: '2026-12-29', nome: 'X', chave: 'abcdefghijkl1234' };
  [{ valor: -1 }, { valor: 20001 }, { data: '29/12' }, { sentido: 'proprio' }, { chave: 'x' }, { op: 'apagar' }].forEach(function (m) { assert.strictEqual(s.AppExtras.documento(Object.assign({}, ok, m)).ok, false); });
  assert.strictEqual(s.posts.length, 0);
});

test('Estúdio: preço antes; o mesmo rid não gera (nem cobra) de novo; no teto, não gera', function () {
  var s = sb(), n = 0, blob = { getBytes: function () { return [1]; }, getContentType: function () { return 'image/png'; } };
  s.Gemini = { gerarImagem: function () { n++; return { base64: 'QUJD', mimeType: 'image/png', model: 'm' }; } };
  s.Utilities.newBlob = function () { return blob; };
  s.DriveApp = { createFolder: function () { return s.DriveApp.p; }, getFolderById: function () { return s.DriveApp.p; }, getFileById: function () { return { getBlob: function () { return blob; } }; },
    p: { getId: function () { return 'pasta'; }, isTrashed: function () { return false; }, createFile: function () { return { getId: function () { return 'arquivo1'; } }; } } };
  assert.ok(s.AppExtras.imagem({ op: 'precos' }).precos.rapida > 0); assert.strictEqual(n, 0);
  var b = { rid: '1798000000000', pedido: 'um farol', qualidade: 'rapida' };
  assert.strictEqual(s.AppExtras.imagem(b).ok, true); assert.strictEqual(s.AppExtras.imagem(b).ok, true); assert.strictEqual(n, 1);
  s.cache['estudio_1798000000001'] = 'andando'; assert.strictEqual(s.AppExtras.imagem({ rid: '1798000000001', pedido: 'um farol' }).andando, true);
  s.GastoIA.esgotado = function () { return true; };
  assert.match(s.AppExtras.imagem({ rid: '1798000000002', pedido: 'outro farol' }).mensagem, /teto/); assert.strictEqual(n, 1);
});

test('gostos: grava lista limpa e devolve', function () {
  var s = sb(); s.AppExtras.gravarGostos({ jogos: [' Jogo  A ', ''], musicas: ['Artista B'] });
  assert.deepStrictEqual(J(s.AppExtras.gostos()), { ok: true, jogos: ['Jogo A'], musicas: ['Artista B'] });
});
