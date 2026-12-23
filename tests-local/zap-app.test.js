// zap-app.test.js — conversa do WhatsApp mandada pelo app: ações só pelo toque do dono, sem inventar horário e sem duplicar (22/12/2026).
var test = require('node:test');
var assert = require('node:assert');
var { makeSandbox } = require('./gas-shims');
var { loadGasFile } = require('./load');

function sb(o) {
  o = o || {};
  var s = makeSandbox({ props: { OWNER_EMAIL: 'd@e.com', ANDROID_API_TOKEN: 'tok-app' } });
  loadGasFile('ZapApp.js', s); loadGasFile('AnexosApp.js', s);
  var cache = {};
  s.CacheService = { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) };
  s.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) };
  s.Utilities = Object.assign({}, s.Utilities, { formatDate: (d, tz, f) => f === 'HH:mm' ? '14:30' : '2026-12-22', computeDigest: (a, t) => Array.from(Buffer.from(t)), base64EncodeWebSafe: b => Buffer.from(b).toString('base64').split('').reverse().join(''), DigestAlgorithm: {}, Charset: {} });
  s._eventos = []; s._tarefas = []; s._gemini = []; s._ask = 0;
  s.CalendarApp = { getDefaultCalendar: () => ({ getEvents: () => (o.ocupado ? [{ isAllDayEvent: () => false, getTitle: () => 'Dentista', getStartTime: () => new Date() }] : []), createEvent: (t, i, f) => { s._eventos.push([t, i.toISOString(), f.toISOString()]); } }) };
  s.Tarefas = { adicionar: (t, n, d) => { s._tarefas.push([t, d]); } };
  s.Jarvis = { registrarEvento: () => {}, ask: () => { s._ask++; return 'agente'; } };
  s.GastoIA = { esgotado: () => !!o.esgotado };
  s.DriveUploads = { pareceCredencial: () => false };
  s.Conciliacao = { executar: () => null };
  s.Firestore = { getDoc: () => null, listDocs: () => [] };
  s._semCotaFallback = () => ''; s._erroAmigavel = m => m;
  s.Contatos = { buscar: () => o.contatos || [] };
  s.Gemini = { preferirModelo: () => {}, gerarComModelo: (p, m, op) => { s._gemini.push({ p, op }); return { data: { candidates: [{ content: { parts: [{ text: JSON.stringify(o.saida || {
    resumo: 'Fulana mandou o orçamento.', pendente: 'Responder.', prazos: 'quarta, 23/12', resposta_pergunta: '', resposta_sugerida: 'Oi! Te respondo hoje.',
    acoes: [{ tipo: 'evento', titulo: 'Pintor (Fulana)', data: '2026-12-28', hora: '14:00', detalhe: 'x' }, { tipo: 'tarefa', titulo: 'Responder à Fulana', data: '2026-12-23', hora: '', detalhe: '' }] }) }] } }] } }; } };
  return s;
}
const CONVERSA = { tipo: 'texto', nome: 'WhatsApp: Fulana', texto: '22/12/2026 18:40 - Fulana: Ficou em R$ 850' };
const EV = { tipo: 'evento', titulo: 'Pintor', data: '2026-12-28', hora: '14:00', detalhe: '' };

test('conversa volta com botões no chat e só texto na voz, sem passar pelo agente e só pela chave paga', () => {
  const s = sb();
  const r = s.AnexosApp.responder({ message: '', anexos: [CONVERSA], cartoes: true }, 'd');
  assert.ok(r.startsWith('§ZAP§'));
  const j = JSON.parse(r.slice(5));
  assert.deepStrictEqual(Array.from(j.acoes, a => a.rotulo), ['📅 Agendar: Pintor (Fulana) · segunda, 28/12 às 14:00', '✅ Criar tarefa: Responder à Fulana · quarta, 23/12']);
  assert.strictEqual(j.resposta, 'Oi! Te respondo hoje.');
  assert.strictEqual(s._ask, 0); assert.strictEqual(s._gemini[0].op.soPago, true); assert.strictEqual(s._gemini[0].p.tools, undefined);
  assert.strictEqual(s._eventos.length + s._tarefas.length, 0, 'ler nunca cria nada');
  assert.match(sb().AnexosApp.responder({ message: '', anexos: [CONVERSA] }, 'd'), /^Fulana mandou/);
});

test('áudio sem pergunta usa o mesmo caminho; com pergunta ou para o Live premium, segue no agente', () => {
  const a = { tipo: 'inline', nome: 'PTT.opus', mimeType: 'audio/ogg', data: 'QUJD' };
  let s = sb(); s.AnexosApp.responder({ message: '', anexos: [a], cartoes: true }, 'd'); assert.strictEqual(s._ask, 0);
  s = sb(); s.AnexosApp.responder({ message: 'traduz', anexos: [a], cartoes: true }, 'd'); assert.strictEqual(s._ask, 1);
  s = sb(); s.AnexosApp.responder({ message: '', anexos: [a], soLer: true }, 'd'); assert.strictEqual(s._ask, 1);
});

test('ação sem horário vira tarefa; data passada, inexistente ou tipo estranho não vira evento', () => {
  const v = a => sb().ZapApp.validarAcao(Object.assign({}, EV, a), '2026-12-22');
  assert.strictEqual(v({}).tipo, 'evento');
  assert.strictEqual(v({ hora: '' }).tipo, 'tarefa');
  assert.strictEqual(v({ hora: '25:00' }).tipo, 'tarefa');
  assert.strictEqual(v({ data: '2026-12-21' }), null);
  assert.strictEqual(v({ data: '2027-02-30' }).tipo, 'tarefa'); assert.strictEqual(v({ data: '2027-02-30' }).data, '');
  assert.strictEqual(v({ tipo: 'enviarEmail' }), null); assert.strictEqual(v({ titulo: '' }), null);
});

test('evento: cria uma vez só, no fuso certo, e avisa quando o horário está ocupado', () => {
  let s = sb();
  assert.strictEqual(s.ZapApp.executarAcao({ acao: EV }).ok, true); assert.strictEqual(s.ZapApp.executarAcao({ acao: EV }).ok, true);
  assert.strictEqual(s._eventos.length, 1); assert.strictEqual(s._eventos[0][1], '2026-12-28T17:00:00.000Z');
  s = sb({ ocupado: true });
  const c = s.ZapApp.executarAcao({ acao: EV });
  assert.strictEqual(c.conflito, true); assert.match(c.mensagem, /Dentista/); assert.strictEqual(s._eventos.length, 0);
  assert.strictEqual(s.ZapApp.executarAcao({ acao: EV, confirmado: true }).ok, true); assert.strictEqual(s._eventos.length, 1);
});

test('contato: um só devolve o telefone; dois com o mesmo nome pedem escolha', () => {
  const M = { nome: 'Maria Silva', telefones: ['(31) 99999-0001'] }, N = { nome: 'Maria Souza', telefones: ['+55 31 99999-0002'] };
  assert.strictEqual(sb({ contatos: [M] }).ZapApp.contato('maria').telefone, '5531999990001');
  const r = sb({ contatos: [M, N] }).ZapApp.contato('Maria'); assert.strictEqual(r.ok, false); assert.strictEqual(r.opcoes.length, 2);
  assert.strictEqual(sb({ contatos: [M, N] }).ZapApp.contato('maria souza').telefone, '5531999990002');
  assert.strictEqual(sb({ contatos: [{ nome: 'Mariana', telefones: ['31999990003'] }] }).ZapApp.contato('maria').ok, false);
  assert.strictEqual(sb().ZapApp.telefoneWa('190'), '');
});

test('teto de gasto atingido: diz o motivo, não chama o modelo', () => {
  const s = sb({ esgotado: true });
  assert.match(s.AnexosApp.responder({ message: '', anexos: [CONVERSA] }, 'd'), /teto de gasto/); assert.strictEqual(s._gemini.length, 0);
});

test('áudio leva os primeiros nomes da agenda como dica de grafia; conversa escrita não leva, e agenda fora do ar não derruba', () => {
  const a = { tipo: 'inline', nome: 'PTT.opus', mimeType: 'audio/ogg', data: 'QUJD' }, dica = s => s._gemini[0].p.contents[0].parts[0].text;
  let s = sb(); s.Contatos.primeirosNomes = () => ['Jussara', 'Wanderley']; s.ZapApp.analisar([a], ''); assert.match(dica(s), /NÃO force.*Jussara, Wanderley\./);
  s = sb(); s.Contatos.primeirosNomes = () => ['Jussara']; s.ZapApp.analisar([CONVERSA], ''); assert.doesNotMatch(dica(s), /Jussara/);
  s = sb(); s.Contatos.primeirosNomes = () => { throw new Error('x'); }; assert.ok(s.ZapApp.analisar([a], '').texto);
});

test('primeirosNomes: agenda inteira, sem sobrenome, sem número, mais repetidos primeiro; falha da API devolve vazio', () => {
  const s = makeSandbox({}), nome = n => ({ names: [{ displayName: n }] }), urls = [];
  loadGasFile('Contatos.js', s);
  s.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) }; s.ScriptApp = { getOAuthToken: () => 't' };
  s.UrlFetchApp = { fetch: u => { urls.push(u); const p2 = u.indexOf('pageToken') !== -1; return { getResponseCode: () => 200, getContentText: () => JSON.stringify(p2 ? { connections: [nome('JUSSARA Lima'), nome('Zé 2')] } : { connections: [nome('Ana Souza'), nome('jussara Reis'), nome('190 Polícia'), nome('😀 Bia'), {}], nextPageToken: 'x' }) }; } };
  assert.deepStrictEqual(Array.from(s.Contatos.primeirosNomes()), ['Jussara', 'Ana']);
  assert.strictEqual(urls.length, 2); assert.ok(urls.every(u => /personFields=names(&|$)/.test(u)), 'só pede o nome');
  s.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 500, getContentText: () => 'x' }) };
  assert.deepStrictEqual(Array.from(s.Contatos.primeirosNomes()), []);
});
