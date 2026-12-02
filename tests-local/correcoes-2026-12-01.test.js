// correcoes-2026-12-01.test.js — bugs achados nos logs de 26/11 a 01/12.
// (1) Lembrete com horário virava "dinâmico", ia ao agente como ordem e o agente criou um evento na agenda.
// (2) A bible-api tirou a tradução "almeida": versículo do briefing e "leia um versículo" falhavam com 404.
// (3) O Heartbeat guardava "recria no máximo 1x/dia" no CacheService com 23 h (o máximo é 6 h).
// (4) Tarefa que já passou continuava "pendente" em todo resumo.
var test = require('node:test');
var assert = require('node:assert');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

function sandboxAlertas(alertas, hhmm) {
  var s = makeSandbox({ props: { ALERTAS_VOZ: JSON.stringify(alertas || []), ALERTA_TOLERANCIA_MIN: '10' } });
  s.Utilities.formatDate = function (d, tz, fmt) {
    if (fmt === 'H') return String(Number(hhmm.split(':')[0]));
    if (fmt === 'm') return String(Number(hhmm.split(':')[1]));
    if (fmt === 'u') return '3';
    if (fmt === 'yyyy-MM-dd') return '2026-11-26';
    return hhmm;
  };
  s.LockService = { getScriptLock: function () { return { tryLock: function () { return true; }, releaseLock: function () {} }; } };
  s.ScriptApp = { getProjectTriggers: function () { return [{ getHandlerFunction: function () { return 'tickAlertasVoz'; } }]; }, deleteTrigger: function () {} };
  s._falas = []; s._asks = [];
  s.Jarvis.controlarDispositivo = function (a) { s._falas.push(a.texto); return { status: 'success' }; };
  s.Jarvis.ask = function (u, msg, h, an, opts) { s._asks.push({ msg: msg, opts: opts }); return 'Hoje está ensolarado em Belo Horizonte, máxima de 28 graus.'; };
  s.Jarvis.registrarEvento = function () {};
  loadGasFile('AlertasVoz.js', s);
  return s;
}

test('(1) lembrete de uma vez só com horário no texto continua FIXO (é o lembrete, não uma ordem)', function () {
  var s = sandboxAlertas([], '15:30');
  var r = s.AlertasVoz.criar({ emMinutos: 10, texto: 'Bruno, lembrete da sua reunião na escola às 16:30.' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.alerta.dinamico, false);
});

test('(1) lembrete diário com horário escrito também continua fixo', function () {
  var s = sandboxAlertas([], '15:30');
  assert.strictEqual(s.AlertasVoz.criar({ hora: 21, minuto: 30, texto: 'Bruno, tome o remédio das 22:00.' }).alerta.dinamico, false);
});

test('(1) saudação diária com data congelada ainda vira dinâmica (proteção original de agosto)', function () {
  var s = sandboxAlertas([], '15:30');
  assert.strictEqual(s.AlertasVoz.criar({ hora: 6, texto: 'Que alegria te acordar nesta quinta-feira, 27 de agosto!' }).alerta.dinamico, true);
});

test('(1) alerta dinâmico (que não é briefing) consulta o agente SÓ com ferramentas de leitura', function () {
  var s = sandboxAlertas([{ id: 'd1', hora: 9, minuto: 0, dias: [], texto: 'o tempo em Belo Horizonte', dinamico: true, ativo: true, ult: '', tag: 'avulso' }], '09:00');
  s.AlertasVoz.tick();
  assert.strictEqual(s._asks.length, 1);
  assert.strictEqual(s._asks[0].opts.soLeitura, true);
  assert.strictEqual(s._asks[0].opts.interativo, false);
  assert.match(s._falas[0], /ensolarado/);
});

test('(1) Jarvis.ehSoLeitura separa consulta de ação', function () {
  var s = makeSandbox({}); loadGasFile('Jarvis.js', s);
  ['listarProximosEventos', 'listarTarefas', 'lerBiblia', 'pesquisarWeb', 'buscarConhecimento', 'consultarSaldoSwile', 'lerEmail', 'statusCelular', 'resumirNotificacoes']
    .forEach(function (n) { assert.strictEqual(s.Jarvis.ehSoLeitura(n), true, n); });
  ['criarEventoCalendar', 'adicionarTarefa', 'concluirTarefa', 'agendarAlertaVoz', 'enviarEmail', 'controlarDispositivo', 'excluirEmail', 'baixarMidiasWhatsApp', 'run_dynamic_script', 'escreverWiki', 'gerarImagem', 'invoke_agent']
    .forEach(function (n) { assert.strictEqual(s.Jarvis.ehSoLeitura(n), false, n); });
});

test('(2) Bíblia: a tradução "almeida" saiu da bible-api; o padrão vira arc1911 e a Script Property troca', function () {
  var urls = [];
  var fetch = function (url) { urls.push(url); return { body: { reference: 'João 3:16', text: 'Porque Deus amou o mundo de tal maneira...' } }; };
  var s = loadGasFile('Code.js', makeSandbox({ fetch: fetch }));
  assert.ok(s.lerBiblia({ aleatorio: true }).ok);
  assert.ok(s.lerBiblia({ referencia: 'João 3:16' }).ok);
  assert.match(urls[0], /random=verse&translation=arc1911$/);
  assert.match(urls[1], /JHN.*\?translation=arc1911$/);
  assert.ok(urls.every(function (u) { return u.indexOf('translation=almeida') < 0; }));
  urls.length = 0;
  var s2 = loadGasFile('Code.js', makeSandbox({ fetch: fetch, props: { BIBLIA_API_TRADUCAO: 'blivre' } }));
  s2.lerBiblia({ aleatorio: true });
  assert.match(urls[0], /translation=blivre$/);
});

test('(3) Heartbeat: o gatilho diário parado é recriado no MÁXIMO 1x por dia, mesmo com o cache esquecendo (teto de 6 h)', function () {
  var agora = Date.now();
  var s = makeSandbox({ props: { CURADORIA_HORA: '5', HB_insight: String(agora - 40 * 3600000), HB_agenda: String(agora) } });
  var apagados = 0, criados = 0, trig = [{ getHandlerFunction: function () { return 'jobInsightDiario'; } }, { getHandlerFunction: function () { return 'executarTarefasAgendadas'; } }];
  s.ScriptApp = {
    getProjectTriggers: function () { return trig; },
    deleteTrigger: function () { apagados++; },
    newTrigger: function () { return { timeBased: function () { return { everyDays: function () { return { atHour: function () { return { create: function () { criados++; } }; } }; }, everyMinutes: function () { return { create: function () { criados++; } }; } }; } }; }
  };
  // CacheService real só guarda até 21600 s: entre uma verificação e outra 6 h depois, ele já esqueceu tudo.
  s.CacheService = { getScriptCache: function () { return { get: function () { return null; }, put: function () {}, remove: function () {} }; } };
  loadGasFile('Heartbeat.js', s);
  s.Heartbeat.verificarEAlertar();
  s.Heartbeat.verificarEAlertar();
  s.Heartbeat.verificarEAlertar();
  assert.strictEqual(apagados, 1, 'recriou ' + apagados + ' vezes');
  assert.strictEqual(criados, 1);
});

// ── (4) Tarefa que já passou: pergunta se concluiu em vez de repetir "pendente" todo dia ──
var HOJE = '2026-12-01', AGORA = Date.parse('2026-12-01T21:00:00-03:00');
var REUNIAO = { titulo: 'Reunião na escola (16:30)', status: 'needsAction', vencimento: '', atualizada: '2026-11-26T18:40:41.000Z' };

function sandboxBriefing() { var s = makeSandbox({}); loadGasFile('Briefing.js', s); return s; }

test('(4) tarefa sem prazo mas com horário no título, parada há mais de 1 dia, conta como já passada', function () {
  var r = sandboxBriefing().Briefing.tarefasPassadas([REUNIAO, { titulo: 'Comprar ração', atualizada: '2026-11-20T10:00:00.000Z' }], HOJE, AGORA);
  assert.deepStrictEqual(Array.from(r.passadas, function (t) { return t.titulo; }), ['Reunião na escola (16:30)']);
  assert.deepStrictEqual(Array.from(r.vigentes, function (t) { return t.titulo; }), ['Comprar ração']);
});

test('(4) prazo vencido (antes de hoje) também passou; prazo de hoje não', function () {
  var r = sandboxBriefing().Briefing.tarefasPassadas([
    { titulo: 'Pagar luz', vencimento: '2026-11-28T00:00:00.000Z' },
    { titulo: 'Pagar água', vencimento: '2026-12-01T00:00:00.000Z' }], HOJE, AGORA);
  assert.deepStrictEqual(Array.from(r.passadas, function (t) { return t.titulo; }), ['Pagar luz']);
  assert.deepStrictEqual(Array.from(r.vigentes, function (t) { return t.titulo; }), ['Pagar água']);
});

test('(4) horário no título criado hoje ainda não passou (pode ser mais tarde)', function () {
  var r = sandboxBriefing().Briefing.tarefasPassadas([{ titulo: 'Dentista (18:00)', atualizada: '2026-12-01T12:00:00.000Z' }], HOJE, AGORA);
  assert.strictEqual(r.passadas.length, 0);
});

test('(4) a frase pergunta se concluiu e ensina a marcar, sem chamar de pendente', function () {
  var f = sandboxBriefing().Briefing.fraseTarefas([REUNIAO], HOJE, null, AGORA);
  assert.doesNotMatch(f, /pendente/);
  assert.match(f, /Reunião na escola já passou\. Já concluiu\? Se sim, diga "concluí Reunião na escola"/);
});

test('(4) com pendentes e passadas, fala as duas partes', function () {
  var f = sandboxBriefing().Briefing.fraseTarefas([REUNIAO, { titulo: 'Comprar ração' }], HOJE, null, AGORA);
  assert.match(f, /^Você tem uma tarefa pendente: Comprar ração\. A tarefa Reunião na escola já passou\./);
});

test('(4) resumo de chegada em casa usa a mesma regra', function () {
  var s = makeSandbox({ eventos: [], tarefas: [], emails: [] });
  s.Tarefas = { listar: function () { return [REUNIAO]; } };
  s.Utilities.formatDate = function (d, tz, fmt) { return fmt === 'yyyy-MM-dd' ? HOJE : (fmt === 'H' ? '21' : '00'); };
  var _now = Date.now; s.Date = Date; Date.now = function () { return AGORA; };
  try { loadGasFile('Briefing.js', s); loadGasFile('Code.js', s); var b = s._montarBriefingChegada(); }
  finally { Date.now = _now; }
  assert.doesNotMatch(b, /tarefa pendente/);
  assert.match(b, /já passou\. Já concluiu\?/);
});
