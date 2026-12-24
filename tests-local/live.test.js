// Ao vivo (18/12/2026): Live.js cria a sessão, executa só ferramentas de leitura e registra o custo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeSandbox } = require('./gas-shims');

function carregar(o) {
  o = o || {};
  const sb = makeSandbox({ props: Object.assign({ GEMINI_API_KEY: 'chave-teste' }, o.props || {}), fetch: o.fetch });
  const eventos = [], gastos = [], execs = [];
  sb.Utilities.formatDate = function (d, tz, f) { return /yyyy-MM-dd/.test(f) ? '2026-12-18' : 'sexta-feira, 18/12/2026 às 10:00'; };
  sb.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  sb.GastoIA = { esgotado: () => !!o.esgotado, registrar: (m, u, x) => gastos.push({ m, usd: x.usdDireto }) };
  sb.Jarvis = {
    _isOwner: () => true,
    registrarEvento: (e) => eventos.push(e),
    ehSoLeitura: (n) => /^(listar|ler|buscar|consultar|lembrarDe|status)/.test(n),
    liveDeclaracoes: (nomes) => [{ name: 'listarTarefas', description: 'Lista', parameters: { type: 'OBJECT', properties: { lista: { type: 'STRING' } } } }].filter(d => nomes.indexOf(d.name) !== -1),
    liveExecutar: (n, a) => { execs.push(n); return { status: 'success', itens: [] }; }
  };
  sb.Financas = { interpretar: (q) => /livre/.test(q) ? { tipo: 'livre_hoje' } : null, responder: () => 'Hoje você tem R$ 100,00 livres.' };
  vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Live.js'), 'utf8'), sb);
  return { sb, eventos, gastos, execs };
}

test('esquema do agente vira JSON Schema minúsculo e a busca do Google entra', () => {
  const { sb } = carregar();
  const f = sb.Live.ferramentas();
  const t = f.find(x => x.name === 'listarTarefas');
  assert.strictEqual(t.parameters.type, 'object');
  assert.strictEqual(t.parameters.properties.lista.type, 'string');
  assert.ok(f.some(x => x.type === 'google_search'));
  assert.ok(f.some(x => x.name === 'perguntarCaderneta'));
});

test('ferramenta fora da lista é recusada e não executa', () => {
  const { sb, execs } = carregar();
  const r = sb.Live.ferramenta('criarEventoCalendar', { titulo: 'x' }, 'dono@exemplo.com');
  assert.strictEqual(r.status, 'recusado');
  assert.strictEqual(execs.length, 0);
  sb.Live.ferramenta('listarTarefas', {}, 'dono@exemplo.com');
  assert.deepStrictEqual(execs, ['listarTarefas']);
});

test('caderneta responde pelo código; pergunta que ela não reconhece não vira número', () => {
  const { sb } = carregar();
  assert.match(sb.Live.ferramenta('perguntarCaderneta', { pergunta: 'quanto tenho livre' }).resposta, /R\$ 100,00/);
  const r = sb.Live.ferramenta('perguntarCaderneta', { pergunta: 'qual ação comprar' });
  assert.strictEqual(r.resposta, null);
  assert.match(r.aviso, /Não invente/);
});

test('interruptor, teto de gasto e limite diário barram o início sem chamar o Google', () => {
  const nada = () => { throw new Error('não devia chamar a rede'); };
  assert.match(carregar({ props: { LIVE_ATIVO: 'nao' }, fetch: nada }).sb.Live.iniciar({}).erro, /desligado/);
  assert.match(carregar({ esgotado: true, fetch: nada }).sb.Live.iniciar({}).erro, /teto/);
  const uso = JSON.stringify({ dia: '2026-12-18', seg: 3600, n: 3 });
  assert.match(carregar({ props: { LIVE_USO: uso }, fetch: nada }).sb.Live.iniciar({}).erro, /limite/);
});

test('início cria a interação em pt-BR, emite o token e não devolve a chave', () => {
  const chamadas = [];
  const { sb } = carregar({ fetch: (url, p) => {
    chamadas.push({ url, corpo: p.payload ? JSON.parse(p.payload) : null, chave: p.headers['x-goog-api-key'] });
    if (/auth_tokens$/.test(url)) return { body: { auth_token: 'auth_tokens/' + 'a'.repeat(64), expires_at: 'x' } };
    return { body: { id: 'int123' } };
  } });
  const r = sb.Live.iniciar({ modo: 'padrao', nome: 'Dono' });
  assert.ok(r.ok);
  assert.strictEqual(chamadas[0].corpo.model, 'gemini-live-1');
  assert.strictEqual(chamadas[0].corpo.store, false);
  assert.strictEqual(chamadas[0].corpo.generation_config.speech_config[0].language, 'pt-BR');
  assert.strictEqual(chamadas[0].corpo.generation_config.speech_config[0].voice, 'Iapetus');
  assert.ok(!JSON.stringify(r).includes('chave-teste'));
  assert.strictEqual(sb.Live.iniciar({ modo: 'duplex' }).modelo, 'gemini-live-duplex-1');
});

test('custo: Duplex por minuto com mínimo de 15 s; Live 1 pelo uso; encerrar soma o dia e o GastoIA', () => {
  const { sb, gastos } = carregar();
  assert.ok(Math.abs(sb.Live.custoUSD('gemini-live-duplex-1', 120, 0) - 0.18) < 1e-9);
  assert.ok(Math.abs(sb.Live.custoUSD('gemini-live-duplex-1', 5, 0) - 0.0225) < 1e-9);
  assert.ok(Math.abs(sb.Live.custoUSD('gemini-live-1', 60, 0, { total_input_tokens: 1e6, total_output_tokens: 0 }) - 3) < 1e-9);
  assert.ok(Math.abs(sb.Live.custoUSD('gemini-live-1', 60, 60) - 0.038) < 1e-9);
  sb.Live.encerrar({ modelo: 'gemini-live-1', segundos: 90 });
  assert.strictEqual(gastos.length, 1);
  assert.strictEqual(JSON.parse(sb.PropertiesService.getScriptProperties().getProperty('LIVE_USO')).seg, 90);
});

test('navegarPara é declarada para o modelo, mas o servidor nunca a executa (roda no aparelho)', () => {
  const { sb, execs } = carregar();
  assert.ok(sb.Live.ferramentas().some(x => x.name === 'navegarPara'));
  assert.strictEqual(sb.Live.ferramenta('navegarPara', { destino: 'Rua X' }).status, 'recusado');
  assert.strictEqual(execs.length, 0);
  assert.match(sb.Live.instrucoes('Dono'), /COMPARTILHAR/);
});

test('webrtc só abre canal para interação criada pelo iniciar e com oferta SDP', () => {
  const urls = [];
  const { sb } = carregar({ fetch: (url) => { urls.push(url);
    if (/auth_tokens$/.test(url)) return { body: { auth_token: 'auth_tokens/' + 'a'.repeat(64) } };
    if (/:webrtc$/.test(url)) return { body: { answer_sdp: 'v=0 resposta' } };
    return { body: { id: 'v1_InteracaoDeTeste123' } }; } });
  assert.match(sb.Live.webrtc('v1_OutraQualquer12345', 'v=0 x').erro, /desconhecida/);
  sb.Live.iniciar({});
  assert.match(sb.Live.webrtc('v1_InteracaoDeTeste123', 'nada').erro, /oferta/);
  const r = sb.Live.webrtc('v1_InteracaoDeTeste123', 'v=0 oferta');
  assert.ok(r.ok);
  assert.match(r.corpo, /answer_sdp/);
  assert.ok(urls.some(u => /v1_InteracaoDeTeste123:webrtc$/.test(u)));
});

test('Live premium enxuto (19/12): poucas ferramentas, respostas curtas, 1 min sem fala e 10 min por dia', () => {
  const { sb } = carregar({ fetch: (url) => /auth_tokens$/.test(url) ? { body: { auth_token: 'auth_tokens/' + 'a'.repeat(64) } } : { body: { id: 'v1_InteracaoDeTeste123' } } });
  const nomes = sb.Live.ferramentas().map(x => x.name).filter(Boolean);
  ['lerBiblia', 'consultarSaldoSwile', 'buscarConhecimento', 'lembrarDeConversas'].forEach(n => assert.ok(nomes.indexOf(n) === -1, n));
  assert.match(sb.Live.instrucoes('Dono'), /no máximo duas frases/);
  const r = sb.Live.iniciar({});
  assert.strictEqual(r.ociosoSeg, 60);
  assert.strictEqual(r.limiteSeg, 600);
  const uso = JSON.stringify({ dia: '2026-12-18', seg: 600, n: 2 });
  assert.match(carregar({ props: { LIVE_USO: uso }, fetch: () => { throw new Error('rede'); } }).sb.Live.iniciar({}).erro, /10 minutos/);
});

test('câmera por voz (23/12): o modelo recebe a ferramenta, a página a executa e o servidor recusa', () => {
  const { sb, execs } = carregar();
  const f = sb.Live.ferramentas().filter(x => x.name === 'cameraDoCelular')[0];
  assert.ok(f && f.parameters.properties.ligar.type === 'boolean');
  assert.match(sb.Live.instrucoes('Dono'), /cameraDoCelular/);
  assert.strictEqual(sb.Live.ferramenta('cameraDoCelular', { ligar: true }).status, 'recusado');
  assert.strictEqual(execs.length, 0);
  const html = require('fs').readFileSync(require('path').join(__dirname, '../android/app/src/main/assets/aovivo/index.html'), 'utf8');
  assert.match(html, /nome === "cameraDoCelular"/);
});

test('câmera no Econômico (23/12): o pedido vira foto, sem pegar outros assuntos', () => {
  const html = fs.readFileSync(path.join(__dirname, '../android/app/src/main/assets/aovivo/index.html'), 'utf8').replace(/\r/g, '');
  const pede = new Function(html.match(/function pedeCamera[\s\S]*?\n  \}/)[0] + ';return pedeCamera')();
  ['Ligue a câmera e me fale o que você está vendo', 'liga a câmera', 'o que você está vendo?', 'usa a câmera pra ver isso'].forEach(f => assert.ok(pede(f), f));
  ['desliga a câmera', 'abre o aplicativo da câmera', 'liga a lanterna', 'o que eu tenho hoje', 'O que aparece nesta foto que acabei de tirar?'].forEach(f => assert.ok(!pede(f), f));
});
