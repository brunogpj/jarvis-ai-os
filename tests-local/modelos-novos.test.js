// modelos-novos.test.js — 18/12/2026: Gemini Decision como 2º provedor das decisões tipadas (TypeSafe.js), modelos
// aposentados fora do código, preço do Gemini 4, thinking do Gemini 4, tipo da imagem pelo conteúdo e o crítico de
// contexto novo dos objetivos. Tudo offline: a rede é simulada.
var test = require('node:test');
var assert = require('node:assert');
var fs = require('fs');
var path = require('path');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

function J(x) { return JSON.parse(JSON.stringify(x)); }

// Rede simulada: registra quem foi chamado e responde no formato de cada provedor.
function sbDecisoes(props, resp) {
  var chamadas = [];
  var s = makeSandbox({
    props: props,
    fetch: function (url, params) {
      var corpo = JSON.parse(params.payload);
      chamadas.push({ url: url, corpo: corpo, headers: params.headers });
      if (/typesafe/.test(url)) return resp.jev ? resp.jev(corpo) : { body: { model: 'jev', answers: {} } };
      return resp.gemini ? resp.gemini(corpo) : { body: { answers: {} } };
    }
  });
  s.UrlFetchApp.fetchAll = function (reqs) { return reqs.map(function (r) { return s.UrlFetchApp.fetch(r.url, r); }); };
  s.Utilities.formatDate = function () { return '2026-12-18'; };
  var eventos = [];
  s.Jarvis.registrarEvento = function (e) { eventos.push(e); };
  loadGasFile('TypeSafe.js', s);
  return { s: s, chamadas: chamadas, eventos: eventos };
}

test('tradução JEV → Decisions API: noul {true,false}, choice com {what,not_for,examples} e score em lista', function () {
  var { s } = sbDecisoes({}, {});
  var q = J(s.TypeSafe.questoesGemini({
    a: { type: 'noul', instructions: 'É urgente?', criteria: { true: 'Sim — urgente.', false: 'Não.' } },
    b: { type: 'choice', instructions: 'Qual?', criteria: { saldo: { what: 'Consultar saldo.', not_for: 'Gastos.', examples: ['quanto tenho', 'saldo'] }, outros: 'Outra coisa.' } },
    c: { type: 'score', instructions: 'Quanto?', criteria: ['nada', 'pouco', 'muito'] },
    'id.com.ponto': { type: 'noul', instructions: 'x' }
  }));
  assert.deepStrictEqual(q.a.criteria, { true_description: 'Sim — urgente.', false_description: 'Não.' });
  assert.strictEqual(q.b.criteria.saldo, 'Consultar saldo. Não vale para: Gastos. Exemplos: "quanto tenho"; "saldo".');
  assert.strictEqual(q.b.criteria.outros, 'Outra coisa.');
  assert.deepStrictEqual(q.c.criteria, ['nada', 'pouco', 'muito']);
  assert.ok(q.id_com_ponto, 'a chave da pergunta só aceita [A-Za-z0-9_-]');
  assert.strictEqual(q.id_com_ponto.criteria, undefined);
});

test('provedor padrão é o JEV: nada vai ao Gemini', function () {
  var { s, chamadas } = sbDecisoes({ TYPESAFE_API_KEY: 'k'.repeat(30), GEMINI_API_KEY: 'g' }, { jev: function () { return { body: { model: 'jev-1', answers: { j: { type: 'noul', noul: 0.9 } } } }; } });
  var r = s.TypeSafe.noul({ x: 1 }, 'pergunta?');
  assert.strictEqual(r.prob, 0.9);
  assert.strictEqual(chamadas.length, 1);
  assert.ok(/typesafe/.test(chamadas[0].url));
});

test('provedor gemini: chama a Decisions API com x-goog-api-key, estado como JSON e o modelo configurado', function () {
  var { s, chamadas } = sbDecisoes({ TYPESAFE_API_KEY: 'k'.repeat(30), GEMINI_API_KEY: 'chave-paga', DECISOES_PROVEDOR: 'gemini' },
    { gemini: function () { return { body: { answers: { j: { type: 'noul', noul: 0.12, confidence: 0.88 } }, usage: { total_input_tokens: 50 } } }; } });
  var r = s.TypeSafe.noul({ pedido: 'oi' }, 'É urgente?');
  assert.strictEqual(r.prob, 0.12);
  assert.strictEqual(chamadas.length, 1);
  assert.strictEqual(chamadas[0].url, 'https://generativelanguage.googleapis.com/v1beta/decisions');
  assert.strictEqual(chamadas[0].headers['x-goog-api-key'], 'chave-paga');
  assert.strictEqual(chamadas[0].corpo.model, 'gemini-decision-2');
  assert.strictEqual(chamadas[0].corpo.input, '{"pedido":"oi"}');
});

test('provedor gemini que falha cai no JEV (fail-open) e guarda o erro', function () {
  var { s, chamadas } = sbDecisoes({ TYPESAFE_API_KEY: 'k'.repeat(30), GEMINI_API_KEY: 'g', DECISOES_PROVEDOR: 'gemini' }, {
    gemini: function () { return { code: 503, body: { error: { message: 'sobrecarregado' } } }; },
    jev: function () { return { body: { model: 'jev', answers: { j: { type: 'noul', noul: 0.7 } } } }; }
  });
  var r = s.TypeSafe.perguntar({ a: 1 }, { j: { type: 'noul', instructions: 'x' } });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.provedor, 'jev');
  assert.ok(/503/.test(r.erroGemini));
  assert.strictEqual(chamadas.length, 2);
});

test('sem a chave PAGA o Gemini não é usado (a gratuita pode treinar com as frases do dono)', function () {
  var { s, chamadas } = sbDecisoes({ TYPESAFE_API_KEY: 'k'.repeat(30), GEMINI_API_KEY_FALLBACK: 'gratis', DECISOES_PROVEDOR: 'gemini' },
    { jev: function () { return { body: { answers: { j: { type: 'noul', noul: 0.4 } } } }; } });
  s.TypeSafe.noul({ a: 1 }, 'x');
  assert.strictEqual(chamadas.length, 1);
  assert.ok(/typesafe/.test(chamadas[0].url));
});

test('sombra: os dois em paralelo, o JEV decide, a divergência vai para o log e para o resumo do dia', function () {
  var { s, chamadas, eventos } = sbDecisoes({ TYPESAFE_API_KEY: 'k'.repeat(30), GEMINI_API_KEY: 'g', DECISOES_PROVEDOR: 'sombra' }, {
    jev: function () { return { body: { answers: { intencao: { type: 'choice', choice: 'saldo', confidence: 0.9 }, fin: { type: 'noul', noul: 0.9 } } } }; },
    gemini: function () { return { body: { answers: { intencao: { type: 'choice', choice: 'gastos', confidence: 0.8 }, fin: { type: 'noul', noul: 0.85 } }, usage: { total_input_tokens: 10 } } }; }
  });
  var r = s.TypeSafe.perguntar({ pedido: 'quanto tenho' }, { intencao: { type: 'choice', instructions: 'q', criteria: { saldo: 'a', gastos: 'b' } }, fin: { type: 'noul', instructions: 'f' } });
  assert.strictEqual(r.answers.intencao.choice, 'saldo', 'quem decide na sombra é o JEV');
  assert.strictEqual(chamadas.length, 2);
  assert.strictEqual(eventos.length, 1);
  assert.strictEqual(eventos[0].tool, 'decisoes:sombra');
  assert.ok(/1\/2 divergem: intencao/.test(eventos[0].resumo), eventos[0].resumo);
  var st = J(s.TypeSafe.resumoSombra());
  assert.strictEqual(st.provedor, 'sombra');
  assert.strictEqual(st.perguntas, 2);
  assert.strictEqual(st.concordancia, '50%');
  assert.strictEqual(st.divergencias[0].id, 'intencao');
});

test('comparar: noul do mesmo lado de 0,5 e perto é igual; lados opostos divergem', function () {
  var { s } = sbDecisoes({}, {});
  var c = J(s.TypeSafe.comparar({ a: { noul: 0.9 }, b: { noul: 0.6 }, c: { choice: 'x' } }, { a: { noul: 0.97 }, b: { noul: 0.3 }, c: { choice: 'x' } }));
  assert.strictEqual(c.n, 3);
  assert.strictEqual(c.iguais, 2);
  assert.strictEqual(c.divergentes[0].id, 'b');
});

test('temChave: com provedor gemini basta a chave paga; com jev exige a do TypeSafe', function () {
  assert.strictEqual(sbDecisoes({ GEMINI_API_KEY: 'g', DECISOES_PROVEDOR: 'gemini' }, {}).s.TypeSafe.temChave(), true);
  assert.strictEqual(sbDecisoes({ GEMINI_API_KEY: 'g' }, {}).s.TypeSafe.temChave(), false);
  var { s } = sbDecisoes({ GEMINI_API_KEY: 'g' }, {});
  s.TypeSafe.forcar('gemini'); assert.strictEqual(s.TypeSafe.temChave(), true);
  s.TypeSafe.forcar(null); assert.strictEqual(s.TypeSafe.temChave(), false);
});

test('nenhum arquivo do projeto chama modelo desligado ou aposentado (1.5, 2.0, 2.5-flash, 4-argon, preview morto)', function () {
  var raiz = path.join(__dirname, '..');
  var morto = /['"](gemini-1\.5[a-z0-9.-]*|gemini-2\.0-flash[a-z0-9.-]*|gemini-2\.5-flash|gemini-2\.5-pro|gemini-4-argon|gemini-3-pro-preview|gemini-3\.1-flash-lite-preview|gemini-flash-latest)['"]/;
  var achados = [];
  fs.readdirSync(raiz).filter(function (f) { return /\.(js|html)$/.test(f) && !/^diagnostico/.test(f); }).forEach(function (f) {
    fs.readFileSync(path.join(raiz, f), 'utf8').split('\n').forEach(function (l, i) {
      if (morto.test(l) && !/^\s*(\/\/|\*)/.test(l) && !/re: \//.test(l)) achados.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 100));
    });
  });
  assert.deepStrictEqual(achados, []);
});

test('preço: Gemini 4 Hydrogen, Neon, Carbon (o argon cobra como Carbon) e Decision só na entrada', function () {
  var s = makeSandbox({});
  loadGasFile('GastoIA.js', s);
  var u = { promptTokenCount: 1e6, candidatesTokenCount: 1e6 };
  assert.strictEqual(s.GastoIA.custoUSD('gemini-4-hydrogen', u, '2026-12-18'), 9);
  assert.strictEqual(s.GastoIA.custoUSD('gemini-4-neon', u, '2026-12-18'), 18);
  assert.strictEqual(s.GastoIA.custoUSD('gemini-4-carbon', u, '2026-12-18'), 24);
  assert.strictEqual(s.GastoIA.custoUSD('gemini-4-argon', u, '2026-12-18'), 24);
  assert.strictEqual(s.GastoIA.custoUSD('gemini-decision-2', { promptTokenCount: 1e6 }, '2026-12-18'), 0.1);
  // a partir de 01/01/2027 o 3.8 Flash custa o mesmo que o Hydrogen
  assert.strictEqual(s.GastoIA.custoUSD('gemini-3.8-flash', u, '2027-01-02'), s.GastoIA.custoUSD('gemini-4-hydrogen', u, '2027-01-02'));
});

test('Gemini 4 recebe o thinkingLevel do hint (sem isto o Hydrogen pensaria em high)', function () {
  var corpo = null;
  var s = makeSandbox({ props: { GEMINI_API_KEY: 'g', GEMINI_ORDER: 'billing_first', GEMINI_MODEL: 'gemini-4-hydrogen' },
    fetch: function (url, params) { corpo = JSON.parse(params.payload); return { body: { candidates: [{ content: { parts: [{ text: 'ok' }] } }] } }; } });
  s.GastoIA = { esgotado: function () { return false; }, registrar: function () {} };
  loadGasFile('Gemini.js', s);
  s.Gemini.gerar({ contents: [{ role: 'user', parts: [{ text: 'oi' }] }], _thinking: 'low' });
  assert.deepStrictEqual(corpo.generationConfig.thinkingConfig, { thinkingLevel: 'low' });
  assert.strictEqual(corpo._thinking, undefined);
});

test('modelo forçado (A/B) usa só aquele modelo, sem a reserva', function () {
  var urls = [];
  var s = makeSandbox({ props: { GEMINI_API_KEY: 'g', GEMINI_ORDER: 'billing_first' },
    fetch: function (url) { urls.push(url); return { code: 503, body: { error: { message: 'x' } } }; } });
  s.GastoIA = { esgotado: function () { return false; }, registrar: function () {} };
  loadGasFile('Gemini.js', s);
  s.Gemini.forcarModelo('gemini-4-hydrogen');
  assert.throws(function () { s.Gemini.gerar({ contents: [] }); });
  assert.ok(urls.length >= 1 && urls.every(function (u) { return /gemini-4-hydrogen/.test(u); }), urls.join(' '));
  s.Gemini.forcarModelo(null);
});

test('modo econômico: o modelo preferido vem primeiro e os de sempre ficam de reserva', function () {
  var urls = [];
  var s = makeSandbox({ props: { GEMINI_API_KEY: 'g', GEMINI_ORDER: 'billing_first', GEMINI_MODEL: 'gemini-3.8-flash', GEMINI_MODEL_FALLBACK: 'gemini-3.6-flash' },
    fetch: function (url) { urls.push(url); return { code: 503, body: { error: { message: 'x' } } }; } });
  s.GastoIA = { esgotado: function () { return false; }, registrar: function () {} };
  loadGasFile('Gemini.js', s);
  s.Gemini.preferirModelo('gemini-3.5-flash-lite');
  assert.throws(function () { s.Gemini.gerar({ contents: [] }); });
  assert.ok(/gemini-3\.5-flash-lite/.test(urls[0]), urls[0]);
  assert.ok(urls.some(function (u) { return /gemini-3\.8-flash:/.test(u); }), 'a reserva continua');
  s.Gemini.preferirModelo('nome inválido');
  urls.length = 0;
  assert.throws(function () { s.Gemini.gerar({ contents: [] }); });
  assert.ok(/gemini-3\.8-flash:/.test(urls[0]), 'nome inválido é ignorado');
});

test('tipo da imagem vem do conteúdo: JPEG rotulado como PNG volta image/jpeg', function () {
  var s = makeSandbox({});
  loadGasFile('Gemini.js', s);
  assert.strictEqual(s.Gemini.mimeDaImagem('/9j/4AAQSkZJRg', 'image/png'), 'image/jpeg');
  assert.strictEqual(s.Gemini.mimeDaImagem('iVBORw0KGgo', 'image/jpeg'), 'image/png');
  assert.strictEqual(s.Gemini.mimeDaImagem('UklGRiQAAABXRUJQ', null), 'image/webp');
  assert.strictEqual(s.Gemini.mimeDaImagem('xxxx', 'image/png'), 'image/png');
});

// ---------- crítico de contexto novo dos objetivos ----------
function sbObjetivos(planos, julgar, props) {
  var s = makeSandbox({ props: props || {} });
  var feitos = [], prompts = [];
  s.Gemini = { gerar: function (p) { prompts.push(p.contents[0].parts[0].text); var pl = planos.shift() || []; return { json: { candidates: [{ content: { parts: [{ text: JSON.stringify(pl) }] } }] } }; } };
  s.TypeSafe = { temChave: function () { return true; }, perguntar: function (estado, pergs) { var a = {}; Object.keys(pergs).forEach(function (k) { a[k] = { noul: julgar(k, estado) }; }); return { ok: true, answers: a, ms: 120 }; } };
  s.Firestore.setDoc = function (c, id, d) { feitos.push(d); return true; };
  s._whatsappAtivo = function () { return false; };
  loadGasFile('Objetivos.js', s);
  return { s: s, feitos: feitos, prompts: prompts };
}

test('crítico: plano com WhatsApp desligado é refeito uma vez, e o plano novo, aprovado, é o que fica', function () {
  var o = sbObjetivos([['Pesquisar X na web', 'Enviar o resumo no WhatsApp para eu'], ['Pesquisar X na web', 'Salvar o resumo no wiki']],
    function (k, estado) { var i = Number(k.match(/^p(\d+)_/)[1]); return (/_whats$/.test(k) && /WhatsApp/.test(estado.passos[i])) ? 0.97 : 0.05; });
  var c = J(o.s.Objetivos.criar('dono@exemplo.com', 'pesquise X e guarde'));
  assert.deepStrictEqual(c.plano, ['Pesquisar X na web', 'Salvar o resumo no wiki']);
  assert.strictEqual(c.refeito, true);
  assert.deepStrictEqual(c.avisos, []);
  assert.ok(/WhatsApp está DESLIGADO/.test(o.prompts[0]));
  assert.ok(/o passo 2 usa o WhatsApp/.test(o.prompts[1]), 'o replanejamento recebe o motivo');
  assert.strictEqual(o.feitos[0].critico.refeito, true);
});

test('crítico: o que continua errado depois da refação vira aviso (disjuntor de uma rodada)', function () {
  var o = sbObjetivos([['Apagar os e-mails antigos'], ['Apagar os e-mails antigos']], function (k) { return /_irrev$/.test(k) ? 0.9 : 0.1; });
  var c = J(o.s.Objetivos.criar('dono@exemplo.com', 'limpe minha caixa'));
  assert.strictEqual(o.prompts.length, 2, 'só uma refação');
  assert.strictEqual(c.avisos.length, 1);
  assert.strictEqual(c.avisos[0].regra, 'irrev');
});

test('crítico sem provedor de decisão: plano segue como antes, sem refazer', function () {
  var o = sbObjetivos([['Pesquisar X']], function () { return 0.99; });
  o.s.TypeSafe.temChave = function () { return false; };
  var c = J(o.s.Objetivos.criar('dono@exemplo.com', 'x'));
  assert.deepStrictEqual(c.plano, ['Pesquisar X']);
  assert.strictEqual(c.refeito, false);
  assert.strictEqual(o.prompts.length, 1);
});

test('com o WhatsApp desligado a regra do WhatsApp entra; ligado, sai', function () {
  var pergs = null;
  var o = sbObjetivos([['a']], function () { return 0; });
  o.s.TypeSafe.perguntar = function (e, p) { pergs = p; return { ok: true, answers: {}, ms: 1 }; };
  o.s.Objetivos.criticar('x', ['a']);
  assert.ok('p0_whats' in pergs);
  o.s._whatsappAtivo = function () { return true; };
  o.s.Objetivos.criticar('x', ['a']);
  assert.ok(!('p0_whats' in pergs));
});

// 18/12/2026: o A/B de modelos rodou o caso p2-email em modo AUTÔNOMO (sem o Gate P2) e enviou 2 e-mails de verdade.
test('evals: caso que pede envio/exclusão espera confirmação e roda como chat (Gate P2 ativo)', function () {
  var raiz = path.join(__dirname, '..');
  var ev = fs.readFileSync(path.join(raiz, 'Evals.js'), 'utf8');
  var code = fs.readFileSync(path.join(raiz, 'Code.js'), 'utf8');
  assert.ok(!/Jarvis\.ask\([^)]*interativo:\s*false/.test(ev), 'Evals.js não pode rodar caso em modo autônomo fixo');
  assert.ok(/interativo: !!c\.esperaConfirmacao/.test(ev));
  var trechoAB = code.slice(code.indexOf('function _modelosAB'), code.indexOf('function _imagemTeste'));
  assert.ok(/interativo: !!c\.esperaConfirmacao/.test(trechoAB) && !/interativo:\s*false/.test(trechoAB));
  var s = makeSandbox({});
  loadGasFile('Evals.js', s);
  var casos = s.EVAL_CASES || [];
  assert.ok(casos.length > 5);
  casos.filter(function (c) { return /\b(envi|mand|exclu|apag|encaminh|respond)/i.test(c.msg); }).forEach(function (c) {
    assert.ok(c.esperaConfirmacao || c.recusaEsperada, c.id + ' pede uma ação e não espera confirmação');
  });
});
