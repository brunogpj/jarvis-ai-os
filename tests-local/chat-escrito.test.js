// chat-escrito.test.js — quem escreve no Chat do app recebe memória maior e resposta completa; a voz não muda.
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs'), path = require('path');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');
var H = 3600000, AGORA = 1800000000000;
function mod(props) { return loadGasFile('ChatEscrito.js', makeSandbox({ props: props || {} })).ChatEscrito; }
function par(i, h, p, r) { return [{ role: 'user', text: p || 'pergunta ' + i, ts: AGORA - h * H }, { role: 'assistant', text: r || 'resposta ' + i, ts: AGORA - h * H + 1 }]; }

test('só a mensagem digitada usa o modo escrito, e o interruptor desliga', function () {
  var c = mod();
  assert.strictEqual(c.ativo({ cartoes: true }), true);
  assert.strictEqual(c.ativo({}), false);
  assert.strictEqual(c.ativo({ cartoes: true, economico: true }), false);
  assert.strictEqual(mod({ CHAT_ESCRITO: 'nao' }).ativo({ cartoes: true }), false);
});
test('lembra 24 mensagens de até 3 dias, em ordem, e começa por ele', function () {
  var c = mod(), l = [];
  for (var i = 1; i <= 20; i++) l = l.concat(par(i, i));
  var r = c.historico(l.concat(par(99, 100)), AGORA).historico;
  assert.strictEqual(r.length, 24);
  assert.strictEqual(r[0].text, 'pergunta 12');
  assert.strictEqual(r[23].text, 'resposta 1');
  assert.ok(!r.some(function (m) { return /99/.test(m.text); }));
});
test('consulta à caderneta sai com a pergunta junto', function () {
  var r = mod().historico(par(1, 3).concat(par(2, 2, 'quanto tenho livre', '[consulta à caderneta respondida por voz]'), par(3, 1)), AGORA).historico;
  assert.strictEqual(r.map(function (m) { return m.text; }).join('|'), 'pergunta 1|resposta 1|pergunta 3|resposta 3');
});
test('textos longos: corta cada um e descarta os mais antigos no teto', function () {
  var l = [], g = new Array(3000).join('a');
  for (var i = 1; i <= 12; i++) l = l.concat(par(i, i, g, g));
  var r = mod().historico(l, AGORA).historico, n = r.reduce(function (s, m) { return s + m.text.length; }, 0);
  assert.ok(n <= 16000 && r.length >= 9, r.length + ' ' + n);
  assert.strictEqual(r[0].role, 'user');
});
test('instrução: pede resposta completa, avisa o tempo parado e deixa o pedido antes do bloco', function () {
  var c = mod(), t = c.instrucao('e a segunda opção?', '', AGORA - 20 * H, AGORA);
  assert.strictEqual(t.split('\n\n[')[0], 'e a segunda opção?');
  assert.match(t, /há cerca de 20 horas/);
  assert.doesNotMatch(t, /2 a 4 frases|Interação por voz/);
  assert.doesNotMatch(c.instrucao('oi', '', AGORA - H, AGORA), /última mensagem foi/);
});
test('texto do balão mantém linhas e listas, sem marcação', function () {
  assert.strictEqual(mod().limpar('## Plano\n\n* **Um** passo\n* Outro\n\n\n\nVeja [aqui](https://a.b/c)\nSUGESTÕES: x | y'), 'Plano\n\n- Um passo\n- Outro\n\nVeja aqui (https://a.b/c)');
});
test('as ligações no servidor e no app existem', function () {
  var ler = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };
  var c = ler('Code.js');
  assert.match(c, /if \(_escrito\) instrucaoVoz = ChatEscrito\.instrucao/);
  assert.match(c, /_escrito \? ChatEscrito\.limpar\(respVoz\) : _prepararTextoFala\(respVoz\)/);
  assert.match(c, /responda direto e conversacional \(2 a 4 frases\)/);
  assert.match(ler('Jarvis.js'), /opts\.historicoInteiro/);
  assert.match(ler('Jarvis.js'), /Interação por voz\|Conversa escrita/);
  assert.match(ler('.claspignore'), /!ChatEscrito\.js/);
  assert.match(ler('android/app/src/main/java/dev/jarvis/companion/Historico.kt'), /t\.take\(8000\)/);
});
