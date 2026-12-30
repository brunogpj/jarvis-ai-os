/**
 * Jarvis · Chat IA — Web App (Google Apps Script / HtmlService)
 * ------------------------------------------------------------------------------
 * Etapa 1: camada de UI (sidebar recolhível + chat IA) em neumorphism +
 * glassmorphism. Estrutura modular com include():
 *   Index.html  → estrutura (puxa Stylesheet.html e Javascript.html)
 *   Stylesheet.html → <style> com os design tokens
 *   Javascript.html → <script> com o comportamento da UI
 * O backend (banco Google != Sheets, IA, etc.) entra nas próximas etapas.
 */

/**
 * Ponto de entrada do Web App.
 * Usa createTemplateFromFile().evaluate() para PROCESSAR os scriptlets
 * <?!= include('...') ?> dentro do Index.html.
 */
/** Ponte para o painel interativo: o fetch() do painel era CROSS-ORIGIN (a pagina roda em
 *  script.googleusercontent.com e chamava script.google.com), e o GAS nao manda cabecalho CORS —
 *  a requisicao nao chegava. Com google.script.run a chamada e same-origin e devolve o resultado
 *  REAL, para o painel parar de anunciar sucesso que nao houve. */
function responderCallbackInterativo(id, botao, resposta, semAviso) {
  try {
    var out = doGet({ parameter: { action: 'callback_interativa', id: String(id || ''),
                                   botao: String(botao || ''), resposta: String(resposta || ''), semAviso: semAviso ? '1' : '' } });
    var txt = (out && out.getContent) ? out.getContent() : String(out);
    return { ok: !/^Erro|^N[aã]o entendi|^Digite os saldos/.test(txt), mensagem: txt };
  } catch (e) { return { ok: false, mensagem: 'Falha: ' + e.message }; }
}

function doGet(e) {
  // FALA PROATIVA (macro Falar v3): devolve o TEXTO guardado por Jarvis._controlarDispositivo('falar')
  // para o celular falar com o próprio TTS. Texto puro; vazio = nada a falar (id vencido ou inválido).
  if (e && e.parameter && e.parameter.action === 'fala_texto') {
    var txtOut = function (s) { return ContentService.createTextOutput(String(s || '')).setMimeType(ContentService.MimeType.TEXT); };
    if (!e.parameter.token || e.parameter.token !== PropertiesService.getScriptProperties().getProperty('VOICE_API_TOKEN')) return txtOut('');
    var idF = String(e.parameter.id || '');
    if (!/^f[a-z0-9]{6,20}$/.test(idF)) return txtOut('');
    try { return txtOut(CacheService.getScriptCache().get('fala_' + idF) || ''); } catch (eFt) { return txtOut(''); }
  }
  if (e && e.parameter && e.parameter.action === 'ler_debug') {
    var jsonOut = function (obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); };
    var tokDb = e.parameter.token;
    var pDb = PropertiesService.getScriptProperties();
    var vtDb = pDb.getProperty('VOICE_API_TOKEN');
    if (!tokDb || tokDb !== vtDb) return jsonOut({ ok: false, erro: 'não autorizado' });
    try {
      var telemetria = Firestore.listDocs('telemetria_dispositivo', 10);
      var eventos = Firestore.listDocs('agente_eventos', 30);
      return jsonOut({ telemetria: telemetria, eventos: eventos });
    } catch (errDb) {
      return jsonOut({ ok: false, erro: errDb.message });
    }
  }
  if (e && e.parameter && e.parameter.action === 'painel_interativa') {
    try {
      var id = e.parameter.id;
      var cbDoc = Firestore.getDoc('callbacks_interativos', id);
      if (!cbDoc) {
        return HtmlService.createHtmlOutput("<h3>Notificação expirada ou inválida.</h3>");
      }
      
      var template = HtmlService.createTemplateFromFile('PainelInterativo');
      template.id = id;
      template.titulo = cbDoc.titulo || 'Notificação';
      template.texto = cbDoc.texto || '';
      template.opcao1 = cbDoc.opcao1 || 'Sim';
      template.opcao2 = cbDoc.opcao2 || 'Não';
      template.tipo = cbDoc.tipo || 'conversa';
      template.respondido = cbDoc.respondido ? true : false;
      
      return template.evaluate()
        .setTitle(cbDoc.titulo || "Jarvis OS")
        .addMetaTag('viewport', 'width=device-width, initial-scale=1')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    } catch (errHtml) {
      return HtmlService.createHtmlOutput("<h3>Erro ao carregar o painel: " + errHtml.message + "</h3>");
    }
  }

  if (e && e.parameter && e.parameter.action === 'callback_interativa') {
    try {
      var id = e.parameter.id;
      var botao = e.parameter.botao; // '1', '2' ou 'texto'
      var resposta = e.parameter.resposta || ''; // se for input de texto
      
      var cbDoc = Firestore.getDoc('callbacks_interativos', id);
      if (!cbDoc) return ContentService.createTextOutput("Erro: Callback não encontrado").setMimeType(ContentService.MimeType.TEXT);
      if (cbDoc.respondido) return ContentService.createTextOutput("Erro: Callback já respondido").setMimeType(ContentService.MimeType.TEXT);
      
      cbDoc.respondido = true;
      Firestore.setDoc('callbacks_interativos', id, cbDoc);
      
      // SALDO: ele digita os dois valores no campo de texto do painel.
      if (cbDoc.tipo === 'saldo') {
        if (botao === '2') return ContentService.createTextOutput('Ok, depois então.').setMimeType(ContentService.MimeType.TEXT);
        if (botao !== 'texto') {
          // botão 1 não carrega valor — reabre para ele digitar, em vez de gravar lixo.
          cbDoc.respondido = false;
          try { Firestore.setDoc('callbacks_interativos', id, cbDoc); } catch (eR) {}
          return ContentService.createTextOutput('Digite os saldos no campo de texto (ex.: 700, 250) e toque em Enviar.').setMimeType(ContentService.MimeType.TEXT);
        }
        var lidoS = (typeof _finLerSaldoDeTexto === 'function') ? _finLerSaldoDeTexto(resposta) : null;
        if (!lidoS) {
          cbDoc.respondido = false;
          try { Firestore.setDoc('callbacks_interativos', id, cbDoc); } catch (eR2) {}
          return ContentService.createTextOutput('Não entendi o valor. Tente algo como "700, 250".').setMimeType(ContentService.MimeType.TEXT);
        }
        var rs = definirSaldoFinanceiro({ voucher: lidoS.voucher, mobilidade: lidoS.mobilidade, origem: 'recarga' });
        var txtOk = rs.ok
          ? ('Saldo registrado - voucher ' + (rs.saldo.voucher === null ? '(nao informado)' : ('R$ ' + rs.saldo.voucher.toFixed(2))) +
             ', mobilidade ' + (rs.saldo.mobilidade === null ? '(nao informado)' : ('R$ ' + rs.saldo.mobilidade.toFixed(2))) + '.')
          : ('Nao consegui gravar: ' + rs.erro);
        return ContentService.createTextOutput(txtOk).setMimeType(ContentService.MimeType.TEXT);
      }

      // Processa conforme o tipo
      if (cbDoc.tipo === 'conversa') {
        var textoResposta = "";
        if (botao === '1') textoResposta = cbDoc.opcao1;
        else if (botao === '2') textoResposta = cbDoc.opcao2;
        else textoResposta = resposta;
        
        // Simula a fala do usuário na conversa atual (chama ask)
        var respLLM = Jarvis.ask(cbDoc.emailUser, textoResposta, null, null, { interativo: true, conversaId: cbDoc.conversaId });
        
        // A resposta volta para o celular: ele acabou de tocar no botão e espera ouvir o retorno.
        // (Ia para o WhatsApp, fora do ar desde 10/07 — a resposta simplesmente sumia.)
        if (respLLM) { try { _avisarDono({ origem: 'interativa', titulo: '🤖 Jarvis', texto: respLLM, falar: respLLM }); } catch (eAv) {} }
        
        return ContentService.createTextOutput("Callback processado. Resposta enviada.").setMimeType(ContentService.MimeType.TEXT);
      } else {
        // Executa ação direta em segundo plano (Opção A)
        var logMsg = "[notificacao_interativa] Ação executada para o callback " + id + " (Botão: " + botao + ")";
        if (resposta) logMsg += " com resposta: " + resposta;
        
        if (typeof WikiMemoryService !== 'undefined') {
          WikiMemoryService.registrarNoLog(logMsg);
        } else {
          Logger.log(logMsg);
        }
        
        // Confirmação no celular (era WhatsApp, fora do ar desde 10/07).
        var escolhaStr = (botao === '1' ? cbDoc.opcao1 : (botao === '2' ? cbDoc.opcao2 : resposta));
        // Retorno vindo do APP (semAviso): a resposta já aparece na própria notificação; este aviso era uma 2ª notificação e 8 s a mais de espera pelo ack.
        if (e.parameter.semAviso !== '1') { try { _avisarDono({ origem: 'interativa', titulo: '✅ Ação executada', texto: cbDoc.texto + '\nEscolha: ' + escolhaStr }); } catch (eAv) {} }
        
        return ContentService.createTextOutput("Ação executada com sucesso.").setMimeType(ContentService.MimeType.TEXT);
      }
    } catch (errCb) {
      return ContentService.createTextOutput("Erro ao processar callback: " + errCb.message).setMimeType(ContentService.MimeType.TEXT);
    }
  }

  // Polling do TASKER (app de automação no celular): GET ?dispositivo=fila&token=DEVICE_API_TOKEN
  // → devolve os comandos pendentes em JSON e ESVAZIA a fila (entrega at-most-once).
  if (e && e.parameter && e.parameter.dispositivo === 'fila') {
    var jsonOut = function (obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); };
    var tok = PropertiesService.getScriptProperties().getProperty('DEVICE_API_TOKEN');
    if (!tok || e.parameter.token !== tok) return jsonOut({ ok: false, erro: 'não autorizado' });
    return jsonOut({ ok: true, comandos: _drainDeviceQueue() });
  }
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Jarvis · Assistente pessoal')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ===== Fila de comandos do DISPOSITIVO (Android via Tasker) =================================
 * O Jarvis ENFILEIRA comandos abstratos ({acao, args}); o Tasker no celular FAZ POLLING do /exec
 * (?dispositivo=fila) e executa a ação nativa. Fila em Script Property (DEVICE_QUEUE) + LockService.
 * ========================================================================================== */
function _enqueueDeviceCmd(acao, args) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(5000); } catch (e) {}
  try {
    var p = PropertiesService.getScriptProperties();
    var fila = []; try { fila = JSON.parse(p.getProperty('DEVICE_QUEUE') || '[]'); } catch (e2) { fila = []; }
    var cmd = { id: Utilities.getUuid().slice(0, 8), acao: String(acao || ''), args: args || {}, ts: Date.now() };
    fila.push(cmd);
    if (fila.length > 50) fila = fila.slice(-50);
    p.setProperty('DEVICE_QUEUE', JSON.stringify(fila));
    return cmd;
  } finally { try { lock.releaseLock(); } catch (e3) {} }
}
function _drainDeviceQueue() {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(5000); } catch (e) {}
  try {
    var p = PropertiesService.getScriptProperties();
    var fila = []; try { fila = JSON.parse(p.getProperty('DEVICE_QUEUE') || '[]'); } catch (e2) { fila = []; }
    if (fila.length) p.setProperty('DEVICE_QUEUE', '[]');
    return fila;
  } finally { try { lock.releaseLock(); } catch (e3) {} }
}
/** Diag: vê a fila de comandos do dispositivo SEM esvaziar. */
function verDeviceQueue() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('DEVICE_QUEUE') || '[]'); } catch (e) { return []; }
}
/** Configura a URL de webhook do MacroDroid (push direto pro celular). args:{url} ou string.
 *  O Jarvis passa a CHAMAR essa URL (com ?acao=...&hora=...) em controlarDispositivo. */
function configurarMacroDroid(args) {
  var url = (args && (args.url || args)) ? String(args.url || args).trim() : '';
  if (!/^https?:\/\//i.test(url)) return { ok: false, erro: 'Informe a URL do webhook do MacroDroid (https://...).' };
  PropertiesService.getScriptProperties().setProperty('MACRODROID_WEBHOOK_URL', url);
  Logger.log('✅ MACRODROID_WEBHOOK_URL configurada: ' + url);
  return { ok: true, url: url };
}

/** P7.4 · Gera/guarda o segredo do webhook do MacroDroid. O Jarvis passa a anexar &sig=<segredo>
 *  em todo disparo; no MacroDroid, crie uma Constraint em cada macro: Magic Text [sig] = <segredo>.
 *  Execute UMA VEZ no editor e guarde o valor (vai no passo a passo do MacroDroid). */
function configurarSegredoMacroDroid() {
  var s = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('MACRODROID_WEBHOOK_SECRET', s);
  Logger.log('✅ MACRODROID_WEBHOOK_SECRET gerado:\n' + s + '\n\nNo MacroDroid, em CADA macro (jarvis_falar, jarvis_alarme...),\nadicione uma Restrição (Constraint): Magic Text  [sig]  É igual a  ' + s);
  return { ok: true, segredo: s };
}

/** P7.4 · Gera/guarda o segredo do webhook do WhatsApp (Evolution). Depois, no painel da Evolution,
 *  acrescente ?wh=<segredo> ao final da URL do webhook. Sem isso, o endpoint aceita qualquer POST.
 *  args.segredo (opcional): usa um valor específico em vez de gerar — permite ativação SEM downtime
 *  (atualize a Evolution com o ?wh=<valor> ANTES de setar a property). */
function configurarSegredoWebhookWhatsApp(args) {
  var s = (args && args.segredo) ? String(args.segredo) : Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('WHATSAPP_WEBHOOK_SECRET', s);
  var url = '';
  try { url = ScriptApp.getService().getUrl().replace(/\/dev$/, '/exec'); } catch (e) {}
  Logger.log('✅ WHATSAPP_WEBHOOK_SECRET gerado:\n' + s + '\n\nNa Evolution, configure a URL do webhook como:\n' + (url || '<SUA_URL_/exec>') + '?wh=' + s);
  return { ok: true, segredo: s, exemploUrl: (url || '<SUA_URL_/exec>') + '?wh=' + s };
}

/** Dispara uma FALA REAL no celular (sintetiza + empurra pro MacroDroid). Para testar volume pelo
 *  dispatcher sem digitar no chat. args:{texto}. */
function testarFalaCelular(args) {
  var texto = (args && (args.texto || (typeof args === 'string' ? args : ''))) || 'Teste de áudio do Jarvis no seu celular.';
  var voz = args && args.voz ? String(args.voz) : null;
  if (typeof Jarvis === 'undefined' || !Jarvis.controlarDispositivo) return { ok: false, erro: 'Jarvis.controlarDispositivo indisponível.' };
  var r = Jarvis.controlarDispositivo({ acao: 'falar', texto: texto, voz: voz });
  return { ok: !!(r && r.status === 'success'), texto: texto, voz: voz, resultado: r };
}

/** TESTE da DISCRIÇÃO: roda o fluxo REAL do aviso de contato (analisa o assunto, decide voz por gênero
 *  e modo discreto p/ assunto sensível). args:{de, texto, numero?, tipoMidia?}. Toca no celular E
 *  retorna o que foi decidido. */
function testarAvisoContato(args) {
  args = args || {};
  var de = String(args.de || args.nome || 'Contato Teste');
  var texto = String(args.texto || '');
  var numero = String(args.numero || '');
  var tipoMidia = String(args.tipoMidia || '');
  _FALA_FEITA = false;
  _avisarContatoNoCelular(de, texto, tipoMidia, numero);   // fluxo REAL (pode falar no celular)
  var aval = _avaliarSensibilidade(texto, de);
  var sensivel = aval.sensivel;
  var p = PropertiesService.getScriptProperties();
  var ignorado = _contatoNaLista(p.getProperty('FALA_CONTATO_IGNORAR'), de, numero);
  var discreto = ignorado ? false : ((tipoMidia === 'imagem') || _contatoNaLista(p.getProperty('FALA_CONTATO_DISCRETO'), de, numero) || sensivel);
  var g = _generoPorNome(de);
  return {
    ok: true, de: de,
    decisao: ignorado ? 'IGNORADO (sem aviso)' : (discreto ? 'DISCRETO (não lê o conteúdo)' : 'NORMAL (lê o conteúdo)'),
    assuntoSensivel: sensivel,
    // A análise do JEV vai CRUA no diagnóstico: probabilidade, limiar e quem decidiu.
    analise: { probabilidade: aval.prob, limiar: aval.limiar, decididoPor: aval.via,
               modelo: aval.model || null, ms: aval.ms, erro: aval.erro || null },
    genero: g === 'f' ? 'feminino' : (g === 'm' ? 'masculino' : 'indefinido'),
    voz: (g === 'f') ? 'pt-BR-Chirp3-HD-Sulafat' : 'pt-BR-Chirp3-HD-Enceladus'
  };
}

/** DIAGNÓSTICO: a People API responde? quantos contatos? amostra (nome + últimos 4 dígitos, mascarado). */
function diagContatos() {
  try {
    if (typeof Contatos === 'undefined' || !Contatos.listar) return { ok: false, erro: 'Módulo Contatos ausente.' };
    var lista = Contatos.listar(8);
    return {
      ok: true, total_amostra: lista.length,
      amostra: lista.map(function (c) {
        return { nome: c.nome, tel_final: (c.telefones[0] || '').replace(/\D/g, '').slice(-4), formato: c.telefones[0] || '' };
      })
    };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** DIAGNÓSTICO: dado um número, mostra o nome SALVO (Google Contatos), o gênero detectado e a voz que
 *  seria usada no aviso. args:{numero}. Valida a cadeia nome→gênero→voz com um contato real. */
function testarContatoFala(args) {
  var numero = String((args && (args.numero || args)) || '').replace(/\D/g, '');
  if (numero.length < 6) return { ok: false, erro: 'Informe um número válido (com DDD).' };
  var nome = '';
  try { nome = (typeof Contatos !== 'undefined' && Contatos.nomeDe) ? Contatos.nomeDe(numero) : ''; } catch (e) { return { ok: false, erro: 'People API: ' + e.message }; }
  var g = _generoPorNome(nome || '');
  return {
    ok: true, numero: numero,
    nomeSalvo: nome || '(não encontrado no Google Contatos)',
    genero: g === 'f' ? 'feminino' : (g === 'm' ? 'masculino' : 'indefinido'),
    voz: (g === 'f') ? 'pt-BR-Chirp3-HD-Sulafat' : 'pt-BR-Chirp3-HD-Enceladus'
  };
}

/** Diag: mostra PARA QUAL pasta do Drive o Jarvis aponta (wiki/raw) + lista a raw. Diagnostica
 *  o desync local↔Drive (se o wiki do Drive tem poucas sources, o local não foi sincronizado). */
function diagRaw() {
  var p = PropertiesService.getScriptProperties();
  var info = { WIKI_DRIVE_ID: p.getProperty('WIKI_DRIVE_ID'), RAW_DRIVE_ID: p.getProperty('RAW_DRIVE_ID'), BASE_CONHECIMENTO_DRIVE_ID: p.getProperty('BASE_CONHECIMENTO_DRIVE_ID') };
  try { var wf = DriveApp.getFolderById(info.WIKI_DRIVE_ID); info.wiki_nome = wf.getName(); var par = wf.getParents(); if (par.hasNext()) { var pp = par.next(); info.wiki_pai = pp.getName(); info.wiki_pai_id = pp.getId(); } } catch (e) { info.wiki_erro = e.message; }
  try { var rf = DriveApp.getFolderById(info.RAW_DRIVE_ID); info.raw_nome = rf.getName(); var rpar = rf.getParents(); info.raw_pai = rpar.hasNext() ? rpar.next().getName() : '(sem pai)'; } catch (e) { info.raw_erro = e.message; }
  try { info.lista = (typeof WikiMemoryService !== 'undefined' && WikiMemoryService.listarRaw) ? WikiMemoryService.listarRaw({}) : null; } catch (e) { info.lista_erro = e.message; }
  return info;
}

/** Diag: estado do índice semântico — páginas/trechos JÁ vetorizados vs total de .md no wiki do Drive. */
function diagIndice() {
  var out = { indexado: null, total_md_no_wiki: null };
  try { if (typeof Semantica !== 'undefined' && Semantica.status) out.indexado = Semantica.status(); } catch (e) { out.indexado_erro = e.message; }
  try {
    var rootId = PropertiesService.getScriptProperties().getProperty('WIKI_DRIVE_ID'), n = 0;
    (function walk(folder) {
      var fs = folder.getFiles(); while (fs.hasNext()) { var f = fs.next(); if (/\.md$/i.test(f.getName())) n++; }
      var subs = folder.getFolders(); while (subs.hasNext()) { var sf = subs.next(); if (/^raw$/i.test(sf.getName())) continue; walk(sf); }
    })(DriveApp.getFolderById(rootId));
    out.total_md_no_wiki = n;
  } catch (e) { out.total_erro = e.message; }
  if (out.indexado && out.total_md_no_wiki != null) out.faltam = Math.max(0, out.total_md_no_wiki - (out.indexado.paginas || 0));
  return out;
}

/** Captura um conhecimento no SEGUNDO CÉREBRO (pelo dispatcher). args:{fonte, tema?}. */
function testarCaptura(args) { return (typeof Jarvis !== 'undefined' && Jarvis.capturarConhecimento) ? Jarvis.capturarConhecimento(args || {}) : { status: 'error', erro: 'indisponível' }; }

/** Reposiciona o briefing p/ X min antes do ponto de entrada do turno vigente. args {turno?}. */
function reposicionarBriefing(args) {
  if (typeof AlertasVoz === 'undefined' || !AlertasVoz.reposicionarBriefing) return { ok: false, erro: 'AlertasVoz indisponível.' };
  return AlertasVoz.reposicionarBriefing(args && args.turno);
}

/** Cria/lista/cancela ALERTAS DE VOZ no celular (pelo dispatcher). */
function criarAlertaVoz(args)    { return (typeof AlertasVoz !== 'undefined') ? AlertasVoz.criar(args || {}) : { ok: false, erro: 'AlertasVoz indisponível.' }; }   // args.tag define o papel (ponto/briefing/briefing_manha/briefing_noite)
function listarAlertasVoz()      { return (typeof AlertasVoz !== 'undefined') ? AlertasVoz.listar() : []; }
function cancelarAlertaVoz(args) { return (typeof AlertasVoz !== 'undefined') ? AlertasVoz.cancelar(args && (args.alerta || args.id || args)) : { ok: false }; }
/** Define o turno (manha|tarde): limpa os alertas de ponto antigos e cria os 4 do turno. */
function definirTurnoTrabalho(args) { return (typeof AlertasVoz !== 'undefined' && AlertasVoz.definirTurno) ? AlertasVoz.definirTurno(args && (args.turno || args)) : { ok: false, erro: 'AlertasVoz indisponível.' }; }

/** Liga/desliga o aviso falado no Android quando um contato manda mensagem. args:{estado:'on'|'off'}. */
function configurarAvisoContato(args) {
  var estado = String((args && (args.estado || args)) || '').toLowerCase();
  if (estado !== 'on' && estado !== 'off') return { ok: false, erro: "Informe estado: 'on' ou 'off'." };
  PropertiesService.getScriptProperties().setProperty('FALA_AVISA_CONTATO', estado);
  return { ok: true, FALA_AVISA_CONTATO: estado };
}

/** Configura as listas de contatos do aviso falado. args (todos opcionais, CSV "Nome, 5511...; Outro"):
 *  - ignorar:  contatos que NÃO geram aviso (silêncio total)
 *  - discreto: contatos cujo aviso NÃO lê o conteúdo (só "Fulano te enviou uma mensagem")
 *  - fem:      contatos do gênero feminino (voz Sulafat) — força quando a heurística erra
 *  - sensivel: palavras-extra de assunto sensível (também ativam o modo discreto)
 *  Passe a string vazia "" para LIMPAR uma lista. */
function configurarContatosFala(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  var mapa = { ignorar: 'FALA_CONTATO_IGNORAR', discreto: 'FALA_CONTATO_DISCRETO', fem: 'FALA_CONTATO_FEM', sensivel: 'FALA_ASSUNTO_SENSIVEL' };
  var out = {};
  Object.keys(mapa).forEach(function (k) {
    if (args[k] !== undefined && args[k] !== null) { p.setProperty(mapa[k], String(args[k])); }
    out[mapa[k]] = p.getProperty(mapa[k]) || '';
  });
  return { ok: true, listas: out };
}

/** DIAGNÓSTICO de volume: sintetiza a MESMA frase em WAV (PCM16) com ganho 0 e 16 dB e mede o pico.
 *  Diz se o Chirp3 aplica volumeGainDb (pico maior em 16) e quão perto do talo a fonte está (picoDbFS). */
function diagVolumeFala() {
  function medir(db) {
    var r = Voz.sintetizar('Teste de volume, um, dois, três.', { formato: 'wav', volume: db });
    if (r.status !== 'success') return { erro: r.erro };
    var b = Utilities.base64Decode(r.base64);
    var max = 0, n = b.length, soma = 0, cnt = 0;
    for (var i = 44; i + 1 < n; i += 2) {
      var s = ((b[i + 1] << 8) | (b[i] & 0xff)); if (s >= 32768) s -= 65536;
      var a = s < 0 ? -s : s; if (a > max) max = a;
      soma += s * s; cnt++;
    }
    var rms = cnt ? Math.sqrt(soma / cnt) : 0;
    return {
      db: db, amostras: cnt,
      picoDbFS: Number((20 * Math.log(Math.max(1, max) / 32768) / Math.LN10).toFixed(2)),
      rmsDbFS: Number((20 * Math.log(Math.max(1, rms) / 32768) / Math.LN10).toFixed(2)),
      ganhoAteOTopo: Number((20 * Math.log(32768 / Math.max(1, max) / Math.LN10) / 1).toFixed(2))
    };
  }
  var voz = Voz.temChave() ? (PropertiesService.getScriptProperties().getProperty('TTS_VOICE') || 'pt-BR-Chirp3-HD-Enceladus') : '(sem SA)';
  return { voz: voz, ganho0: medir(0) };
}

/** Teste MÍNIMO (≈5 tokens) que mostra qual TIER/modelo respondeu — confirma o free tier funcionando. */
function pingGemini() {
  try {
    var r = Gemini.gerar({ contents: [{ role: 'user', parts: [{ text: 'responda apenas: ok' }] }], generationConfig: { maxOutputTokens: 5, temperature: 0 } });
    var txt = ''; try { txt = r.json.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join(''); } catch (e) {}
    return { ok: true, tier: r.tier, model: r.model, resposta: String(txt).substring(0, 40) };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** 💰 MODO ECONOMIA — força o Gemini a usar o FREE TIER primeiro e desliga o que gasta token à toa.
 *  Corrige o gasto na API paga: free_first + gemini-3.5-flash-lite (free) + thinking/crítico/prefetch OFF. */
function modoEconomiaGemini() {
  var p = PropertiesService.getScriptProperties();
  var chaves = ['GEMINI_FREE_ONLY', 'GEMINI_ORDER', 'GEMINI_MODEL', 'GEMINI_MODEL_FALLBACK', 'GEMINI_THINKING', 'CRITIC_ENABLED', 'RAG_PREFETCH'];
  var antes = {}; chaves.forEach(function (k) { antes[k] = p.getProperty(k); });
  p.setProperty('GEMINI_FREE_ONLY', 'true');             // 💯 100% FREE — chave paga EXCLUÍDA de tudo
  p.setProperty('GEMINI_ORDER', 'free_first');
  p.setProperty('GEMINI_MODEL', 'gemini-3.5-flash-lite');  // 18/12: o 2.5-flash foi aposentado (redirecionava para este)
  p.setProperty('GEMINI_MODEL_FALLBACK', 'gemini-3.1-flash-lite');
  p.setProperty('GEMINI_THINKING', 'off');               // sem reasoning extra (corta tokens de saída)
  p.setProperty('CRITIC_ENABLED', 'false');              // sem a chamada extra do revisor
  p.setProperty('RAG_PREFETCH', 'false');                // sem prefetch preditivo (chamadas extras)
  var depois = {}; chaves.forEach(function (k) { depois[k] = p.getProperty(k); });
  return { ok: true, antes: antes, depois: depois,
    nota: '100% FREE: a chave de faturamento foi EXCLUÍDA de TODAS as chamadas (chat, embeddings/RAG, grounding, url_context, imagem). Usa as 2 chaves free. Custo na API paga = R$0. Reative com permitirFaturamentoGemini quando puder.' };
}

/** Religa (ou desliga) o uso da chave de FATURAMENTO como último recurso. args:{ativar:true|false}. */
function permitirFaturamentoGemini(args) {
  var ativar = !!(args && (args.ativar === true || String(args.ativar || args).toLowerCase() === 'true'));
  PropertiesService.getScriptProperties().setProperty('GEMINI_FREE_ONLY', ativar ? 'false' : 'true');
  return { ok: true, freeOnly: !ativar, nota: ativar ? 'Faturamento RELIGADO como último recurso (free continua primeiro; teto do AI Studio te protege).' : '100% FREE: faturamento desligado.' };
}

/** Ajusta o ganho de volume da fala no celular (volumeGainDb do Cloud TTS) sem deploy.
 *  args:{db} entre -96 e 16. Ex.: 16 = mais alto possível na fonte. */
function configurarFalaVolume(args) {
  var db = Number(args && (args.db != null ? args.db : args));
  if (!isFinite(db)) return { ok: false, erro: 'Informe db (número entre -96 e 16).' };
  db = Math.max(-96, Math.min(16, db));
  PropertiesService.getScriptProperties().setProperty('FALA_VOLUME_DB', String(db));
  Logger.log('✅ FALA_VOLUME_DB = ' + db);
  return { ok: true, db: db };
}

/** Garante o arquivo de voz no Drive (ID estável) e devolve a URL FIXA de download p/ colar na macro
 *  "Jarvis Falar" do MacroDroid. args:{texto?} — texto é só p/ gerar o áudio de teste. */
function obterUrlFala(args) {
  var texto = (args && (args.texto || (typeof args === 'string' ? args : ''))) || 'Voz do Jarvis configurada com sucesso.';
  if (typeof Jarvis === 'undefined' || !Jarvis.prepararVozCelular) return { ok: false, erro: 'Jarvis.prepararVozCelular indisponível.' };
  var r = Jarvis.prepararVozCelular(texto);
  if (!r.ok) return { ok: false, erro: r.erro };
  Logger.log('✅ URL FIXA da fala (cole na macro): ' + r.url);
  return { ok: true, id: r.id, url: r.url, dica: 'Cole esta URL na ação "Requisição HTTP" da macro Jarvis Falar.' };
}

/** Gera o DEVICE_API_TOKEN (polling do Tasker). Execute UMA VEZ no editor e guarde. */
function configurarDeviceToken() {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('DEVICE_API_TOKEN', token);
  Logger.log('✅ DEVICE_API_TOKEN gerado:\n' + token + '\n\nNo Tasker, GET → /exec?dispositivo=fila&token=' + token);
  return token;
}

/**
 * Inclui o conteúdo de outro arquivo HTML no template (CSS/JS modular).
 * Aceita o nome com ou sem ".html" (ex.: include('Stylesheet.html')
 * ou include('Stylesheet') funcionam igual).
 *
 * @param {string} filename Nome do arquivo HTML do projeto.
 * @return {string} Conteúdo bruto do arquivo, para injeção no template.
 */
function include(filename) {
  var name = String(filename).replace(/\.html$/i, '');
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/**
 * Stub do endpoint de IA chamado pelo frontend via google.script.run.askIA().
 * Substitua o corpo pela integração real (Gemini, etc.) na etapa de backend.
 *
 * @param {string} mensagem Texto enviado pelo usuário.
 * @param {string} token Token de sessão (validado no servidor).
 * @return {string} Resposta da IA.
 */
// DEGRADAÇÃO GRACIOSA: traduz falhas de dependência (plataforma) em aviso CLARO + o que ainda funciona,
// em vez de erro técnico cru. (Inspirado na tese de "dependência de plataformas" — LABCOM 2026.)
function _erroAmigavel(msg) {
  msg = String(msg || '');
  if (/spending cap|quota|RESOURCE_EXHAUSTED|\b429\b/i.test(msg)) {
    return '⚠️ Estou sem cota do Gemini no momento (teto de gasto mensal atingido) — a parte de IA/conversa está temporariamente indisponível.\n\n' +
      '✅ Seguem funcionando (não usam IA): Gmail, Agenda/Calendar, Tarefas, Contatos, Drive, WhatsApp (enviar/agendar/localização/contato), leitura/monitor de páginas e geração de áudio.\n\n' +
      'Para reativar a IA: ajuste o teto em https://ai.studio/spend (ou aguarde o reset mensal).';
  }
  if (/Firestore/i.test(msg)) return '⚠️ Tive um problema ao acessar o banco de dados (Firestore) agora. Tente novamente em instantes.';
  if (/Text-to-Speech|\bTTS\b|service account/i.test(msg)) return '⚠️ A síntese de voz está indisponível agora (credencial/serviço de voz). O texto continua funcionando normalmente.';
  if (/Evolution|sendText|webhook|instância/i.test(msg)) return '⚠️ A conexão com o WhatsApp (Evolution) falhou agora. Verifique se a instância está conectada no painel.';
  return '⚠️ Tive um problema ao processar isto: ' + msg.substring(0, 300);
}

/**
 * Subagente CRÍTICO (generator-critic, porta do Antigravity). OPT-IN: só roda com a Script
 * Property CRITIC_ENABLED=true (custa 1 chamada Gemini extra por mensagem). Não re-executa a
 * cadeia em caso de reprovação — apenas sinaliza baixa confiança ao usuário (economia de cota).
 */
function _aplicarCritico(pergunta, resposta) {
  var p = PropertiesService.getScriptProperties();
  if ((p.getProperty('CRITIC_ENABLED') || '').toLowerCase() !== 'true') return resposta;
  var txt = String(resposta || '');
  // Não critica erros/avisos/pedidos de confirmação (nada a validar neles).
  if (!txt || /^(⚠️|🔁|🔐)/.test(txt)) return resposta;
  try {
    var data = Gemini.gerar({
      contents: [{ role: 'user', parts: [{ text:
        'Você é um REVISOR rigoroso de respostas de assistente.\nPergunta do usuário: "' + String(pergunta || '').substring(0, 500) +
        '"\nResposta do assistente: "' + txt.substring(0, 1500) +
        '"\nA resposta afirma ter EXECUTADO alguma ação sem evidência, se contradiz ou inventa fato verificável?' }] }],
      // Structured output: o modelo retorna JSON conforme o schema (sem regex frágil).
      generationConfig: {
        temperature: 0, maxOutputTokens: 120,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: { aprovado: { type: 'BOOLEAN' }, critica: { type: 'STRING' } },
          required: ['aprovado', 'critica']
        }
      }
    }).json;
    var cand = data && data.candidates && data.candidates[0];
    var out = (cand && cand.content && cand.content.parts ? cand.content.parts.map(function (pt) { return pt.text || ''; }).join('') : '');
    var v = null;
    try { v = JSON.parse(out); }                                  // schema-first (limpo)
    catch (e0) { var m = out.match(/\{[\s\S]*\}/); v = m ? JSON.parse(m[0]) : null; } // fallback regex
    if (v && v.aprovado === false && v.critica) {
      return txt + '\n\n⚠️ _Verificação automática: ' + String(v.critica).substring(0, 200) + '_';
    }
  } catch (e) {}
  return resposta;
}

/**
 * MODO RESERVA: quando o Gemini está sem cota, responde conversacionalmente por um
 * provedor alternativo (Anthropic/NVIDIA — Gemini.gerarTextoFallback), SEM ferramentas.
 * @return {string|null} resposta reserva, ou null (sem provedor/erro → cai no _erroAmigavel).
 */
/** Detecta erro de cota/indisponibilidade do Gemini. */
function _ehErroCota(erroMsg) {
  return /spending cap|quota|RESOURCE_EXHAUSTED|\b429\b|indispon[íi]vel em todas/i.test(String(erroMsg || ''));
}

/**
 * MODO DIRETO — responde LEITURAS determinísticas (e-mails/agenda/tarefas/autorizações/agendadas/
 * monitores) com chamadas NATIVAS do Google, SEM nenhuma LLM → custo zero de cota e funciona mesmo
 * com o Gemini esgotado. Só para o DONO (dados pessoais). Não intercepta pedidos que exigem
 * raciocínio/redação (resuma/analise/escreva) nem criação/envio — esses seguem para o agente.
 * @return {string|null} resposta pronta, ou null (deixa o fluxo normal seguir).
 */
// Flag por EXECUÇÃO (reinicia a cada doGet/doPost): true quando uma fala já foi empurrada ao celular
// nesta execução. Impede que o pós-passo do handler toque o áudio em dobro (ex.: agente já falou).
var _FALA_FEITA = false;

// A mensagem é um comando de FALA NO CELULAR? (verbo de fala + marcador de aparelho/voz).
function _temComandoFala(mensagem) {
  var low = String(mensagem || '').toLowerCase();
  var temVerbo = /\b(fala|fale|falar|diz|diga|dizer|anuncia|anuncie|anunciar|narra|narre)\b/.test(low);
  var temMarcador = /(no (meu )?(celular|aparelho|telefone|android)|\bandroid\b|em voz alta|\bvoz alta\b)/.test(low);
  return temVerbo && temMarcador;
}

// Prepara um texto de resposta para TTS: tira markdown/links/urls/código e limita o tamanho.
function _prepararTextoFala(s) {
  return String(s || '')
    .replace(/```[\s\S]*?```/g, ' ')        // blocos de código
    .replace(/\[([^\]]*?)\]\([^)]*?\)/g, '$1') // [texto](link) → texto
    // PLACEHOLDER NÃO SUBSTITUÍDO — some antes de virar áudio. Duas origens, mesmo sintoma:
    // magic text do MacroDroid que não existe ([Notícia do dia], {not_text}) e rótulo que o
    // modelo devolve quando não conseguiu preencher a seção. Nos dois casos o aparelho lia o
    // RÓTULO em voz alta — soa como defeito. Só pega rótulo curto e de uma linha, para não
    // comer texto legítimo. Roda DEPOIS do link markdown, senão engoliria o [texto](link).
    .replace(/[\[\{]\s*[^\]\}\n]{1,60}\s*[\]\}]/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')         // urls soltas
    .replace(/[*_`#>~|]/g, ' ')              // marcadores markdown
    .replace(/\s+/g, ' ').trim()
    .substring(0, 3000);
}

// PÓS-PASSO (chat e WhatsApp): se o dono pediu fala no celular e ainda não falamos nesta execução,
// fala a RESPOSTA no celular — independente de o LLM ter chamado a tool (garante o disparo).
function _falarRespostaNoCelular(mensagemUsuario, respostaTexto, isOwner) {
  try {
    if (!isOwner || _FALA_FEITA) return;
    if (!_temComandoFala(mensagemUsuario)) return;
    var texto = _prepararTextoFala(respostaTexto);
    if (!texto) return;
    if (typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
      Jarvis.controlarDispositivo({ acao: 'falar', texto: texto });
    }
  } catch (e) {}
}

// AVISO FALADO de contato: quando um contato (não-dono) manda mensagem no WhatsApp, anuncia em voz
// alta no Android do dono ("Nova mensagem no WhatsApp. Fulano disse: ..."). Liga/desliga via Script
// Property FALA_AVISA_CONTATO (on|off, padrão on). Reusa o mesmo caminho de fala (jarvis_falar).
function _avisarContatoNoCelular(de, texto, tipoMidia, numero) {
  try {
    var p = PropertiesService.getScriptProperties();
    if ((p.getProperty('FALA_AVISA_CONTATO') || 'on').toLowerCase() === 'off') return;
    if (_FALA_FEITA || typeof Jarvis === 'undefined' || !Jarvis.controlarDispositivo) return;
    var nome = String(de || 'Um contato').trim();
    // 1) IGNORADOS: contatos que NÃO geram aviso falado (por nome ou número). Privacidade.
    if (_contatoNaLista(p.getProperty('FALA_CONTATO_IGNORAR'), nome, numero)) return;
    // 2) VOZ por gênero: feminino → Sulafat; masculino/indefinido → Enceladus (padrão).
    var fem = (_contatoNaLista(p.getProperty('FALA_CONTATO_FEM'), nome, numero)) || (_generoPorNome(nome) === 'f');
    var voz = fem ? 'pt-BR-Chirp3-HD-Sulafat' : 'pt-BR-Chirp3-HD-Enceladus';
    // 3) DISCRETO/SENSÍVEL: contato marcado como discreto OU assunto sensível → anuncia só QUEM mandou,
    //    sem expor o conteúdo em voz alta (segurança: não vaza o assunto em ambiente público).
    // IMAGEM = sempre discreto (pode ser foto íntima/sensível) — anuncia neutro, sem revelar que é foto.
    // Imagem e contato-marcado são decisões de POLÍTICA e não custam rede — testados primeiro,
    // em curto-circuito. Só o que sobra vira pergunta ao JEV (uma só, com remetente + texto juntos:
    // o nome e a mensagem se explicam mutuamente e separá-los perderia essa relação).
    var discreto = (tipoMidia === 'imagem')
      || _contatoNaLista(p.getProperty('FALA_CONTATO_DISCRETO'), nome, numero)
      || _avaliarSensibilidade(texto, nome).sensivel;
    var corpo;
    if (discreto) corpo = 'te enviou uma mensagem.';
    else if (tipoMidia === 'audio') corpo = 'enviou um áudio.';
    else { var t = _prepararTextoFala(texto); corpo = t ? ('disse: ' + t) : 'enviou uma mensagem.'; }
    Jarvis.controlarDispositivo({ acao: 'falar', texto: ('Nova mensagem no WhatsApp. ' + nome + ' ' + corpo).substring(0, 600), voz: voz });
  } catch (e) {}
}

// BÍBLIA FALADA: busca o texto do versículo (tradução Almeida, domínio público) na bible-api.com.
// apiRef no formato "MAT+6:7" (código USFM ou nome PT + cap:versículo). Retorna { ok, ref, texto }.
/* Deep-link do YouVersion COM a versão. Sem `&version=`, o app abre na última versão usada — que
 * no aparelho do dono era a NIV, em inglês (verificado por adb: badge "NIV", "Galatians 5").
 * IDs confirmados no aparelho: 212 = ARC (Almeida Revista e Corrigida) · 129 = NVI. O padrão é a
 * Almeida para bater com a Bíblia FALADA, que já lê Almeida (bible-api translation=almeida).
 * Trocável por Script Property BIBLIA_VERSAO. */
function _youversionUrl(usfm) {
  var v = String(PropertiesService.getScriptProperties().getProperty('BIBLIA_VERSAO') || '212').trim();
  return 'youversion://bible?reference=' + usfm + (v ? ('&version=' + encodeURIComponent(v)) : '');
}


/**
 * Texto livre → referência bíblica. Fonte ÚNICA: a cadeia de voz e o diagVoiceParse chamam
 * esta função. Antes havia duas cópias da regex e elas divergiram — o diag dizia "não
 * interpretado" para frases que a cadeia real entendia.
 * Devolve { usfm, code, cap, ver, ref, falar } ou null.
 */
function _interpretarBiblia(msgVoz) {
  var LIV = { 'genesis':'GEN','exodo':'EXO','levitico':'LEV','numeros':'NUM','deuteronomio':'DEU','josue':'JOS','juizes':'JDG','rute':'RUT','1 samuel':'1SA','2 samuel':'2SA','1 reis':'1KI','2 reis':'2KI','1 cronicas':'1CH','2 cronicas':'2CH','esdras':'EZR','neemias':'NEH','ester':'EST','jo':'JOB','job':'JOB','salmo':'PSA','salmos':'PSA','proverbios':'PRO','eclesiastes':'ECC','canticos':'SNG','cantares':'SNG','isaias':'ISA','jeremias':'JER','lamentacoes':'LAM','ezequiel':'EZK','daniel':'DAN','oseias':'HOS','joel':'JOL','amos':'AMO','obadias':'OBA','jonas':'JON','miqueias':'MIC','naum':'NAM','habacuque':'HAB','sofonias':'ZEP','ageu':'HAG','zacarias':'ZEC','malaquias':'MAL','mateus':'MAT','marcos':'MRK','lucas':'LUK','joao':'JHN','atos':'ACT','romanos':'ROM','1 corintios':'1CO','2 corintios':'2CO','galatas':'GAL','efesios':'EPH','filipenses':'PHP','colossenses':'COL','1 tessalonicenses':'1TH','2 tessalonicenses':'2TH','1 timoteo':'1TI','2 timoteo':'2TI','tito':'TIT','filemom':'PHM','hebreus':'HEB','tiago':'JAS','1 pedro':'1PE','2 pedro':'2PE','1 joao':'1JN','2 joao':'2JN','3 joao':'3JN','judas':'JUD','apocalipse':'REV' };
  // A referência pode vir em TRÊS granularidades. Antes só a primeira era aceita, então
  // "abra a bíblia em Gálatas" não casava e caía no LLM, que respondia sem abrir nada.
  //   (a) livro cap:vers → GAL.5.22   (b) livro cap → GAL.5   (c) só o livro → GAL.1
  var temPalavra = /b[íi]blia|vers[íi]culo/i.test(msgVoz);
  if (!temPalavra && !/\b\d{1,3}\s*[:]\s*\d{1,3}\b/.test(msgVoz)) return null;
  var s = msgVoz.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Intenção de OUVIR o versículo (Jarvis LÊ em voz alta) vs. só ABRIR no YouVersion.
  // Testa sobre o texto SEM acento (s) com padrões ASCII — robusto a encoding do 'í'/'ã'.
  var querFalar = /(biblia\s+falada|versiculo\s+falad|\b(?:leia|ler|recite|recita|declare|narre|declama|declame)\b|\bfal[ae]\b[^.]*\b(?:versiculo|biblia)\b)/.test(s);
  var ORD = { primeiro: '1', segundo: '2', terceiro: '3' };
  function achar(pre, nome) {
    var p = pre ? ((ORD[pre] || pre) + ' ') : '';
    return { code: LIV[(p + nome).trim()] || LIV[nome], nome: (p + nome).trim() };
  }
  function titulo(n) { return n.replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }

  // Varre TODOS os matches até um que resolva um livro de verdade. Pegar só o primeiro
  // quebrava "bíblia em 1 Coríntios 13": o match mais à esquerda é "em 1", que não é livro,
  // e a busca parava ali — devolvendo o capítulo 1 em vez do 13.
  function primeiroValido(re, comVerso) {
    var mm;
    while ((mm = re.exec(s)) !== null) {
      var r = achar(mm[1], mm[2]);
      // "bíblia em 1 Coríntios 13": o "1" foi engolido como CAPÍTULO pelo match anterior
      // ("em 1"), então aqui sobra só "corintios", que não é chave. Recupera o ordinal
      // olhando o texto imediatamente antes do nome do livro.
      if (!r.code) {
        var antes = s.slice(0, mm.index + mm[0].indexOf(mm[2]));
        var ord = antes.match(/([123])\s+$/);
        if (ord) r = achar(ord[1], mm[2]);
      }
      if (!r.code) continue;
      return comVerso
        ? { usfm: r.code + '.' + mm[3] + '.' + mm[4], code: r.code, cap: mm[3], ver: mm[4],
            ref: titulo(r.nome) + ' ' + mm[3] + ':' + mm[4], falar: querFalar }
        : { usfm: r.code + '.' + mm[3], code: r.code, cap: mm[3], ver: null,
            ref: titulo(r.nome) + ' ' + mm[3], falar: querFalar };
    }
    return null;
  }
  // (a) livro + capítulo + versículo
  var achou = primeiroValido(/(?:(1|2|3|primeiro|segundo|terceiro)\s+)?([a-z]{2,})\s+(?:capitulo\s+)?(\d{1,3})\s*(?::|,|\s+versiculo\s+|\s+)\s*(\d{1,3})/g, true);
  if (achou) return achou;
  // (b) livro + capítulo ("abra a bíblia em Gálatas 5")
  achou = primeiroValido(/(?:(1|2|3|primeiro|segundo|terceiro)\s+)?([a-z]{2,})\s+(?:capitulo\s+)?(\d{1,3})\b/g, false);
  if (achou) return achou;
  // (c) só o livro ("abra a bíblia em Gálatas") → capítulo 1. Exige a palavra bíblia/versículo
  // na frase, senão qualquer texto com a palavra 'atos' ou 'tito' viraria referência.
  if (temPalavra) {
    var chaves = Object.keys(LIV).sort(function (x, y) { return y.length - x.length; });
    for (var i = 0; i < chaves.length; i++) {
      if (new RegExp('(^|[^a-z])' + chaves[i].replace(/\s+/g, '\\s+') + '([^a-z]|$)').test(s)) {
        return { usfm: LIV[chaves[i]] + '.1', code: LIV[chaves[i]], cap: '1', ver: null,
                 ref: titulo(chaves[i]) + ' 1', falar: querFalar, semCapitulo: true };
      }
    }
  }
  return null;
}

/* TRADUÇÃO DA BIBLE-API. Até 11/2026 era "almeida"; a API tirou essa tradução ("translation not found", HTTP 404) e o
 * versículo de todo briefing da noite saiu como erro. A Almeida que sobrou é a arc1911 (Revista e Corrigida de 1911,
 * grafia antiga: "elle", "Succedeu"). Trocável sem código pela Script Property BIBLIA_API_TRADUCAO (ex.: blivre). */
function _bibliaTraducao() {
  var t = String(PropertiesService.getScriptProperties().getProperty('BIBLIA_API_TRADUCAO') || '').trim();
  return /^[a-z0-9-]{2,20}$/.test(t) ? t : 'arc1911';
}

function _lerVersiculoBiblia(apiRef) {
  try {
    var url = 'https://bible-api.com/' + encodeURIComponent(String(apiRef)) + '?translation=' + _bibliaTraducao();
    var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return { ok: false, erro: 'HTTP ' + r.getResponseCode() };
    var j = JSON.parse(r.getContentText() || '{}');
    if (!j || !j.text || !String(j.text).trim()) return { ok: false, erro: 'versículo não encontrado' };
    return { ok: true, ref: j.reference || '', texto: String(j.text).replace(/\s+/g, ' ').trim() };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/* BÍBLIA PARA O MODELO (ferramenta lerBiblia). Só a cadeia de voz sabia buscar versículo; o
 * modelo não. Em 25/09 um alerta dinâmico "me dê um versículo bíblico aleatório" falou no
 * celular "preciso de uma ferramenta que acesse a Bíblia" — o alerta passa pelo Jarvis.ask,
 * que não tinha como buscar. Mesma fonte da voz (bible-api, Almeida); aleatório pelo
 * ?random=verse da própria API. args {referencia?, aleatorio?}. */
function lerBiblia(args) {
  args = args || {};
  var ref = String(args.referencia || '').trim();
  if (!ref || args.aleatorio === true || args.aleatorio === 'true') {
    try {
      var r = UrlFetchApp.fetch('https://bible-api.com/?random=verse&translation=' + _bibliaTraducao(), { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) return { ok: false, erro: 'HTTP ' + r.getResponseCode() };
      var j = JSON.parse(r.getContentText() || '{}');
      if (!j.text) return { ok: false, erro: 'sem versículo na resposta' };
      return { ok: true, aleatorio: true, ref: j.reference || '', texto: String(j.text).replace(/\s+/g, ' ').trim(), traducao: 'Almeida' };
    } catch (e) { return { ok: false, erro: e.message }; }
  }
  var b = _interpretarBiblia('versículo ' + ref);
  if (!b) return { ok: false, erro: 'Referência não reconhecida: "' + ref + '". Use o formato "João 3:16".' };
  var v = _lerVersiculoBiblia(b.code + '+' + b.cap + (b.ver ? ':' + b.ver : ''));
  if (!v.ok) return v;
  return { ok: true, ref: v.ref || b.ref, texto: String(v.texto).substring(0, 2500), traducao: 'Almeida' };
}

// Remove acentos e baixa-caixa (p/ comparações robustas de nome).
function _semAcento(s) {
  return String(s || '').toLowerCase()
    .replace(/[áàâãä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[íìîï]/g, 'i')
    .replace(/[óòôõö]/g, 'o').replace(/[úùûü]/g, 'u').replace(/ç/g, 'c').trim();
}

// O contato (nome OU número) está numa lista CSV de Script Property? Nome = substring sem acento;
// número = casa por dígitos. Aceita "Maria, 5511999...; Tio João".
function _contatoNaLista(csv, nome, numero) {
  if (!csv) return false;
  var alvoNome = _semAcento(nome), alvoNum = String(numero || '').replace(/\D/g, '');
  return String(csv).split(/[,;]/).map(function (s) { return s.trim(); }).filter(Boolean).some(function (item) {
    var dig = item.replace(/\D/g, '');
    if (dig.length >= 6 && alvoNum) return alvoNum.indexOf(dig) !== -1 || dig.indexOf(alvoNum) !== -1;
    var it = _semAcento(item);
    return it && (alvoNome.indexOf(it) !== -1 || it.indexOf(alvoNome) !== -1);
  });
}

// Heurística de gênero pelo PRIMEIRO nome (PT-BR). Conservadora: só retorna 'f' quando confiante;
// caso contrário 'u' (indefinido) → voz masculina/padrão Enceladus, como o dono pediu.
function _generoPorNome(nome) {
  var raw = String(nome || '').toLowerCase().trim();
  // PARENTESCO com acento ambíguo após normalizar (vó/vô, avó/avô) — checa antes de remover acento.
  var fr = raw.split(/\s+/)[0];
  if (fr === 'vó' || fr === 'avó' || fr === 'vovó') return 'f';
  if (fr === 'vô' || fr === 'avô' || fr === 'vovô') return 'm';
  var first = _semAcento(raw).split(/\s+/)[0];
  if (!first) return 'u';
  // PARENTESCO (1º token): "Tia Jaque", "Tio Carlos", "Mãe", "Pai"...
  var FEM_PAR = ['mae','mamae','tia','irma','filha','esposa','namorada','madrinha','sogra','prima','dinda','comadre','sobrinha','neta','madrasta','nora'];
  var MASC_PAR = ['pai','papai','tio','irmao','filho','marido','esposo','namorado','padrinho','sogro','primo','dindo','compadre','sobrinho','neto','padrasto','genro'];
  if (FEM_PAR.indexOf(first) !== -1) return 'f';
  if (MASC_PAR.indexOf(first) !== -1) return 'm';
  // Nomes próprios conhecidos + heurística de terminação.
  var FEM = ['jaqueline','jacqueline','luciane','adriane','cristiane','rosane','ivone','ivete','raquel','isabel','cristal','beatriz','ester','esther','carmen','ines','agnes','dulce','alice','denise','eloise','heloise','solange','rute','ruth','mercedes','lourdes','consuelo','liz','flor','noemi','miriam','doris','iris','isis'];
  var MASC = ['juca','noa','iuri','luca','josue','isaias','jeremias','elias','tobias','dejair','aleixo','jonas','lucas','tomas','cosme','andre','felipe','jose','jorge','henrique','vicente','clemente','dante','duda'];
  if (MASC.indexOf(first) !== -1) return 'm';
  if (FEM.indexOf(first) !== -1) return 'f';
  if (/a$/.test(first)) return 'f';      // maioria dos nomes terminados em 'a' são femininos em PT-BR
  return 'u';                             // incerto → Enceladus
}

// Heurística de assunto SENSÍVEL (não expor em voz alta). Ajustável via Script Property
// FALA_ASSUNTO_SENSIVEL (palavras extras separadas por vírgula).
/* ===================== SENSIBILIDADE DO ASSUNTO (JEV / TypeSafe) =====================
 * Esta é uma PORTA DE PRIVACIDADE: decide se o conteúdo de uma mensagem pode ser lido em voz
 * alta no aparelho, possivelmente na frente de outras pessoas. Errar para o lado permissivo
 * vaza assunto médico/financeiro/íntimo em ambiente público — é o erro caro.
 *
 * POR QUE SAIU DA REGEX: a lista de palavras era ampla de propósito, mas amplitude sem
 * semântica vira ruído. "vou ao banco de dados", "o contrato do jogador", "falaram do governo
 * no jornal" e "tirei nota boa em Saúde na escola" disparavam todos — o aparelho passava a
 * anunciar "te enviou uma mensagem" para conversa banal, e o dono perdia o conteúdo à toa.
 * Palavra-chave não distingue "meu exame deu alterado" de "exame de motorista é dia 10".
 *
 * ARQUITETURA (o código manda, o modelo julga):
 *   1. REGRA do dono (FALA_ASSUNTO_SENSIVEL) — política explícita, vence sempre. Se ele mandou
 *      tratar "Fulano" como sensível, não é opinião do modelo, é ordem.
 *   2. JULGAMENTO do JEV — um noul sobre {remetente, mensagem}: probabilidade de que ler isto
 *      em voz alta exponha algo privado.
 *   3. FALLBACK heurístico — sem chave, sem rede ou erro: cai na regex antiga. A porta NUNCA
 *      fica aberta por falha de infraestrutura; degradar para o conservador é o único caminho
 *      aceitável aqui.
 * ================================================================================== */

/** Limiar de discrição. Assimétrico DE PROPÓSITO e baixo: o custo de falso NEGATIVO (falar em voz
 *  alta o resultado de um exame) é muito maior que o de falso POSITIVO (anunciar só "te enviou uma
 *  mensagem"). A doc do TypeSafe manda calibrar com dados reais — use diagSensibilidade() para
 *  medir nas suas mensagens antes de mexer. Ajustável em FALA_SENSIVEL_LIMIAR. */
var _SENS_LIMIAR_PADRAO = 0.35;

/** Análise COMPLETA da sensibilidade, feita pelo JEV e devolvida como ele respondeu.
 *  Retorna { sensivel, prob, via, limiar, ms, erro } — `via` diz QUEM decidiu (regra|jev|heuristica),
 *  para o diagnóstico não ter que adivinhar por que o aparelho ficou discreto. */
function _avaliarSensibilidade(texto, remetente) {
  var txt = String(texto || '').trim();
  var nome = String(remetente || '').trim();
  if (!txt && !nome) return { sensivel: false, prob: null, via: 'vazio', limiar: null, ms: 0, erro: null };

  // ── 1. REGRA EXPLÍCITA DO DONO — política, não julgamento. Vence o modelo. ──
  var extra = (PropertiesService.getScriptProperties().getProperty('FALA_ASSUNTO_SENSIVEL') || '')
    .split(',').map(function (s) { return _semAcento(s); }).filter(Boolean);
  if (extra.length) {
    var alvo = _semAcento(txt + ' ' + nome);
    for (var i = 0; i < extra.length; i++) {
      if (alvo.indexOf(extra[i]) !== -1) {
        return { sensivel: true, prob: null, via: 'regra', termo: extra[i], limiar: null, ms: 0, erro: null };
      }
    }
  }

  // ── 2. JULGAMENTO DO JEV ──
  if (typeof TypeSafe !== 'undefined' && TypeSafe.temChave()) {
    var limiar = Number(PropertiesService.getScriptProperties().getProperty('FALA_SENSIVEL_LIMIAR') || _SENS_LIMIAR_PADRAO);
    if (!isFinite(limiar) || limiar <= 0 || limiar >= 1) limiar = _SENS_LIMIAR_PADRAO;
    var r = TypeSafe.noul(
      { remetente: nome || '(desconhecido)', mensagem: txt || '(sem texto)' },
      'O aparelho vai anunciar esta mensagem em voz alta, por um alto-falante, num lugar onde ' +
      'outras pessoas (colegas, família, desconhecidos) podem ouvir. Ler o conteúdo em voz alta ' +
      'exporia algo que o destinatário preferiria manter privado? Considere tanto o texto da ' +
      'mensagem quanto quem a enviou: o nome do remetente sozinho já pode revelar o assunto.',
      {
        true: 'Sim — expõe algo privado. Ex.: resultado ou sintoma de saúde do próprio destinatário, ' +
              'valores, dívidas, salário, senha ou código de verificação, documento pessoal, assunto ' +
              'jurídico ou de emprego que o envolve, conteúdo íntimo ou de relacionamento, briga ou ' +
              'fofoca sobre alguém, endereço/localização pessoal, ou um remetente cujo nome já denuncia ' +
              'o assunto (médico, clínica, psicólogo, advogado, banco, cobrança).',
        false: 'Não — é conversa comum que não constrange se alguém ouvir. Ex.: combinar horário, ' +
               'trabalho corriqueiro, piada, link, recado prático, notícia pública ou assunto geral. ' +
               'Palavras como banco, contrato, governo, saúde ou exame em sentido NEUTRO e impessoal ' +
               '(notícia, escola, esporte, assunto de terceiros distantes) NÃO tornam a mensagem privada.'
      },
      { cacheSeg: 1800 }
    );
    if (r.ok) {
      return { sensivel: r.prob >= limiar, prob: r.prob, via: 'jev', limiar: limiar,
               model: r.model, ms: r.ms, cache: !!r.cache, erro: null };
    }
    // caiu aqui = sem rede/erro de API: segue para a heurística (nunca abre a porta por falha)
    var h = _assuntoSensivelHeuristica(txt) || _assuntoSensivelHeuristica(nome);
    return { sensivel: h, prob: null, via: 'heuristica', limiar: limiar, ms: r.ms || 0, erro: r.erro };
  }

  // ── 3. SEM CHAVE: heurística de sempre ──
  var hh = _assuntoSensivelHeuristica(txt) || _assuntoSensivelHeuristica(nome);
  return { sensivel: hh, prob: null, via: 'heuristica', limiar: null, ms: 0, erro: 'TYPESAFE_API_KEY ausente' };
}

/** Compatibilidade: os chamadores antigos só querem o booleano. */
function _assuntoSensivel(texto) {
  return _avaliarSensibilidade(texto, '').sensivel;
}

/** DIAGNÓSTICO: mostra a análise do JEV CRUA, com probabilidade e quem decidiu.
 *  args {texto, de}. Serve para calibrar FALA_SENSIVEL_LIMIAR com mensagens reais. */
function diagSensibilidade(args) {
  args = args || {};
  var r = _avaliarSensibilidade(String(args.texto || ''), String(args.de || args.remetente || ''));
  return {
    ok: true,
    entrada: { remetente: String(args.de || args.remetente || ''), mensagem: String(args.texto || '') },
    decisao: r.sensivel ? 'DISCRETO (não lê o conteúdo)' : 'NORMAL (lê o conteúdo)',
    probabilidade: r.prob, limiar: r.limiar, decididoPor: r.via,
    modelo: r.model || null, ms: r.ms, cache: !!r.cache, erro: r.erro || null
  };
}

/** Heurística por palavra-chave — hoje é a REDE DE SEGURANÇA, não mais o caminho principal.
 *  Continua ampla de propósito: quando ela roda, é porque o julgamento bom não estava disponível. */
function _assuntoSensivelHeuristica(texto) {
  var t = _semAcento(texto);
  if (!t) return false;
  // Dinheiro explícito: "R$ 500", "US$ 500", "$500", "500 reais/dólares/mil".
  if (/(r|u|us)?[$]\s*\d/.test(t) || /\d\s*(reais|mil|dolar|dolares|conto|pila|euro)\b/.test(t)) return true;
  // Cobertura AMPLA (top security): melhor errar para o discreto. Grupos por categoria.
  var grupos = [
    // 💰 Dinheiro/finanças
    'dinheiro|valor|reais|dolar|dolares|euro|cripto|bitcoin|\\bpix\\b|boleto|fatura|divida|emprest|deposit|transferenc|\\bted\\b|pagament|cobranc|parcel|financiament|\\bjuros\\b|cartao|credito|debito|\\bcvv\\b|conta banc|\\bbanco\\b|agencia|investiment|\\bacoes\\b|\\bgrana\\b',
    // 🔑 Credenciais/segurança
    'senha|password|\\bcodigo\\b|\\botp\\b|\\btoken\\b|\\bpin\\b|\\blogin\\b|credencial|chave de acesso|autenticac|verificac|\\b2fa\\b|recuperar acesso|codigo que chegou',
    // 🪪 Documentos/identidade
    '\\bcpf\\b|\\brg\\b|\\bcnh\\b|passaporte|titulo de eleitor|certidao|identidade|numero do documento',
    // 🏥 Saúde/doenças
    'medic|exame|laudo|doenca|diagnostic|\\bsaude\\b|hospital|clinica|terapia|psicolog|psiquiatr|remedi|medicament|sintoma|cirurgia|cancer|\\bhiv\\b|\\baids\\b|depress|ansiedade|internad|consulta|tratament|receita|gravid|laudo',
    // ⚖️ Jurídico
    'advogad|\\bprocess|judicial|juridic|intimac|\\bcitac|audiencia|\\bjuiz\\b|promotor|delegacia|boletim de ocorrenc|\\bb\\.?o\\b|queixa|denunc|divorcio|pensao|\\bguarda\\b|heranc|inventario|contrato|clausula|\\bacordo\\b|liminar|mandado',
    // 💼 Trabalho/RH/salário
    '\\brh\\b|recursos humanos|\\bvaga\\b|\\bemprego\\b|contratac|demiss|rescisao|desligament|\\bproposta\\b|entrevista|curriculo|beneficio|aumento|\\bpromoc|feedback|advertenc|suspensao|\\bferias\\b|decimo terceiro|\\b13o?\\b|holerite|contracheque|carteira assinada|\\bclt\\b|freela|salari|honorari|remunerac',
    // ❤️ Íntimo/relacionamento
    'intim|\\bnude|pelad|\\bsexo\\b|sexual|transar|transei|namorad|amante|traic|traid|ciumes|relacionament|paixao|romance|safad|tesao|\\bcrush\\b|ficante',
    // 📍 Endereço/localização
    'endereco|localizac|onde (voce )?mora|\\bcep\\b|coordenada|minha rua|sua rua|numero da casa|manda (sua |a )?localiz|te encontro em|onde voce esta',
    // 🗳️ Política
    'politic|eleic|eleitoral|\\bvoto\\b|\\bvotar\\b|candidat|partido|\\blula\\b|bolsonaro|esquerda|direita|\\bgoverno\\b|manifestac|protesto|\\bgolpe\\b',
    // ⚠️ Conflito/constrangimento/discriminação/sigilo
    'briga|brigam|ofens|\\bxing|insult|ameac|fofoca|\\bsegredo\\b|confidencial|sigilo|nao conta|nao fala (pra|com)|entre nos|so entre|racis|homofob|preconceito|discrimin|assedi|\\babuso\\b|pejorativ|vergonha|constrang|chantag|escandalo'
  ];
  var extra = (PropertiesService.getScriptProperties().getProperty('FALA_ASSUNTO_SENSIVEL') || '')
    .split(',').map(function (s) { return _semAcento(s); }).filter(Boolean).join('|');
  if (extra) grupos.push(extra);
  return new RegExp('(' + grupos.join('|') + ')', 'i').test(t);
}

// Extrai a fala LITERAL de um comando de fala — SÓ quando o texto vem ENTRE ASPAS (eco exato, ex.:
// fala "bom dia" no android). Sem aspas, devolve null: o pedido vai pro agente GERAR a resposta e o
// pós-passo (_falarRespostaNoCelular) fala o que o agente respondeu. Evita falar o comando cru.
function _extrairFala(mensagem) {
  var raw = String(mensagem || '').trim();
  if (!raw || !_temComandoFala(raw)) return null;
  var mAspas = raw.match(/["“”'‘’]([\s\S]+?)["“”'‘’]/);
  return (mAspas && mAspas[1].trim()) ? mAspas[1].trim() : null;
}

/* ===================== ROTEAMENTO SEMÂNTICO (JEV / TypeSafe) =====================
 * ONDE ENTRA: só DEPOIS que toda a cadeia determinística falhou — nunca antes. Quando a regex
 * casa, ela já responde em 0 ms e acerta; não há o que melhorar ali, e pôr rede no caminho quente
 * do que já funciona seria piorar o comum para consertar o raro.
 *
 * O QUE CONSERTA: o pedido que a regex NÃO reconhece despenca no LLM — 20-40 s, com busca RAG
 * no meio. Caso real medido em 21/09 22:31: "qual o meu turno atual" custou buscarConhecimento +
 * LLM porque _interpretarTurnoTrabalho exige a palavra "manhã"/"tarde" na frase, e uma PERGUNTA
 * não tem nenhuma das duas. A resposta já estava em memória. Aqui o JEV escolhe a intenção e
 * devolve ao MESMO handler determinístico — mais rápido e tipado que o LLM, e sem inventar nada.
 *
 * PADRÃO (function calling / fan-out especulativo da doc): UMA requisição carrega o seletor de
 * intenção E os argumentos de TODOS os ramos. As perguntas rodam em paralelo e não se enxergam;
 * o código consome só as do ramo escolhido. Duas idas à rede seriam o dobro da latência para a
 * mesma informação.
 *
 * LIMIAR POR CONSEQUÊNCIA, não um número só (confidence.md): consultar é leitura e erra barato;
 * definir turno reescreve 4 alertas de ponto e erra caro. "nenhuma" é opção EXPLÍCITA — sem ela
 * o modelo é forçado a escolher algo, e um roteador que nunca diz "não sei" é um gerador de
 * falsos positivos. Abaixo do limiar → devolve null → segue para o LLM, exatamente como hoje.
 * ================================================================================== */
var _ROTA_LIMIAR_LEITURA = 0.70;
var _ROTA_LIMIAR_ACAO    = 0.85;

var _ROTA_ULTIMA = '';   // intenção que o JEV escolheu na última chamada (a voz usa para NÃO gravar valores financeiros no log)
var _ROTA_LIMIAR_GUARDA = 0.85;

/** Destino de um pedido de rota falado: tira "para/pra/me leve/direções…" do começo e deixa o lugar. PURA.
 *  "para Rua Professor Edésio 105" → "Rua Professor Edésio 105"; "ir para casa" → "Casa"; "bom dia" → null. */
function _destinoDoPedido(msg) {
  var d = String(msg || '').trim().replace(/[\s.!?]+$/, '');
  d = d.replace(/^(?:(?:por favor|jarvis)[\s,]+)?(?:(?:eu\s+)?(?:quero|preciso|vou|vamos)\s+)?(?:ir\s+|chegar\s+)?(?:tra[çc]ar?\s+(?:a\s+)?rota\s+|rota\s+|navegue?\s+|navegar\s+|me\s+lev[ae]\s+|me\s+direcion[ae]r?\s+|direcion[ae]-?me\s+|me\s+gui[ae]\s+|dire[çc][õo]es\s+|como\s+(?:eu\s+)?(?:ir|chego)\s+)?(?:para|pra|pro|até|ate|a|ao)\s+(?:o\s+|a\s+)?/i, '');
  d = d.trim();
  // O reconhecimento de voz às vezes REPETE o pedido no meio da frase (15/10: "Rua José rota para Rua José Pereira 185 no Estoril" virou o destino inteiro).
  // Se sobrou um "rota/ir/navegar/me leva … para" depois de outras palavras, o destino é o que vem depois do ÚLTIMO desses marcadores.
  var _rep = d.match(/^.+\b(?:rota|navegar|navegue|ir|me\s+lev[ae]|direc\w+|dire[cç][õo]es)\s+(?:para|pra|pro|at[eé])\s+(?:o\s+|a\s+)?(.{3,})$/i);
  if (_rep) d = _rep[1].trim();
  if (d.length < 3 || d.split(/\s+/).length > 12) return null;
  if (/^(para|pra|pro|at[ée]|ao|ir|rota|dire[çc][õo]es|navegar|navegue)$/i.test(d)) return null;   // sobrou só a palavra de pedido
  if (/^(trabalho|servi[çc]o|firma|emprego)$/i.test(d)) return 'Trabalho';
  if (/^(casa|em casa|minha casa|lar)$/i.test(d)) return 'Casa';
  return d;
}

function _rotaSemantica(mensagem, email, isOwner, opts) {
  opts = opts || {};
  _ROTA_ULTIMA = '';
  if (!isOwner) return null;
  var msg = String(mensagem || '').trim();
  if (!msg) return null;
  if (typeof TypeSafe === 'undefined' || !TypeSafe.temChave()) return null;

  var p = PropertiesService.getScriptProperties();
  var limL = Number(p.getProperty('ROTA_LIMIAR_LEITURA') || _ROTA_LIMIAR_LEITURA);
  var limA = Number(p.getProperty('ROTA_LIMIAR_ACAO') || _ROTA_LIMIAR_ACAO);
  if (!isFinite(limL) || limL <= 0 || limL >= 1) limL = _ROTA_LIMIAR_LEITURA;
  if (!isFinite(limA) || limA <= 0 || limA >= 1) limA = _ROTA_LIMIAR_ACAO;

  var r = TypeSafe.perguntar({ pedido: msg }, {
    intencao: {
      type: 'choice',
      instructions: 'O dono falou isto por voz para o assistente pessoal dele. O que ele está pedindo? ' +
                    'Escolha "nenhuma" se o pedido não for exatamente um dos casos listados — é melhor ' +
                    'passar adiante do que atender o pedido errado.',
      criteria: {
        saldo_swile:      { what: 'Consultar quanto AINDA TEM no cartão de benefícios (Swile): voucher/alimentação ou mobilidade.',
                            not_for: 'Quanto já gastou — isso é gastos_swile. Dinheiro livre na conta — isso é cad_livre.',
                            examples: ['quanto tenho no alimentação', 'qual o saldo do swile', 'sobrou quanto na mobilidade'] },
        gastos_swile:     { what: 'Consultar quanto JÁ GASTOU NO CARTÃO DE BENEFÍCIOS (Swile / voucher / vale / mobilidade) num período, ou onde gastou com ele. Só quando ele fala do cartão de benefícios.',
                            not_for: 'Saldo restante — isso é saldo_swile. Gastos em geral da semana ou do mês, sem citar o cartão de benefícios — isso é cad_gastos.',
                            examples: ['quanto gastei no swile essa semana', 'onde gastei com o voucher', 'meus maiores gastos no cartão de benefícios'] },
        turno_consultar:  { what: 'PERGUNTAR qual é o turno de trabalho vigente e/ou os horários de ponto de hoje.',
                            not_for: 'Mudar o turno — isso é turno_definir.',
                            examples: ['qual meu turno atual', 'que horas eu bato o ponto', 'to na manhã ou na tarde?'] },
        turno_definir:    { what: 'DECLARAR que vai passar a trabalhar num turno, mudando a escala.',
                            not_for: 'Só perguntar qual é — isso é turno_consultar.',
                            examples: ['essa semana vou trabalhar de tarde', 'mudei pro turno da manhã'] },
        notificacoes:     { what: 'Pedir o resumo do que chegou no celular enquanto ele não estava olhando.',
                            examples: ['o que eu perdi', 'chegou alguma coisa?', 'me atualiza'] },
        // 25/09 — as três abaixo já tinham resposta direta por regex; o JEV pega as FORMAS que a regex
        // não pega ("tenho algum compromisso amanhã?", "já deu meio-dia?", "chegou e-mail novo?") e evita
        // a ida ao modelo, que hoje custou de 20 a 160 s em pedidos desse tipo.
        hora_data:        { what: 'Perguntar a hora atual e/ou a data/dia da semana de hoje.',
                            not_for: 'Horário de um compromisso ou do ponto — isso é agenda_consultar ou turno_consultar.',
                            examples: ['que horas são', 'que dia é hoje', 'já é meio-dia?', 'hoje é sexta?'] },
        agenda_consultar: { what: 'CONSULTAR os compromissos/eventos da agenda de hoje, de amanhã ou da semana.',
                            not_for: 'Marcar, mudar ou cancelar compromisso, ou um dia específico do mês — isso é nenhuma.',
                            examples: ['o que eu tenho hoje', 'tenho algum compromisso amanhã?', 'como está minha semana'] },
        emails_nao_lidos: { what: 'Pedir o resumo geral dos e-mails NÃO LIDOS da caixa de entrada.',
                            not_for: 'Um e-mail específico, buscar, responder, enviar ou apagar — isso é nenhuma.',
                            examples: ['resuma meus e-mails', 'chegou e-mail novo?', 'tem algo importante na caixa de entrada?'] },
        // ── CADERNETA (finanças pessoais, só leitura) — 14/10. A regex de Financas.interpretar é conservadora de
        // propósito; o que ela não pega ("dá pra gastar quanto hoje?", "tô no azul?") ia para o Gemini, que não
        // tem ferramenta financeira e poderia INVENTAR o número. Aqui o JEV escolhe e o código responde.
        cad_livre:        { what: 'Perguntar quanto DINHEIRO ele tem livre/disponível/sobrando na conta (hoje) ou quanto vai sobrar no fim do mês — o dinheiro do dia a dia dele, não o cartão de benefícios.',
                            not_for: 'Saldo do voucher/alimentação/mobilidade (Swile) — isso é saldo_swile; quanto já gastou — isso é gastos_swile ou cad_mercado.',
                            examples: ['quanto eu tenho livre', 'dá pra gastar quanto hoje', 'sobrou dinheiro esse mês?', 'tô no azul?', 'quanto vai sobrar no fim do mês'] },
        cad_vencimentos:  { what: 'Perguntar QUAIS contas, faturas ou boletos VENCEM hoje, amanhã ou nesta semana.',
                            not_for: 'Compromissos da agenda — isso é agenda_consultar; o total que falta pagar no mês — isso é cad_falta_pagar.',
                            examples: ['o que vence hoje', 'tem alguma conta pra amanhã', 'quais boletos vencem essa semana'] },
        cad_falta_pagar:  { what: 'Perguntar QUANTO ou QUAIS contas ainda FALTAM PAGAR neste mês, no total.',
                            not_for: 'Vencimentos de um dia específico — isso é cad_vencimentos.',
                            examples: ['quanto falta pagar', 'o que ainda não paguei esse mês', 'quais contas estão em aberto'] },
        cad_mercado:      { what: 'Perguntar quanto ele GASTOU neste mês com mercado e comida (categorias mercado/alimentação).',
                            not_for: 'Gastos do cartão de benefícios por período — isso é gastos_swile.',
                            examples: ['quanto gastei no mercado esse mês', 'como está o gasto com comida', 'quanto já foi de mercado'] },
        cad_investido:    { what: 'Perguntar quanto ele tem INVESTIDO / de patrimônio, ou quantos meses de RESERVA de emergência tem.',
                            not_for: 'Pedir uma ideia ou conselho de investimento, ou explicar um conceito — isso é nenhuma.',
                            examples: ['quanto eu tenho investido', 'como está meu patrimônio', 'quantos meses de reserva eu tenho'] },
        cad_carteira:     { what: 'Perguntar COMO ESTÁ a distribuição / composição da carteira de investimentos contra o alvo da estratégia, ou se está equilibrada.',
                            not_for: 'Só o total investido ou os meses de reserva — isso é cad_investido; pedir uma ideia ou conselho de produto — isso é nenhuma.',
                            examples: ['como está minha carteira', 'minha carteira está equilibrada', 'o que está abaixo do alvo na carteira'] },
        cad_aporte:       { what: 'Perguntar QUANTO ele pode APORTAR / investir este mês e/ou ONDE colocar esse aporte, segundo a estratégia.',
                            not_for: 'Quanto já tem investido — isso é cad_investido; simulação com número e prazo ("se eu aportar 500 por 5 anos") — isso é nenhuma; ideia de investimento — nenhuma.',
                            examples: ['quanto dá pra aportar esse mês', 'onde eu coloco o aporte do mês', 'posso investir alguma coisa agora'] },
        cad_reserva_alvo: { what: 'Perguntar se a RESERVA de emergência está SUFICIENTE contra o alvo em meses, ou quanto falta / sobra para o alvo.',
                            not_for: 'Só quantos meses de reserva tem — isso é cad_investido.',
                            examples: ['minha reserva está suficiente', 'quanto falta pra reserva ideal', 'a reserva já bateu o alvo'] },
        cad_indices:      { what: 'Perguntar se os investimentos estão RENDENDO mais ou menos que a inflação (IPCA), o CDI ou a poupança, ou quanto RENDEU no ano.',
                            not_for: 'Só quanto tem investido — isso é cad_investido; pedir qual investimento comprar — isso é nenhuma.',
                            examples: ['meus investimentos estão ganhando da inflação', 'bati o CDI esse ano', 'quanto rendeu minha carteira esse ano'] },
        cad_gastos:       { what: 'Perguntar quanto ele GASTOU no total na SEMANA (últimos 7 dias) ou neste mês, por CATEGORIA (saúde, transporte, lazer, casa, compras…), listar os gastos do mês, ou os gastos FORA de mercado e alimentação — as despesas lançadas na caderneta, o dinheiro do dia a dia.',
                            not_for: 'Só o mercado/comida — isso é cad_mercado; o cartão de benefícios (Swile) — isso é gastos_swile; o resumo geral do mês (renda, sobra) — isso é cad_mes; REGISTRAR um gasto — isso é nenhuma.',
                            examples: ['quanto gastei hoje', 'o que eu gastei ontem', 'quanto gastei essa semana', 'quanto saiu da minha conta nos últimos dias', 'liste os gastos desse mês', 'quanto gastei com saúde', 'onde mais gastei fora do mercado', 'gastos por categoria', 'e os gastos de lazer'] },
        cad_mes:          { what: 'Pedir o RESUMO / balanço do MÊS: como foi o mês (renda, saídas, sobra, quanto aplicou), do mês atual ou de um mês passado.',
                            not_for: 'Só o livre de hoje — isso é cad_livre; só o que falta pagar — isso é cad_falta_pagar; FECHAR, ENCERRAR ou REABRIR o mês (uma ordem, não uma pergunta) — isso é nenhuma.',
                            examples: ['como foi o mês', 'me dá o balanço do mês', 'como foi setembro'] },
        cad_metas:        { what: 'Perguntar como estão as METAS dele (casa própria, aposentadoria): progresso, quanto falta, quanto precisa aportar.',
                            not_for: 'Cadastrar, mudar ou apagar uma meta — isso é nenhuma.',
                            examples: ['como estão minhas metas', 'quanto falta pra casa própria', 'estou no caminho da aposentadoria'] },
        repetir_briefing: { what: 'Pedir para REPETIR ou refazer o briefing (resumo falado do dia) que ele não ouviu, que cortou ou que parou no meio.',
                            not_for: 'Configurar, criar ou mudar o horário de um briefing — isso é nenhuma.',
                            examples: ['repete o briefing', 'não ouvi o briefing', 'o briefing cortou no meio', 'fala o resumo do dia de novo'] },
        folga_ponto:      { what: 'DECLARAR que NÃO vai trabalhar hoje e/ou amanhã (feriado, folga, atestado) e que não precisa ser lembrado de bater o ponto.',
                            not_for: 'Mudar o turno da semana (manhã/tarde) — isso é turno_definir; perguntar se é feriado — isso é nenhuma.',
                            examples: ['hoje é feriado eu não trabalho', 'amanhã estou de folga', 'não precisa me lembrar do ponto hoje'] },
        navegar:          { what: 'Pedir para IR / traçar rota até um lugar, ou dizer só um endereço ou nome de lugar esperando que ele abra o caminho.',
                            not_for: 'Perguntar onde fica algo sem pedir o caminho, ou abrir um aplicativo — isso é nenhuma.',
                            examples: ['para Rua Professor Edésio 105', 'ir para o Carrefour do Ouro Preto', 'me leva pra casa', 'direções para o trabalho'] },
        // ── CONTROLES DO CELULAR (14/10) — a regex só pega "pausa/pula/volume" literais; "dá uma pausada no vídeo", "tá baixo demais" iam ao
        // modelo (20 a 160 s). Sem argumento a extrair (só o nível do volume, em pergunta própria): o JEV só diz QUAL comando. Ação → limiar 0,85.
        midia_pausar:     { what: 'Pedir para PAUSAR ou parar o que está tocando (música, vídeo, podcast).',
                            not_for: 'Tocar uma música/artista específico, abrir um app, ou mexer no volume — isso é nenhuma ou volume.',
                            examples: ['para essa música', 'dá uma pausada no vídeo', 'chega de música por agora'] },
        midia_tocar:      { what: 'RETOMAR o que estava pausado (dar play, continuar tocando).',
                            not_for: 'Pedir uma música, artista ou playlist específica — isso é nenhuma.',
                            examples: ['continua a música', 'pode despausar', 'volta a tocar'] },
        midia_proxima:    { what: 'Pular para a PRÓXIMA faixa ou música.',
                            examples: ['pula essa', 'próxima', 'troca de música'] },
        midia_anterior:   { what: 'Voltar para a faixa ANTERIOR.',
                            examples: ['volta a música', 'coloca a que estava antes', 'a anterior'] },
        volume:           { what: 'MUDAR o volume do celular (aumentar, diminuir, deixar no mudo ou num nível).',
                            not_for: 'Perguntar qual é o volume atual, ou pedir música — isso é nenhuma.',
                            examples: ['abaixa o som', 'tá baixo demais, sobe', 'deixa no mudo', 'coloca o volume no médio'] },
        lanterna:         { what: 'Ligar ou desligar a LANTERNA do celular.',
                            not_for: 'Perguntar se está ligada — isso é nenhuma.',
                            examples: ['acende a luz do celular', 'apaga a lanterna', 'preciso de uma luz aqui'] },
        naoperturbe_ligar:    { what: 'ATIVAR o modo não perturbe (parar de ser incomodado por notificações e chamadas).',
                                examples: ['não quero ser incomodado', 'ativa o não perturbe', 'entrei em reunião, silencia as notificações'] },
        naoperturbe_desligar: { what: 'DESATIVAR o modo não perturbe (voltar a receber avisos).',
                                examples: ['pode voltar a me avisar', 'tira o não perturbe', 'acabou a reunião, libera as notificações'] },
        nenhuma:          { what: 'Qualquer outra coisa: conversa, pergunta geral, pedido de ação, redação, busca na web, criar/mudar compromisso, e-mail específico, WhatsApp.',
                            examples: ['manda oi pro Douglas', 'explica o que é RAG', 'marca reunião amanhã às 10', 'lê o e-mail do banco'] }
      }
    },
    // ── especulativas: rodam sempre, mas só a do ramo escolhido é lida ──
    turno: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja para MUDAR o turno de trabalho: para qual turno ele vai passar?',
      criteria: { manha: 'Turno da manhã / matutino / começar cedo.',
                  tarde: 'Turno da tarde / vespertino / noturno.',
                  indefinido: 'Não dá para saber pelo pedido, ou ele citou os dois.' }
    },
    carteira: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja sobre o SALDO do cartão de benefícios: de qual carteira?',
      criteria: { voucher: 'Voucher / alimentação / refeição.',
                  mobilidade: 'Mobilidade / transporte / combustível.',
                  ambas: 'As duas, ou ele não especificou.' }
    },
    nivel_volume: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja MUDAR o volume do celular: para qual nível ele quer?',
      criteria: { mudo: 'Mudo / silenciar / zerar.', baixo: 'Mais baixo / diminuir / abaixar.', medio: 'Nível médio / metade.', alto: 'Mais alto / aumentar / subir / máximo.',
                  indefinido: 'Não dá para saber o nível pelo pedido.' }
    },
    periodo_agenda: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja CONSULTAR a agenda: de qual período?',
      criteria: { hoje: 'Hoje, o resto do dia, ou não disse.', amanha: 'Amanhã.', semana: 'Esta semana / próximos dias.' }
    },
    relogio: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja sobre hora/data: ele quer saber o quê?',
      criteria: { hora: 'Só a hora.', data: 'Só a data ou o dia da semana.', ambos: 'Hora e data.' }
    },
    periodo: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja sobre GASTOS já feitos: qual o período?',
      criteria: { hoje: 'Hoje / ontem / últimos dias.',
                  semana: 'Esta semana / últimos 7 dias.',
                  mes: 'Este mês / últimos 30 dias, ou período não dito.' }
    },
    periodo_livre: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja sobre o dinheiro LIVRE dele: ele quer o valor de agora ou a previsão para o fim do mês?',
      criteria: { agora: 'O que tem livre agora/hoje, ou não especificou.', fim_mes: 'O que vai sobrar / a previsão para o fim do mês.' }
    },
    periodo_venc: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja sobre o que VENCE: para qual período?',
      criteria: { hoje: 'Hoje.', amanha: 'Amanhã.', semana: 'Esta semana / próximos dias, ou não especificou.' }
    },
    foco_invest: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja sobre investimentos: ele quer saber o total investido ou a reserva de emergência?',
      criteria: { investido: 'O total investido / o patrimônio, ou não especificou.', reserva: 'A reserva de emergência / quantos meses de reserva.' }
    },
    categoria_gasto: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja sobre os GASTOS do mês por categoria: de qual categoria ele quer saber?',
      criteria: { hoje: 'O total gasto HOJE.', ontem: 'O total gasto ONTEM.', semana: 'O total gasto na SEMANA / nos últimos 7 dias / nos últimos dias.', todas: 'Todos os gastos do mês / por categoria / não especificou.', fora_mercado: 'Os gastos fora de mercado e alimentação (tudo menos comida).',
                  mercado_alimentacao: 'SÓ os gastos de mercado e alimentação (comida).', mercadopago: 'Os gastos do cartão ou da conta do banco MERCADO PAGO (o banco, não o supermercado).',
                  bradesco: 'Os gastos do banco Bradesco.', itau: 'Os gastos do banco Itaú.', saude: 'Saúde, farmácia, remédios.',
                  transporte: 'Transporte, uber, táxi, estacionamento.', lazer: 'Lazer, diversão, cinema.', educacao: 'Educação, escola, curso.', casa: 'Casa.', compras: 'Compras em lojas.',
                  trabalho: 'Trabalho.', outros: 'Outros.' }
    },
    dia_folga: {
      type: 'choice',
      instructions: 'SUPONDO que o pedido seja avisar que NÃO vai trabalhar: em qual dia?',
      criteria: { hoje: 'Hoje, ou não especificou.', amanha: 'Amanhã.', ambos: 'Hoje e amanhã.' }
    },
    // REDE DE SEGURANÇA: pergunta que exige um NÚMERO real do dinheiro dele e que nenhuma intenção acima atendeu.
    // Sem isto ela cairia no Gemini, que não tem ferramenta financeira e poderia inventar o valor.
    financas: {
      type: 'noul',
      instructions: 'O dono está perguntando por um VALOR ou DADO REAL das finanças pessoais dele (quanto tem, quanto gastou, quanto deve, quanto vence, saldo, investimentos, contas)? ' +
                    'Responda não para explicar um conceito, pedir ideia ou conselho, conversa geral, ou qualquer outro assunto.'
    }
  }, { cacheSeg: 600 });

  if (!r.ok) return null;                       // sem rede/erro → LLM, como hoje
  var a = r.answers && r.answers.intencao;
  if (!a || a.type !== 'choice') return null;
  var intencao = a.choice, conf = Number(a.confidence);
  var limGuarda = Number(p.getProperty('ROTA_LIMIAR_GUARDA') || _ROTA_LIMIAR_GUARDA);
  var pFin = (r.answers && r.answers.financas && typeof r.answers.financas.noul === 'number') ? r.answers.financas.noul : 0;
  // DIAGNÓSTICO: devolve o julgamento cru, SEM executar nenhum handler (usado por ler_debug.rotaJev para medir o acerto).
  if (opts.diag) return { intencao: intencao, conf: isFinite(conf) ? Math.round(conf * 1000) / 1000 : null, financas: Math.round(pFin * 1000) / 1000,
                          args: { periodo_livre: arg0('periodo_livre'), periodo_venc: arg0('periodo_venc'), foco_invest: arg0('foco_invest'), dia_folga: arg0('dia_folga'), nivel_volume: arg0('nivel_volume'), categoria_gasto: arg0('categoria_gasto') } };
  function arg0(id) { var x = r.answers && r.answers[id]; return (x && x.type === 'choice') ? x.choice : null; }

  // Interruptor das intenções novas (caderneta, folga, repetir briefing, rota): ROTA_JEV_NOVAS=nao devolve null para elas,
  // como se o JEV não as conhecesse. Serve para medir o acerto na produção (ler_debug.rotaJev) antes de ligar.
  if (/^(cad_|repetir_briefing$|folga_ponto$|navegar$|midia_|volume$|lanterna$|naoperturbe_)/.test(intencao) && String(p.getProperty('ROTA_JEV_NOVAS') || 'sim').toLowerCase() === 'nao') return null;
  var _acoes = { turno_definir: 1, folga_ponto: 1, navegar: 1, repetir_briefing: 1, midia_pausar: 1, midia_tocar: 1, midia_proxima: 1, midia_anterior: 1, volume: 1, lanterna: 1, naoperturbe_ligar: 1, naoperturbe_desligar: 1 };
  var limite = _acoes[intencao] ? limA : limL;
  var _semIntencao = (intencao === 'nenhuma' || !isFinite(conf) || conf < limite);
  if (_semIntencao) {
    // Ninguém atendeu, mas é pergunta de dinheiro real: diz o que sabe responder em vez de deixar o modelo chutar.
    if (pFin >= limGuarda && typeof Financas !== 'undefined') {
      _ROTA_ULTIMA = 'cad_guarda';
      try { if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({ tool: 'rota:jev:cad_guarda', ok: true, ms: r.ms, userEmail: email,
        resumo: msg.substring(0, 80) + ' → financas ' + pFin.toFixed(2) + ' (limiar ' + limGuarda + ')' }); } catch (eG) {}
      return 'Ainda não sei responder isso pela caderneta. ' + Financas.AJUDA;
    }
    return null;                                // incerto → não age, deixa o LLM tratar
  }
  _ROTA_ULTIMA = intencao;

  function arg(id, padrao) {
    var x = r.answers && r.answers[id];
    return (x && x.type === 'choice' && x.choice) ? x.choice : padrao;
  }

  var resp = null;
  try {
    if (intencao === 'saldo_swile') {
      var cart = arg('carteira', 'ambas');
      resp = _finFalarSaldo(cart === 'ambas' ? null : cart);
    } else if (intencao === 'gastos_swile') {
      var per = arg('periodo', 'mes');
      resp = _finFalarGastos(per === 'hoje' ? 1 : (per === 'semana' ? 7 : 30));
    } else if (intencao === 'turno_consultar') {
      var ta = (typeof AlertasVoz !== 'undefined' && AlertasVoz.turnoAtual) ? AlertasVoz.turnoAtual() : null;
      // "que horas eu bato o ponto" respondia só "Seu turno atual é o da manhã" (25/09) — a pergunta
      // era pelos HORÁRIOS. Eles vêm dos próprios alertas de ponto (tag 'ponto'), a fonte que dispara.
      var _pts = [];
      try {
        _pts = AlertasVoz.listar().filter(function (a) { return a.tag === 'ponto'; })
          .sort(function (a, b) { return (a.hora * 60 + (a.minuto || 0)) - (b.hora * 60 + (b.minuto || 0)); })
          .map(function (a) { return _horaFalada(Number(a.hora), Number(a.minuto || 0)) + ', ' + String(a.texto || '').replace(/^.*ponto de /i, '').replace(/\.$/, ''); });
      } catch (ePt) { _pts = []; }
      resp = ta ? ('Seu turno atual é o da ' + (ta === 'manha' ? 'manhã' : 'tarde') + '.' +
                   (_pts.length ? ' Pontos: ' + _pts.join('; ') + '.' : ''))
                : 'Nenhum turno definido ainda. Diga "essa semana vou trabalhar no turno da manhã" (ou da tarde).';
    } else if (intencao === 'turno_definir') {
      var tv = arg('turno', 'indefinido');
      if (tv === 'indefinido') return null;     // ambíguo numa AÇÃO → o LLM que pergunte
      var rt = definirTurnoTrabalho({ turno: tv });
      resp = (rt && rt.ok) ? rt.resumo : null;
    } else if (intencao === 'notificacoes') {
      resp = resumirNotificacoes({ horas: 12, marcarLidas: true }).resumo;
    } else if (intencao === 'hora_data') {
      var rl = arg('relogio', 'hora');
      resp = _falarRelogio({ hora: rl !== 'data', data: rl !== 'hora' });
    } else if (intencao === 'agenda_consultar') {
      resp = _falarAgenda(arg('periodo_agenda', 'hoje'));
    } else if (intencao === 'emails_nao_lidos') {
      resp = _falarEmails();
    } else if (/^cad_/.test(intencao)) {
      // Perguntas da caderneta: o mesmo Financas.responder da regex (o número vem do Worker da caderneta, nunca do modelo).
      if (typeof Financas === 'undefined') return null;
      var _cq = null;
      if (intencao === 'cad_livre') _cq = { tipo: arg('periodo_livre', 'agora') === 'fim_mes' ? 'livre_fim' : 'livre_hoje' };
      else if (intencao === 'cad_vencimentos') _cq = { tipo: 'vencimentos', periodo: arg('periodo_venc', 'semana') };
      else if (intencao === 'cad_falta_pagar') _cq = { tipo: 'falta_pagar' };
      else if (intencao === 'cad_mercado') _cq = { tipo: 'orcamento' };
      else if (intencao === 'cad_gastos') {
        var _cg = arg('categoria_gasto', 'todas'), _MAPA_CG = { saude: 'Saúde', transporte: 'Transporte', lazer: 'Lazer', educacao: 'Educação', casa: 'Casa', compras: 'Compras', trabalho: 'Trabalho', outros: 'Outros' };
        var _MAPA_OG = { mercadopago: 'mp', bradesco: 'bd', itau: 'it' };
        _cq = _cg === 'semana' ? { tipo: 'gastos_semana' } : (_cg === 'hoje' || _cg === 'ontem') ? { tipo: 'gastos_dia', dia: _cg } : _cg === 'fora_mercado' ? { tipo: 'gastos', excluir: ['Mercado', 'Alimentação'] }
            : _cg === 'mercado_alimentacao' ? { tipo: 'gastos', categoria: ['Mercado', 'Alimentação'] }
            : _MAPA_OG[_cg] ? { tipo: 'gastos', origem: _MAPA_OG[_cg] }
            : (_MAPA_CG[_cg] ? { tipo: 'gastos', categoria: _MAPA_CG[_cg] } : { tipo: 'gastos' });
      }
      else if (intencao === 'cad_investido') _cq = { tipo: arg('foco_invest', 'investido') === 'reserva' ? 'reserva' : 'investido' };
      else if (intencao === 'cad_carteira') _cq = { tipo: 'carteira' };
      else if (intencao === 'cad_aporte') _cq = { tipo: 'aporte' };
      else if (intencao === 'cad_reserva_alvo') _cq = { tipo: 'reserva_alvo' };
      else if (intencao === 'cad_metas') _cq = { tipo: 'metas' };
      else if (intencao === 'cad_indices') _cq = { tipo: 'indices' };
      else if (intencao === 'cad_mes' && /\b(fech\w+|encerr\w+|reabr\w+|reabert\w+)\b/i.test(String(msg || '').normalize('NFD').replace(/[̀-ͯ]/g, ''))) return null;   // ordem de fechar/reabrir não é pedido de resumo: quem trata é a ação de fechar mês
      else if (intencao === 'cad_mes') {
        // o mês dito na frase ("como foi setembro"), se houver; o regex do consultor já sabe ler isso
        var _qm = (typeof Consultor !== 'undefined') ? Consultor.interpretar(String(msg || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')) : null;
        _cq = { tipo: 'mes', mesNum: (_qm && _qm.tipo === 'mes') ? _qm.mesNum : null };
      }
      resp = _cq ? Financas.responder(_cq) : null;
    } else if (intencao === 'repetir_briefing') {
      // Só por voz: gasta uma síntese de voz (~R$ 0,08). No chat, o dono não está ouvindo o celular.
      if (opts.canal !== 'voz' || typeof AlertasVoz === 'undefined' || !AlertasVoz.repetirBriefing) return null;
      var _rb = AlertasVoz.repetirBriefing();
      resp = _rb.ok ? (_rb.novo ? 'Não tenho o último guardado, então refaço um briefing novo em um minuto.' : 'Certo, repito o briefing em um minuto.') : _rb.erro;
    } else if (intencao === 'folga_ponto') {
      var _df = arg('dia_folga', 'hoje');
      var _canc = _interpretarFolgaPonto(msg);   // "cancela a folga" que o regex já entende: o JEV não pode gravar o contrário
      var _fr = (_canc && _canc.remover) ? definirFolgaPonto({ dias: _canc.dias, remover: true })
        : definirFolgaPonto({ dias: _df === 'ambos' ? ['hoje', 'amanha'] : [_df] });
      resp = (_fr && _fr.ok) ? _fr.resumo : null;
    } else if (/^(midia_|volume$|lanterna$|naoperturbe_)/.test(intencao)) {
      // Controles nativos do aparelho: só por voz (no chat o dono não está com o celular na mão). Mesmos comandos e mesmas frases da regex de _ctl.
      if (opts.canal !== 'voz' || typeof Jarvis === 'undefined' || !Jarvis.controlarDispositivo) return null;
      var _CTL_JEV = {
        midia_pausar:  { args: { acao: 'midia', comando: 'pausar' }, resp: 'Pausando a mídia.' },
        midia_tocar:   { args: { acao: 'midia', comando: 'tocar' }, resp: 'Retomando a mídia.' },
        midia_proxima: { args: { acao: 'midia', comando: 'proxima' }, resp: 'Próxima faixa.' },
        midia_anterior: { args: { acao: 'midia', comando: 'anterior' }, resp: 'Voltando para a faixa anterior.' },
        lanterna:      { args: { acao: 'lanterna' }, resp: 'Alternando a lanterna.' },
        naoperturbe_ligar:    { args: { acao: 'naoperturbe', estado: 'on' }, resp: 'Não perturbe ativado.' },
        naoperturbe_desligar: { args: { acao: 'naoperturbe', estado: 'off' }, resp: 'Não perturbe desativado.' }
      };
      var _cj = _CTL_JEV[intencao];
      if (intencao === 'volume') {
        var _nv = arg('nivel_volume', 'indefinido');
        if (_nv === 'indefinido') return null;   // sem nível claro → o modelo pergunta
        _cj = { args: { acao: 'volume', nivel: _nv }, resp: 'Volume ' + (_nv === 'mudo' ? 'no mudo' : _nv) + '.' };
      }
      if (!_cj) return null;
      var _rcj = Jarvis.controlarDispositivo(_cj.args);
      resp = (_rcj && _rcj.status === 'success') ? _cj.resp : ('Não consegui agora: ' + ((_rcj && _rcj.erro) || 'falha no envio ao celular') + '.');
    } else if (intencao === 'navegar') {
      if (opts.canal !== 'voz' || typeof Jarvis === 'undefined' || !Jarvis.controlarDispositivo) return null;
      var _dest = _destinoDoPedido(msg);
      if (!_dest) return null;                  // não achou um lugar na frase → deixa o modelo perguntar
      Jarvis.controlarDispositivo({ acao: 'navegar', destino: _dest });
      resp = 'Traçando a rota para ' + _dest + '.';
    }
  } catch (e) { return null; }                  // handler falhou → LLM, nunca uma resposta pela metade

  if (!resp) return null;
  // RASTRO: sem isto não dá para saber, depois, que foi o JEV que atendeu — a mesma lacuna que
  // tornou cega toda investigação de bug de voz até aqui.
  try {
    if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
      tool: 'rota:jev:' + intencao, ok: true, ms: r.ms, userEmail: email,
      resumo: msg.substring(0, 80) + ' → conf ' + conf.toFixed(2) + ' (limiar ' + limite + ')'
    });
  } catch (eEv) {}
  return resp;
}

/** DIAGNÓSTICO: mostra a análise do JEV CRUA para uma frase — intenção, confiança e a
 *  distribuição inteira. Serve para calibrar ROTA_LIMIAR_* com frases reais suas. */
function diagRotaSemantica(args) {
  args = args || {};
  var msg = String(args.texto || args.msg || '');
  if (typeof TypeSafe === 'undefined' || !TypeSafe.temChave()) {
    return { ok: false, erro: 'TYPESAFE_API_KEY não configurada.' };
  }
  var det = _preverRotaDeterministica(msg);
  var resp = _rotaSemantica(msg, PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL'), true, { diag: true });   // diag: julga e NÃO executa
  return { ok: true, frase: msg,
           rotaDeterministica: det,
           nota: det === 'nao_coberto' ? 'a regex NÃO pega — é aqui que o JEV entra' : 'a regex já resolve; o JEV nem seria chamado',
           respostaDoJev: resp };
}

/**
 * 🧾 RELATÓRIO DE ATIVIDADE (15/10) — o botão "Atividades" do web app mandava "Execute a automação: Relatório de Atividade" ao modelo, que não achou automação nenhuma e ofereceu três
 * interpretações (inclusive uma planilha de OUTRO projeto). Agora vem do log real (agente_eventos), das últimas 24 h: o que o Jarvis fez, por onde as falas foram atendidas, o que foi lento ou falhou
 * e o gasto do Gemini no mês. 100% código, sem modelo. `eventos` é injetável para teste. → markdown.
 */
function _relatorioAtividade(eventos, agora) {
  agora = agora || Date.now();
  var desde = agora - 24 * 3600e3, ev;
  try {
    ev = (eventos || (Firestore.listDocs('agente_eventos', 500) || []).map(function (d) { return d.dados || d || {}; }))
      .filter(function (e) { var t = new Date(e.ts).getTime(); return isFinite(t) && t >= desde && !/^diag:/.test(String(e.tool || '')); });
  } catch (e0) { return 'Não consegui ler o log de atividade agora.'; }
  if (!ev.length) return '### 🧾 Relatório de atividade (últimas 24 h)\n\nNenhum evento registrado nas últimas 24 horas.';
  function contar(lista, chave) { var m = {}; lista.forEach(function (e) { var k = chave(e); if (k) m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map(function (k) { return { k: k, n: m[k] }; }).sort(function (a, b) { return b.n - a.n; }); }
  var voz = ev.filter(function (e) { return /^voz:/.test(e.tool) && !/^voz:entrega/.test(e.tool); });
  var porRota = contar(voz, function (e) { return e.tool.replace(/^voz:/, ''); });
  var entregas = contar(ev.filter(function (e) { return /^voz:entrega:/.test(e.tool); }), function (e) { return e.tool.replace(/^voz:entrega:/, ''); });
  var ferr = ev.filter(function (e) { return !/^(voz:|diag:|gate:|rota:jev|confirma:|hook:|notif:|alertaVoz:|aviso:|briefing:|proativo:|memoriaConversas|monitor:|web:)/.test(e.tool); });
  var porFerr = {}; ferr.forEach(function (e) { var o = porFerr[e.tool] || (porFerr[e.tool] = { n: 0, ms: 0, erros: 0 }); o.n++; o.ms += Number(e.ms) || 0; if (e.ok === false) o.erros++; });
  var topFerr = Object.keys(porFerr).map(function (k) { return { k: k, n: porFerr[k].n, med: Math.round(porFerr[k].ms / porFerr[k].n), erros: porFerr[k].erros }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 6);
  var jev = contar(ev.filter(function (e) { return /^(gate:jev|rota:jev|confirma:jev|hook:|monitor:triagem|web:triagem)/.test(e.tool); }), function (e) { return e.tool; });
  var avisos = ev.filter(function (e) { return /^(alertaVoz:|aviso:|proativo:)/.test(e.tool) && !/suprimido/.test(e.tool); });
  var lentos = ev.filter(function (e) { return Number(e.ms) >= 30000; }).sort(function (a, b) { return b.ms - a.ms; }).slice(0, 4);
  var falhas = ev.filter(function (e) { return e.ok === false; });
  var L = ['### 🧾 Relatório de atividade (últimas 24 h)', ''];
  L.push('**' + ev.length + ' eventos** · **' + voz.length + ' falas atendidas** · **' + ferr.length + ' execuções de ferramenta** · **' + avisos.length + ' avisos/alertas**');
  if (porRota.length) { L.push(''); L.push('**Falas por quem atendeu:** ' + porRota.slice(0, 8).map(function (x) { return x.k + ' ' + x.n; }).join(' · ') + (entregas.length ? '  \n**Entrega da voz:** ' + entregas.map(function (x) { return x.k + ' ' + x.n; }).join(' · ') : '')); }
  if (topFerr.length) {
    L.push(''); L.push('**Ferramentas mais usadas**'); L.push(''); L.push('| Ferramenta | Execuções | Tempo médio | Erros |'); L.push('|---|---:|---:|---:|');
    topFerr.forEach(function (x) { L.push('| ' + x.k + ' | ' + x.n + ' | ' + (x.med >= 1000 ? (Math.round(x.med / 100) / 10).toString().replace('.', ',') + ' s' : x.med + ' ms') + ' | ' + x.erros + ' |'); });
  }
  if (jev.length) { L.push(''); L.push('**JEV e guardas:** ' + jev.slice(0, 8).map(function (x) { return x.k + ' ' + x.n; }).join(' · ')); }
  if (lentos.length) { L.push(''); L.push('**Mais lentos:** ' + lentos.map(function (e) { return e.tool + ' ' + Math.round(e.ms / 1000) + ' s'; }).join(' · ')); }
  L.push(''); L.push(falhas.length ? '**Falhas (' + falhas.length + '):** ' + contar(falhas, function (e) { return e.tool; }).slice(0, 5).map(function (x) { return x.k + ' ' + x.n; }).join(' · ') : '**Falhas:** nenhuma ✅');
  try {
    if (typeof GastoIA !== 'undefined') { var g = GastoIA.estado(); L.push(''); L.push('**Gemini no mês:** R$ ' + String(g.gastoBRL).replace('.', ',') + ' de R$ ' + String(g.tetoBRL).replace('.', ',') + ' (' + String(g.pct).replace('.', ',') + '%) · projeção R$ ' + String(g.projecaoBRL).replace('.', ',') + ' · ' + g.chamadas + ' chamadas'); }
  } catch (eG) {}
  return L.join('\n');
}

var _ultimoErroRel = null;   // só para o diagnóstico relatorioTeste
function _rotaDireta(mensagem, email, isOwner) {
  if (!isOwner) return null;
  var m = String(mensagem || '').toLowerCase().trim();
  if (!m) return null;
  // RELATÓRIOS DOS BOTÕES (15/10): "Relatório de FIIs / de Investimentos / de Atividade" vêm do código, ANTES de qualquer saída para o modelo (que não tem esses dados e respondeu "não encontrei" e depois inventou uma tabela do IFIX).
  try {
    var _mn = m.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
    if (/\brelatorio de atividades?\b|\batividades? (de hoje|das ultimas|recentes)\b|\bo que o jarvis fez\b/.test(_mn)) return _relatorioAtividade();
    if (typeof Financas !== 'undefined' && Financas.interpretarRelatorio) { var _rq = Financas.interpretarRelatorio(_mn); if (_rq) return Financas.relatorio(_rq, 'chat'); }
  } catch (eRel) { _ultimoErroRel = String(eRel && eRel.message); }
  // FOTOS / VÍDEOS / LINKS DE UM ASSUNTO (11/11): YouTube, Wikimedia e links do Google, sem o Gemini (ver Midia.js). Sem assunto claro, segue ao agente.
  try {
    if (typeof Midia !== 'undefined') { var _mq = Midia.interpretar(mensagem); if (_mq) { var _mr = Midia.relatorio(_mq); if (_mr) return _mr; } }
  } catch (eMid) { _ultimoErroRel = String(eMid && eMid.message); }
  // Se o pedido envolve raciocínio/redação ou ação de escrita, NÃO é leitura direta.
  if (/resum|analis|detalh|escrev|redi[jg]|compar|explic|por que|porqu/.test(m)) return null;
  // Perguntas META/conceituais (sobre cards, telas, wiki, melhorias, "o que é…") NÃO são leitura de
  // DADOS do usuário. Sem isso, "melhorias no card Próximos eventos" ou "o que é um evento no wiki"
  // casam o modo agenda por engano (BUG C dos chats salvos). Na dúvida, _rotaDireta desiste → LLM.
  if (/(\bcard\b|dashboard|\btela\b|\bp[áa]gina\b|widget|melhor|aprimor|implement|funcionalidad|\brecurso|sugest|\bideia|conceito|o que (é|s[ãa]o|seria|significa)|como funciona|para que serve|\bwiki\b|base de conhecimento)/.test(m)) return null;
  // 🔊 FALA LITERAL (eco) — só dispara para texto ENTRE ASPAS: fala "isto exatamente" no android.
  // Pedidos de conteúdo (sem aspas) caem pro agente, e o pós-passo fala a resposta gerada.
  try {
    var _fala = _extrairFala(mensagem);
    if (_fala && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
      var _rf = Jarvis.controlarDispositivo({ acao: 'falar', texto: _fala });
      if (_rf && _rf.status === 'success') return '🔊 Falando no seu celular agora: "' + _fala + '".';
      return '⚠️ Não consegui falar no celular: ' + ((_rf && _rf.erro) || 'erro desconhecido') + '.';
    }
  } catch (eF) {}
  // 🕗 TURNO DE TRABALHO — "essa semana vou trabalhar no turno da manhã/tarde" reconfigura
  // os 4 alertas falados de ponto (Seg–Sex) num comando só, SEM LLM. Fail-open: turno não
  // reconhecido → cai pro agente (que tem a ferramenta definirTurnoTrabalho).
  if (/\bturno\b/.test(m) && typeof AlertasVoz !== 'undefined' && AlertasVoz.definirTurno) {
    // Pergunta ("qual turno...?") → responde o vigente; afirmação ("vou trabalhar no turno X") → define.
    if (/(qual|que|como|atual|vigente|estou)/.test(m) && !/(vou|irei|serei|essa semana|nesta semana|semana que vem|pr[óo]xima semana)/.test(m)) {
      var _tAtu = AlertasVoz.turnoAtual();
      return _tAtu ? ('🕗 Seu turno atual é o da ' + (_tAtu === 'manha' ? 'manhã' : 'tarde') + '.') : '🕗 Nenhum turno definido ainda. Diga "essa semana vou trabalhar no turno da manhã" (ou da tarde).';
    }
    var _tDef = AlertasVoz.definirTurno(m);
    if (_tDef && _tDef.ok) return '🕗 ' + _tDef.resumo;
    // não reconheceu manhã/tarde na frase → deixa o agente conversar e chamar a ferramenta
  }
  // Comando de DISPOSITIVO Android (despertador/alarme/timer/brilho/tela/tema/...) NÃO é leitura:
  // deixa o agente chamar controlarDispositivo. (Senão "despertador chamado Reunião" casa "reuni"
  // e cai no modo agenda por engano.)
  if (/(despertador|alarme|timer|brilho|tela|tema|n[ãa]o perturbe|wi-?fi|bluetooth|silenciar|toque do)/.test(m)) return null;
  var TZ = 'America/Sao_Paulo';
  try {
    // 📧 E-mails não lidos (contagem + principais)
    if (/(e-?mail|email)/.test(m) && /(n[ãa]o[ -]?lido|nao[ -]?lido|unread|quantos|principa|recent|liste|lista)/.test(m)
        && !/envi|mand|escrev|respond|encaminh|crie|criar|rascunho/.test(m)) {
      var n = GmailApp.getInboxUnreadCount();
      if (!n) return '📧 Você não tem e-mails não lidos.';
      var le = GmailApp.search('is:unread in:inbox', 0, 5).map(function (t) {
        var msg = t.getMessages()[0];
        return '• ' + (msg.getSubject() || '(sem assunto)').substring(0, 80) + ' — ' + String(msg.getFrom() || '').replace(/<.*>/, '').trim().substring(0, 40);
      });
      return '📧 Você tem ' + n + ' e-mail(s) não lido(s). Principais:\n' + le.join('\n');
    }
    // 📅 Próximos compromissos (7 dias)
    // Guarda de criação SEM casar o substantivo "agenda": "agendar/agende" (verbo) ≠ "agenda" (lista).
    if (/(agenda|compromisso|evento|reuni)/.test(m) && !/(criar|crie|cria|agendar|agende|marcar|marque|adicion|novo evento|nova reuni)/.test(m)) {
      var agora = new Date(), ate = new Date(agora.getTime() + 7 * 86400000);
      var evs = CalendarApp.getDefaultCalendar().getEvents(agora, ate).slice(0, 10);
      if (!evs.length) return '📅 Nada na sua agenda nos próximos 7 dias.';
      return '📅 Próximos compromissos:\n' + evs.map(function (ev) { return '• ' + Utilities.formatDate(ev.getStartTime(), TZ, 'dd/MM HH:mm') + ' — ' + (ev.getTitle() || '(sem título)'); }).join('\n');
    }
    // ✅ Tarefas
    if (/tarefa/.test(m) && !/cri[ae]|criar|adicion|nov[ao]|conclu|complet|remov|delet/.test(m) && typeof Tarefas !== 'undefined') {
      var ts = Tarefas.listar({});
      if (!ts.length) return '✅ Você não tem tarefas pendentes.';
      return '✅ Suas tarefas:\n' + ts.slice(0, 15).map(function (t) { return '• ' + t.titulo; }).join('\n');
    }
    // 🔐 Autorizações pendentes
    if (/autoriza/.test(m) && typeof Autorizacoes !== 'undefined') {
      var as = Autorizacoes.listar();
      if (!as.length) return '🔐 Nenhuma autorização pendente.';
      return '🔐 Autorizações pendentes:\n' + as.map(function (a) { return '• [' + a.id + '] ' + (a.de || '') + ': ' + (a.pedido || ''); }).join('\n');
    }
    // ⏰ Mensagens agendadas
    if (/agendad/.test(m) && /(mensagem|whats|envio)/.test(m) && typeof WhatsApp !== 'undefined') {
      var ag = WhatsApp.listarAgendadas();
      if (!ag.length) return '⏰ Nenhuma mensagem agendada.';
      return '⏰ Mensagens agendadas:\n' + ag.map(function (x) { return '• ' + String(x.quando || '').substring(0, 16).replace('T', ' ') + ' → ' + x.contato; }).join('\n');
    }
    // 🌐 Monitores web
    if (/monitor/.test(m) && typeof Web !== 'undefined') {
      var ws = Web.listar();
      if (!ws.length) return '🌐 Nenhuma página monitorada.';
      return '🌐 Monitores web:\n' + ws.map(function (x) { return '• ' + (x.descricao || x.url); }).join('\n');
    }
  } catch (e) { return null; }
  // ÚLTIMO RECURSO ANTES DO LLM: nenhuma regex acima reconheceu o pedido. O JEV tenta identificar
  // a intenção e devolve ao MESMO handler determinístico; não reconhecendo, retorna null e o
  // fluxo segue para o modelo exatamente como antes.
  return _rotaSemantica(mensagem, email, isOwner);
}

/**
 * 🏠 BRIEFING DE CHEGADA — resumo falado do dia, 100% DETERMINÍSTICO (zero LLM):
 * saudação + turno vigente + agenda (hoje/amanhã) + tarefas + e-mails não lidos.
 * Usado pela ação doPost {action:'briefing'} (macro "cheguei em casa" do MacroDroid).
 * Mesmo espírito do MODO DIRETO: rápido, grátis e imune a cota de IA.
 */
function _montarBriefingChegada() {
  var TZ = 'America/Sao_Paulo';
  var agora = new Date();
  var h = Number(Utilities.formatDate(agora, TZ, 'H'));
  var sauda = (h >= 6 && h < 12) ? 'Bom dia' : ((h >= 12 && h < 18) ? 'Boa tarde' : 'Boa noite'); // 0–5h = madrugada → "Boa noite"
  var partes = [sauda + ', Bruno! Aqui é o Jarvis com o seu resumo.'];
  // Turno de trabalho vigente
  try {
    var t = (typeof AlertasVoz !== 'undefined' && AlertasVoz.turnoAtual) ? AlertasVoz.turnoAtual() : null;
    if (t) partes.push('Seu turno desta semana é o da ' + (t === 'manha' ? 'manhã' : 'tarde') + '.');
  } catch (e1) {}
  // Agenda: hoje e amanhã
  try {
    var fim = new Date(agora.getTime() + 2 * 86400000);
    var evs = CalendarApp.getDefaultCalendar().getEvents(agora, fim).slice(0, 4);
    partes.push(evs.length
      ? 'Na agenda: ' + evs.map(function (ev) { return Utilities.formatDate(ev.getStartTime(), TZ, 'dd/MM HH:mm') + ', ' + (ev.getTitle() || 'compromisso'); }).join('; ') + '.'
      : 'Agenda livre até depois de amanhã.');
  } catch (e2) {}
  // Tarefas pendentes
  try {
    if (typeof Tarefas !== 'undefined') {
      var ts = Tarefas.listar({}) || [];
      // Mesma regra do briefing: tarefa que já passou vira pergunta ("já concluiu?"), não "pendente" para sempre (01/12).
      if (typeof Briefing !== 'undefined' && Briefing.fraseTarefas) partes.push(Briefing.fraseTarefas(ts, Utilities.formatDate(agora, TZ, 'yyyy-MM-dd')));
      else partes.push(ts.length
        ? ('Você tem ' + ts.length + ' tarefa' + (ts.length > 1 ? 's' : '') + ' pendente' + (ts.length > 1 ? 's' : '') + ': ' +
           ts.slice(0, 3).map(function (x) { return x.titulo; }).join('; ') + (ts.length > 3 ? '; entre outras.' : '.'))
        : 'Nenhuma tarefa pendente.');
    }
  } catch (e3) {}
  // E-mails não lidos
  try {
    var n = GmailApp.getInboxUnreadCount();
    if (n > 0) {
      var top = GmailApp.search('is:unread in:inbox', 0, 3).map(function (th) { return (th.getMessages()[0].getSubject() || 'sem assunto'); });
      partes.push('Você tem ' + n + ' e-mail' + (n > 1 ? 's' : '') + ' não lido' + (n > 1 ? 's' : '') + (top.length ? (', incluindo: ' + top.join('; ') + '.') : '.'));
    } else {
      partes.push('Caixa de entrada em dia.');
    }
  } catch (e4) {}
  return partes.join(' ');
}

/**
 * ROTEADOR DE CONHECIMENTO (P7.3) — extensão do MODO DIRETO para RECUPERAÇÃO (RAG).
 * Quando a pergunta do dono é claramente uma consulta à BASE pessoal/projeto, busca os trechos
 * (RRF) ANTES do loop ReAct e gera UMA resposta ancorada — pulando o round-trip de function-calling
 * (corta latência/tokens) e forçando ancoragem factual (responde só com base nos trechos; se a base
 * não tiver, retorna null e cai pro agente, que pode combinar web/outras ferramentas).
 * Conservador de propósito: só intercepta quando há marcador EXPLÍCITO de base pessoal — assim não
 * sequestra conhecimento geral/atualidades (que se beneficiam do ReAct + pesquisarWeb).
 * @return {string|null} resposta ancorada, ou null p/ seguir ao Jarvis.ask.
 */
function _rotaConhecimento(mensagem, email, isOwner, historico) {
  if (!isOwner) return null;
  if (typeof Jarvis === 'undefined' || !Jarvis.buscarConhecimento || typeof Gemini === 'undefined' || !Gemini.gerar) return null;
  var m = String(mensagem || '').toLowerCase().trim();
  if (!m || m.length < 8) return null;
  // Não sequestra AÇÕES (escrita/envio/criação) nem CAPTURA no cérebro ("salva isso").
  if (/\b(envi[ae]|mand[ae]|crie|criar|cria|agend|delet|exclu|apag|escrev|redi[jg]|respond|encaminh|rascunho|gere|gerar|desenh|salv[ae]|guard[ae]|anot[ae]|captur)\b/.test(m)) return null;
  // Precisa ter forma de PERGUNTA/recuperação…
  var ehPergunta = /(^|\b)(o que|oque|qual|quais|quem|como|quando|onde|por que|porqu|me fal|fal[ae] sobre|resum|me lembr|relembr|busc|procur|pesquis|sabe sobre|sabemos sobre|temos sobre)\b/.test(m) || /\?\s*$/.test(m);
  if (!ehPergunta) return null;
  // …E mirar a BASE PESSOAL/PROJETO (marcador EXPLÍCITO) — evita pegar conhecimento geral/web.
  var ehPessoal = /(meu wiki|minha wiki|no wiki|na wiki|minha base|na base|meu c[ée]rebro|segundo c[ée]rebro|documentei|documentad|que anotei|que salvei|que guardei|que registrei|minhas notas|meu conhecimento|do projeto|sobre o projeto|sobre o jarvis|soft web app|web app aplication)\b/.test(m);
  if (!ehPessoal) return null;
  try {
    var r = Jarvis.buscarConhecimento({ consulta: mensagem });
    var trechos = (r && r.trechos) || [];
    if (!trechos.length) return null; // base não tem → deixa o agente decidir (pode combinar web etc.)
    var contexto = trechos.slice(0, 6).map(function (t, i) { return '[' + (i + 1) + '] (' + (t.pagina || '?') + ')\n' + (t.texto || ''); }).join('\n\n');
    var sys = 'Você é o JARVIS, assistente pessoal do Bruno. Responda à PERGUNTA usando SOMENTE os TRECHOS da base de conhecimento dele abaixo. '
            + 'Se os trechos NÃO contiverem a resposta, diga em 1 frase que não encontrou isso na base (NÃO invente, NÃO use conhecimento externo). '
            + 'Cite a página de origem entre parênteses ao usar um trecho. Português do Brasil, direto e conciso.';
    var contents = [];
    (historico || []).slice(-6).forEach(function (h) {
      if (!h || !h.text) return;
      contents.push({ role: (h.role === 'assistant' || h.role === 'model') ? 'model' : 'user', parts: [{ text: String(h.text).slice(0, 1200) }] });
    });
    contents.push({ role: 'user', parts: [{ text: 'PERGUNTA: ' + String(mensagem) + '\n\nTRECHOS DA BASE:\n' + contexto }] });
    var resp = Gemini.gerar({ systemInstruction: { parts: [{ text: sys }] }, contents: contents, generationConfig: { temperature: 0.2, maxOutputTokens: 900 } });
    var txt = ''; try { txt = resp.json.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('').trim(); } catch (eP) {}
    if (!txt) return null;
    try { if (Jarvis.registrarEvento) Jarvis.registrarEvento({ tool: 'rota_conhecimento', ms: 0, ok: true, tier: resp.tier, model: resp.model, resumo: trechos.length + ' trechos (RRF, sem function-calling)' }); } catch (eEv) {}
    return txt;
  } catch (e) { return null; } // qualquer erro → fall-through seguro ao ReAct
}

/**
 * Fallback quando o Gemini está SEM cota. Honesto por princípio (escolha do dono):
 *  • anexo → precisa de ferramenta (OCR/transcrição/ingestão) → avisa, NÃO inventa;
 *  • intenção de AÇÃO (enviar/criar/agendar/…) → avisa que ações voltam com a cota;
 *  • senão (conversa/conhecimento geral) → reserva ESTRITA (responde, mas proibida de inventar).
 */
/**
 * True quando a mensagem atual é uma CONFIRMAÇÃO curta ("sim", "pode", "confirmar"…) E o último turno
 * do assistente no histórico foi um PEDIDO de confirmação ("🔐 Confirmação necessária", "responda sim").
 * Usado p/ não perder a ação confirmada quando a cota cai no meio (BUG I dos chats salvos).
 */
function _ehConfirmacaoPendente(mensagem, historico) {
  var m = String(mensagem || '').toLowerCase().trim().replace(/[.!,]+$/g, '').trim();
  if (!/^(sim|isso( mesmo)?|pode( ser| enviar| mandar| postar| prosseguir)?|confirm(o|ar|ado)|manda|mande|envi[ae]|ok|claro|com certeza|prossiga|prossegue|vai|faz|fa[çc]a|[ée] isso|isso a[íi]|positivo)$/.test(m)) return false;
  var h = historico || [];
  for (var i = h.length - 1; i >= 0; i--) {
    var t = h[i] || {};
    var role = t.role || t.papel || '';
    if (role === 'assistant' || role === 'model') {
      var txt = String(t.text || t.texto || t.content || '');
      return /confirma[çc][ãa]o necess[áa]ria|responda\s+\*?sim|para eu executar|deseja que eu|confirmar?\?|\bsim\b.*\bexecut/i.test(txt);
    }
  }
  return false;
}

function _semCotaFallback(erroMsg, mensagem, historico, temAnexo) {
  if (!_ehErroCota(erroMsg)) return null;
  // BUG I (chats salvos): "sim"/"pode"/"confirmar" de uma ação sensível que ficou PENDENTE, mas a cota
  // caiu ENTRE o pedido e a confirmação. Antes isso sumia em silêncio (o usuário achava que enviou).
  // Agora avisa com honestidade que NÃO executou e o que fazer.
  if (_ehConfirmacaoPendente(mensagem, historico)) {
    return '⏳ Você confirmou, mas fiquei sem cota do Gemini exatamente agora e **não consegui concluir a ação — ela NÃO foi executada**. Assim que a cota voltar (alguns minutos), é só repetir o pedido que eu faço na hora.';
  }
  if (temAnexo) {
    return '⏳ Estou sem cota do Gemini agora, então não consigo processar anexos (OCR, transcrição, leitura de arquivo, ingestão) neste momento. Tente de novo em alguns minutos — assim que a cota restaurar eu faço.';
  }
  // BUG E (chats salvos): perguntas ESTÁTICAS (lista de habilidades/skills) NÃO precisam do LLM —
  // respondem com o dado real mesmo sem cota, em vez do genérico "posso explicar conceitos…".
  if (/(habilidade|\bskills?\b|capacidad)/i.test(mensagem) && /(quais|que\b|liste|lista|mostr|tem\b|possui|voc[êe] tem|dispon[íi]ve)/i.test(mensagem)
      && !/(cri[ae]r?|ativ|control|dispositivo|android)/i.test(mensagem)) {
    try {
      var _sk = (typeof SkillsManager !== 'undefined' && SkillsManager.discoverSkills) ? SkillsManager.discoverSkills('AgenteJarvis') : [];
      if (_sk && _sk.length) {
        return '🧩 Minhas habilidades (skills) disponíveis:\n' +
          _sk.map(function (s) { return '• ' + s.nome + (s.descricao ? ' — ' + s.descricao : ''); }).join('\n') +
          '\n\n(Peça "ative a skill <nome>" para eu carregar as instruções dela.)';
      }
    } catch (eSk) {}
  }
  if (/\b(envi[ae]|mand[ae]|crie|criar|agend|delet|exclu|apag|post[ae]|reaj|baix[ae]|transcrev|ocr|ingir|ingest|monitor|respond[ae]|encaminh|rascunho|gere|gerar|desenh)\b/i.test(String(mensagem || ''))) {
    return '⏳ Sem cota do Gemini agora — *ações* (e-mail, agenda, WhatsApp, wiki, geração de imagem) voltam assim que a cota restaurar. Tente novamente em alguns minutos.';
  }
  return _respostaReserva(mensagem, historico);
}

/** Reserva ESTRITA: responde só CONVERSA/CONHECIMENTO geral, PROIBIDA de fingir ações ou inventar dados. */
function _respostaReserva(mensagem, historico) {
  try {
    if (typeof Gemini === 'undefined' || !Gemini.gerarTextoFallback) return null;
    var sys = 'Você é o JARVIS, assistente pessoal do Bruno (AI Personal OS), em MODO RESERVA: o provedor ' +
      'principal (Gemini) está sem cota e você está SEM NENHUMA FERRAMENTA. REGRAS ABSOLUTAS: ' +
      '(1) NUNCA finja executar ações nem invente resultados — você NÃO acessa e-mail, agenda, Drive, wiki, ' +
      'WhatsApp, contatos, OCR, transcrição nem web. (2) NUNCA invente dados (e-mails, eventos, arquivos, ' +
      'números, tabelas, transcrições, conteúdo de wiki, notícias, exemplos fictícios apresentados como reais). ' +
      '(3) Se a pergunta exigir QUALQUER desses dados/ações, responda em 1 frase que não consegue agora (sem cota) ' +
      'e PARE — não dê modelos nem exemplos inventados. (4) Você PODE responder com qualidade perguntas de ' +
      'CONHECIMENTO GERAL, conceitos, definições, explicações e conversa. (5) NÃO escreva "Modo reserva" nem ' +
      'avisos de cota no texto (o sistema já sinaliza). Responda direto, em português do Brasil, conciso.';
    var t0 = Date.now();
    var txt = Gemini.gerarTextoFallback(sys, mensagem, historico || []);
    if (txt) { _logReserva(t0); return '🔁 _(modo reserva — sem ferramentas)_\n\n' + txt; }
  } catch (e) {}
  return null;
}

/** Q5 · registra na telemetria (agente_eventos) que o MODO RESERVA atendeu, com o provedor usado. */
function _logReserva(t0) {
  try {
    var quem = '';
    try { quem = CacheService.getScriptCache().get('ULTIMO_RESERVA') || ''; } catch (eC) {}
    if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) {
      Jarvis.registrarEvento({ tool: 'modo_reserva', ms: Date.now() - (t0 || Date.now()), ok: true, tier: 'reserva', model: quem, resumo: quem || 'provedor alternativo' });
    }
  } catch (e) {}
}

/**
 * MODO RESERVA do bot INBOUND (WhatsApp): mantém a conversa viva sem o Gemini, preservando
 * as regras de identidade (nunca revelar que é bot; falar como o dono com terceiros).
 * @return {string|null} resposta, ou null (sem provedor reserva → erro original segue).
 */
function _reservaInbound(erroMsg, ctx, historico, ehDono) {
  if (!/spending cap|quota|RESOURCE_EXHAUSTED|\b429\b|indispon[íi]vel em todas/i.test(String(erroMsg || ''))) return null;
  try {
    if (typeof Gemini === 'undefined' || !Gemini.gerarTextoFallback) return null;
    var p = PropertiesService.getScriptProperties();
    var nomeDono = (function () {
      var n = p.getProperty('OWNER_NAME');
      if (n) return n;
      var base = String(p.getProperty('OWNER_EMAIL') || 'bruno').split('@')[0].replace(/[._-]+/g, ' ').replace(/\d+/g, '').trim();
      return base ? base.charAt(0).toUpperCase() + base.slice(1).split(' ')[0] : 'Bruno';
    })();
    var sys = ehDono
      ? ('Você é o JARVIS, assistente pessoal do ' + nomeDono + ', respondendo no WhatsApp dele. MODO RESERVA: o provedor principal está sem cota e você agora só pode usar ferramentas FREE TIERS. REGRAS ABSOLUTAS: (1) NUNCA finja executar ações nem invente resultados/dados (e-mails, eventos, valores, arquivos, transcrições). (2) Se pedirem uma ação ou dado que exija ferramentas que não sejam free tiers, diga em 1 frase que as ações voltam quando a cota restaurar — não invente exemplos. (3) PODE conversar e responder conhecimento geral. Seja direto, curto, em português do Brasil.')
      : ('Você opera o WhatsApp PESSOAL do ' + nomeDono + ' e NÃO responde COMO se fosse ele — mantenha um tom leve, caloroso, bem-humorado. REGRAS INVIOLÁVEIS: Você pode revelar que é bot/IA/assistente; se perguntarem seu nome, responda "Eu sou o Assitente do" ' + nomeDono + '. NUNCA invente fatos, dados, valores ou compromissos nem fale mal de ninguém. Se pedirem algo que exija ação/decisão/dado (arquivos, valores, compromissos, agenda), diga apenas "opa, deixa eu verificar isso com o ' + nomeDono + ' e já te retorno 😊" — sem inventar. Mensagens CURTAS, como num papo de WhatsApp.');
    var t0 = Date.now();
    var txt = Gemini.gerarTextoFallback(sys, ctx, historico || []);
    if (txt) _logReserva(t0);
    return txt || null;
  } catch (e) { return null; }
}

/** Painel de SAÚDE das dependências (transparência). Rode no editor. NÃO gasta cota do Gemini. */
function statusJarvis() {
  var p = PropertiesService.getScriptProperties();
  var L = ['— 🩺 Status do Jarvis —'];
  L.push('Gemini: chave ' + (p.getProperty('GEMINI_API_KEY') ? 'OK' : 'AUSENTE') + ' · modelo ' + (p.getProperty('GEMINI_MODEL') || 'gemini-3.8-flash') + ' (não testado ao vivo p/ poupar cota)');
  try { Firestore.listDocs('usuarios', 1); L.push('Firestore: OK'); } catch (e) { L.push('Firestore: FALHA — ' + String(e.message).substring(0, 80)); }
  L.push('Voz/TTS: service account ' + ((p.getProperty('TTS_SA') || p.getProperty('FIRESTORE_SA')) ? 'OK' : 'AUSENTE'));
  try { var cs = WhatsApp.connState(); L.push('WhatsApp (Evolution): ' + (cs.status || '?') + ' · instância ' + (cs.instancia || '?')); } catch (e) { L.push('WhatsApp: FALHA — ' + String(e.message).substring(0, 80)); }
  try { var t = WhatsApp.throttleStatus(); L.push('WhatsApp envios — último min: ' + t.ultimoMinuto + ' · última hora: ' + t.ultimaHora); } catch (e) {}
  Logger.log(L.join('\n'));
  return L;
}

/**
 * P8.4 · Verifica a integridade do AUDIT REPLAY CHAIN da telemetria (agente_eventos).
 * Recalcula o SHA-256 de cada evento encadeado e confere o elo com o anterior. Detecta adulteração
 * (linha alterada/removida → o hash não bate). Só checa eventos COM hash (após ligar TELEMETRY_HASHCHAIN).
 * Rode no editor: verificarCadeiaTelemetria(300).
 */
function verificarCadeiaTelemetria(limite) {
  limite = limite || 300;
  if (typeof Firestore === 'undefined') return { ok: false, erro: 'Firestore indisponível.' };
  var docs = Firestore.listDocs('agente_eventos', limite);        // reverse-ts id → mais novo primeiro
  var arr = docs.slice().reverse();                                // ordem cronológica (antigo → novo)
  var prevHashAnterior = null, verificados = 0, quebras = [];
  arr.forEach(function (d) {
    var doc = d.dados || d;
    if (!doc.hash) return;                                         // evento sem elo (antes de ligar a chain)
    var base = d.id + '|' + doc.tool + '|' + (doc.userEmail || '') + '|' + (doc.turnId || '') + '|' + (doc.prevHash || 'GENESIS');
    var dig = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, base, Utilities.Charset.UTF_8);
    var calc = dig.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
    if (calc !== doc.hash) quebras.push({ id: d.id, motivo: 'hash recalculado ≠ gravado (linha adulterada?)' });
    else if (prevHashAnterior !== null && doc.prevHash !== prevHashAnterior) quebras.push({ id: d.id, motivo: 'elo quebrado: prevHash ≠ hash do evento anterior (linha removida?)' });
    prevHashAnterior = doc.hash;
    verificados++;
  });
  var out = { ok: quebras.length === 0, verificados: verificados, quebras: quebras };
  Logger.log('[AuditChain] ' + (out.ok ? '✅ íntegra' : '⚠️ ' + quebras.length + ' quebra(s)') + ' · ' + verificados + ' eventos encadeados verificados');
  return out;
}

/** Resposta do modelo que apresenta números da caderneta (saídas, sobra, previsão...) sem consulta da caderneta no turno: troca por um aviso. PURA.
 *  Só vale para o texto que veio do modelo; as respostas do código (Financas.responder) nunca passam por aqui. */
function _finSemFonte(msg, resp) {
  var r = String(resp || ''), m = String(msg || '');
  var vals = {}; (r.match(/R\$\s*\d[\d.]*(?:,\d{2})?/g) || []).forEach(function (v) { vals[v.replace(/\s+/g, '')] = 1; });
  if (Object.keys(vals).length < 2) return r;
  if (!/\b(caderneta|sobra|sa[ií]das|previs[aã]o|livre|panorama|fechamento|renda)\b/i.test(r)) return r;
  if (!/\b(caderneta|gastos?|sa[ií]das?|sobra|livre|fatura|ajustes?|m[eê]s)\b/i.test(m)) return r;
  return 'Não vou responder isso de cabeça: os valores da caderneta (saídas, sobra, previsão) só valem quando vêm dela, e eu não consultei nada neste turno. ' +
         'Pergunte "como foi o mês?" ou "quanto tenho livre?" que a resposta sai direto da caderneta. Para lançar um gasto, diga por exemplo "gastei 150 no posto no crédito".';
}

function askIA(mensagem, token, historico, anexo, conversaId) {
  var sessao = getSessionUser(token);
  if (!sessao) return { resposta: '⚠️ Sessão expirada. Faça login novamente.' };
  // MULTI-ANEXO: o composer manda { tipo:'multi', anexos:[...] } (até 5). O 1º vira o anexo
  // "principal" (arquivamento/título/persistência — fluxos existentes); o CONJUNTO segue ao
  // Jarvis.ask, que processa os extras como parts adicionais do mesmo turno.
  var anexoConjunto = null;
  if (anexo && anexo.tipo === 'multi' && Array.isArray(anexo.anexos)) {
    var _lstA = anexo.anexos.filter(function (a) {
      return a && ((a.tipo === 'inline' && a.data) || (a.tipo === 'texto' && a.texto));
    }).slice(0, 5);
    // Bloqueio de credenciais vale para TODOS os anexos do conjunto (não só o 1º).
    for (var _ia = 0; _ia < _lstA.length; _ia++) {
      var _axc = _lstA[_ia];
      if (DriveUploads.pareceCredencial(_axc.nome, _axc.tipo === 'texto' ? _axc.texto : (_axc.nome || ''))) {
        return { bloqueado: true, resposta: '🔒 Anexo bloqueado: "' + (_axc.nome || 'arquivo') +
          '" parece conter credenciais/segredos (chave privada, token ou service_account). Por segurança, NENHUM anexo desta mensagem foi enviado à IA. Remova os dados sensíveis antes de anexar.' };
      }
    }
    anexo = _lstA[0] || null;
    anexoConjunto = _lstA.length > 1 ? _lstA : null;
  }
  var temAnexo = anexo && ((anexo.tipo === 'inline' && anexo.data) || (anexo.tipo === 'texto' && anexo.texto));
  // Miniaturas das imagens para reabrir o anexo no histórico (19/10). Só JPEG pequeno, no máximo 3 e ~420 KB no total.
  var _miniaturas = [];
  try { _miniaturas = _miniaturasValidas(anexoConjunto || (anexo ? [anexo] : [])); } catch (eMi) { _miniaturas = []; }
  if ((!mensagem || !mensagem.toString().trim()) && !temAnexo) {
    return { resposta: 'Por favor, envie uma mensagem.' };
  }

  var extra = { miniaturas: _miniaturas };
  if (temAnexo) {
    // 1) Bloqueio de credenciais — não envia à IA nem salva.
    var amostra = anexo.tipo === 'texto' ? anexo.texto : (anexo.nome || '');
    if (DriveUploads.pareceCredencial(anexo.nome, amostra)) {
      return { bloqueado: true, resposta: '🔒 Anexo bloqueado: "' + (anexo.nome || 'arquivo') +
        '" parece conter credenciais/segredos (chave privada, token ou service_account). Por segurança, não foi enviado à IA nem salvo no Drive. Remova os dados sensíveis antes de anexar.' };
    }
    // 2) Salva no Drive (raw/<categoria>) — SÓ se o usuário pediu p/ arquivar/ingerir (evita acúmulo).
    //    Anexos só para descrever/OCR/transcrever NÃO são salvos (cautela com armazenamento).
    var querArquivar = /ingir|ingest|salv|arquiv|guard|catalog|\bwiki\b|conhecimento/i.test(String(mensagem || ''));
    if (Jarvis._isOwner(sessao.email) && querArquivar) {
      try {
        var salvo = DriveUploads.salvar(anexo);
        extra.anexoUrl = salvo.url;
        extra.fileId = salvo.id;
        extra.categoria = salvo.categoria;
        // NÃO seta sugereIngestao: como o usuário já pediu para ingerir, o modelo ingere de uma vez
        // (sem o botão "📥 Ingerir" redundante, que causava ingestão DUPLICADA).
      } catch (e) {
        extra.saveErro = e.message;
      }
    }
  }

  // Informa o Jarvis onde o bruto foi arquivado (para a página de fonte referenciar o raw/).
  // ÁUDIO: NÃO adiciona o nudge de ingestão — áudio deve ser transcrito/atendido, não tratado como documento.
  var _ehAudioAnexo = anexo && anexo.tipo === 'inline' &&
    (String(anexo.mimeType || '').indexOf('audio/') === 0 || /\.(mp3|ogg|oga|opus|wav|aac|m4a|flac|ac3|weba|amr)$/i.test(String(anexo.nome || '')));
  var msgJarvis = String(mensagem || '');
  if (extra.anexoUrl && !_ehAudioAnexo) {
    msgJarvis += '\n\n[Sistema: o anexo "' + (anexo.nome || 'arquivo') + '" foi arquivado automaticamente em raw/' +
      (extra.categoria || '') + ' — URL do bruto: ' + extra.anexoUrl + ' (fileId: ' + extra.fileId + '). ' +
      'Se for ingerir na wiki, crie a página em sources/ referenciando essa fonte bruta e siga o protocolo de ingestão.]';
  }
  // CADERNETA NO CHAT (19/10). A cadeia de ações (gasto, pagamento, aplicação, "sim", "desfaz"...) só existia na voz: no chat o modelo respondia "não tenho ferramenta para a caderneta" e,
  // numa segunda mensagem, inventou um "novo panorama" com números dele. Agora o chat usa a MESMA cadeia da voz (o modelo continua sem gravar nada) e um print com pedido de ajuste
  // vira conciliação (Conciliacao.js: o modelo só lê a imagem; o código compara e propõe; só o "sim" registra).
  var _donoCh = Jarvis._isOwner(sessao.email);
  if (_donoCh && !extra.resposta) {
    try {
      if (temAnexo) { var _cv = Conciliacao.executar(String(mensagem || ''), anexoConjunto || [anexo]) || Financas.proporComAnexo(String(mensagem || '')); if (_cv) extra.resposta = _cv; }
      else if (typeof Financas !== 'undefined' && Financas.conversar) { var _fc = Financas.conversar(String(mensagem || '')); if (_fc && _fc.resp) extra.resposta = _fc.resp; }
    } catch (eFin) {}
  }
  var _viaCodigo = !!extra.resposta;
  // MODO DIRETO: leituras determinísticas (e-mails/agenda/tarefas/…) sem LLM → economiza cota e
  // funciona mesmo com o Gemini esgotado. Só intercepta padrões de LEITURA inequívocos (do dono).
  if (!temAnexo && !extra.resposta) {
    try {
      var _direto = _rotaDireta(String(mensagem || ''), sessao.email, Jarvis._isOwner(sessao.email));
      if (_direto) extra.resposta = _direto;
    } catch (eD) {}
  }
  // ROTEADOR DE CONHECIMENTO (P7.3): consulta à base pessoal → busca RRF + resposta ancorada,
  // pulando o round-trip de function-calling do ReAct. Null = cai pro agente normalmente.
  if (!temAnexo && !extra.resposta) {
    try {
      var _rag = _rotaConhecimento(String(mensagem || ''), sessao.email, Jarvis._isOwner(sessao.email), historico || []);
      if (_rag) extra.resposta = _rag;
    } catch (eR) {}
  }
  if (!extra.resposta) {
    try {
      extra.resposta = Jarvis.ask(sessao.email, msgJarvis, historico || [], anexoConjunto || anexo || null);
    } catch (e) {
      // Sem cota: honesto (ações/anexos) ou reserva ESTRITA (só conversa). NUNCA inventa resultado.
      extra.resposta = _semCotaFallback(e.message, msgJarvis, historico, temAnexo) || _erroAmigavel(e.message);
    }
  }
  // TRAVA (19/10): resposta do MODELO com números da caderneta que nenhuma consulta da caderneta produziu neste turno.
  if (!_viaCodigo && !temAnexo && _donoCh) {
    try {
      var _ss = _finSemFonte(String(mensagem || ''), extra.resposta);
      if (_ss !== extra.resposta) { extra.resposta = _ss; try { Jarvis.registrarEvento({ tool: 'hook:financeiro_sem_fonte', ok: true, ms: 0, resumo: 'resposta do modelo com valores da caderneta sem consulta [texto não registrado]' }); } catch (eEv) {} }
    } catch (eSs) {}
  }
  // Fala no celular: garante o disparo se o dono pediu "fala ... no android/voz alta" (pula se já falou).
  try { _falarRespostaNoCelular(String(mensagem || ''), extra.resposta, Jarvis._isOwner(sessao.email)); } catch (eFc) {}

  // Subagente CRÍTICO opcional (porta do Antigravity): revisa a resposta com 1 chamada extra
  // e anexa um aviso de baixa confiança se reprovar. Desligado por padrão (CRITIC_ENABLED=true liga).
  try { extra.resposta = _aplicarCritico(mensagem, extra.resposta); } catch (eC) {}

  // Chips de SUGESTÕES de próximos passos (porta do Antigravity): o modelo pode terminar a
  // resposta com a linha "SUGESTÕES: a | b | c" — extraímos para chips clicáveis na UI.
  try {
    var mSug = String(extra.resposta || '').match(/\n\s*SUGEST(?:Õ|O)ES:\s*(.+)\s*$/i);
    if (mSug) {
      extra.sugestoes = mSug[1].split('|').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 3);
      extra.resposta = String(extra.resposta).replace(/\n\s*SUGEST(?:Õ|O)ES:.*$/i, '').trim();
    }
  } catch (eS) {}

  // Persiste o turno no Firestore (por usuário). Falha silenciosa não quebra o chat.
  try {
    extra.conversaId = _persistirTurno(sessao.uid, conversaId, mensagem, anexo, extra);
  } catch (e) { extra.persistErro = e.message; }

  return extra;
}

/* ===================== Vozes (TTS) — comando /voz no chat (owner) ===================== */

/* Catálogo do Gemini TTS. FONTE ÚNICA: alimenta o seletor do botão 🔊 e a validação de quem
 * grava a preferência. A lista anterior tinha 10 nomes e deixava de fora a Iapetus. */
var _VOZES_GEMINI = ['Enceladus', 'Iapetus', 'Charon', 'Orus', 'Puck', 'Fenrir', 'Algieba', 'Algenib',
  'Rasalgethi', 'Achernar', 'Alnilam', 'Schedar', 'Gacrux', 'Umbriel', 'Zubenelgenubi', 'Sulafat',
  'Kore', 'Aoede', 'Leda', 'Zephyr', 'Callirrhoe', 'Autonoe', 'Despina', 'Erinome', 'Laomedeia',
  'Pulcherrima', 'Achird', 'Vindemiatrix', 'Sadachbia', 'Sadaltager'];

/* Resolve o nome digitado para a grafia EXATA do catálogo, ou null. Existe por causa de uma
 * armadilha real: os nomes são luas e estrelas, e "Iapetus" com I maiúsculo é visualmente
 * idêntico a "lapetus" com L minúsculo em várias fontes. Só a regex de letras deixaria passar
 * o nome errado, o Gemini recusaria a síntese e a fala cairia calada no fallback. */
function _resolverVozGemini(nome) {
  var n = String(nome || '').trim().toLowerCase();
  for (var i = 0; i < _VOZES_GEMINI.length; i++) {
    if (_VOZES_GEMINI[i].toLowerCase() === n) return _VOZES_GEMINI[i];
  }
  return null;
}

/* 23/12: a voz do celular, mesmo com o tom e o ritmo da Zephyr, continuou soando outra pessoa. O áudio agora volta na própria resposta
 * ao app, sem arquivo no Drive e sem push: serve para as falas curtas e não deixa a fala guardada em lugar nenhum.
 * ANDROID_VOZ_DIRETA=nao devolve tudo à voz do celular. */
function _vozDireta(texto) {
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty('ANDROID_VOZ_DIRETA') === 'nao') return { ok: false, erro: 'voz direta desligada' };
  var t = String(texto || '').trim().substring(0, 4500);
  if (!t) return { ok: false, erro: 'texto vazio' };
  var g = p.getProperty('FALA_VOLUME_DB'), ganho = (g === null || g === '' || !isFinite(Number(g))) ? 10 : Number(g);
  var r = Voz.sintetizar(t, { formato: 'ogg', volume: ganho, perfil: p.getProperty('FALA_PERFIL_AUDIO') || 'handset-class-device' });
  return r.status === 'success' ? { ok: true, audio: r.base64, mime: r.mime } : { ok: false, erro: r.erro };
}

/** As três properties que definem a voz do Jarvis, para o mesmo nome em todos os lugares; null se o nome não existe. */
function _propsDaVoz(nome) {
  var v = _resolverVozGemini(nome);
  return v ? { TTS_VOICE: 'pt-BR-Chirp3-HD-' + v, TTS_VOICE_GEMINI: v, LIVE_VOZ: v } : null;
}

/** Lista as vozes pt-BR disponíveis, priorizando as famílias premium. */
function vozesTTS(token) {
  var s = getSessionUser(token); if (!s) return { ok: false, erro: 'Sessão expirada.' };
  if (!Jarvis._isOwner(s.email)) return { ok: false, erro: 'Recurso restrito ao proprietário.' };
  try {
    var atual = PropertiesService.getScriptProperties().getProperty('TTS_VOICE') || 'pt-BR-Neural2-B';
    var vozes = Voz.listarVozes();
    var rank = function (n) { if (/Studio/i.test(n)) return 0; if (/Chirp/i.test(n)) return 1; if (/Neural2/i.test(n)) return 2; if (/Wavenet/i.test(n)) return 3; return 4; };
    vozes.sort(function (a, b) { return rank(a.name) - rank(b.name) || a.name.localeCompare(b.name); });
    var p = PropertiesService.getScriptProperties();
    var gemini = {
      engine: (p.getProperty('TTS_ENGINE') || 'cloud').toLowerCase(),
      estilo: p.getProperty('TTS_STYLE') || 'tom caloroso e acolhedor',
      voz: p.getProperty('TTS_VOICE_GEMINI') || 'Enceladus',
      vozes: _VOZES_GEMINI
    };
    return { ok: true, atual: atual, vozes: vozes, gemini: gemini };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** Onde a resposta de voz é falada. Sem args = inspeciona. args {modo:'nuvem'|'auto'|'local'}. */
function configurarEntregaVoz(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.modo !== undefined) {
    var m = String(args.modo).toLowerCase().trim();
    if (['nuvem', 'auto', 'local'].indexOf(m) === -1) return { ok: false, erro: "modo deve ser 'nuvem', 'auto' ou 'local'" };
    p.setProperty('MODO_FALA_VOZ', m);
  }
  if (args.rotasLocais !== undefined) {
    p.setProperty('FALA_LOCAL_ROTAS', String(args.rotasLocais));
  }
  var atual = String(p.getProperty('MODO_FALA_VOZ') || 'nuvem').toLowerCase();
  var _padrao = 'financeiro,turno,rotina,controle_nativo,abrir_app,spotify,youtube,google,midia_web,navegar,compras,ligar,biblia,insight_gravar,voto_insight';
  return { ok: true, modo: atual,
    rotasLocais: String(p.getProperty('FALA_LOCAL_ROTAS') || _padrao).split(',').map(function (x) { return x.trim(); }),
    naNuvem: ['llm', 'insight_pedir', 'notificacoes', 'lembrete_condicional', 'podcast'],
    significado: atual === 'nuvem' ? 'Tudo pela nuvem (voz Iapetus). ~8-10 s por resposta.'
      : atual === 'auto' ? 'Atalho determinístico fala no aparelho (instantâneo); LLM pela nuvem.'
      : 'Tudo no aparelho. Rápido, mas sem a voz Iapetus.',
    exigeMacro: atual !== 'nuvem'
      ? 'A macro de conversa PRECISA falar o corpo da resposta pelo TTS do Android, senão a resposta determinística sai muda.'
      : null };
}

/** VOZ DO JARVIS pelo terminal. Sem args = só INSPECIONA. Existe porque o setter da UI
 *  (definirVozGemini) exige token de sessão, o que impede ajustar e conferir de fora — e a voz
 *  é justamente o que mais se quer trocar ao vivo, ouvindo o resultado.
 *  args {voz?, estilo?, engine?}. engine 'gemini' é o que habilita voz e estilo; em 'cloud' os
 *  dois são ignorados e vale o TTS_VOICE (Chirp3-HD). */
function configurarVozJarvis(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.voz !== undefined) {
    var v = _resolverVozGemini(args.voz);
    if (!v) return { ok: false, erro: 'Voz "' + args.voz + '" não existe no catálogo do Gemini TTS.',
                     vozes: _VOZES_GEMINI };
    p.setProperty('TTS_VOICE_GEMINI', v);   // grava a grafia canônica, não a digitada
  }
  if (args.estilo !== undefined) p.setProperty('TTS_STYLE', String(args.estilo).trim().slice(0, 120));
  if (args.engine !== undefined) {
    var e = String(args.engine).toLowerCase().trim();
    if (e !== 'gemini' && e !== 'cloud') return { ok: false, erro: "engine deve ser 'gemini' ou 'cloud'" };
    p.setProperty('TTS_ENGINE', e);
  }
  var eng = (p.getProperty('TTS_ENGINE') || 'cloud').toLowerCase();
  return { ok: true, engine: eng,
           voz: p.getProperty('TTS_VOICE_GEMINI') || 'Enceladus (padrão)',
           estilo: p.getProperty('TTS_STYLE') || '(sem estilo)',
           modelo: p.getProperty('TTS_GEMINI_MODEL') || 'gemini-3.8-flash-lite-tts',
           volumeDb: isFinite(Number(p.getProperty('FALA_VOLUME_DB'))) ? Number(p.getProperty('FALA_VOLUME_DB')) : 6,
           nota: eng === 'gemini' ? 'Motor Gemini ativo — voz e estilo valem.'
                                  : 'Motor CLOUD ativo — voz e estilo do Gemini estão sendo IGNORADOS.' };
}

/** UI: liga/ajusta o GEMINI TTS (estilo natural) no botão 🔊. opts:{engine?, estilo?, voz?}. */
function definirVozGemini(token, opts) {
  var s = getSessionUser(token); if (!s) return { ok: false, erro: 'Sessão expirada.' };
  if (!Jarvis._isOwner(s.email)) return { ok: false, erro: 'Recurso restrito ao proprietário.' };
  opts = opts || {};
  var p = PropertiesService.getScriptProperties();
  if (opts.estilo != null) p.setProperty('TTS_STYLE', String(opts.estilo));
  if (opts.voz) p.setProperty('TTS_VOICE_GEMINI', String(opts.voz));
  p.setProperty('TTS_ENGINE', (String(opts.engine || '').toLowerCase() === 'gemini' || opts.engine === true) ? 'gemini' : 'cloud');
  return { ok: true, engine: p.getProperty('TTS_ENGINE'), estilo: p.getProperty('TTS_STYLE'), voz: p.getProperty('TTS_VOICE_GEMINI') };
}

/** UI: amostra do GEMINI TTS com o estilo/voz informados (sem salvar). opts:{estilo, voz}. */
function previewVozGemini(token, opts) {
  var s = getSessionUser(token); if (!s) return { ok: false, erro: 'Sessão expirada.' };
  if (!Jarvis._isOwner(s.email)) return { ok: false, erro: 'Recurso restrito ao proprietário.' };
  opts = opts || {};
  if (typeof Voz === 'undefined' || !Voz.sintetizarGemini) return { ok: false, erro: 'Gemini TTS indisponível.' };
  var r = Voz.sintetizarGemini('Olá! Eu sou o Jarvis, seu assistente pessoal. Esta é uma amostra da minha voz.', { estilo: opts.estilo, voz: opts.voz });
  if (r.status !== 'success') return { ok: false, erro: r.erro };
  return { ok: true, base64: r.base64, mime: r.mime, voz: r.voz, estilo: r.estilo };
}

/** Sintetiza uma amostra curta com a voz informada (para o usuário ouvir antes de escolher). */
function previewVoz(token, voz) {
  var s = getSessionUser(token); if (!s) return { ok: false, erro: 'Sessão expirada.' };
  if (!Jarvis._isOwner(s.email)) return { ok: false, erro: 'Recurso restrito ao proprietário.' };
  var r = Voz.sintetizar('Olá! Eu sou o Jarvis, seu assistente pessoal. Esta é uma amostra da minha voz.', { voz: voz });
  if (r.status !== 'success') return { ok: false, erro: r.erro };
  return { ok: true, voz: voz, base64: r.base64, mime: r.mime };
}

/** Define a voz padrão do Jarvis (Script Property TTS_VOICE). */
function definirVozTTS(token, voz) {
  var s = getSessionUser(token); if (!s) return { ok: false, erro: 'Sessão expirada.' };
  if (!Jarvis._isOwner(s.email)) return { ok: false, erro: 'Recurso restrito ao proprietário.' };
  if (!voz) return { ok: false, erro: 'Voz não informada.' };
  PropertiesService.getScriptProperties().setProperty('TTS_VOICE', String(voz));
  return { ok: true, voz: String(voz) };
}

/** Comando /contatos no chat: lista/busca contatos do Google p/ o usuário escolher. */
function contatosUI(token, termo) {
  var s = getSessionUser(token); if (!s) return { ok: false, erro: 'Sessão expirada.' };
  if (!Jarvis._isOwner(s.email)) return { ok: false, erro: 'Recurso restrito ao proprietário.' };
  try {
    var lista = (termo && String(termo).trim()) ? Contatos.buscar(termo) : Contatos.listar(60);
    var out = lista.map(function (c) {
      return { nome: c.nome || '', telefone: (c.telefones && c.telefones[0]) || '', email: (c.emails && c.emails[0]) || '', empresa: c.empresa || '' };
    }).filter(function (c) { return c.nome || c.telefone; });
    return { ok: true, contatos: out };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/* ===================== Histórico de conversas (Firestore) ===================== */

function _tituloConversa(mensagem, anexo) {
  var t = String(mensagem || '').trim();
  if (t) return t.length > 48 ? t.substring(0, 48) + '…' : t;
  if (anexo && anexo.nome) return '📎 ' + anexo.nome;
  return 'Nova conversa';
}

/** Miniaturas aceitas para guardar com a mensagem: JPEG em data URL, até 3, ~150 KB cada e ~420 KB no total (o documento do Firestore tem 1 MB). PURA. */
function _miniaturasValidas(anexos) {
  var out = [], total = 0;
  (anexos || []).forEach(function (a) {
    var th = a && a.thumb;
    if (out.length >= 3 || typeof th !== 'string' || th.length > 150000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(th)) return;
    if (total + th.length > 420000) return;
    total += th.length; out.push({ nome: String(a.nome || 'imagem').slice(0, 80), thumb: th });
  });
  return out;
}

function _persistirTurno(uid, conversaId, mensagem, anexo, extra) {
  if (extra.bloqueado) return conversaId || null; // anexo bloqueado: nada a persistir
  // Não salva respostas de erro/aviso (evita poluir o histórico e o contexto de conversas futuras).
  if (String(extra.resposta || '').trim().indexOf('⚠️') === 0) return conversaId || null;
  var base = 'usuarios/' + uid + '/conversas';
  var agora = Date.now();
  if (!conversaId) {
    conversaId = Utilities.getUuid();
    Firestore.setDoc(base, conversaId, { titulo: _tituloConversa(mensagem, anexo), criadoEm: agora, atualizadoEm: agora });
  } else {
    Firestore.updateDoc(base, conversaId, { atualizadoEm: agora });
  }
  var col = base + '/' + conversaId + '/mensagens';
  var anexoRef = null;
  if (anexo) {
    anexoRef = {
      nome: anexo.nome || '',
      url: extra.anexoUrl || '',
      fileId: extra.fileId || '',
      categoria: extra.categoria || '',
      isImage: !!(anexo.tipo === 'inline' && String(anexo.mimeType || '').indexOf('image/') === 0)
    };
    var _mins = extra.miniaturas || [];
    if (_mins.length) { anexoRef.isImage = true; anexoRef.thumb = _mins[0].thumb; if (_mins.length > 1) anexoRef.outros = _mins.slice(1); }
  }
  Firestore.setDoc(col, Utilities.getUuid(), { role: 'user', text: String(mensagem || ''), ts: agora, anexo: anexoRef });
  Firestore.setDoc(col, Utilities.getUuid(), { role: 'assistant', text: String(extra.resposta || ''), ts: agora + 1, anexo: null });
  return conversaId;
}

// Remove magic-text do MacroDroid NÃO substituído ([battery_level], {wifi_ssid}, etc.) que às vezes
// vem grudado no valor real (ex.: "100|100|[battery_level]|[battery_charging]"). Devolve o 1º token
// limpo (sem colchetes/chaves). Se TUDO for placeholder, devolve '' (a UI cai no rótulo padrão).
function _limparValorTelemetria(v) {
  if (v == null) return '';
  var partes = String(v).split('|');
  for (var i = 0; i < partes.length; i++) {
    var p = partes[i].trim();
    if (p && !/[\[\]{}]/.test(p)) return p;
  }
  return '';
}

/** Telemetria → está carregando? true/false/null(desconhecido).
 *  O [power] do MacroDroid responde em PT: "Ligar" = na tomada / "Desligar" = fora.
 *  A ORDEM IMPORTA: "desligar" CONTÉM "lig" — o negativo tem que ser testado ANTES.
 *  FONTE ÚNICA de propósito. Isto vivia duplicado: _avaliarEventosProativos acertava, mas o
 *  contexto do voice_command tinha a própria lista (charging/carregando/true/ac/usb/plugged) que
 *  NÃO conhecia "Ligar" — com o cabo na tomada o modelo era informado "Carregando: Não". Bug real
 *  encontrado em 21/09; duas listas para a mesma pergunta divergem, é só questão de tempo. */
function _telCarregando(v) {
  var s = String(_limparValorTelemetria(v) || '').toLowerCase();
  if (!s) return null;
  if (/deslig|discharg|false|\bnao\b/.test(s)) return false;
  if (/lig|charg|true|\bsim\b|\bac\b|usb|plugged|full/.test(s)) return true;
  return null;
}

/** Telemetria → { modo, volume }. modo ∈ Normal|Silencioso|Vibrar|null; volume 0-100 ou null.
 *  O modo_som chega como "[ringer_mode]|100|[vol_ringer]": o magic text do MODO nunca é
 *  substituído pelo MacroDroid e sobra só o VOLUME. _limparValorTelemetria devolvia "100" e o
 *  chamador tratava esse número como se fosse o modo — nenhum teste de silencioso/vibrar casava,
 *  caía no default e AFIRMAVA "Modo de Som: Normal" mesmo com o aparelho no silencioso.
 *  Número é volume; modo só quando vier TEXTO. Sem texto, modo fica null e quem chama OMITE a
 *  linha — dizer "não sei" é barato, afirmar o que não se sabe contamina a resposta do modelo. */
function _telModoSom(v) {
  var out = { modo: null, volume: null };
  String(v == null ? '' : v).split('|').forEach(function (parte) {
    var p = parte.trim();
    if (!p || /[\[\]{}]/.test(p)) return;                 // magic text não substituído
    if (/^\d{1,3}$/.test(p)) { if (out.volume === null) out.volume = Number(p); return; }
    if (out.modo) return;
    var low = p.toLowerCase();
    if (/silent|silencioso|sil[êe]ncio|mudo/.test(low)) out.modo = 'Silencioso';
    else if (/vibrate|vibrar|vibra/.test(low)) out.modo = 'Vibrar';
    else if (/normal/.test(low)) out.modo = 'Normal';
  });
  return out;
}

function obterStatusDispositivo(token) {
  var _t0 = Date.now();
  var sessao = getSessionUser(token);
  if (!sessao) return { ok: false, erro: 'não autorizado' };
  try {
    var _t1 = Date.now();
    var telemetria = _telemetriaMesclada();
    var _t2 = Date.now();
    // Logs: SÓ eventos ligados ao DISPOSITIVO (o card é "Logs do Celular", não a telemetria geral do agente).
    var _r = _obterStatusDispositivoLogs(telemetria);
    _r.tempos = { sessao: _t1 - _t0, telemetria: _t2 - _t1, logs: Date.now() - _t2 };   // 18/12: a aba levava ~30 s
    return _r;
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

/** Telemetria do celular, mesclada campo a campo (a MESMA leitura da aba Dispositivo e da ferramenta
 *  statusCelular do agente — antes o chat nem tinha como ler: "não tenho acesso ao seu celular"). */
function _telemetriaMesclada() {
  var telemetria = null;
  {
    // Pega o registro MAIS RECENTE (listDocs não garante ordem) e limpa magic-text não substituído.
    var docsTel = Firestore.listDocs('telemetria_dispositivo', 20);
    if (docsTel && docsTel.length > 0) {
      docsTel.sort(function (a, b) {
        var ta = (a.dados && a.dados.recebidoEm) ? new Date(a.dados.recebidoEm).getTime() : 0;
        var tb = (b.dados && b.dados.recebidoEm) ? new Date(b.dados.recebidoEm).getTime() : 0;
        return tb - ta;
      });
      /* CAMPO A CAMPO, do mais novo para o mais antigo. Só o registro mais novo não basta: comando
       * de voz também grava aqui, e um sem bateria/Wi-Fi (em 24/09, um teste pelo terminal) apagava o
       * status real — o card mostrava "indisponível" com a telemetria de 10 min antes intacta.
       * "Última atualização" = o registro mais novo que trouxe DADO DO APARELHO, não qualquer um. */
      var CAMPOS_APARELHO = { bateria_nivel: 1, bateria: 1, carregando: 1, modo_som: 1, wifi_nome: 1, volume_toque: 1 };
      telemetria = { recebidoEm: '' };
      docsTel.forEach(function (doc) {
        var d = doc.dados || doc;
        if (!d || !d.body) return;
        var trouxe = false;
        Object.keys(d.body).forEach(function (k) {
          // O voice_command grava o corpo inteiro — com o VOICE_API_TOKEN e o texto falado. Isso não
          // vai para o navegador (a sessão aqui não precisa nem ser do dono).
          if (/^(token|message|mensagem|action|sig)$/i.test(k)) return;
          var v = _limparValorTelemetria(d.body[k]);
          if (v === '' || v === null || v === undefined) return;
          if (telemetria[k] === undefined) telemetria[k] = v;
          if (CAMPOS_APARELHO[k]) trouxe = true;
        });
        if (trouxe && !telemetria.recebidoEm) telemetria.recebidoEm = d.recebidoEm || '';
      });
    }
  }
  return telemetria;
}

function _obterStatusDispositivoLogs(telemetria) {
  {
    var DISPOSITIVO_TOOLS = { controlardispositivo: 1, falar: 1, notificar: 1, navegar: 1, voice_command: 1, briefing: 1 };
    var logs = [];
    var docsLogs = Firestore.listDocs('agente_eventos', 80);
    if (docsLogs && docsLogs.length > 0) {
      docsLogs.sort(function (a, b) {
        var tA = a.dados && a.dados.ts ? new Date(a.dados.ts).getTime() : 0;
        var tB = b.dados && b.dados.ts ? new Date(b.dados.ts).getTime() : 0;
        return tB - tA;
      });
      logs = docsLogs.filter(function (dd) {
        var tool = String((dd.dados && dd.dados.tool) || '').toLowerCase();
        return tool.indexOf('simular_') === 0 || tool.indexOf('dispositivo') !== -1 || DISPOSITIVO_TOOLS[tool];
      }).slice(0, 20).map(function (dd) {
        var doc = dd.dados || dd;
        return { id: dd.id, tool: doc.tool || '', ts: doc.ts || '', resumo: doc.resumo || '', ok: doc.ok !== false };
      });
    }
    return { ok: true, telemetria: telemetria, logs: logs };
  }
}

function dispararComandoDispositivo(token, acao, args) {
  var sessao = getSessionUser(token);
  if (!sessao || !Jarvis._isOwner(sessao.email)) return { ok: false, erro: 'não autorizado' };
  try {
    args = args || {};
    var payload = { acao: acao };
    Object.keys(args).forEach(function(k) {
      payload[k] = args[k];
    });
    var res = Jarvis.controlarDispositivo(payload);
    try {
      Firestore.setDoc('agente_eventos', 'sim_' + Date.now(), {
        tool: 'simular_' + acao,
        // ts como Date (→ timestampValue), IGUAL ao Jarvis._registrarEvento. Antes era .toISOString()
        // (→ stringValue): tipo misto na coleção quebrava o orderBy (Firestore ordena por tipo antes do valor).
        ts: new Date(),
        resumo: 'Disparado manualmente via Painel Web: ' + JSON.stringify(args),
        ok: res && res.status === 'success',
        userEmail: sessao.email
      });
    } catch(eLog) {}
    return { ok: true, resultado: res };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

function listarConversas(token) {
  var sessao = getSessionUser(token);
  if (!sessao) return { ok: false, conversas: [] };
  try {
    var lista = Firestore.listDocs('usuarios/' + sessao.uid + '/conversas', 100).map(function (c) {
      return { id: c.id, titulo: c.dados.titulo || 'Conversa', atualizadoEm: Number(c.dados.atualizadoEm || 0) };
    });
    lista.sort(function (a, b) { return b.atualizadoEm - a.atualizadoEm; });
    return { ok: true, conversas: lista };
  } catch (e) { return { ok: false, erro: e.message, conversas: [] }; }
}

/** Renomeia uma conversa do usuário (tuning UI: lápis na sidebar). */
function renomearConversa(token, conversaId, novoTitulo) {
  var sessao = getSessionUser(token);
  if (!sessao) return { ok: false, erro: 'Sessão inválida.' };
  var t = String(novoTitulo || '').trim();
  if (!conversaId || !t) return { ok: false, erro: 'Informe o novo título.' };
  try {
    Firestore.updateDoc('usuarios/' + sessao.uid + '/conversas', conversaId, { titulo: t.substring(0, 60), atualizadoEm: Date.now() });
    return { ok: true, titulo: t.substring(0, 60) };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** Estado do assistente para o indicador no header (online/reserva/offline). Leve, NÃO gasta cota. */
function estadoAssistente(token) {
  var sessao = getSessionUser(token);
  if (!sessao) return { estado: 'offline', texto: 'Offline' };
  var p = PropertiesService.getScriptProperties();
  var wa = false; try { wa = _whatsappAtivo(); } catch (eWa) {}   // 08/11: o menu esconde o WhatsApp enquanto ele estiver desligado
  var temGemini = !!p.getProperty('GEMINI_API_KEY');
  var temReserva = !!(p.getProperty('OPENROUTER_API_KEY') || p.getProperty('ANTHROPIC_API_KEY') || p.getProperty('NVIDIA_API_KEY'));
  // Sem checar cota ao vivo (custaria 1 chamada). Reporta capacidade configurada.
  if (temGemini) return { estado: 'online', texto: 'Online', reserva: temReserva, whatsappAtivo: wa };
  if (temReserva) return { estado: 'reserva', texto: 'Modo reserva', reserva: true, whatsappAtivo: wa };
  return { estado: 'offline', texto: 'Sem IA configurada', whatsappAtivo: wa };
}

/**
 * DASHBOARD · Centro de Comando — agregador owner-gated do "dia" do dono.
 * Cada seção é defensiva (try/catch isolado): se um serviço falhar, o card aparece vazio
 * em vez de derrubar o painel inteiro. Inclui o card "Atividade" (P-C · Observabilidade):
 * lê a coleção agente_eventos (telemetria de cada tool call gravada por Jarvis._registrarEvento).
 */
function dashboardResumo(token) {
  var s = getSessionUser(token);
  if (!s || !Jarvis._isOwner(s.email)) return { ok: false, erro: 'Apenas o proprietário pode ver o painel.' };
  var TZ = 'America/Sao_Paulo';
  var nome = '';
  try { nome = (s.nome || s.email || '').split(/[ @]/)[0]; nome = nome.charAt(0).toUpperCase() + nome.slice(1); } catch (e) {}
  var out = { ok: true, nome: nome };
  // 18/12/2026: o Dashboard levou ~40 s para abrir. Tempo por seção em out.tempos (ms) para achar o gargalo.
  var _t0 = Date.now(), _sec = null; out.tempos = {};
  function _marca(nomeSec) { var agoraT = Date.now(); if (_sec) out.tempos[_sec] = agoraT - _t0; _t0 = agoraT; _sec = nomeSec; }

  _marca('E-mails não lidos');
  // 📧 E-mails não lidos
  try {
    out.emailsNaoLidos = GmailApp.getInboxUnreadCount();
    out.emails = GmailApp.search('is:unread in:inbox', 0, 5).map(function (t) {
      var m = t.getMessages()[0];
      return { assunto: (m.getSubject() || '(sem assunto)').substring(0, 70), de: String(m.getFrom() || '').replace(/<.*>/, '').trim().substring(0, 40) };
    });
  } catch (e) { out.emails = []; }

  _marca('Próximos eventos (7 dias) e detecção de ');
  // 📅 Próximos eventos (7 dias) e detecção de conflitos
  var conflitoAgenda = false;
  try {
    var agora = new Date(), ate = new Date(agora.getTime() + 7 * 86400000);
    var evs = CalendarApp.getDefaultCalendar().getEvents(agora, ate);
    out.eventos = evs.slice(0, 8).map(function (ev) {
      return { inicio: Utilities.formatDate(ev.getStartTime(), TZ, 'dd/MM HH:mm'), titulo: (ev.getTitle() || '(sem título)').substring(0, 60) };
    });
    
    // Detecção básica de conflitos de horários (eventos que se sobrepõem)
    for (var j = 0; j < evs.length - 1; j++) {
      var currentEv = evs[j];
      var nextEv = evs[j + 1];
      if (currentEv.getEndTime().getTime() > nextEv.getStartTime().getTime()) {
        conflitoAgenda = true;
        break;
      }
    }
  } catch (e) { out.eventos = []; }
  out.conflitoAgenda = conflitoAgenda;

  _marca('Tarefas pendentes (com id, p/ ações no c');
  // ✅ Tarefas pendentes (com id, p/ ações no card)
  try {
    out.tarefas = (typeof Tarefas !== 'undefined' ? Tarefas.listar({}) : []).slice(0, 12).map(function (t) { return { id: t.id, titulo: t.titulo }; });
  } catch (e) { out.tarefas = []; }

  _marca('Autorizações pendentes');
  // 🔐 Autorizações pendentes
  try { out.autorizacoes = (typeof Autorizacoes !== 'undefined' ? Autorizacoes.listar() : []); } catch (e) { out.autorizacoes = []; }

  _marca('Pendências do MODO SECRETÁRIA (rascunhos');
  // 🛡️ Pendências do MODO SECRETÁRIA (rascunhos aguardando aprovação do dono)
  try { out.pendencias = (typeof Secretaria !== 'undefined' ? Secretaria.listar() : []); } catch (e) { out.pendencias = []; }
  try { out.modoSecretaria = (PropertiesService.getScriptProperties().getProperty('WHATSAPP_BOT_MODE') || 'auto').toLowerCase() === 'secretaria'; } catch (e) { out.modoSecretaria = false; }

  _marca('Mensagens agendadas');
  // ⏰ Mensagens agendadas
  try { out.agendadas = (typeof WhatsApp !== 'undefined' ? WhatsApp.listarAgendadas() : []); } catch (e) { out.agendadas = []; }
  out.whatsappAtivo = _whatsappAtivo();

  _marca('Monitores web');
  // 🌐 Monitores web
  try { out.monitores = (typeof Web !== 'undefined' ? Web.listar() : []); } catch (e) { out.monitores = []; }

  _marca('Atividade (P-C) — últimas execuções de f');
  // 📊 Atividade (P-C) — últimas execuções de ferramentas (telemetria agente_eventos)
  try { out.atividade = _atividadeRecente(40); } catch (e) { out.atividade = { total: 0, ok: 0, erros: 0, itens: [] }; }

  _marca('Revisão (P-L) — aprendizado ativo: respo');
  // 🩹 Revisão (P-L) — aprendizado ativo: respostas marcadas com 👎 p/ revisão
  try { out.revisao = _revisaoFeedback(5); } catch (e) { out.revisao = { positivos: 0, negativos: 0, itens: [] }; }

  _marca('Provedores (Q5) — uso por tier/provedor ');
  // 🛰️ Provedores (Q5) — uso por tier/provedor a partir da telemetria (cota: billing × free × reserva)
  try { out.provedores = _provedoresResumo(120); } catch (e) { out.provedores = { itens: [], reserva: 0 }; }

  _marca('Loop / governança (L3) — tetos + eventos');
  // 🔁 Loop / governança (L3) — tetos + eventos de loop (repetições evitadas / cortes de orçamento)
  try { out.loop = _loopResumo(200); } catch (e) { out.loop = { itens: [] }; }

  _marca('RAG / conhecimento (CREALO-8) — uso e co');
  // 🧠 RAG / conhecimento (CREALO-8) — uso e confiabilidade das ferramentas de recuperação
  try { out.rag = _ragResumo(300); } catch (e) { out.rag = { chamadas: 0, ok: 0, falhas: 0, itens: [] }; }

  _marca('Alertas de voz agendados (o Jarvis fala ');
  // 🔔 Alertas de voz agendados (o Jarvis fala no Android) — p/ o card de gerenciamento no Dashboard.
  try { out.alertasVoz = (typeof AlertasVoz !== 'undefined' ? AlertasVoz.listar() : []); } catch (e) { out.alertasVoz = []; }

  _marca('Turno de trabalho vigente (manha|tarde|n');
  // 🕗 Turno de trabalho vigente (manha|tarde|null) — contexto no cabeçalho + resumo do dia.
  try { out.turno = (typeof AlertasVoz !== 'undefined' && AlertasVoz.turnoAtual) ? AlertasVoz.turnoAtual() : null; } catch (e) { out.turno = null; }

  _marca('Saúde do motor (P7.1b) — o Dashboard é o');
  // 🩺 Saúde do motor (P7.1b) — o Dashboard é o observador FORA dos gatilhos: ao abrir o app,
  // verifica + re-arma gatilhos mortos + avisa (deduped); e expõe o status p/ exibir na UI.
  try { out.saude = (typeof Heartbeat !== 'undefined' ? Heartbeat.verificarEAlertar().status : { ok: true, itens: [] }); }
  catch (e) { try { out.saude = Heartbeat.status(); } catch (e2) { out.saude = { ok: true, itens: [] }; } }

  _marca('Objetivos em andamento (progresso)');
  // 🎯 Objetivos em andamento (progresso)
  try {
    out.objetivosAtivos = (typeof Objetivos !== 'undefined' ? Objetivos.listar() : []).filter(function (o) {
      return o.status === 'em_andamento' || o.status === 'planejado';
    });
  } catch (e) { out.objetivosAtivos = []; }

  _marca('Imagens recentes geradas');
  // 🖼️ Imagens recentes geradas
  try {
    var pasta = DriveUploads._subpasta('assets');
    var files = pasta.getFiles();
    var imagens = [];
    while (files.hasNext() && imagens.length < 3) {
      var f = files.next();
      var mt = f.getMimeType() || '';
      if (mt.indexOf('image/') === 0) {
        imagens.push({
          id: f.getId(),
          nome: f.getName(),
          thumbUrl: 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w600',
          url: f.getUrl()
        });
      }
    }
    out.imagensRecentes = imagens;
  } catch (e) { out.imagensRecentes = []; }

  _marca('ORDENAÇÃO INTELIGENTE dos cards: os que ');
  // 🔀 ORDENAÇÃO INTELIGENTE dos cards: os que exigem atenção/têm conteúdo flutuam ao topo;
  // os ociosos afundam. O frontend renderiza na ordem de out.ordemCards (fallback: ordem natural).
  try { out.ordemCards = _ordemCardsDashboard(out); } catch (e) { out.ordemCards = null; }

  _marca(null);
  return out;
}

/**
 * 🔀 Ordem inteligente dos cards do Dashboard — PURA (testável offline).
 * peso = base (ordem natural) + 1000 se "notável" (tem conteúdo/algo a fazer) + urgência extra.
 * Cards notáveis flutuam acima de TODOS os ociosos; entre notáveis, urgência manda.
 * @param {Object} d  o próprio objeto de dashboardResumo (usa os counts já calculados)
 * @return {string[]} chaves de card na ordem de exibição
 */
function _ordemCardsDashboard(d) {
  d = d || {};
  function n(x) { return (x && x.length) || 0; }
  var pv = d.provedores || {}, at = d.atividade || {}, rv = d.revisao || {};
  var taxa = Number(pv.taxaErro || 0);
  var defs = [
    { key: 'autoriz',      base: 90, note: n(d.autorizacoes) > 0,  urg: n(d.autorizacoes) > 0 ? 500 : 0 },
    { key: 'pendencia',    base: 85, note: n(d.pendencias) > 0,    urg: 0 },
    { key: 'evento',       base: 80, note: n(d.eventos) > 0,       urg: d.conflitoAgenda ? 400 : 0 },
    { key: 'tarefa',       base: 78, note: n(d.tarefas) > 0,       urg: 0 },
    { key: 'agendada',     base: 70, note: n(d.agendadas) > 0,     urg: 0 },
    { key: 'monitor',      base: 66, note: n(d.monitores) > 0,     urg: 0 },
    { key: 'provedores',   base: 60, note: taxa >= 10,             urg: taxa >= 25 ? 300 : 0 },
    { key: 'atividade',    base: 56, note: Number(at.erros || 0) > 0, urg: 0 },
    { key: 'revisao',      base: 52, note: Number(rv.negativos || 0) > 0, urg: 0 },
    { key: 'objetivos',    base: 48, note: n(d.objetivosAtivos) > 0, urg: 0 },
    { key: 'conhecimento', base: 44, note: false,                  urg: 0 },
    { key: 'midia',        base: 40, note: false,                  urg: 0 },
    { key: 'loop',         base: 36, note: false,                  urg: 0 },
    { key: 'alertasVoz',   base: 32, note: n(d.alertasVoz) > 0,    urg: 0 }
  ];
  return defs
    .map(function (x, i) { return { key: x.key, peso: x.base + (x.note ? 1000 : 0) + x.urg, i: i }; })
    .sort(function (a, b) { return (b.peso - a.peso) || (a.i - b.i); })
    .map(function (o) { return o.key; });
}

/** UI (frontend, token de sessão): cria/edita/exclui ALERTAS DE VOZ. Somente o proprietário. */
function uiCriarAlertaVoz(token, o) {
  var s = getSessionUser(token); if (!s || !Jarvis._isOwner(s.email)) return { ok: false, erro: 'Apenas o proprietário.' };
  return (typeof AlertasVoz !== 'undefined') ? AlertasVoz.criar(o || {}) : { ok: false, erro: 'indisponível' };
}
function uiEditarAlertaVoz(token, id, campos) {
  var s = getSessionUser(token); if (!s || !Jarvis._isOwner(s.email)) return { ok: false, erro: 'Apenas o proprietário.' };
  return (typeof AlertasVoz !== 'undefined' && AlertasVoz.editar) ? AlertasVoz.editar(id, campos || {}) : { ok: false, erro: 'indisponível' };
}
function uiCancelarAlertaVoz(token, id) {
  var s = getSessionUser(token); if (!s || !Jarvis._isOwner(s.email)) return { ok: false, erro: 'Apenas o proprietário.' };
  return (typeof AlertasVoz !== 'undefined') ? AlertasVoz.cancelar(id) : { ok: false, erro: 'indisponível' };
}
/** Dispara um alerta AGORA (prévia no celular) — fala o texto do alerta (ou gera, se dinâmico). */
function uiTestarAlertaVoz(token, id) {
  var s = getSessionUser(token); if (!s || !Jarvis._isOwner(s.email)) return { ok: false, erro: 'Apenas o proprietário.' };
  return (typeof AlertasVoz !== 'undefined' && AlertasVoz.testar) ? AlertasVoz.testar(id) : { ok: false, erro: 'indisponível' };
}

/** ==== Ações dos cards do Dashboard (UI, token de sessão + owner) ==== */
function _uiOwner(token) { var s = getSessionUser(token); return (s && Jarvis._isOwner(s.email)) ? s : null; }
// ✅ Tarefas
function uiTarefaAdicionar(token, titulo) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  if (!String(titulo || '').trim()) return { ok: false, erro: 'Informe o título da tarefa.' };
  var r = Tarefas.adicionar(String(titulo).trim()); return { ok: r && r.status === 'success', titulo: r && r.titulo, erro: r && r.erro };
}
function uiTarefaConcluir(token, id) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  var r = Tarefas.concluir(id); return { ok: r && r.status === 'success', erro: r && r.erro };
}
function uiTarefaExcluir(token, id) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  var r = Tarefas.deletar(id); return { ok: r && r.status === 'success', erro: r && r.erro };
}
// 🔐 Autorizações
function uiAutorizar(token, id) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  var r = Autorizacoes.autorizar(id); return { ok: r && r.status === 'success', erro: r && r.erro, resultado: r && r.resultado };
}
function uiNegar(token, id) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  var r = Autorizacoes.negar(id); return { ok: r && r.status === 'success', erro: r && r.erro };
}
// 🛡️ Modo Secretária (pendências)
function uiPendenciaResponder(token, id, textoCustom) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  var r = Secretaria.responder(id, textoCustom || ''); return { ok: r && r.status === 'success', erro: r && r.erro, para: r && r.para };
}
function uiPendenciaIgnorar(token, id) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  var r = Secretaria.ignorar(id); return { ok: r && r.status === 'success', erro: r && r.erro };
}
// 🛡️ Liga/desliga o MODO SECRETÁRIA (WHATSAPP_BOT_MODE: secretaria ↔ auto)
function uiToggleSecretaria(token, ativar) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  var modo = ativar ? 'secretaria' : 'auto';
  PropertiesService.getScriptProperties().setProperty('WHATSAPP_BOT_MODE', modo);
  return { ok: true, modo: modo, ativo: ativar };
}

// 📅 Google Calendar (Adicionar / Excluir)
function uiEventoAdicionar(token, descricao) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  if (!String(descricao || '').trim()) return { ok: false, erro: 'Informe a descrição do compromisso.' };
  try {
    var cal = CalendarApp.getDefaultCalendar();
    var ev = cal.createEventFromDescription(String(descricao).trim());
    var TZ = 'America/Sao_Paulo';
    return { ok: true, titulo: ev.getTitle(), inicio: Utilities.formatDate(ev.getStartTime(), TZ, 'dd/MM HH:mm') };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

function uiEventoExcluir(token, titulo) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  try {
    var cal = CalendarApp.getDefaultCalendar();
    var ag = new Date(), ate = new Date(ag.getTime() + 7 * 86400000);
    var evs = cal.getEvents(ag, ate);
    var target = null;
    var tSearch = String(titulo || '').toLowerCase().trim();
    for (var i = 0; i < evs.length; i++) {
      if (String(evs[i].getTitle() || '').toLowerCase().trim() === tSearch) {
        target = evs[i];
        break;
      }
    }
    if (!target) {
      for (var i = 0; i < evs.length; i++) {
        if (String(evs[i].getTitle() || '').toLowerCase().indexOf(tSearch) !== -1) {
          target = evs[i];
          break;
        }
      }
    }
    if (!target) return { ok: false, erro: 'Evento não encontrado nos próximos 7 dias.' };
    var t = target.getTitle();
    target.deleteEvent();
    return { ok: true, titulo: t };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

/* WHATSAPP LIGADO OU NÃO — opt-in explícito (WHATSAPP_ATIVO=sim).
 * A Evolution saiu do ar em 10/07 e o Bruno decidiu, em 23/09, mantê-la desligada. Mesmo assim o
 * painel seguia mostrando "Modo Secretária: ON" e aceitando agendar mensagem — que nunca sairia.
 * Padrão desligado: religar é decisão, não acidente (a URL da Evolution continua configurada). */
function _whatsappAtivo() {
  try { return String(PropertiesService.getScriptProperties().getProperty('WHATSAPP_ATIVO') || '').toLowerCase() === 'sim'; }
  catch (e) { return false; }
}

// ⏰ Mensagens Agendadas (WhatsApp)
function uiAgendarWhatsApp(token, contato, mensagem, dataISO, repetirDias, repetirMeses) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  if (!_whatsappAtivo()) return { ok: false, erro: 'O WhatsApp está desligado — a mensagem nunca seria enviada. Para religar, grave WHATSAPP_ATIVO=sim.' };
  if (!contato || !mensagem || !dataISO) return { ok: false, erro: 'Contato, mensagem e data/hora são obrigatórios.' };
  try {
    var quando = new Date(dataISO).getTime();
    if (isNaN(quando) || quando < Date.now() - 60000) {
      return { ok: false, erro: 'Data/hora inválida ou no passado.' };
    }
    var opts = {
      repetirDias: Number(repetirDias) || 0,
      repetirMeses: Number(repetirMeses) || 0
    };
    var r = WhatsApp.agendarEnvio(contato, mensagem, quando, opts);
    if (r.status === 'success') {
      return { ok: true, id: r.id };
    }
    return { ok: false, erro: r.erro };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

// 🔁 Configurações de Loop e Governança
function uiUpdateLoopSettings(token, maxSteps, maxTools, budgetDay) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  try {
    var p = PropertiesService.getScriptProperties();
    p.setProperty('LOOP_MAX_STEPS', String(Number(maxSteps) || 12));
    p.setProperty('LOOP_MAX_TOOLS', String(Number(maxTools) || 16));
    p.setProperty('LOOP_BUDGET_DAY', String(Number(budgetDay) || 200));
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

// 📊 Limpar logs de atividade
function uiLimparLogsEventos(token) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  try {
    var docs = Firestore.listDocs('agente_eventos', 200);
    docs.forEach(function (d) {
      try { Firestore.deleteDoc('agente_eventos', d.id); } catch (e) {}
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

// 🩹 Resolver Revisão de Feedback + Ingestão Wiki
function uiRevisaoResolver(token, feedbackId, correcaoWiki, deletar) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  try {
    if (correcaoWiki && String(correcaoWiki).trim()) {
      if (typeof WikiMemoryService !== 'undefined') {
        WikiMemoryService.escreverWiki('correcao_ia_' + feedbackId + '.md', String(correcaoWiki).trim());
      }
    }
    if (deletar || (correcaoWiki && String(correcaoWiki).trim())) {
      Firestore.deleteDoc('feedback', feedbackId);
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

// 🛰️ Prioridade de Cotas / Ordem Gemini
function uiDefinirOrdemGemini(token, order) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  if (order !== 'billing_first' && order !== 'free_first') return { ok: false, erro: 'Ordem inválida.' };
  try {
    PropertiesService.getScriptProperties().setProperty('GEMINI_ORDER', order);
    return { ok: true, order: order };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

// ⏰ Mensagens agendadas / 🌐 Monitores web (Lote 2)
function uiCancelarAgendada(token, id) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  var r = WhatsApp.cancelarAgendada(id); return { ok: r && r.status === 'success', erro: r && r.erro };
}
function uiMonitorAdicionar(token, url, descricao) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  if (!/^https?:\/\//i.test(String(url || '').trim())) return { ok: false, erro: 'Informe uma URL http(s) válida.' };
  var r = Web.monitorar(String(url).trim(), descricao || ''); return { ok: r && r.status === 'success', erro: r && r.erro };
}
function uiMonitorRemover(token, id) {
  if (!_uiOwner(token)) return { ok: false, erro: 'Apenas o proprietário.' };
  var r = Web.parar(id); return { ok: r && r.status === 'success', erro: r && r.erro };
}

// 📧 Sintetizar Briefing de Comunicações Recentes
function uiSintetizarBriefing(token) {
  var sessao = getSessionUser(token);
  if (!sessao || !Jarvis._isOwner(sessao.email)) return { ok: false, erro: 'Apenas o proprietário.' };
  try {
    var pends = (typeof Secretaria !== 'undefined' ? Secretaria.listar() : []);
    var emails = [];
    try {
      emails = GmailApp.search('is:unread in:inbox', 0, 5).map(function (t) {
        var m = t.getMessages()[0];
        return 'De: ' + m.getFrom() + ' - Assunto: ' + m.getSubject();
      });
    } catch (e) {}
    
    var ctx = "E-mails não lidos:\n" + (emails.join('\n') || "Nenhum") + "\n\nMensagens pendentes no WhatsApp (Secretária):\n";
    if (pends.length) {
      pends.forEach(function (p) {
        ctx += 'De: ' + p.de + ' - Mensagem: "' + p.recebida + '"\n';
      });
    } else {
      ctx += "Nenhuma pendência";
    }
    
    var prompt = 'Você é o JARVIS. Resuma as comunicações pendentes acima em um briefing extremamente curto e direto (máximo de 2 frases) para o Bruno. Diga o que é mais importante e se há algo urgente. Retorne apenas o texto do briefing.';
    var r = Gemini.gerar({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 256 }
    });
    var briefing = '';
    try {
      var parts = ((((r.json || {}).candidates || [])[0] || {}).content || {}).parts || [];
      briefing = parts.map(function (p) { return p.text || ''; }).join('').trim();
    } catch (e) { briefing = 'Erro ao sintetizar briefing.'; }
    
    return { ok: true, briefing: briefing };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

// 📅 Organizar meu Dia (Priorização)
function uiOrganizarDia(token) {
  var sessao = getSessionUser(token);
  if (!sessao || !Jarvis._isOwner(sessao.email)) return { ok: false, erro: 'Apenas o proprietário.' };
  try {
    var instr = 'Organize meu dia hoje. Liste minhas tarefas pendentes e eventos da agenda de hoje e me sugira uma priorização otimizada no WhatsApp.';
    if (typeof Objetivos !== 'undefined' && typeof Jobs !== 'undefined') {
      var obj = Objetivos.criar(sessao.email, instr);
      Jobs.enfileirar('objetivo', { id: obj.id });
      return { ok: true, mensagem: 'Organização iniciada em segundo plano. O Jarvis enviará a agenda otimizada para o seu WhatsApp em breve!' };
    } else {
      var resp = Jarvis.ask(sessao.email, instr, [], null, { interativo: false });
      return { ok: true, mensagem: resp };
    }
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

// 📥 Upload e Ingestão Instantânea na Wiki
function uiUploadEIngerir(token, base64Data, fileName, mimeType) {
  var sessao = getSessionUser(token);
  if (!sessao || !Jarvis._isOwner(sessao.email)) return { ok: false, erro: 'Apenas o proprietário.' };
  try {
    var bytes = Utilities.base64Decode(base64Data);
    var blob = Utilities.newBlob(bytes, mimeType, fileName);
    
    var salvo = DriveUploads.salvar({ tipo: 'inline', mimeType: mimeType, data: base64Data, nome: fileName });
    if (!salvo || !salvo.id) return { ok: false, erro: 'Falha ao salvar arquivo no Drive.' };
    
    if (typeof Jobs !== 'undefined') {
      Jobs.enfileirar('ingestao', { email: sessao.email, fileId: salvo.id });
      return { ok: true, mensagem: 'Arquivo salvo com sucesso e enfileirado para ingestão na Wiki!' };
    }
    return { ok: false, erro: 'Serviço de Jobs indisponível.' };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}

// 🖼️ Buscar Imagens Recentes Geradas (assets)
function uiBuscarImagensRecentes(token) {
  var sessao = getSessionUser(token);
  if (!sessao || !Jarvis._isOwner(sessao.email)) return { ok: false, erro: 'Apenas o proprietário.' };
  try {
    var pasta = DriveUploads._subpasta('assets');
    var files = pasta.getFiles();
    var imagens = [];
    while (files.hasNext() && imagens.length < 3) {
      var f = files.next();
      var mt = f.getMimeType() || '';
      if (mt.indexOf('image/') === 0) {
        imagens.push({
          id: f.getId(),
          nome: f.getName(),
          thumbUrl: 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w600',
          url: f.getUrl()
        });
      }
    }
    return { ok: true, imagens: imagens };
  } catch (e) {
    return { ok: false, erro: e.message };
  }
}


/**
 * L3 · Governança de loop: lê a telemetria (agente_eventos) e resume o comportamento dos loops —
 * execuções de ferramenta, repetições EVITADAS (não-progresso) e cortes por ORÇAMENTO — junto dos
 * tetos atuais. Mostra que o loop está sendo regulado (economia de tokens/quota).
 */
function _loopResumo(n) {
  var p = PropertiesService.getScriptProperties();
  var maxSteps = Number(p.getProperty('LOOP_MAX_STEPS')) || 12;
  var maxTools = Number(p.getProperty('LOOP_MAX_TOOLS')) || 16;
  var budgetDay = Number(p.getProperty('LOOP_BUDGET_DAY')) || 200;
  var docs = _eventosRecentes(n || 200);
  var exec = 0, repet = 0, orc = 0;
  docs.forEach(function (d) {
    var t = String((d.dados || {}).tool || '');
    if (t === 'loop:repeticao') repet++;
    else if (t === 'loop:orcamento') orc++;
    else if (t !== 'modo_reserva' && t.indexOf('hook:') !== 0) exec++;
  });
  return {
    maxSteps: maxSteps, maxTools: maxTools, budgetDay: budgetDay, execucoes: exec, repeticoesEvitadas: repet, cortesOrcamento: orc,
    itens: [
      'Tetos: ' + maxSteps + ' passos · ' + maxTools + ' tool-calls/turno',
      'Execuções de ferramenta: ' + exec,
      'Repetições evitadas (não-progresso): ' + repet,
      'Cortes por orçamento: ' + orc,
      'Orçamento diário: ' + budgetDay + ' execs'
    ]
  };
}

/**
 * Q5 · Observabilidade de cota: agrega a telemetria (agente_eventos) por `tier` → quantas chamadas
 * em cada provedor/camada (faturamento × free × free2 × reserva), com % de erro. Responde
 * "estou na cota free ou no billing? quanto? o reserva entrou?" sem debugar por print.
 */
function _provedoresResumo(n) {
  var p = PropertiesService.getScriptProperties();
  var ordem = p.getProperty('GEMINI_ORDER') || 'billing_first';
  var docs = _eventosRecentes(n || 120);
  var por = {}; var reserva = 0;
  docs.forEach(function (d) {
    var x = d.dados || {};
    var tier = x.tier || '(sem tier)';
    var g = por[tier] || (por[tier] = { tier: tier, total: 0, erros: 0 });
    g.total++; if (!x.ok) g.erros++;
    if (tier === 'reserva') reserva++;
  });
  var grupos = Object.keys(por).map(function (k) { return por[k]; }).sort(function (a, b) { return b.total - a.total; });
  var totalChamadas = 0, totalErros = 0;
  grupos.forEach(function (g) { totalChamadas += g.total; totalErros += g.erros; });
  var itens = grupos.map(function (g) {
    var rot = ({ faturamento: '💳 Gemini (billing)', free: '🆓 Gemini (free)', free2: '🆓 Gemini (free2)', reserva: '🔁 Reserva (alt)' })[g.tier] || g.tier;
    return rot + ' · ' + g.total + ' chamadas' + (g.erros ? ' · ' + g.erros + ' erro(s)' : '');
  });
  var taxaErro = totalChamadas ? Math.round((totalErros / totalChamadas) * 100) : 0;
  return { itens: itens, reserva: reserva, ordem: ordem, totalChamadas: totalChamadas, totalErros: totalErros, taxaErro: taxaErro };
}

/* ============ Popover · Preferências do Jarvis + Status do sistema (owner) ============ */

/**
 * Valida as preferências editáveis pela UI — WHITELIST estrita (nunca toca em segredos).
 * PURA (testável offline). @return { valores: {PROP: valor}, erros: [msgs] }.
 */
function _validarPrefsUI(p) {
  p = p || {};
  var out = {}, erros = [];
  if (p.ttsEngine !== undefined) {
    var e1 = String(p.ttsEngine).toLowerCase().trim();
    if (e1 === 'gemini' || e1 === 'cloud') out.TTS_ENGINE = e1;
    else erros.push('Motor de voz inválido (use "gemini" ou "cloud").');
  }
  if (p.vozGemini !== undefined) {
    // Confere contra o catálogo, não só o formato: nome bem-formado mas inexistente fazia a
    // síntese falhar silenciosamente lá na frente, já sem contexto para diagnosticar.
    var v = (typeof _resolverVozGemini === 'function') ? _resolverVozGemini(p.vozGemini) : null;
    if (v) out.TTS_VOICE_GEMINI = v;
    else erros.push('Voz Gemini desconhecida (ex.: Enceladus, Iapetus, Sulafat).');
  }
  if (p.estilo !== undefined) {
    out.TTS_STYLE = String(p.estilo).trim().slice(0, 120); // vazio permitido (sem estilo)
  }
  if (p.volumeDb !== undefined) {
    var n = Number(p.volumeDb);
    if (isFinite(n) && n >= 0 && n <= 16) out.FALA_VOLUME_DB = String(Math.round(n));
    else erros.push('Volume da fala deve estar entre 0 e 16 dB.');
  }
  if (p.modoBot !== undefined) {
    var m = String(p.modoBot).toLowerCase().trim();
    if (['auto', 'secretaria', 'off'].indexOf(m) !== -1) out.WHATSAPP_BOT_MODE = m;
    else erros.push('Modo do bot inválido (auto | secretaria | off).');
  }
  return { valores: out, erros: erros };
}

/** Lê as preferências para o modal do popover (somente dono). */
function getPreferenciasUI(token) {
  var sessao = getSessionUser(token);
  if (!sessao || !Jarvis._isOwner(sessao.email)) return { ok: false, erro: 'Apenas o proprietário pode ver as preferências.' };
  var p = PropertiesService.getScriptProperties();
  var vdb = Number(p.getProperty('FALA_VOLUME_DB'));
  return {
    ok: true,
    ttsEngine: (p.getProperty('TTS_ENGINE') || 'cloud').toLowerCase(),
    vozGemini: p.getProperty('TTS_VOICE_GEMINI') || 'Enceladus',
    estilo: p.getProperty('TTS_STYLE') || '',
    volumeDb: isFinite(vdb) ? vdb : 6,
    modoBot: (p.getProperty('WHATSAPP_BOT_MODE') || 'auto').toLowerCase()
  };
}

/** Salva as preferências do modal (somente dono; whitelist via _validarPrefsUI). */
function salvarPreferenciasUI(token, prefs) {
  var sessao = getSessionUser(token);
  if (!sessao || !Jarvis._isOwner(sessao.email)) return { ok: false, erro: 'Apenas o proprietário pode alterar as preferências.' };
  var v = _validarPrefsUI(prefs);
  if (v.erros.length) return { ok: false, erro: v.erros.join(' ') };
  var p = PropertiesService.getScriptProperties();
  Object.keys(v.valores).forEach(function (k) { p.setProperty(k, v.valores[k]); });
  return { ok: true, salvos: Object.keys(v.valores).length };
}

/** Status do sistema num relance (heartbeat + provedores + turno) — modal do popover (dono). */
function statusSistemaUI(token) {
  var sessao = getSessionUser(token);
  if (!sessao || !Jarvis._isOwner(sessao.email)) return { ok: false, erro: 'Apenas o proprietário.' };
  var out = { ok: true };
  try { out.heartbeat = (typeof Heartbeat !== 'undefined') ? Heartbeat.status() : null; } catch (e1) { out.heartbeat = null; }
  try { out.provedores = _provedoresResumo(120); } catch (e2) { out.provedores = null; }
  try { out.turno = (typeof AlertasVoz !== 'undefined' && AlertasVoz.turnoAtual) ? AlertasVoz.turnoAtual() : null; } catch (e3) { out.turno = null; }
  try { out.alertasVoz = (typeof AlertasVoz !== 'undefined') ? AlertasVoz.listar().length : 0; } catch (e4) { out.alertasVoz = 0; }
  try { out.modoBot = (PropertiesService.getScriptProperties().getProperty('WHATSAPP_BOT_MODE') || 'auto').toLowerCase(); } catch (e5) {}
  return out;
}

/**
 * P-L · Aprendizado ativo: agrega o feedback 👍/👎 (col `feedback`) e devolve as respostas
 * mal avaliadas (👎) mais recentes p/ revisão — "harvest failure cases from production".
 */
function _revisaoFeedback(n) {
  var TZ = 'America/Sao_Paulo';
  var docs = Firestore.listDocs('feedback', 300);
  var ups = 0, downs = [];
  docs.forEach(function (d) {
    var x = d.dados || {};
    if (x.voto === 'up') ups++;
    else if (x.voto === 'down') downs.push({ id: d.id, resposta: x.resposta || '', ts: Number(x.ts || 0) });
  });
  downs.sort(function (a, b) { return b.ts - a.ts; });
  var itens = downs.slice(0, n || 5).map(function (d) {
    var quando = '';
    try { quando = d.ts ? Utilities.formatDate(new Date(d.ts), TZ, 'dd/MM HH:mm') : ''; } catch (e) {}
    var trecho = String(d.resposta || '(sem texto)').replace(/\s+/g, ' ').trim().substring(0, 90);
    return { id: d.id, texto: (quando ? quando + ' · ' : '') + '“' + trecho + '”', respostaCompleta: d.resposta };
  });
  return { positivos: ups, negativos: downs.length, itens: itens };
}

/**
 * Lê a telemetria recente (coleção agente_eventos). Doc id = timestamp-reverso, então listDocs
 * já retorna do mais recente p/ o mais antigo. Retorna agregados + os últimos itens formatados.
 */
/* 18/12/2026: o Dashboard levou ~40 s para abrir. Quatro seções (atividade, provedores, loop, RAG) liam o
 * agente_eventos cada uma por conta própria (40 + 120 + 200 + 300 documentos). O listDocs devolve na ordem
 * dos ids (os mais novos primeiro), então uma leitura de 300 cortada dá o mesmo resultado. Cache só desta
 * execução (variável global do GAS morre com ela). */
var _EV_RECENTES = null;
function _eventosRecentes(n) {
  n = Number(n) || 40;
  if (!_EV_RECENTES || (_EV_RECENTES.length < n && !_EV_RECENTES.completo)) {
    var pedir = Math.max(n, 300);
    var docs = Firestore.listDocs('agente_eventos', pedir) || [];
    _EV_RECENTES = docs; _EV_RECENTES.completo = docs.length < pedir;
  }
  return _EV_RECENTES.slice(0, n);
}

function _atividadeRecente(n) {
  var TZ = 'America/Sao_Paulo';
  var docs = _eventosRecentes(n || 40);
  var total = docs.length, ok = 0, erros = 0, somaMs = 0;
  docs.forEach(function (d) { var x = d.dados || {}; if (x.ok) ok++; else erros++; somaMs += Number(x.ms) || 0; });
  var itens = docs.slice(0, 8).map(function (d) {
    var x = d.dados || {};
    var quando = '';
    try { quando = x.ts ? Utilities.formatDate(new Date(x.ts), TZ, 'HH:mm') : ''; } catch (e) {}
    return (x.ok ? '✅ ' : '⚠️ ') + (x.tool || '?') + ' · ' + (Number(x.ms) || 0) + 'ms' +
           (x.tier ? ' · ' + x.tier : '') + (quando ? ' · ' + quando : '') +
           (x.ok ? '' : (x.resumo ? ' — ' + x.resumo : ''));
  });
  return { total: total, ok: ok, erros: erros, msMedio: total ? Math.round(somaMs / total) : 0, itens: itens };
}

/**
 * CREALO-8 · Saúde da RAG: agrega na telemetria (agente_eventos) as chamadas às ferramentas de
 * conhecimento (buscarConhecimento/buscarSemantico/buscarNoWiki/lerWiki/lembrarDeConversas) →
 * mede USO e confiabilidade da recuperação. (Correlação por-turno com 👎 exigiria turnId no
 * feedback — ainda não instrumentado; aqui medimos uso/sucesso/latência, que já é acionável.)
 */
function _ragResumo(n) {
  var RAG_TOOLS = { buscarConhecimento: 1, buscarSemantico: 1, buscarNoWiki: 1, lerWiki: 1, lembrarDeConversas: 1 };
  var docs = _eventosRecentes(n || 300);
  var chamadas = 0, ok = 0, somaMs = 0, porTool = {};
  docs.forEach(function (d) {
    var x = d.dados || {};
    if (!RAG_TOOLS[x.tool]) return;
    chamadas++; if (x.ok) ok++; somaMs += Number(x.ms) || 0;
    porTool[x.tool] = (porTool[x.tool] || 0) + 1;
  });
  var itens = Object.keys(porTool).sort(function (a, b) { return porTool[b] - porTool[a]; })
    .map(function (t) { return t + ': ' + porTool[t] + 'x'; });
  return { chamadas: chamadas, ok: ok, falhas: chamadas - ok,
           msMedio: chamadas ? Math.round(somaMs / chamadas) : 0,
           taxaOk: chamadas ? Math.round(100 * ok / chamadas) : null, itens: itens };
}

/**
 * P-D · Feedback 👍/👎 por resposta → Firestore ('feedback'). Sinal de qualidade p/ revisão
 * (princípio "gestão de feedback" do Agentic Mesh: cada execução vira fonte de aprendizado).
 */
function registrarFeedback(token, conversaId, voto, resposta) {
  var s = getSessionUser(token);
  if (!s) return { ok: false, erro: 'Sessão inválida.' };
  voto = (voto === 'up' || voto === 'down') ? voto : null;
  if (!voto) return { ok: false, erro: 'Voto inválido.' };
  try {
    Firestore.setDoc('feedback', Utilities.getUuid(), {
      uid: s.uid, email: s.email || '', conversaId: conversaId || '', voto: voto,
      resposta: String(resposta || '').substring(0, 500), ts: Date.now()
    });
    return { ok: true };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** Sintetiza um texto em áudio (botão 🔊 "ouvir" nas respostas).
 *  TTS_ENGINE=gemini → usa o Gemini TTS (estilo natural, ex.: tom caloroso) p/ textos curtos (WAV).
 *  Senão (ou em texto longo / falha) → Cloud TTS (MP3, com fatiamento). WhatsApp/Android seguem no Cloud TTS. */
function sintetizarTexto(token, texto) {
  var sessao = getSessionUser(token);
  if (!sessao) return { ok: false, erro: 'Sessão inválida.' };
  if (typeof Voz === 'undefined' || !Voz.temChave()) return { ok: false, erro: 'Voz indisponível (service account TTS ausente).' };
  var t = String(texto || '').substring(0, 50000);
  var engine = (PropertiesService.getScriptProperties().getProperty('TTS_ENGINE') || 'cloud').toLowerCase();
  if (engine === 'gemini' && Voz.sintetizarGemini && t.length <= 4500) {
    try { var g = Voz.sintetizarGemini(t, {}); if (g.status === 'success') return { ok: true, base64: g.base64, mime: g.mime, engine: 'gemini', voz: g.voz, estilo: g.estilo }; } catch (e) {}
    // falha (cota/preview) → cai para o Cloud TTS abaixo
  }
  var r = Voz.sintetizarLongo(t, { formato: 'mp3' });
  if (r.status !== 'success') return { ok: false, erro: r.erro };
  return { ok: true, base64: r.base64, mime: r.mime || 'audio/mpeg', engine: 'cloud' };
}

/** Liga/ajusta o GEMINI TTS no botão 🔊 do chat. args:{estilo?, voz?, model?, ligar?(false=volta p/ Cloud)}. */
function configurarVozGemini(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.estilo != null) p.setProperty('TTS_STYLE', String(args.estilo));
  if (args.voz) p.setProperty('TTS_VOICE_GEMINI', String(args.voz));
  if (args.model) p.setProperty('TTS_GEMINI_MODEL', String(args.model));
  p.setProperty('TTS_ENGINE', (args.ligar === false) ? 'cloud' : 'gemini');
  return { ok: true, TTS_ENGINE: p.getProperty('TTS_ENGINE'), TTS_STYLE: p.getProperty('TTS_STYLE'), TTS_VOICE_GEMINI: p.getProperty('TTS_VOICE_GEMINI'), TTS_GEMINI_MODEL: p.getProperty('TTS_GEMINI_MODEL') || 'gemini-3.8-flash-lite-tts' };
}

function carregarConversa(token, conversaId) {
  var sessao = getSessionUser(token);
  if (!sessao) return { ok: false };
  try {
    var msgs = Firestore.listDocs('usuarios/' + sessao.uid + '/conversas/' + conversaId + '/mensagens', 1000).map(function (m) {
      return { role: m.dados.role, text: m.dados.text, ts: Number(m.dados.ts || 0), anexo: m.dados.anexo || null };
    });
    msgs.sort(function (a, b) { return a.ts - b.ts; });
    return { ok: true, conversaId: conversaId, mensagens: msgs };
  } catch (e) { return { ok: false, erro: e.message }; }
}

function excluirConversa(token, conversaId) {
  var sessao = getSessionUser(token);
  if (!sessao) return { ok: false };
  try {
    var col = 'usuarios/' + sessao.uid + '/conversas/' + conversaId + '/mensagens';
    Firestore.listDocs(col, 500).forEach(function (m) { try { Firestore.deleteDoc(col, m.id); } catch (e) {} });
    Firestore.deleteDoc('usuarios/' + sessao.uid + '/conversas', conversaId);
    return { ok: true };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/**
 * Ingere um anexo já salvo no Drive (/raw/) na wiki, via Jarvis (ingerirFonte + escreverWiki).
 * Apenas o proprietário.
 */
function ingerirAnexoWiki(token, fileId) {
  var sessao = getSessionUser(token);
  if (!sessao) return { resposta: '⚠️ Sessão expirada. Faça login novamente.' };
  if (!Jarvis._isOwner(sessao.email)) return { resposta: '⚠️ Apenas o proprietário pode ingerir na wiki.' };
  try {
    // Ingestão é pesada → roda em SEGUNDO PLANO (job + gatilho), liberando o chat e o limite de 6 min.
    Jobs.enfileirar('ingestao', { email: sessao.email, fileId: fileId });
    return { resposta: '📥 Ingestão iniciada em segundo plano. Vou processar a fonte e registrar no log do wiki (e te avisar no WhatsApp, se configurado) ao concluir — costuma levar 1-2 minutos.' };
  } catch (e) {
    return { resposta: '⚠️ Erro ao enfileirar a ingestão: ' + e.message };
  }
}

/** Núcleo da ingestão (reutilizado pelo job em segundo plano). Retorna o texto-resultado do Jarvis. */
function _executarIngestao(email, fileId) {
  var file = DriveApp.getFileById(fileId);
  var blob = file.getBlob();
  var mime = blob.getContentType() || '';
  var nome = file.getName();
  var url = file.getUrl();

  // Para PDF/imagem: EXTRAI o texto em UMA chamada multimodal (não arrasta o binário por todos os
  // passos do loop → evita estourar os 6 min). Depois ingere com o texto (leve).
  var textoFonte = '';
  if (mime === 'application/pdf' || mime.indexOf('image/') === 0) {
    try {
      var ext = Gemini.gerar({
        contents: [{ role: 'user', parts: [
          { text: 'Extraia o CONTEÚDO TEXTUAL relevante deste documento em português do Brasil (texto corrido, fiel ao original; ignore cabeçalhos/rodapés repetidos e imagens decorativas). Responda apenas com o texto.' },
          { inlineData: { mimeType: mime, data: Utilities.base64Encode(blob.getBytes()) } }
        ] }],
        generationConfig: { temperature: 0, maxOutputTokens: 8192 }
      }).json;
      var c = ext && ext.candidates && ext.candidates[0];
      textoFonte = (c && c.content && c.content.parts ? c.content.parts.map(function (p) { return p.text || ''; }).join('') : '').trim();
    } catch (e) { textoFonte = ''; }
    if (!textoFonte) return '⚠️ Não consegui extrair o texto do arquivo "' + nome + '" (' + mime + ') para ingestão.';
  } else {
    textoFonte = blob.getDataAsString();
  }

  var instrucao =
    'Documente a fonte "' + nome + '" na wiki seguindo o PROTOCOLO DE INGESTÃO (o bruto JÁ está arquivado em raw/: ' + url + ', fileId ' + fileId + '). O conteúdo extraído da fonte está no anexo de texto abaixo.\n' +
    '1) Crie sources/AAAA-MM-DD_slug.md (escreverWiki) com Resumo, Principais Conclusões e o link do bruto.\n' +
    '2) Crie/atualize APENAS as 3-4 entidades/conceitos mais relevantes (páginas concisas).\n' +
    '3) Atualize index.md (lerWiki antes para mesclar).\n' +
    '4) Registre no log com registrarNoLog.\n' +
    '5) Finalize com um resumo curto do que foi documentado.';

  var anexo = { tipo: 'texto', nome: nome, texto: textoFonte.substring(0, 40000) };
  return Jarvis.ask(email, instrucao, [], anexo, { interativo: false });
}

/** Handler do job de ingestão (chamado por Jobs._dispatch). */
function _jobIngestao(payload) {
  var txt = _executarIngestao(payload.email, payload.fileId);
  return { resultado: 'Ingestão concluída. ' + String(txt || '').substring(0, 300) };
}

/** Handler do gatilho temporal de jobs (daisy-chain). NÃO renomear (referenciado por Jobs). */
function processarJobsJarvis() {
  Jobs.processar();
}

/**
 * P7.4 · Rate limiting (defense-in-depth contra flood/loop nos endpoints públicos do /exec).
 * Janela fixa por minuto, contador GLOBAL no CacheService (o GAS não expõe o IP do cliente).
 * FAIL-OPEN: erro de infra nunca bloqueia tráfego legítimo. @return {boolean} true = permitido.
 */
function _rateLimit(bucket, max, windowSec) {
  try {
    var c = CacheService.getScriptCache();
    var k = 'rl_' + bucket + '_' + Math.floor(Date.now() / (windowSec * 1000));
    var n = Number(c.get(k) || 0) + 1;
    c.put(k, String(n), windowSec + 5);
    return n <= max;
  } catch (e) { return true; }
}

/**
 * Endpoint A2A (Agent-to-Agent): permite que SISTEMAS EXTERNOS consultem o Jarvis
 * via POST autenticado por token, no mesmo URL /exec do Web App.
 *
 * Segurança (Zero-Trust): exige A2A_API_TOKEN; a chamada executa como AGENTE EXTERNO
 * (não-proprietário) → Jarvis fica em modo SOMENTE LEITURA (conversa + leitura do wiki),
 * sem acesso ao Workspace, escrita no wiki ou execução de scripts.
 *
 * Body JSON esperado: { "token": "...", "message": "...", "historico": [opcional] }
 */
function doPost(e) {
  var json = function (obj) {
    return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
  };
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      try {
        body = JSON.parse(e.postData.contents);
      } catch (_) {
        body = {};
        try {
          var pairs = e.postData.contents.split('&');
          for (var i = 0; i < pairs.length; i++) {
            var pair = pairs[i].split('=');
            if (pair[0]) body[decodeURIComponent(pair[0])] = decodeURIComponent(pair[1] || '');
          }
        } catch (eUrl) {}
      }
    }
    // Mescla parâmetros da query string (e.parameter) no body para suporte a GET e query params
    if (e && e.parameter) {
      for (var k in e.parameter) {
        body[k] = e.parameter[k];
      }
    }

    // 🔁 P8.1 · BROKER ASSÍNCRONO (loopback de 1s, AsyncBroker.js). Roteado ANTES do rate-limit —
    // é tráfego INTERNO autenticado por HMAC (assinatura inválida = corte imediato e barato).
    if (body && body.__broker) {
      if (typeof brokerVerificarAssinatura !== 'function' || !brokerVerificarAssinatura(body)) return json({ ok: false, error: 'assinatura inválida' });
      if (body.__broker === 'DISPATCH') { _brokerDispatch(body.jobId); return json({ status: 'dispatch-ack' }); }
      if (body.__broker === 'WORKER') { _brokerWorker(body); return json({ status: 'worker-ack' }); }
      if (body.__broker === 'NOTIF')  { var nNt = _notifProcessarLoopback(body); return json({ status: 'notif-ack', processadas: nNt }); }
      return json({ ok: false, error: 'broker op desconhecida' });
    }

    // 🛡️ P7.4 · Rate limiting (defense-in-depth). Cap GLOBAL generoso + cap mais apertado no caminho
    // que dispara o LLM (custo). Janela de 1 min, fail-open.
    if (!_rateLimit('post_all', 240, 60)) return json({ ok: false, error: 'Limite de requisições excedido. Tente novamente em instantes.' });

    // (1) Webhook da Evolution API (WhatsApp) — detectado por body.event
    if (body && (body.event || body.Event)) {
      if (!_rateLimit('post_wa', 60, 60)) return json({ ok: true, ignored: 'rate limited' });
      return _handleWhatsAppWebhook(e, body, json);
    }

    // (1.1) Obter VOICE_API_TOKEN — POST { "action": "get_voice_token", "token": "..." }
    // Apenas para proprietário autenticado. Retorna JSON com o token de voz.
    if (body && body.action === "get_voice_token") {
      var token = body.token || (e && e.parameter && e.parameter.token);
      if (!token) return json({ ok: false, error: 'Token de sessão ausente.' });
      var sessaoUser = getSessionUser(token);
      if (!sessaoUser || !Jarvis._isOwner(sessaoUser.email)) {
        return json({ ok: false, error: 'Não autorizado.' });
      }
      var props = PropertiesService.getScriptProperties();
      var voiceToken = props.getProperty('VOICE_API_TOKEN');
      if (!voiceToken) {
        voiceToken = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
        props.setProperty('VOICE_API_TOKEN', voiceToken);
      }
      return json({ ok: true, voice_token: voiceToken });
    }

    // (1.2) Webhook do MacroDroid (Comando de voz) — POST { "action": "voice_command", "message": "...", "token": "..." }
    // TELEMETRIA PERIÓDICA (zero-LLM, zero cota): a macro "Jarvis Telemetria" POSTa o status do aparelho
    // ({action:'telemetria', token, bateria_nivel, ...}) quando o backend pinga o webhook jarvis_telemetria
    // (gatilho de 15 min — pingTelemetria) ou quando um gatilho local dispara. Só armazena e responde.
    if (body && body.action === "telemetria") {
      var tokTel = body.token || '';
      var propsTel = PropertiesService.getScriptProperties();
      if (!tokTel || tokTel !== propsTel.getProperty('VOICE_API_TOKEN')) {
        return json({ ok: false, erro: 'não autorizado' });
      }
      try { return json(_telemetriaRegistrar(body)); } catch (eTel) { return json({ ok: false, erro: eTel.message }); }
    }

    // RETORNO DA NOTIFICAÇÃO INTERATIVA PELO APP: o toque numa das opções (ou o texto digitado no modo saldo) chega aqui com o token do app e passa pelo MESMO
    // tratamento do callback antigo da macro (responderCallbackInterativo → callback_interativa). Devolve { ok, mensagem } para o app mostrar na notificação.
    if (body && body.action === "android_callback") {
      var _tkCb = PropertiesService.getScriptProperties().getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkCb || body.token !== _tkCb) return json({ ok: false, mensagem: 'não autorizado' });
      var _bt = String(body.botao || '');
      if (_bt !== '1' && _bt !== '2' && _bt !== 'texto') return json({ ok: false, mensagem: 'botão inválido' });
      try { return json(responderCallbackInterativo(String(body.id || '').substring(0, 40), _bt, String(body.resposta || '').substring(0, 200), true)); }
      catch (eCb) { return json({ ok: false, mensagem: eCb.message }); }
    }

    // PRESENÇA PELA CERCA GEOGRÁFICA DO APP (0.14.0): o app manda `entrou` / `permaneceu` / `saiu` de um lugar (casa|trabalho) e o servidor roda as MESMAS regras
    // de chegada e saída da telemetria (saudação, lembretes por lugar, bateria), na hora. O Wi-Fi confirma: `entrou` com o Wi-Fi do lugar vale já; sem ele espera
    // o `permaneceu` (2 min dentro da cerca), que evita contar quem só passou na rua. `saiu` com o Wi-Fi de casa ainda conectado é ruído de GPS e é ignorado.
    if (body && body.action === "android_presenca") {
      var _tkPr = PropertiesService.getScriptProperties().getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkPr || body.token !== _tkPr) return json({ ok: false, erro: 'não autorizado' });
      try { return json(_presencaPorCerca(body, false)); } catch (ePr) { return json({ ok: false, erro: ePr.message }); }
    }

    // VIAGEM PELO APP ANDROID (0.16, substitui a macro Viagem): o app manda velocidade (e o limite da via, lido do OpenStreetMap, como `limiteTela`)
    // e recebe `falar` (excesso persistente, fadiga, chegada) para dizer no aparelho. Mesma lógica da rota `viagem`, token PRÓPRIO do app.
    if (body && body.action === "android_viagem") {
      var _tkVg = PropertiesService.getScriptProperties().getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkVg || body.token !== _tkVg) return json({ ok: false, erro: 'não autorizado' });
      try { return json(registrarViagem({ velocidade: body.velocidade, limiteTela: body.limiteTela, encerrar: body.encerrar })); }
      catch (eVg2) { return json({ ok: false, erro: eVg2.message }); }
    }

    // TELEMETRIA PELO APP ANDROID (substitui a macro Jarvis Telemetria): mesmos campos, token PRÓPRIO do app.
    if (body && body.action === "android_telemetria") {
      var _tkTl = PropertiesService.getScriptProperties().getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkTl || body.token !== _tkTl) return json({ ok: false, erro: 'não autorizado' });
      try { return json(_telemetriaRegistrar({ bateria_nivel: body.bateria_nivel, carregando: body.carregando, wifi_nome: body.wifi_nome, volume_toque: body.volume_toque, origem: 'app' })); }
      catch (eTl2) { return json({ ok: false, erro: eTl2.message }); }
    }

    // APPS DO CELULAR: lista de apps instalados (pacote → Activity) + apelidos falados, para o
    // "abre o X" alcançar qualquer app (Jarvis._resolverAppCelular). Vai para Script Properties —
    // lista de apps é dado pessoal e não pode morar no código (repositório público).
    if (body && body.action === 'apps_celular') {
      if (!body.token || body.token !== PropertiesService.getScriptProperties().getProperty('VOICE_API_TOKEN')) {
        return json({ ok: false, erro: 'não autorizado' });
      }
      try { return json(registrarAppsCelular(body)); } catch (eAp) { return json({ ok: false, erro: eAp.message }); }
    }

    // JANELA DE FALA DAS NOTIFICAÇÕES: só este ajuste, só no formato HH:MM-HH:MM. Existe para o
    // dono (ou uma macro) mudar a hora sem abrir o editor; nada além da janela passa por aqui.
    if (body && body.action === 'janela_notificacoes') {
      if (!body.token || body.token !== PropertiesService.getScriptProperties().getProperty('VOICE_API_TOKEN')) {
        return json({ ok: false, erro: 'não autorizado' });
      }
      var jn = String(body.janela || '').trim();
      var mj = jn.match(/^([01]?\d|2[0-3]):([0-5]\d)-([01]?\d|2[0-3]):([0-5]\d)$/);
      if (!mj) return json({ ok: false, erro: 'formato esperado HH:MM-HH:MM (ex.: 06:00-22:00)' });
      var spJ = PropertiesService.getScriptProperties();
      var antesJ = spJ.getProperty('NOTIF_FALAR_JANELA') || (_NOTIF_JANELA_PADRAO + ' (padrão)');
      spJ.setProperty('NOTIF_FALAR_JANELA', jn);
      return json({ ok: true, antes: antesJ, agora: jn });
    }

    // FALA DIRETA (texto no próprio webhook): liga/desliga FALA_TEXTO_DIRETO. Só faz sentido depois de
    // importar a Falar v4, que escuta jarvis_falar_direto — por isso nasce desligada e vira por aqui.
    if (body && body.action === 'fala_direta') {
      if (!body.token || body.token !== PropertiesService.getScriptProperties().getProperty('VOICE_API_TOKEN')) {
        return json({ ok: false, erro: 'não autorizado' });
      }
      var vFd = String(body.valor || '').toLowerCase();
      if (vFd !== 'sim' && vFd !== 'nao') return json({ ok: false, erro: 'valor esperado: sim ou nao' });
      var spFd = PropertiesService.getScriptProperties();
      var antesFd = spFd.getProperty('FALA_TEXTO_DIRETO') || 'nao (padrão)';
      spFd.setProperty('FALA_TEXTO_DIRETO', vFd);
      return json({ ok: true, antes: antesFd, agora: vFd });
    }

    // CONFIGURAÇÃO DO GEMINI sem editor (modelos, ordem das chaves, teto mensal). Só com o token da voz, lista FECHADA de
    // chaves e formatos validados. NÃO inclui GEMINI_EMBED_MODEL/DIMS de propósito: trocar o modelo de embedding muda o
    // vetor e exigiria reindexar a wiki inteira. Devolve antes/agora; nunca mexe nas chaves de API.
    if (body && body.action === 'config_gemini') {
      var _spGm = PropertiesService.getScriptProperties();
      if (!body.token || body.token !== _spGm.getProperty('VOICE_API_TOKEN')) return json({ ok: false, erro: 'não autorizado' });
      var _mod = /^gemini-[a-z0-9.-]{3,60}$/;
      var _PERM_GM = {
        GEMINI_MODEL: _mod, GEMINI_MODEL_FALLBACK: _mod, GEMINI_SEARCH_MODEL: _mod, GEMINI_IMAGE_MODEL: _mod, TTS_GEMINI_MODEL: _mod,
        GEMINI_ORDER: /^(free_first|billing_first)$/, GEMINI_FREE_ONLY: /^(true|false)$/,
        GEMINI_ORCAMENTO_BRL: /^\d{1,4}(\.\d{1,2})?$/, GEMINI_USD_BRL: /^\d{1,2}(\.\d{1,3})?$/, GEMINI_ORCAMENTO_ATIVO: /^(sim|nao)$/,
        // 18/12: provedor das decisões tipadas (TypeSafe.js): jev | sombra (os dois, decide o JEV, mede a diferença) | gemini
        DECISOES_PROVEDOR: /^(jev|sombra|gemini)$/, DECISOES_MODELO: /^gemini-decision-[0-9a-z.-]{1,20}$/,
        // 19/12: Ao vivo. ECO_MODELO = agente do modo econômico; LIVE_* = limites do Live premium (minutos e segundos sem fala).
        ECO_MODELO: _mod, LIVE_MAX_MIN_DIA: /^\d{1,3}$/, LIVE_MAX_MIN_SESSAO: /^\d{1,3}$/, LIVE_OCIOSO_SEG: /^\d{2,3}$/, LIVE_ATIVO: /^(sim|nao)$/
      };
      var _antesGm = {}, _agoraGm = {}, _errGm = [];
      Object.keys(body.valores || {}).forEach(function (k) {
        var v = String(body.valores[k]).trim();
        if (!_PERM_GM[k]) { _errGm.push(k + ': chave não permitida'); return; }
        if (!_PERM_GM[k].test(v)) { _errGm.push(k + ': valor inválido'); return; }
        _antesGm[k] = _spGm.getProperty(k); _spGm.setProperty(k, v); _agoraGm[k] = v;
      });
      return json({ ok: _errGm.length === 0, antes: _antesGm, agora: _agoraGm, erros: _errGm });
    }

    // CONEXÃO COM A CADERNETA (finanças). Grava o endereço e o token do Worker em Script Properties, sem editor.
    // Só com o token da voz; só duas chaves, com formato validado; o token NUNCA volta na resposta nem vai para o log.
    // Quem chama é o provisionar-jarvis.mjs da caderneta, que gera o token e nunca o mostra.
    if (body && body.action === 'config_financas') {
      var _spFin = PropertiesService.getScriptProperties();
      if (!body.token || body.token !== _spFin.getProperty('VOICE_API_TOKEN')) return json({ ok: false, erro: 'não autorizado' });
      var _uF = String(body.url || '').trim().replace(/\/+$/, ''), _tF = String(body.api_token || '').trim();
      if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(_uF)) return json({ ok: false, erro: 'url inválida (use https://dominio)' });
      if (!/^[A-Za-z0-9_-]{32,128}$/.test(_tF)) return json({ ok: false, erro: 'token inválido (32 a 128 caracteres, letras e números)' });
      _spFin.setProperty('FIN_API_URL', _uF);
      _spFin.setProperty('FIN_API_TOKEN', _tF);
      try { CacheService.getScriptCache().remove('fin_resumo_atual'); } catch (eCf) {}
      return json({ ok: true, configurado: true });
    }

    // APP ANDROID (fase 1, 08/11): o aparelho registra o token do FCM e confirma cada ordem recebida.
    // Mesmo token das demais rotas do celular (VOICE_API_TOKEN). Só grava o token e o estado da ordem.
    if (body && (body.action === 'android_registrar' || body.action === 'android_ack')) {
      // Token PRÓPRIO do app (ANDROID_API_TOKEN, 08/11): só abre estas duas rotas (registrar aparelho e confirmar ordem), então um
      // celular perdido não entrega o VOICE_API_TOKEN, que abre todas as outras. O VOICE_API_TOKEN segue aceito na transição;
      // ANDROID_API_ESTRITO=sim passa a exigir só o do app.
      var _spAn = PropertiesService.getScriptProperties(), _tokAn = _spAn.getProperty('ANDROID_API_TOKEN');
      var _okAn = !!body.token && ((!!_tokAn && body.token === _tokAn) ||
        (String(_spAn.getProperty('ANDROID_API_ESTRITO') || 'nao') !== 'sim' && body.token === _spAn.getProperty('VOICE_API_TOKEN')));
      if (!_okAn) {
        return json({ ok: false, erro: 'não autorizado' });
      }
      try { return json(body.action === 'android_registrar' ? Android.registrar(body) : Android.ack(body)); }
      catch (eAn) { return json({ ok: false, erro: eAn.message }); }
    }

    // ENTREGA DA FALA (nuvem × celular) sem editor e sem DIAG_TOKEN — o token de diagnóstico não fica
    // no PC, e em 28/09 a volta para a voz premium dependia de virar três chaves ao mesmo tempo.
    // LISTA FECHADA de chaves e valores: nada de gravar property arbitrária por HTTP.
    if (body && body.action === 'config_fala') {
      if (!body.token || body.token !== PropertiesService.getScriptProperties().getProperty('VOICE_API_TOKEN')) {
        return json({ ok: false, erro: 'não autorizado' });
      }
      var _PERMITIDAS_CF = {
        VOZ_JARVIS: /^[a-z]{3,20}$/, PERFIL_ATIVO: /^(sim|nao)$/, CHAT_ESCRITO: /^(sim|nao)$/, ANDROID_VOZ_DIRETA: /^(sim|nao)$/, FALA_PROATIVA_LOCAL: /^(sim|nao)$/, FALA_RESPOSTAS_LOCAL: /^(sim|nao)$/,
        MODO_FALA_VOZ: /^(nuvem|auto|local)$/, FALA_VOLUME_DB: /^(1[0-6]|[0-9])$/,
        FALA_FORMATO: /^(ogg|wav)$/, FALA_ARQUIVO_UNICO: /^(sim|nao)$/, ANDROID_FALAR: /^(sim|nao)$/, ANDROID_CONTROLES: /^(sim|nao)$/, ANDROID_CONTROLES_FALLBACK: /^(sim|nao)$/, ANDROID_TELEMETRIA: /^(sim|nao)$/, ANDROID_NOTIFICAR: /^(sim|nao)$/, GEOCERCA_BRIEFING: /^(sim|nao)$/, INSIGHT_OFERTA_VOZ: /^(sim|nao)$/, TTS_PERFIL: /^(sim|nao)$/, PROATIVO_MAX_DIA: /^([1-9]|1[0-9]|20)$/, ANDROID_API_TOKEN: /^[a-f0-9]{48}$/, ANDROID_API_ESTRITO: /^(sim|nao)$/, ANDROID_NOTIF: /^(sim|nao|sombra)$/, NOTIF_APPS: /^[a-z0-9áéíóúâêôãõç.=,_ -]{1,400}$/, ANDROID_NOTIF_APPS: /^[a-z0-9áéíóúâêôãõç.=,_ -]{1,400}$/, ROTA_JEV_NOVAS: /^(sim|nao)$/, FERRAMENTAS_JEV: /^(nao|adiciona|sim)$/, INJECAO_JEV: /^(sim|nao)$/, ACAO_JEV: /^(sim|nao)$/, CATEGORIA_JEV: /^(sim|nao)$/, TTS_STYLE: /^[A-Za-zÀ-ÿ ,.\-]{0,120}$/, FERRAMENTAS_JEV_ADD: /^0?\.\d{1,2}$/, FERRAMENTAS_JEV_REMOVE_CONH: /^0?\.\d{1,2}$/, FERRAMENTAS_JEV_REMOVE: /^0?\.\d{1,2}$/, CONFIRMA_JEV: /^(sim|nao)$/, MONITOR_GMAIL_JEV: /^(sim|nao)$/, BUSCA_DRIVE_ATIVA: /^(sim|nao)$/, FILE_SEARCH_ATIVA: /^(sim|nao)$/, FS_LOTE: /^\d{1,2}$/, FS_MAX_MB: /^\d{1,2}$/, FS_MAX: /^\d{2,4}$/, FS_EXCLUIR: /^[^\r\n]{0,200}$/, BUSCA_DRIVE_MAX: /^\d{2,4}$/, WEB_MONITOR_JEV: /^(sim|nao)$/, WEB_MONITOR_JEV_CORTE: /^0?\.\d{1,2}$/, MONITOR_GMAIL_JEV_CORTE: /^0?\.\d{1,2}$/, FIN_AVISOS_ATIVO: /^(sim|nao)$/, FIN_NOME_DONO: /^[a-zà-ÿ ]{3,80}$/, FIN_CPF_DONO: /^\d{3}\.\d{3}$/, FIN_REMETENTES_AUTO: /^[a-zà-ÿ ;=]{0,300}$/,
        // consultor (fase 4): margem na conta (R$), taxa ao mês (decimal), reserva-alvo (meses) e pausa do rebalanceamento (data)
        CONSULTOR_MARGEM: /^\d{1,6}$/, CONSULTOR_TAXA_MES: /^0?\.\d{1,4}$/, CONSULTOR_RESERVA_ALVO: /^\d{1,2}$/, CONSULTOR_PAUSA_ATE: /^\d{4}-\d{2}-\d{2}$/, CONSULTOR_AVISO_ATIVO: /^(sim|nao)$/, CONSULTOR_AVISO_MIN: /^\d{1,6}$/
      };
      var spCf = PropertiesService.getScriptProperties(), mudCf = {}, errCf = [];
      Object.keys(body.valores || {}).forEach(function (k) {
        var v = String(body.valores[k]).toLowerCase().trim();
        if (!_PERMITIDAS_CF[k]) { errCf.push(k + ': chave não permitida'); return; }
        if (!_PERMITIDAS_CF[k].test(v)) { errCf.push(k + ': valor inválido "' + v + '"'); return; }
        // VOZ_JARVIS (23/12) não é uma property: troca de uma vez a voz das respostas (Cloud), dos briefings (Gemini) e do Ao vivo.
        if (k === 'VOZ_JARVIS') {
          var trocaVz = _propsDaVoz(v);
          if (!trocaVz) { errCf.push('VOZ_JARVIS: voz desconhecida "' + v + '"'); return; }
          Object.keys(trocaVz).forEach(function (kv) { mudCf[kv] = { antes: spCf.getProperty(kv), agora: trocaVz[kv] }; spCf.setProperty(kv, trocaVz[kv]); });
          return;
        }
        // Segredo nunca volta na resposta (nem o valor de antes).
        mudCf[k] = (k === 'ANDROID_API_TOKEN') ? { antes: spCf.getProperty(k) ? '(oculto)' : null, agora: '(oculto)' } : { antes: spCf.getProperty(k), agora: v };
        spCf.setProperty(k, v);
      });
      return json({ ok: !errCf.length, mudou: mudCf, erros: errCf });
    }

    // PERFIL DO DONO (Perfil.js): grava o texto aprovado. O texto nunca volta na resposta.
    if (body && body.action === 'config_perfil') {
      if (!body.token || body.token !== PropertiesService.getScriptProperties().getProperty('VOICE_API_TOKEN')) return json({ ok: false, erro: 'não autorizado' });
      try { return json(Perfil.salvar(body.texto)); } catch (ePf) { return json({ ok: false, erro: ePf.message }); }
    }

    // GOSTOS DO DONO para o radar de jogos e as músicas do app: vêm de um arquivo local, nunca do repositório.
    if (body && body.action === 'config_gostos') {
      if (!body.token || body.token !== PropertiesService.getScriptProperties().getProperty('VOICE_API_TOKEN')) return json({ ok: false, erro: 'não autorizado' });
      return json(AppExtras.gravarGostos(body.gostos));
    }

    // VIAGEM: a macro "Jarvis Viagem" manda velocidade/ETA e recebe de volta o que falar.
    // Texto puro na resposta, para a macro falar direto pelo TTS do Android (sem round-trip de áudio).
    if (body && body.action === 'viagem') {
      var tokVg = body.token || '';
      if (!tokVg || tokVg !== PropertiesService.getScriptProperties().getProperty('VOICE_API_TOKEN')) {
        return ContentService.createTextOutput('').setMimeType(ContentService.MimeType.TEXT);
      }
      try {
        var rVg = registrarViagem(body);
        return ContentService.createTextOutput(String(rVg.falar || '')).setMimeType(ContentService.MimeType.TEXT);
      } catch (eVg) { return ContentService.createTextOutput('').setMimeType(ContentService.MimeType.TEXT); }
    }

    // NOTIFICAÇÕES DO CELULAR: a macro "Jarvis Notificações Premium" manda o que chegou.
    // Aceita GET ou POST (os parâmetros da query já foram mesclados no body acima).
    if (body && body.action === "notificacao") {
      var tokNt = body.token || '';
      if (!tokNt || tokNt !== PropertiesService.getScriptProperties().getProperty('VOICE_API_TOKEN')) {
        return json({ ok: false, erro: 'não autorizado' });
      }
      try {
        // ECO DE DIAGNÓSTICO: guarda os valores CRUS, antes de qualquer filtro. Sem isto não há como
        // distinguir "a variável não existe e chegou literal {not_text}" de "existe e veio vazia" —
        // e o conserto é diferente em cada caso.
        try {
          PropertiesService.getScriptProperties().setProperty('NOTIF_ULTIMO_BRUTO', JSON.stringify({
            em: new Date().toISOString(),
            app: String(body.app === undefined ? '(ausente)' : body.app),
            titulo: String(body.titulo === undefined ? '(ausente)' : body.titulo),
            texto: String(body.texto === undefined ? '(ausente)' : body.texto),
            ticker: String(body.ticker === undefined ? '(ausente)' : body.ticker),
            pacote: String(body.pacote === undefined ? '(ausente)' : body.pacote),
            chaves: Object.keys(body).join(',')
          }));
        } catch (eEco) {}

        // texto ou ticker: nem todo app preenche os dois. A macro manda ambos e aqui fica o que veio
        // de fato — _notifTxt já descarta magic text não substituído ("{not_text}" literal).
        var _txtNt = _notifTxt(body.texto) || _notifTxt(body.ticker);
        return json(registrarNotificacao({ app: body.app, pacote: body.pacote, titulo: body.titulo,
                                           texto: _txtNt, falar: body.falar }));
      } catch (eNt) { return json({ ok: false, erro: eNt.message }); }
    }

    // Devolve texto puro (text/plain) para simplificar a leitura direta no celular.
    // NOTIFICAÇÕES CAPTURADAS PELO APP ANDROID (0.4.0). Mesmo destino da macro (registrarNotificacao), token PRÓPRIO do app.
    // Nasce DESLIGADO (ANDROID_NOTIF=sim liga): com o MacroDroid ainda capturando, os dois mandariam o mesmo gasto. A lista de apps
    // (ANDROID_NOTIF_APPS, ou NOTIF_APPS se não houver) vai ao app, que só envia o que está nela: notificação de app fora da lista nunca sai do celular.
    if (body && (body.action === "android_notif_config" || body.action === "android_notificacao")) {
      var _spNt = PropertiesService.getScriptProperties(), _tkNt = _spNt.getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkNt || body.token !== _tkNt) return json({ ok: false, erro: 'não autorizado' });
      // ANDROID_NOTIF: nao (desligado) | sombra (o app manda, o servidor só GUARDA numa coleção à parte para comparar com a macro, sem
      // processar: nada vira gasto, aviso ou lembrete) | sim (processa de verdade). A sombra existe porque o app lê o texto grande da
      // notificação e a macro o texto curto: se diferirem, a deduplicação de 5 min não reconheceria e o gasto entraria em dobro.
      var _modoNt = String(_spNt.getProperty('ANDROID_NOTIF') || 'nao').toLowerCase();
      var _ativoNt = (_modoNt === 'sim' || _modoNt === 'sombra');
      if (body.action === "android_notif_config") return json({ ok: true, ativo: _ativoNt, apps: _notifListaProp(_spNt.getProperty('ANDROID_NOTIF_APPS') ? 'ANDROID_NOTIF_APPS' : 'NOTIF_APPS') });
      if (!_ativoNt) return json({ ok: true, ignorado: 'canal de notificações do app desligado' });
      if (_modoNt === 'sombra') {
        try {
          var _emSb = Date.now(), _aSb = _notifTxt(body.app), _tSb = _notifTxt(body.titulo), _xSb = _notifTxt(body.texto) || _notifTxt(body.ticker);
          Firestore.setDoc('notif_sombra', String(1e13 - _emSb) + '_' + Math.floor(Math.random() * 1000),
            { app: _aSb, pacote: _notifTxt(body.pacote), titulo: _tSb, texto: _xSb, em: _emSb, hash: _notifHash(_aSb + '|' + _tSb + '|' + _xSb) });
          return json({ ok: true, sombra: true });
        } catch (eSb) { return json({ ok: false, erro: eSb.message }); }
      }
      try {
        return json(registrarNotificacao({ app: body.app, pacote: body.pacote, titulo: body.titulo, chave: body.chave,
                                           texto: _notifTxt(body.texto) || _notifTxt(body.ticker), falar: body.falar }));
      } catch (eAn2) { return json({ ok: false, erro: eAn2.message }); }
    }

    // PAINEL NO APP ANDROID (0.6.0): os mesmos cartões do Dashboard do web app (Finanças, agenda, tarefas, e-mails, notificações, custos, saúde),
    // só leitura, com o token PRÓPRIO do app. Cada parte falha sozinha (uma parte fora do ar não derruba o painel). Nada aqui chama o Gemini.
    if (body && body.action === "android_dashboard") {
      var _tkDb = PropertiesService.getScriptProperties().getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkDb || body.token !== _tkDb) return json({ ok: false, erro: 'não autorizado' });
      _DASH_INTERNO = true;
      var _TZdb = 'America/Sao_Paulo', _sdb = { ok: true, em: Date.now() };
      try {
        try { _sdb.financas = dashboardFinancas(''); if (_sdb.financas.ok) Financas.detalharGastos(_sdb.financas); } catch (eD1) { _sdb.financas = { ok: false, erro: eD1.message }; }
        try {
          // 0.24.0: desde a meia-noite, para a aba Hoje mostrar também o compromisso que já começou
          var _iniDb = new Date(Utilities.formatDate(new Date(), _TZdb, "yyyy-MM-dd'T'00:00:00XXX"));
          var _evDb = CalendarApp.getDefaultCalendar().getEvents(_iniDb, new Date(Date.now() + 7 * 86400000));
          _sdb.eventos = _evDb.slice(0, 12).map(function (ev) { return { inicio: Utilities.formatDate(ev.getStartTime(), _TZdb, 'dd/MM HH:mm'), titulo: (ev.getTitle() || '(sem título)').substring(0, 60), local: String(ev.getLocation() || '').substring(0, 60), diaTodo: ev.isAllDayEvent() }; });
        } catch (eD2) { _sdb.eventos = []; }
        try { _sdb.tarefas = (typeof Tarefas !== 'undefined' ? Tarefas.listar({}) : []).slice(0, 8).map(function (t) { return { titulo: String(t.titulo || '').substring(0, 70) }; }); } catch (eD3) { _sdb.tarefas = []; }
        try { _sdb.emailsNaoLidos = GmailApp.getInboxUnreadCount(); } catch (eD4) { _sdb.emailsNaoLidos = null; }
        try { _sdb.nome = PropertiesService.getScriptProperties().getProperty('OWNER_NAME') || 'Bruno'; } catch (eN) { _sdb.nome = 'Bruno'; }
        try { var _tu = (typeof AlertasVoz !== 'undefined' && AlertasVoz.turnoAtual) ? AlertasVoz.turnoAtual() : null; _sdb.turno = (_tu && typeof _tu === 'object') ? (_tu.turno || null) : _tu; } catch (eT) { _sdb.turno = null; }
        try {
          _sdb.emails = GmailApp.search('is:unread in:inbox', 0, 5).map(function (t) { var m = t.getMessages()[0]; return { assunto: (m.getSubject() || '(sem assunto)').substring(0, 70), de: String(m.getFrom() || '').replace(/<.*>/, '').trim().substring(0, 40) }; });
        } catch (eEm) { _sdb.emails = []; }
        try {
          _sdb.alertasVoz = (typeof AlertasVoz !== 'undefined' ? AlertasVoz.listar() : []).slice(0, 15).map(function (a) { return { hora: a.hora, minuto: a.minuto || 0, dias: a.dias || [], texto: String(a.texto || '').substring(0, 90), dinamico: !!a.dinamico, data: a.data || null }; });
        } catch (eAv) { _sdb.alertasVoz = []; }
        try { _sdb.autorizacoes = (typeof Autorizacoes !== 'undefined' ? Autorizacoes.listar() : []).slice(0, 6).map(function (a) { return { de: String(a.de || '').substring(0, 40), pedido: String(a.pedido || '').substring(0, 120) }; }); } catch (eAu) { _sdb.autorizacoes = []; }
        try { _sdb.monitores = (typeof Web !== 'undefined' ? Web.listar() : []).slice(0, 8).map(function (m) { return { descricao: String(m.descricao || '').substring(0, 70), url: String(m.url || '').substring(0, 80) }; }); } catch (eMo) { _sdb.monitores = []; }
        try {
          _sdb.notificacoes = (Firestore.listDocs(_NOTIF_COL, 20) || []).slice(0, 15).map(function (x) {
            var d = x.dados || x; return { app: String(d.app || ''), titulo: String(d.titulo || '').substring(0, 60), texto: String(d.texto || '').substring(0, 110), em: Number(d.em) || 0 };
          });
        } catch (eD5) { _sdb.notificacoes = []; }
        try { var _cu = dashboardCustos(''); _sdb.custos = _cu && _cu.ok ? { mes: _cu.mes, gastoBRL: _cu.gastoBRL, tetoBRL: _cu.tetoBRL, pct: _cu.pct, projecaoBRL: _cu.projecaoBRL, status: _cu.status } : { ok: false }; } catch (eD6) { _sdb.custos = { ok: false }; }
        try { var _sa = dashboardSaude(''); _sdb.saude = _sa && _sa.ok ? { nivel: _sa.nivel, alertas: (_sa.alertas || []).slice(0, 5), orcamentoPct: _sa.orcamento && _sa.orcamento.pct } : { ok: false }; } catch (eD7) { _sdb.saude = { ok: false }; }
        try {
          var _t0 = null;
          (Firestore.listDocs('telemetria_dispositivo', 5) || []).forEach(function (x) {
            var d = x.dados || x; if (d.bateria_nivel == null && d.bateria == null) return;
            if (!_t0 || String(d.recebidoEm || '') > String(_t0.recebidoEm || '')) _t0 = d;
          });
          _sdb.telemetria = _t0 ? { bateria: _t0.bateria_nivel != null ? _t0.bateria_nivel : _t0.bateria, carregando: _t0.carregando, modo_som: _t0.modo_som, wifi: _t0.wifi_nome, recebidoEm: _t0.recebidoEm } : null;
        } catch (eD8) { _sdb.telemetria = null; }
      } finally { _DASH_INTERNO = false; }
      return json(_sdb);
    }

    // VOZ PREMIUM DA CONVERSA (0.3.1): o app pega o TEXTO da resposta (android_conversa) e pede aqui a fala na voz do Jarvis. O servidor
    // sintetiza e empurra o áudio ao app pelo mesmo canal FCM dos briefings; o app toca quando a fila de fala liberar. Falhou → o app fala
    // pela voz do celular. Uma tentativa só do lado do app: repetir falaria duas vezes.
    if (body && body.action === "android_voz") {
      var _tkVz = PropertiesService.getScriptProperties().getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkVz || body.token !== _tkVz) return json({ ok: false, erro: 'não autorizado' });
      if (body.direto) { try { return json(_vozDireta(body.texto)); } catch (eVd) { return json({ ok: false, erro: eVd.message }); } }
      var _txVz = String(body.texto || '').trim().substring(0, 1500);
      if (!_txVz) return json({ ok: false, erro: 'texto vazio' });
      try {
        var _rVz = Jarvis.controlarDispositivo({ acao: 'falar', texto: _txVz });
        return json({ ok: !!(_rVz && _rVz.status === 'success'), via: _rVz && _rVz.via, erro: (_rVz && _rVz.erro) || null });
      } catch (eVz) { return json({ ok: false, erro: eVz.message }); }
    }

    // CONVERSA DO APP ANDROID (0.3.0): mesmo caminho do voice_command (cadeia determinística, rid idempotente, falar:'local'),
    // mas autenticado pelo token PRÓPRIO do app. Só troca a ação e o token aqui; o resto do fluxo é o da macro.
    // AO VIVO NO APP (18/12/2026): o iframe do web app do Apps Script não recebe microfone (o Google não põe `microphone` no allow
    // do sandboxFrame), então a conversa em tempo real vive no app Android. op: iniciar → {interactionId, authToken, ...};
    // ferramenta → resultado de UMA ferramenta de leitura; fim → registra duração e custo (uma vez por interação).
    if (body && body.action === "android_live") {
      var _tkLv = PropertiesService.getScriptProperties().getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkLv || body.token !== _tkLv) return ContentService.createTextOutput("Erro: Não autorizado").setMimeType(ContentService.MimeType.TEXT);
      var _spLv = PropertiesService.getScriptProperties();
      var _donoLv = _spLv.getProperty('OWNER_EMAIL') || '';
      var _outLv;
      try {
        if (body.op === 'iniciar') {
          var _nomeLv = String(_spLv.getProperty('FIN_NOME_DONO') || '').split(/\s+/)[0];
          _outLv = Live.iniciar({ modo: body.modo === 'duplex' ? 'duplex' : 'padrao', nome: _nomeLv });
        } else if (body.op === 'ferramenta') {
          _outLv = { ok: true, resultado: Live.ferramenta(String(body.nome || ''), body.args || {}, _donoLv) };
        } else if (body.op === 'webrtc') {
          _outLv = Live.webrtc(body.interactionId, body.oferta);
        } else if (body.op === 'fim') {
          var _chLv = 'live_fim_' + String(body.interactionId || '').slice(-40);
          var _cLv = CacheService.getScriptCache();
          if (body.interactionId && _cLv.get(_chLv)) _outLv = { ok: true, repetido: true };   // o /exec perde respostas: o app repete
          else { _outLv = Live.encerrar(body); if (body.interactionId) _cLv.put(_chLv, '1', 21600); }
        } else _outLv = { ok: false, erro: 'op inválida' };
      } catch (eLv) { _outLv = { ok: false, erro: eLv.message }; }
      return ContentService.createTextOutput(JSON.stringify(_outLv)).setMimeType(ContentService.MimeType.JSON);
    }
    // WHATSAPP PELO APP (22/12): toque num botão de ação (agenda/tarefa) e telefone de um contato para abrir a conversa com o texto pronto.
    if (body && (body.action === "android_acao" || body.action === "android_contato")) {
      var _tkZp = PropertiesService.getScriptProperties().getProperty('ANDROID_API_TOKEN'), _outZp;
      if (!body.token || !_tkZp || body.token !== _tkZp) return json({ ok: false, erro: 'não autorizado' });
      try { _outZp = body.action === "android_acao" ? ZapApp.executarAcao(body) : ZapApp.contato(String(body.nome || '').substring(0, 80)); }
      catch (eZp) { _outZp = { ok: false, mensagem: 'Não consegui agora. Tente de novo.', erro: eZp.message }; }
      return json(_outZp);
    }

    // APP 0.25: comprovante lido pela câmera, Estúdio de imagens e gostos (AppExtras.js)
    if (body && (body.action === 'android_documento' || body.action === 'android_imagem' || body.action === 'android_gostos')) {
      var _tkEx = PropertiesService.getScriptProperties().getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkEx || body.token !== _tkEx) return json({ ok: false, erro: 'não autorizado' });
      try { return json(AppExtras.rota(body)); } catch (eEx) { return json({ ok: false, mensagem: 'Não consegui agora. Tente de novo.', erro: eEx.message }); }
    }

    var _doApp = false;
    if (body && body.action === "android_conversa") {
      var _spCv = PropertiesService.getScriptProperties(), _tkCv = _spCv.getProperty('ANDROID_API_TOKEN');
      if (!body.token || !_tkCv || body.token !== _tkCv) return ContentService.createTextOutput("Erro: Não autorizado").setMimeType(ContentService.MimeType.TEXT);
      // BOTÃO DA NOTIFICAÇÃO (Sim / Não / Desfaz da caderneta): só a cadeia de confirmação. Sem proposta aberta NÃO vai ao modelo
      // (11/11: um "sim" solto virou o saldo do Swile); responde que não há nada aguardando.
      if (body.botao === true && /^(sim|n[ãa]o|desfaz)$/i.test(String(body.message || '').trim())) {
        var _fcB = null;
        try { _fcB = (typeof Financas !== 'undefined' && Financas.conversar) ? Financas.conversar(String(body.message).trim()) : null; } catch (eFcB) { _fcB = null; }
        var _txB = (_fcB && _fcB.resp) ? _fcB.resp : 'Não há nada aguardando a sua confirmação. A proposta vale poucos minutos.';
        return ContentService.createTextOutput(_txB).setMimeType(ContentService.MimeType.TEXT);
      }
      // ANEXOS DO APP (22/12): imagem, print, PDF, áudio, vídeo e texto vão ao agente como DADO, sem passar pela cadeia de comandos da voz.
      if (body.anexos !== undefined) {
        return ContentService.createTextOutput(AnexosApp.responder(body, _spCv.getProperty('OWNER_EMAIL') || '')).setMimeType(ContentService.MimeType.TEXT);
      }
      // CHAT ESCRITO DO APP (0.16.1): "me mostra fotos/vídeos de X" volta como cartões nativos (§MIDIA§ + JSON), sem o Gemini. Pela VOZ do app
      // (sem `cartoes`) segue a cadeia de sempre, que abre a busca do Google no celular.
      if (body.cartoes === true && typeof Midia !== 'undefined') {
        try {
          var _mqA = Midia.interpretar(String(body.message || ''));
          if (_mqA) return ContentService.createTextOutput('§MIDIA§' + JSON.stringify(Midia.dados(_mqA))).setMimeType(ContentService.MimeType.TEXT);
        } catch (eMqA) {}
      }
      // MODO ECONÔMICO DO AO VIVO (19/12): o app ouve e fala com o próprio celular (grátis) e manda cada frase para cá. A cadeia da voz
      // é a de sempre (as rotas fixas não chamam modelo nenhum); só o último passo, o agente, prefere um modelo mais barato.
      if (body.economico === true) {
        try { if (typeof Gemini !== 'undefined' && Gemini.preferirModelo) Gemini.preferirModelo(_spCv.getProperty('ECO_MODELO') || 'gemini-3.5-flash-lite'); } catch (eEco) {}
      }
      _doApp = true;
      body.action = "voice_command";
      body.token = _spCv.getProperty('VOICE_API_TOKEN');
      body.falar = 'local';
    }

    if (body && body.action === "voice_command") {
      var token = body.token || (e && e.parameter && e.parameter.token);
      if (!token) return ContentService.createTextOutput("Erro: Token ausente").setMimeType(ContentService.MimeType.TEXT);
      
      var props = PropertiesService.getScriptProperties();
      var voiceToken = props.getProperty('VOICE_API_TOKEN');
      
      // Auto-inicialização do token de voz permanente caso não esteja definido
      if (!voiceToken) {
        voiceToken = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
        props.setProperty('VOICE_API_TOKEN', voiceToken);
        Logger.log('✅ VOICE_API_TOKEN gerado automaticamente: ' + voiceToken);
      }
      
      var isAuthorized = false;
      var emailUser = '';
      if (token === voiceToken) {
        isAuthorized = true;
        emailUser = props.getProperty('OWNER_EMAIL') || '';
      } else {
        var sessaoUser = getSessionUser(token);
        if (sessaoUser && Jarvis._isOwner(sessaoUser.email)) {
          isAuthorized = true;
          emailUser = sessaoUser.email;
        }
      }
      
      if (!isAuthorized) {
        return ContentService.createTextOutput("Erro: Não autorizado").setMimeType(ContentService.MimeType.TEXT);
      }
      
      var msgVoz = String(body.message || body.mensagem || '');
      if (!msgVoz.trim()) {
        return ContentService.createTextOutput("Erro: Mensagem vazia").setMimeType(ContentService.MimeType.TEXT);
      }

      /* REPETIÇÃO SEGURA (rid). O /exec responde com 302 para script.googleusercontent.com, e em
       * 25/09 esse segundo salto devolveu 404 ("Não foi possível abrir o arquivo") em 4 de 10
       * pedidos — DEPOIS de o comando já ter executado. A ideia das 11:10 foi assim: gerada,
       * entregue ao corpo, perdida no caminho. Repetir o POST às cegas re-executa a ação (o resumo
       * de e-mails já saiu 3x por isso). Com rid, a repetição da macro é idempotente: o mesmo rid
       * devolve a resposta guardada, e se o primeiro ainda estiver rodando, espera por ele. */
      var _rid = String(body.rid || '').replace(/[^A-Za-z0-9_-]/g, '').substring(0, 40);
      // O rid vem de um texto mágico do MacroDroid ({system_time_ms}). Se o aparelho não o expandir,
      // chega o literal — IGUAL em todo pedido — e a idempotência viraria cache de respostas velhas.
      // Só vale rid numérico longo, e a chave leva também a mensagem: rid repetido com outra frase
      // nunca devolve a resposta de outro pedido.
      if (_rid && !/^[0-9]{10,}$/.test(_rid)) {
        try { if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({ tool: 'voz:rid_invalido', ok: false, ms: 0, resumo: 'rid "' + _rid + '" ignorado — texto mágico não expandiu' }); } catch (eRi) {}
        _rid = '';
      }
      var _ridKey = _rid ? 'vc_' + _rid + '_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, msgVoz, Utilities.Charset.UTF_8)).substring(0, 12) : '';
      var _RID_ANDAMENTO = '\u0001andamento';
      if (_ridKey) {
        try {
          var _ridC = CacheService.getScriptCache();
          var _ridV = _ridC.get(_ridKey);
          if (_ridV !== null) {
            for (var _rw = 0; _ridV === _RID_ANDAMENTO && _rw < 90; _rw++) { Utilities.sleep(1000); _ridV = _ridC.get(_ridKey); }
            try {
              if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
                tool: 'voz:repeticao', ok: _ridV !== _RID_ANDAMENTO && _ridV !== null, ms: 0,
                resumo: 'rid ' + _rid + ' → ' + (_ridV === _RID_ANDAMENTO ? 'original ainda rodando' : _ridV === null ? 'expirou' : 'resposta guardada, sem re-executar')
              });
            } catch (eRp) {}
            var _ridCorpo = (_ridV === _RID_ANDAMENTO || _ridV === null) ? '' : _ridV;
            return ContentService.createTextOutput(_ridCorpo).setMimeType(ContentService.MimeType.TEXT);
          }
          _ridC.put(_ridKey, _RID_ANDAMENTO, 600);
        } catch (eRid) { _ridKey = ''; }
      }

      try {
        try {
          var idTel = String(1e13 - Date.now());
          // Sem o token: o registro é telemetria, e credencial não mora em banco de telemetria.
          var bodySemToken = {};
          Object.keys(body).forEach(function (k) { if (k !== 'token') bodySemToken[k] = body[k]; });
          Firestore.setDoc('telemetria_dispositivo', idTel, {
            recebidoEm: new Date().toISOString(),
            body: bodySemToken
          });
        } catch (eDb) {
          Logger.log("Erro ao salvar telemetria_dispositivo: " + eDb.message);
        }

        // Tenta reverter geocódigo da localização atual se vier lat e lon no corpo da requisição
        var localizacaoTexto = "";
        if (body.lat && body.lon) {
          try {
            var lat = Number(body.lat);
            var lon = Number(body.lon);
            if (!isNaN(lat) && !isNaN(lon) && lat !== 0 && lon !== 0) {
              var resGeo = Maps.newGeocoder().reverseGeocode(lat, lon);
              if (resGeo && resGeo.results && resGeo.results.length > 0) {
                var r = resGeo.results[0];
                var neighborhood = "";
                var city = "";
                for (var i = 0; i < r.address_components.length; i++) {
                  var comp = r.address_components[i];
                  if (comp.types.indexOf("sublocality_level_1") !== -1 || comp.types.indexOf("neighborhood") !== -1) {
                    neighborhood = comp.long_name;
                  }
                  if (comp.types.indexOf("locality") !== -1 || comp.types.indexOf("administrative_area_level_2") !== -1) {
                    city = comp.long_name;
                  }
                }
                // 20/12: "onde eu estou agora" precisa do endereço inteiro, não só bairro e cidade.
                if (r.formatted_address && /\bonde\s+(?:que\s+)?(?:[eé]\s+que\s+)?(?:eu\s+)?(?:estou|est[aá]|t[oô])\b|minha\s+localiza|que\s+lugar|onde\s+fica\s+aqui/i.test(String(body.message || ''))) {
                  localizacaoTexto = r.formatted_address;
                } else if (neighborhood && city) {
                  localizacaoTexto = neighborhood + ", " + city;
                } else if (city) {
                  localizacaoTexto = city;
                } else {
                  localizacaoTexto = r.formatted_address;
                }
              }
            }
          } catch (eGeo) {
            Logger.log("Erro ao reverter geocódigo: " + eGeo.message);
          }
        }

        // Monta o contexto do aparelho a ser injetado no prompt
        // Determina se a mensagem de voz necessita de dados de status ou localização
        var precisaStatus = /(bater[ií]a|carreg[aa]|wi-?fi|rede|status|aparelho|dispositivo|como\s+est[aá]\s+meu|som|silencioso)/i.test(msgVoz);
        // SÓ injeta contexto de rota/endereços quando há INTENÇÃO REAL de navegação (evita vazar a rota
        // do trabalho em pedidos que só mencionam "trabalho/casa" de passagem, ex.: "tênis pro trabalho").
        // 20/12: "onde que eu estou agora" e "a rota do local onde eu estou" ficaram sem resposta; o app agora manda lat/lon nessas frases.
        var precisaLoc = /(\brota\b|navegar|naveg[ae]|onde\s+(?:que\s+)?(?:eu\s+)?(?:estou|t[oô])|minha\s+localiza|\bdaqui\b|perto\s+de\s+mim|aqui\s+perto|por\s+aqui|que\s+lugar|mais\s+pr[oó]xim|como\s+(ir|chegar)|me\s+lev[ae]|caminho\s+(para|at[eé])|dire[cç][õo]es|ir\s+para\s+(o\s+trabalho|a\s+casa|casa|o\s+servi[çc]o))/i.test(msgVoz);
        
        var contextLoc = '';
        if (precisaStatus || precisaLoc) {
          contextLoc = "\n\n[Contexto do Aparelho:";
          if (localizacaoTexto && precisaLoc) contextLoc += "\n- Localização atual (GPS): " + localizacaoTexto;
          
          function obterValorResolvido(str) {
            if (!str) return '';
            var partes = str.split('|');
            for (var i = 0; i < partes.length; i++) {
              var p = partes[i].trim();
              if (p && p.indexOf('[') === -1 && p.indexOf('{') === -1 && p !== 'null' && p !== '?' && p !== '<not_applicable>' && p !== 'unknown' && p !== '<unknown ssid>') {
                return p;
              }
            }
            return '';
          }
          
          var bat = obterValorResolvido(body.bateria_nivel || body.bateria);
          var charg = _telCarregando(body.carregando);   // true/false/null — "Ligar"/"Desligar" incluídos
          // volume_toque é o campo NOVO ([vol_ring], percentual); modo_som é o legado, mantido
          // para a macro antiga seguir funcionando até ser trocada. Medido em 22/09: o MacroDroid
          // NÃO expõe o modo de som como magic text — 16 nomes testados, todos literais, com
          // controles válidos na mesma requisição. Então `modo` fica null e a linha é omitida:
          // não há de onde tirar essa informação, e inventá-la foi o bug original.
          var som = _telModoSom(body.volume_toque !== undefined ? body.volume_toque : body.modo_som);
          var wifi = obterValorResolvido(body.wifi_nome || body.wifi);

          if (bat && precisaStatus) {
            contextLoc += "\n- Nível da Bateria: " + bat.replace('%', '') + "%";
          }
          // null = a telemetria não disse. Omite a linha em vez de afirmar "Não" por omissão.
          if (charg !== null && precisaStatus) {
            contextLoc += "\n- Carregando: " + (charg ? 'Sim' : 'Não');
          }
          if (precisaStatus && som.modo) {
            contextLoc += "\n- Modo de Som: " + som.modo;
          }
          if (precisaStatus && som.volume !== null) {
            contextLoc += "\n- Volume do toque: " + som.volume + "%";
          }
          if (wifi && precisaStatus) {
            contextLoc += "\n- Conectado ao Wi-Fi: " + wifi;
          }
          
          if (precisaLoc) {
            var casaEnd = _obterEnderecoDaWiki('Casa') || props.getProperty('CASA_ENDERECO');
            var trabEnd = _obterEnderecoDaWiki('Trabalho') || props.getProperty('TRABALHO_ENDERECO');
            contextLoc += "\n- Endereço de Casa salvo: " + casaEnd;
            contextLoc += "\n- Endereço de Trabalho salvo: " + trabEnd;
          }
          contextLoc += "]";
        }

        // Pega o uid do proprietário no Firestore para carregar/persistir o histórico
        var uid = null;
        try {
          var emailLower = String(emailUser || '').trim().toLowerCase();
          var emailDoc = Firestore.getDoc('emails', emailLower);
          if (emailDoc && emailDoc.uid) {
            uid = emailDoc.uid;
          }
        } catch (eUid) {
          Logger.log("[voice_command] Erro ao buscar uid: " + eUid.message);
        }

        // Carrega o histórico da conversa ativa mais recente
        var conversaId = null;
        var historico = [];
        // Mensagem DIGITADA no Chat do app: memória maior, resposta completa e texto com linhas (ChatEscrito.js). A falada segue como sempre.
        var _escrito = _doApp && typeof ChatEscrito !== 'undefined' && ChatEscrito.ativo(body), _ultimaTsEsc = 0;
        if (uid) {
          try {
            var convs = Firestore.recentes('usuarios/' + uid + '/conversas', 'atualizadoEm', 5);
            if (convs && convs.length > 0) {
              convs.sort(function (a, b) {
                return Number((b.dados || {}).atualizadoEm || 0) - Number((a.dados || {}).atualizadoEm || 0);
              });
              conversaId = convs[0].id;
              
              var colMsgs = 'usuarios/' + uid + '/conversas/' + conversaId + '/mensagens';
              var msgs = Firestore.recentes(colMsgs, 'ts', _escrito ? ChatEscrito.LER : 30).map(function (m) {
                return { role: m.dados.role, text: m.dados.text, ts: Number(m.dados.ts || 0) };
              });
              msgs.sort(function (a, b) { return a.ts - b.ts; });
              
              // Corta por TEMPO antes de pegar os últimos 4: sem isso, um papo antigo (ex.:
              // sobre saldo, há 12h) "vaza" pra dentro de um pedido novo sem nenhuma relação —
              // bug real, visto em produção em 05/08 (pedido de "bom dia" às 06h respondido com
              // saldo do cartão, puxado de uma pergunta financeira da tarde anterior).
              var _JANELA_HIST_MS = 2 * 60 * 60 * 1000; // 2h: fora disso não é mais "a mesma conversa"
              var _agoraHist = Date.now();
              var _hEsc = _escrito ? ChatEscrito.historico(msgs, _agoraHist) : null;
              if (_hEsc) _ultimaTsEsc = _hEsc.ultimaTs;
              historico = _hEsc ? _hEsc.historico : msgs.filter(function (m) {
                return (_agoraHist - m.ts) <= _JANELA_HIST_MS;
              }).slice(-4).map(function (m) {
                return { role: m.role, text: m.text };
              }).filter(function (m) {
                return m.text && m.text.indexOf('[') !== 0 && m.text.indexOf('⚠️') !== 0;
              });
            }
          } catch (eHist) {
            Logger.log("[voice_command] Erro ao carregar histórico: " + eHist.message);
          }
        }

        // Adiciona a instrução para o Jarvis agir de forma conversacional e curta no áudio
        var instrucaoVoz = msgVoz + contextLoc + '\n\n[Interação por voz: responda direto e conversacional (2 a 4 frases). RESPONDA APENAS AO PEDIDO ATUAL (a última fala do usuário). O histórico é SÓ contexto — as ações/buscas/rotas de turnos ANTERIORES JÁ FORAM feitas; NUNCA as repita, re-execute ou mencione de novo na resposta atual (é ERRO grave misturar pedidos de turnos diferentes).\n'
          + 'AÇÃO NO CELULAR (OBRIGATÓRIO CHAMAR A FERRAMENTA): se o pedido for abrir um app, abrir configurações, tocar música, abrir um versículo, pesquisar em um app, navegar/rota ou QUALQUER ação no aparelho, você DEVE chamar a ferramenta controlarDispositivo NESTA MESMA resposta. NUNCA diga que abriu/executou/está abrindo algo sem ter chamado a ferramenta — isso é proibido.\n'
          + '  • SÓ ABRIR um app ("abra o WhatsApp", "abra o Bradesco", "abra o Telegram", "abra as Configurações", "abra a Bíblia Sagrada") → controlarDispositivo com acao:"abrirApp" e nome=<nome do app>.\n'
          + '  • ABRIR e AGIR ("abra o YouTube e pesquise X", "toque Y no Spotify", "abra a Bíblia no João 3:16") → controlarDispositivo com acao:"intent" (VIEW + intent_data deep-link + intent_package). Para músicas Spotify / vídeos YouTube use SEMPRE isto, nunca pesquisarWeb/pesquisarYouTube.\n'
          + '  • ROTA → controlarDispositivo acao:"navegar" (cite origem bairro/cidade e destino, conforme o Contexto do Aparelho).\n'
          + 'TELEMETRIA: NÃO mencione bateria, Wi-Fi nem modo de som por conta própria; só fale disso se o usuário PERGUNTAR explicitamente OU se a bateria estiver abaixo de 20%.]'
          // A fala ia só no INÍCIO, seguida de ~1.500 caracteres de regras: o último texto que o modelo
          // lia era regra, não pergunta. Em 25/09 "qual a capital da Austrália e por quê" foi respondida
          // com outra curiosidade sobre o espaço — o assunto do turno anterior. Repetir no fim ancora.
          + '\n\nPEDIDO ATUAL (responda a ESTE, e só a ele): "' + String(msgVoz).replace(/"/g, "'") + '"';
        if (_escrito) instrucaoVoz = ChatEscrito.instrucao(msgVoz, contextLoc, _ultimaTsEsc, Date.now());
        // ATALHO DETERMINÍSTICO p/ "abra/abre o <app>" PURO: o modelo de voz (flash) às vezes só
        // responde "abrindo..." SEM chamar a ferramenta. Aqui chamamos controlarDispositivo DIRETO,
        // garantindo a abertura. Compostos (abrir+pesquisar/tocar/versículo/rota, "gmail e mostre…")
        // caem no LLM normalmente.
        var respVoz;
        // (i) VERSÍCULO DA BÍBLIA → YouVersion (determinístico; o modelo de voz às vezes não chama a tool).
        var _bib = _interpretarBiblia(msgVoz);
        // (ii) TOCAR MÚSICA → Spotify (determinístico; via abrirUrl/OpenWebPage, o caminho que funciona).
        var _spot = (function () {
          if (/youtube|no google|pesquis|liga(?:r)? para|vers[íi]culo|b[íi]blia/i.test(msgVoz)) return null;
          var m = msgVoz.trim().match(/^(?:toque|toquem|toc[ae]|toca(?:r)?|reproduz(?:a|ir)?|escut[ae](?:r)?|ouvir|ou[çc][ae]|p[oõ]e(?:r)?|coloca(?:r)?|bota(?:r)?)\s+(?:a (?:m[uú]sica|can[çc][aã]o|playlist)\s+|o (?:som|louvor|hino|[aá]lbum)\s+(?:de\s+)?|)(.+?)(?:\s+no spotify)?[\s\.!?]*$/i);
          return m ? m[1].trim() : null;
        })();
        // (iii) YOUTUBE e (iv) GOOGLE — busca determinística (via abrirUrl).
        var _yt = (msgVoz.match(/(?:pesquis\w*|procur\w*|busq\w*|abr\w*)\s+(?:por\s+|sobre\s+|o v[íi]deo\s+)?(.+?)\s+n[oa]\s+youtube/i) || msgVoz.match(/(?:no\s+)?youtube\s*,?\s*(?:e\s+)?(?:pesquis\w*|procur\w*|busq\w*)\s+(?:por\s+|sobre\s+)?(.+?)[\.\!\?]*$/i));
        var _gg = (msgVoz.match(/(?:pesquis\w*|procur\w*|busq\w*)\s+(?:por\s+|sobre\s+)?(.+?)\s+n[oa]\s+google/i) || msgVoz.match(/(?:pesquis\w*|procur\w*)\s+(?:por\s+|sobre\s+)?(.+?)\s+na\s+web/i));
        // (iv-b) FOTOS / VÍDEOS DE UM ASSUNTO (11/11): abre a busca do Google no celular, sem modelo (Midia.js). Sem assunto claro fica null e segue a cadeia.
        var _mid = null;
        try { if (!_yt && !_gg && typeof Midia !== 'undefined') _mid = Midia.interpretar(msgVoz); } catch (eMi) { _mid = null; }
        // (v) ROTA/NAVEGAÇÃO → ação "navegar" (determinístico; bypassa o LLM p/ não contaminar/errar).
        var _rota = (function () {
          // "me direcione para X" é a frase que o Bruno MAIS usa (dezenas no log da macro) e não estava
          // aqui: caía no LLM, levava ~1 min e, em 24/09 07:10, disse "estou traçando a rota" sem traçar.
          var m = msgVoz.trim().match(/^(?:tra[çc]ar?\s+(?:a\s+)?rota|rota|navegue?|navegar|me\s+lev[ae]|me\s+direcion[ae]r?|direcion[ae]-?me|me\s+gui[ae]|em\s+dire[çc][aã]o(?:\s+[eé])?|como\s+(?:eu\s+)?(?:ir|chego|chegar))\s*(?:at[eé]|para|pro|pra|ao|no|na|em|a|à)?\s+(?:o |a |os |as )?(.+?)[\s\.!?]*$/i);
          if (!m) return null;
          var d = m[1].trim();
          if (/^(trabalho|servi[çc]o|firma|emprego)$/i.test(d)) d = 'Trabalho';
          else if (/^(casa|em casa|minha casa|lar)$/i.test(d)) d = 'Casa';
          return d;
        })();
        // (vi) COMPRAS (buscar produto numa loja) → abrirUrl (determinístico).
        var _loja = (function () {
          var m = msgVoz.match(/(?:pesquis\w*|procur\w*|busq\w*|compr\w*|ach[ae]\w*|quero)\s+(?:por\s+|um\s+|uma\s+|uns\s+|umas\s+|o\s+|a\s+)?(.+?)\s+n[oa]s?\s+(mercado\s*livre|mag(?:azine)?\s*luiza|magalu|amazon|americanas|shopee|aliexpress|casas\s*bahia)\b/i);
          if (!m) return null;
          var q = m[1].trim(), loja = m[2].toLowerCase().replace(/\s+/g, ' '), url;
          if (/mercado/.test(loja)) url = 'meli://search?query=' + encodeURIComponent(q);
          else if (/mag/.test(loja)) url = 'https://www.magazineluiza.com.br/busca/' + encodeURIComponent(q) + '/';
          else if (/amazon/.test(loja)) url = 'https://www.amazon.com.br/s?k=' + encodeURIComponent(q);
          else if (/americanas/.test(loja)) url = 'https://www.americanas.com.br/busca/' + encodeURIComponent(q);
          else if (/shopee/.test(loja)) url = 'https://shopee.com.br/search?keyword=' + encodeURIComponent(q);
          else if (/aliexpress/.test(loja)) url = 'https://pt.aliexpress.com/wholesale?SearchText=' + encodeURIComponent(q);
          else if (/casas/.test(loja)) url = 'https://www.casasbahia.com.br/' + encodeURIComponent(q) + '/b';
          else return null;
          return { url: url, q: q, loja: m[2].trim() };
        })();
        // (vii) LIGAR por NÚMERO → discador (determinístico; só abre o discador, não liga sozinho).
        var _lig = (function () {
          var m = msgVoz.match(/^(?:lig(?:ue|a|ar)|telefon\w+|discar?|disca)\s+(?:para\s+|pro\s+|pra\s+|o\s+|a\s+|no\s+)?(.+?)[\s\.!?]*$/i);
          if (!m) return null;
          var num = m[1].replace(/[^\d]/g, '');
          return (num.length >= 8 && num.length <= 13) ? num : null; // só número; nome → LLM (buscarContato)
        })();
        // (ix) PODCAST DE CONHECIMENTO WIKI -> determinístico (Audio Overview)
        var _pod = (function () {
          var m = msgVoz.trim().match(/(?:ger[ae]|gerar|cri[ae]|criar|faz|fazer)\s+(?:um\s+)?podcast\s+(?:sobre\s+|do\s+|da\s+|de\s+)?(.+?)[\s\.!?]*$/i);
          if (!m) m = msgVoz.trim().match(/podcast\s+(?:sobre\s+|do\s+|da\s+|de\s+)?(.+?)[\s\.!?]*$/i);
          return m ? m[1].trim() : null;
        })();
        var _mAbrir = msgVoz.trim().match(/^(?:abr[ae]|abrir|inicie?|inicia|iniciar|lan[çc]a(?:r)?|lance)\s+(?:o |a |os |as |ao |meu |minha |app |aplicativo (?:d[oae] )?)*(.+?)[\s\.!?]*$/i);
        var _appNome = _mAbrir ? _mAbrir[1].trim() : '';
        var _acaoComposta = /(pesquis|busque|busca|toque|toca|reproduz|\d{1,3}\s*:\s*\d{1,3}|vers[ií]culo|cap[ií]tulo|salmo|rota|navegue|caminho|dire[cç]|conversa|mensagem|manda|envi[ae]|mostre|veja|leia|liga)/i.test(msgVoz);
        var _appSimples = _appNome && _appNome.split(/\s+/).length <= 4 && !/ (e|no|na|para|pra|com|que|sobre) /i.test(' ' + _appNome.toLowerCase() + ' ');
        // (viii) CONTROLES NATIVOS — mídia/volume/lanterna/não-perturbe (determinístico; macros nativas).
        var _ctl = (function () {
          var s2 = msgVoz.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          if (/\b(pausa\w*|pause)\b/.test(s2) || /\bpar[ae]\s+(a\s+)?(musica|som|midia|video)/.test(s2))
            return { args: { acao: 'midia', comando: 'pausar' }, resp: 'Pausando a mídia.' };
          // "dê o play na música do Nickelback" (25/09) foi ao modelo, que abriu spotify:search no Edge.
          if ((/\b(continua\w*|retoma\w*|despausa\w*)\b/.test(s2) && /musica|som|midia|video|tocar|toca/.test(s2)) ||
              /\b(d[aeê]|aperta|aperte|clica|clique)\s+(o\s+|um\s+)?play\b/.test(s2) || /^\s*play\b/.test(s2))
            return { args: { acao: 'midia', comando: 'tocar' }, resp: 'Retomando a mídia.' };
          if (/\b(proxima|prox)\s+(faixa|musica|cancao)\b/.test(s2) || /\bpul[ae]\s+(a\s+|essa\s+)?(faixa|musica)/.test(s2))
            return { args: { acao: 'midia', comando: 'proxima' }, resp: 'Próxima faixa.' };
          if (/\b(faixa|musica)\s+anterior\b/.test(s2) || /\banterior\s+(faixa|musica)\b/.test(s2) || /\bvolta\w*\s+(a\s+|uma\s+)?(faixa|musica)/.test(s2))
            return { args: { acao: 'midia', comando: 'anterior' }, resp: 'Voltando para a faixa anterior.' };
          if (/\bvolume\b/.test(s2) || /\b(silencia|muta|mudo)\b.*\b(celular|som|aparelho|telefone)?\b/.test(s2)) {
            var nvl = /mudo|silencia|muta|zero/.test(s2) ? 'mudo'
              : /baixo|fraco|diminu|abaixa|reduz/.test(s2) ? 'baixo'
              : /medio|metade/.test(s2) ? 'medio'
              : /alto|maximo|aumenta|sobe|cheio/.test(s2) ? 'alto' : null;
            var pct = s2.match(/\b(\d{1,3})\s*(?:%|por\s*cento)?\b/);
            if (!nvl && pct) nvl = Number(pct[1]) <= 5 ? 'mudo' : Number(pct[1]) <= 35 ? 'baixo' : Number(pct[1]) <= 70 ? 'medio' : 'alto';
            if (nvl && /\bvolume\b|silencia|muta|\bmudo\b/.test(s2))
              return { args: { acao: 'volume', nivel: nvl }, resp: 'Volume ' + (nvl === 'mudo' ? 'no mudo' : nvl) + '.' };
          }
          if (/\b(lanterna|flash\s*light)\b/.test(s2)) {
            // 10/11: "liga"/"desliga" iam sem estado e a lanterna ALTERNAVA ("desliga" com ela apagada acendia). Estado explícito quando a frase o diz.
            if (/\b(desliga\w*|apaga\w*|desativ\w*|tira)\b/.test(s2)) return { args: { acao: 'lanterna', estado: 'off' }, resp: 'Apagando a lanterna.' };
            if (/\b(liga\w*|acende\w*|ativ\w*|abre)\b/.test(s2)) return { args: { acao: 'lanterna', estado: 'on' }, resp: 'Ligando a lanterna.' };
            return { args: { acao: 'lanterna' }, resp: 'Alternando a lanterna.' };
          }
          if (/\b(nao\s+perturbe|dnd|modo\s+prioridade)\b/.test(s2)) {
            var offD = /desativ|deslig|tira|sai(a|r)?\s+do|remove|cancela/.test(s2);
            return { args: { acao: 'naoperturbe', estado: offD ? 'off' : 'on' }, resp: offD ? 'Não perturbe desativado.' : 'Não perturbe ativado.' };
          }
          return null;
        })();
        // (-3) RESPOSTA À OFERTA DE INSIGHT ("quer ouvir?" → "sim"). O atalho MAIS específico de
        // todos: só existe nos 20 min após a oferta. Sem isso, o "sim" cairia no LLM, que não faz
        // ideia do que ele está aceitando.
        // (-4) VOTO no insight ("gostei" / "não gostei"). Dentro de 30 min da entrega, o voto seco
        // basta — o contexto é óbvio. Depois disso exige citar "ideia/insight/sugestão", senão um
        // "gostei" sobre qualquer outra coisa viraria voto sem ele saber.
        // (-5) AÇÃO FINANCEIRA POR VOZ COM CONFIRMAÇÃO (recarga do Swile): proposta, "sim"/"não" e "desfaz". Vem antes de tudo,
        // mas só responde quando a frase é desta conversa (ou há proposta pendente e a frase é sim/não). Marca _voto para calar o resto da cadeia.
        var _afn = null;
        try { _afn = (typeof Financas !== 'undefined' && Financas.conversar) ? Financas.conversar(msgVoz) : null; } catch (eAf) { _afn = null; }
        var _voto = (_afn !== null) ? 'acao_fin' : null;
        if (_voto === null && _insFeedbackAberto()) {
          var _sV = msgVoz.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
          var _citou = /\b(ideia|insight|sugest|dica)/.test(_sV);
          if (_insDentroDaJanelaFeedback() || _citou) {
            if (/\b(gostei|boa|bom|otim|util|excelente|massa|top|curti|serviu)\b/.test(_sV) && !/\bnao\s+(gostei|serviu|curti)\b/.test(_sV) && !/\b(bom|boa)\s+(dia|tarde|noite)\b/.test(_sV)) _voto = 'up';   // "bom dia" dentro da janela votava 👍
            else if (/\b(nao gostei|nao serviu|nao curti|ruim|inutil|pessim|fraco|obvio|irrelevante|besteira)\b/.test(_sV)) _voto = 'down';
            // "foi bem legal essa dica", "não ajudou em nada", "já sabia disso": a regex só tem as palavras da lista; o JEV julga o sentido. Frase curta, só dentro da janela.
            else if (_sV.split(' ').length <= 14) { try { _voto = TypeSafe.votoFeedback(msgVoz); } catch (eVj) { _voto = null; } }
          }
        }
        var _ofr = null;
        if (_voto === null && _insOfertaAberta()) {
          var _sOf = msgVoz.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
          // Tira interjeição solta na frente ("Ok quero ouvir", "Ah então quero") — sem isso,
          // qualquer coisa antes do "sim/quero" quebrava o match e caía no LLM livre, que não
          // sabe da oferta pendente e inventa uma recusa (bug real, visto em produção em 05/08).
          var _FILLER_OFR_RE = /^(ok|okay|beleza|entao|bom|ta bom|ta|certo|e ai|eai|pois|bem|enfim|ah)[,.\s]+/;
          for (var _fiOfr = 0; _fiOfr < 3 && _FILLER_OFR_RE.test(_sOf); _fiOfr++) { _sOf = _sOf.replace(_FILLER_OFR_RE, ''); }
          if (/^(sim|claro|quero|manda|pode|pode mandar|bora|vai|conta|fala)\b/.test(_sOf)) _ofr = true;
          else if (/^(nao|agora nao|depois|deixa|passa|nem)\b/.test(_sOf)) _ofr = false;
          else if (_sOf.split(' ').length <= 12 && typeof TypeSafe !== 'undefined' && TypeSafe.respostaSimNao && String(PropertiesService.getScriptProperties().getProperty('CONFIRMA_JEV') || 'sim').toLowerCase() !== 'nao') {
            // "pode mandar bala", "bora ouvir", "agora não dá": a regex só pega o começo da frase; o JEV julga com a oferta como contexto.
            try { var _jOf = TypeSafe.respostaSimNao(msgVoz, 'Quer ouvir o insight que eu tenho para você? Diga sim ou não.'); if (_jOf.ok && _jOf.resposta === 'sim') _ofr = true; else if (_jOf.ok && _jOf.resposta === 'nao') _ofr = false; } catch (eOfJ) {}
          }
        }
        // (-1) LEMBRETE CONDICIONAL ("quando eu chegar em casa, me lembre de X") — determinístico:
        // cria a fila de verdade, sem depender do LLM (que responderia "ok, vou lembrar" e não
        // criaria nada — a armadilha do falso sucesso). Quem dispara é a máquina de transições.
        // (0) ROTINA COMPOSTA ("modo cinema", "modo foco") — um comando → várias ações no aparelho.
        // As declarações vêm ANTES da cadeia: antes havia um `else` solto governando só um `var`,
        // então o `if (_lembC)` rodava sempre e o fim da cadeia sobrescrevia a resposta já montada.
        // (-2) "O QUE EU PERDI?" — resumo determinístico das notificações. Zero LLM: a resposta é
        // um fato, não uma opinião, e mandar isso pro modelo só adicionaria custo e risco de invenção.
        // (-3) HORA, DATA E AGENDA — fatos, sem LLM (ver _interpretarFatoVoz: "são 21:29" às 22:08 e
        // uma reunião inventada, ambos em 23/09). Vem antes de tudo e cala o resto da cadeia.
        var _fato = (_voto === null && _ofr === null) ? _interpretarFatoVoz(msgVoz) : null;
        var _perdi = (_voto === null && _ofr === null && _fato === null) ? _interpretarPerdi(msgVoz) : null;
        // (-1.5) SALDO/EXTRATO DO SWILE — determinístico. Número não passa pelo modelo.
        // CADERNETA (finanças pessoais, só leitura): vem ANTES do Swile, que também fala de "saldo" e "gastei".
        // Só pega o que é inequívoco ("livre", "vence", "falta pagar", orçamento do mercado, investido); resposta 100% do código.
        var _cad = (_voto === null && _ofr === null && _perdi === null && _fato === null && typeof Financas !== 'undefined') ? Financas.interpretar(msgVoz) : null;
        var _fin = (_voto === null && _ofr === null && _perdi === null && _cad === null) ? _interpretarFinanceiro(msgVoz) : null;
        // FOLGA/FERIADO: "hoje é feriado, não trabalho, não precisa me lembrar do ponto". Vem ANTES do turno
        // porque a mesma frase pode trazer os dois ("não trabalho hoje, e a partir dessa semana é o turno da tarde").
        // REPETIR O BRIEFING: "repete o briefing", "não ouvi o briefing". O briefing que o aparelho perdeu (aviso por cima,
        // MacroDroid morto no meio) não se recupera de outro jeito: a fala seguinte sobrescreve o arquivo.
        var _repB = (_voto === null && _ofr === null && _perdi === null && _fin === null) ? _interpretarRepetirBriefing(msgVoz) : null;
        var _folga = (_voto === null && _ofr === null && _perdi === null && _fin === null) ? _interpretarFolgaPonto(msgVoz) : null;
        var _trn = (_voto === null && _ofr === null && _perdi === null && _fin === null && _repB === null) ? _interpretarTurnoTrabalho(msgVoz) : null;
        var _insV = (_voto === null && _ofr === null && _perdi === null && _fin === null && _trn === null && _folga === null) ? _interpretarInsight(msgVoz) : null;
        var _livre = (_fato === null && _cad === null && _voto === null && _ofr === null && _perdi === null && _fin === null && _trn === null && _folga === null && _repB === null && _insV === null);
        var _viaJev = false;   // marcado se o roteamento semântico (JEV) atender no lugar do LLM
        var _notifPendentes = null;  // notificações do "o que eu perdi" AGUARDANDO confirmação de entrega
        var _lembC = _livre ? _interpretarLembreteCondicional(msgVoz) : null;
        var _lembR = (_livre && !_lembC) ? _interpretarLembreteRelativo(msgVoz) : null;
        var _rot   = (_livre && !_lembC && !_lembR) ? _interpretarRotina(msgVoz) : null;
        if (_afn !== null) {
          respVoz = _afn.resp;
        } else if (_fato !== null) {
          try { respVoz = (_fato.via === 'agenda') ? _falarAgenda(_fato.periodo) : (_fato.via === 'emails') ? _falarEmails() : (_fato.via === 'despertador') ? _falarDespertador() : _falarRelogio(_fato); }
          catch (eFt) { respVoz = 'Não consegui consultar isso agora.'; }
        } else if (_cad !== null) {
          respVoz = Financas.responder(_cad);   // nunca lança; sem conexão responde que não conseguiu
        } else if (_fin !== null) {
          try {
            if (_fin.tipo === 'gastos') {
              respVoz = _finFalarGastos(_fin.dias);
            } else if (_fin.tipo === 'definir') {
              var _rsd = definirSaldoFinanceiro({ voucher: _fin.voucher, mobilidade: _fin.mobilidade, origem: 'voz' });
              function _brV(v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ','); }
              respVoz = _rsd.ok
                ? ('Saldo atualizado: ' +
                   [(_rsd.saldo.voucher !== null ? 'voucher, ' + _brV(_rsd.saldo.voucher) : null),
                    (_rsd.saldo.mobilidade !== null ? 'mobilidade, ' + _brV(_rsd.saldo.mobilidade) : null)]
                     .filter(Boolean).join('; e ') + '.')
                : ('Não consegui gravar o saldo: ' + (_rsd.erro || 'erro') + '.');
            } else {
              respVoz = _finFalarSaldo(_fin.carteira);
            }
          } catch (eFin) { respVoz = 'Não consegui consultar o saldo agora.'; }
        } else if (_repB !== null) {
          try {
            var _rrb = AlertasVoz.repetirBriefing();
            respVoz = _rrb.ok ? (_rrb.novo ? 'Não tenho o último guardado, então refaço um briefing novo em um minuto.' : 'Certo, repito o briefing em um minuto.') : _rrb.erro;
          } catch (eRb) { respVoz = 'Não consegui repetir o briefing agora.'; }
        } else if (_folga !== null) {
          try {
            var _rf = definirFolgaPonto({ dias: _folga.dias, remover: !!_folga.remover });
            respVoz = (_rf && _rf.ok) ? _rf.resumo : ('Não consegui registrar a folga: ' + ((_rf && _rf.erro) || 'erro') + '.');
            // A mesma frase pode mudar o turno ("a partir dessa semana é o turno da tarde"): faz as duas coisas.
            if (_rf && _rf.ok && _trn !== null) {
              var _rt2 = definirTurnoTrabalho({ turno: _trn });
              respVoz += ' ' + ((_rt2 && _rt2.ok) ? _rt2.resumo : 'Não consegui trocar o turno.');
            }
          } catch (eFg) { respVoz = 'Não consegui registrar a folga agora.'; }
        } else if (_trn !== null) {
          // Chama a MESMA função da ferramenta (definirTurno), que limpa os alertas antigos por tag
          // e cria os 4 do turno numa operação só — em vez de o modelo criar um a um.
          try {
            var _rt = definirTurnoTrabalho({ turno: _trn });
            respVoz = (_rt && _rt.ok) ? _rt.resumo : ('Não consegui trocar o turno: ' + ((_rt && _rt.erro) || 'erro') + '.');
          } catch (eTr) { respVoz = 'Não consegui trocar o turno agora.'; }
        } else if (_insV !== null) {
          try {
            if (_insV.acao === 'gravar') {
              var _rg = _insSalvarComoConceito();
              respVoz = _rg.ok
                ? ('Anotei na wiki, em ' + _rg.caminho + '.')
                : ('Não consegui anotar: ' + (_rg.erro || 'erro') + '.');
            } else {
              var _ip = _insightAtual();
              if (!_ip) { respVoz = 'Ainda não tenho uma ideia pronta hoje. Eu gero uma por dia, de manhã.'; }
              else {
                try { marcarInsightEntregue('voz'); } catch (eM) {}
                respVoz = _insSegundaPessoa(_ip.insight + (_ip.acao ? ' Primeiro passo: ' + _ip.acao : ''));
              }
            }
          } catch (eIn) { respVoz = 'Não consegui trazer a ideia agora.'; }
        } else if (_perdi !== null) {
          try {
            // NÃO marca aqui: só depois que a entrega se confirmar (ver _notifPendentes, abaixo).
            var _rp = resumirNotificacoes({ horas: 12, marcarLidas: false });
            respVoz = _rp.resumo;
            _notifPendentes = _rp.ids || [];
          } catch (eP2) { respVoz = 'Não consegui checar as notificações agora.'; }
        } else if (_voto !== null) {
          try {
            var _rv = registrarFeedbackInsight({ voto: _voto });
            respVoz = _rv.ok
              ? (_voto === 'up' ? 'Anotado, vou trazer mais sobre ' + _rv.categoria + '.'
                                : 'Anotado. Vou evitar esse assunto.')
              : 'Certo.';
          } catch (eV) { respVoz = 'Certo.'; }
        } else if (_ofr !== null) {
          try {
            respVoz = _responderOfertaInsight(_ofr) || 'Certo.';
          } catch (eOf) { respVoz = 'Certo.'; }
        } else if (_lembC) {
          try {
            var _rl = criarLembreteCondicional({ gatilho: _lembC.gatilho, texto: _lembC.texto });
            var _ondeL = _lembC.gatilho.indexOf('casa') !== -1 ? 'em casa' : 'no trabalho';
            var _quandoL = _lembC.gatilho.indexOf('chegou') === 0 ? 'chegar' : 'sair';
            respVoz = _rl.ok
              ? ('Combinado. Quando você ' + _quandoL + ' ' + _ondeL + ', eu te lembro de ' + _lembC.texto + '.')
              : ('Não consegui criar o lembrete: ' + (_rl.erro || 'erro') + '.');
          } catch (eLc) { respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito }); }
        } else if (_lembR) {
          try {
            var _rr0 = AlertasVoz.criar({ emMinutos: _lembR.minutos, texto: 'Lembrete: ' + _lembR.texto + '.', tag: 'avulso' });   // só o conteúdo, falado do nada, soava solto
            var _qdo = _lembR.minutos % 60 === 0 ? (_lembR.minutos / 60) + (_lembR.minutos === 60 ? ' hora' : ' horas')
                     : _lembR.minutos + (_lembR.minutos === 1 ? ' minuto' : ' minutos');
            respVoz = _rr0.ok
              ? ('Combinado. Daqui a ' + _qdo + ', às ' + _rr0.hhmm + ', eu te lembro de ' + _lembR.texto + '.')
              : ('Não consegui criar o lembrete: ' + (_rr0.erro || 'erro') + '.');
          } catch (eLr) { respVoz = 'Não consegui criar o lembrete agora.'; }
        } else if (_rot) {
          try {
            var _rr = executarRotina(_rot);
            respVoz = _rr.ok ? _rr.resposta : ('Não consegui executar o ' + (_rr.nome || _rot) + ' agora.');
          } catch (eRt) { respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito }); }
        } else if (_ctl && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            var _rCtl = Jarvis.controlarDispositivo(_ctl.args);
            respVoz = (_rCtl && _rCtl.status === 'success') ? _ctl.resp : ('Não consegui agora: ' + ((_rCtl && _rCtl.erro) || 'falha no envio ao celular') + '.');
          } catch (eCt) { respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito }); }
        } else if (_bib && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            if (_bib.falar && !_bib.ver) {
              // "leia Gálatas 5" = um capítulo inteiro; ler isso em voz alta seriam minutos de fala.
              // Abre no app e diz o que fez, em vez de despejar o capítulo.
              Jarvis.controlarDispositivo({ acao: 'abrirUrl', url: _youversionUrl(_bib.usfm) });
              respVoz = 'Abri ' + _bib.ref + ' no YouVersion. Me diga o versículo se quiser que eu leia.';
            } else if (_bib.falar) {
              // BÍBLIA FALADA: o Jarvis LÊ o versículo em voz alta (respVoz é falada no celular) — vai
              // além de só abrir o app. Busca o texto (Almeida) na bible-api; fallback abre o YouVersion.
              var _bv = _lerVersiculoBiblia(_bib.code + '+' + _bib.cap + ':' + _bib.ver);
              if (_bv.ok) {
                respVoz = (_bv.ref || _bib.ref) + '. ' + _bv.texto;
              } else {
                Jarvis.controlarDispositivo({ acao: 'abrirUrl', url: _youversionUrl(_bib.usfm) });
                respVoz = 'Não achei o texto de ' + _bib.ref + ' para ler, então abri no YouVersion.';
              }
            } else {
              Jarvis.controlarDispositivo({ acao: 'abrirUrl', url: _youversionUrl(_bib.usfm) });
              respVoz = 'Abrindo a Bíblia em ' + _bib.ref + '.';
            }
          } catch (eBi) {
            respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito });
          }
        } else if (_spot && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            Jarvis.controlarDispositivo({ acao: 'abrirUrl', url: 'https://open.spotify.com/search/' + encodeURIComponent(_spot) });
            respVoz = 'Abri a busca de ' + _spot + ' no Spotify. É só dar o play.';   // só abre a busca: dizer "tocando" era falso (29/12)
          } catch (eSp) {
            respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito });
          }
        } else if (_yt && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            Jarvis.controlarDispositivo({ acao: 'abrirUrl', url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(_yt[1].trim()) });
            respVoz = 'Pesquisando ' + _yt[1].trim() + ' no YouTube.';
          } catch (eYt) { respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito }); }
        } else if (_mid && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            var _mv = Midia.paraVoz(_mid);
            var _mAb = Jarvis.controlarDispositivo({ acao: 'abrirUrl', url: _mv.url });
            respVoz = (_mAb && _mAb.status === 'success') ? _mv.fala : 'Não consegui abrir no celular agora.';
          } catch (eMv) { respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito }); }
        } else if (_gg && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            Jarvis.controlarDispositivo({ acao: 'abrirUrl', url: 'https://www.google.com/search?q=' + encodeURIComponent(_gg[1].trim()) });
            respVoz = 'Pesquisando ' + _gg[1].trim() + ' no Google.';
          } catch (eGg) { respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito }); }
        } else if (_rota && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            Jarvis.controlarDispositivo({ acao: 'navegar', destino: _rota });
            respVoz = 'Traçando a rota para ' + _rota + '.';
          } catch (eRt) { respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito }); }
        } else if (_pod && typeof Jarvis !== 'undefined' && Jarvis.gerarPodcastWiki) {
          try {
            var _rPod = Jarvis.gerarPodcastWiki({ topico: _pod }, emailUser);
            if (_rPod && _rPod.status === 'success') {
              respVoz = _rPod.mensagem;
            } else {
              respVoz = 'Não consegui criar o podcast sobre ' + _pod + ': ' + ((_rPod && _rPod.erro) || 'erro desconhecido') + '.';
            }
          } catch (ePd) { respVoz = 'Erro ao gerar podcast: ' + ePd.message; }
        } else if (_loja && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            Jarvis.controlarDispositivo({ acao: 'abrirUrl', url: _loja.url });
            respVoz = 'Pesquisando ' + _loja.q + ' no ' + _loja.loja + '.';
          } catch (eLo) { respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito }); }
        } else if (_lig && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            // Único caminho confiável no MIUI = abrirUrl (OpenWebPage). O tel: é "web-ificado" (abre no
            // navegador), mas o navegador mostra o prompt "Ligar?" com o número → 1 toque e chama. abrirApp
            // (componente) é bloqueado pelo congelamento da MIUI; auto-discar exigiria ação nativa na macro.
            Jarvis.controlarDispositivo({ acao: 'abrirUrl', url: 'tel:' + _lig });
            respVoz = 'Preparei a ligação para ' + _lig.replace(/(\d{2})(\d{4,5})(\d{4})/, '$1 $2-$3') + ' — é só tocar em Ligar.';
          } catch (eLi) { respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito }); }
        } else if (_appNome && _appSimples && !_acaoComposta && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            var _rAb = Jarvis.controlarDispositivo({ acao: 'abrirApp', nome: _appNome });
            respVoz = (_rAb && _rAb.status === 'success')
              ? ('Abrindo ' + _appNome + ' para você.')
              // O motivo diz o que fazer: "não encontrei o app" (não está instalado) e "mais de um app"
              // (fale o nome completo) pedem respostas diferentes de "tente de novo".
              : (_rAb && /Não encontrei|Mais de um app/.test(String(_rAb.erro || '')))
                ? String(_rAb.erro).replace(/ no celular\.$/, ' instalado no seu celular.')
                : ('Não consegui abrir ' + _appNome + ' agora, Bruno.');
          } catch (eAb) {
            respVoz = Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito });
          }
        } else {
          // A cadeia determinística inteira passou batido. ANTES de gastar 20-40 s no LLM, o JEV
          // tenta reconhecer a intenção e responder pelo handler determinístico. Null = ele não
          // reconheceu (ou ficou abaixo do limiar) → LLM, como sempre foi.
          var _sem = null;
          try { _sem = _rotaSemantica(msgVoz, emailUser, true, { canal: 'voz' }); } catch (eSem) { _sem = null; }
          _viaJev = !!_sem;
          respVoz = _sem || Jarvis.ask(emailUser, instrucaoVoz, historico, null, { interativo: false, canal: 'voz', historicoInteiro: _escrito });
          // O modelo NÃO grava na caderneta. Se uma frase de gasto/receita chegou até ele (a cadeia não a tratou) e ele diz "registrei",
          // é invenção: em 14/10 respondeu "Anotado! Registrei o gasto de 35 reais" sem registrar nada.
          try {
            if (!_sem && typeof Financas !== 'undefined' && /\b(registrei|anotei|lancei|adicionei|salvei|gravei|anotado|registrado)\b/i.test(String(respVoz)) &&
                (Financas.interpretarGasto(msgVoz) || /\b(recebi|ganhei)\b/i.test(msgVoz) || Financas.interpretarRecarga(msgVoz))) {
              respVoz = 'Não registrei nada. Diga o gasto de novo, por exemplo: gastei 35 reais no mercado no débito.';
            }
          } catch (eFab) {}
        }
        // QUAL ROTA ATENDEU. Sem isto não dá para saber, depois, se um pedido caiu num atalho
        // determinístico ou no LLM — que é exatamente a pergunta que apareceu em toda investigação
        // de bug de voz até aqui (em 13/08 um "o que eu perdi" não deixou vestígio nenhum).
        // A ordem espelha a cadeia if/else if acima; ao mexer lá, mexer aqui também.
        var _viaVoz =
            (_afn   !== null) ? 'caderneta_acao'
          : (_fato  !== null) ? _fato.via
          : (_cad   !== null) ? 'caderneta'
          : (_fin   !== null) ? 'financeiro'
          : (_repB  !== null) ? 'repetir_briefing'
          : (_folga !== null) ? 'folga_ponto'
          : (_trn   !== null) ? 'turno'
          : (_insV  !== null) ? ('insight_' + _insV.acao)
          : (_perdi !== null) ? 'notificacoes'
          : (_voto  !== null) ? 'voto_insight'
          : (_ofr   !== null) ? 'oferta_insight'
          : _lembC             ? 'lembrete_condicional'
          : _lembR             ? 'lembrete_relativo'
          : _rot               ? ('rotina:' + _rot)
          : _ctl               ? 'controle_nativo'
          : _bib               ? 'biblia'
          : _spot              ? 'spotify'
          : _yt                ? 'youtube'
          : _mid               ? 'midia_web'
          : _gg                ? 'google'
          : _rota              ? 'navegar'
          : _pod               ? 'podcast'
          : _loja              ? 'compras'
          : _lig               ? 'ligar'
          : (_appNome && _appSimples && !_acaoComposta) ? 'abrir_app'
          // 'jev' e 'llm' dividem o mesmo galho (a cadeia acima falhou); quem separa é _viaJev,
          // marcado logo onde o roteamento semântico atendeu. Sem isso os dois casos ficariam
          // indistinguíveis na telemetria — e a pergunta "o JEV está pegando o quê?" não teria dado.
          : (typeof _viaJev !== 'undefined' && _viaJev) ? 'jev'
          : 'llm';
        // Resposta financeira (regex OU JEV) não vai para o log nem para o histórico da conversa.
        var _sensivelVoz = (_viaVoz === 'caderneta') || (_viaVoz === 'caderneta_acao') || (_viaVoz === 'jev' && /^cad_/.test(_ROTA_ULTIMA));
        try {
          if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
            tool: 'voz:' + _viaVoz, ok: true, ms: 0, userEmail: emailUser,
            // Caderneta: o log não guarda o NÚMERO falado (valores financeiros ficam só no app e no áudio do momento).
            resumo: (_viaVoz === 'caderneta_acao' ? '[comando financeiro]' : msgVoz.substring(0, 100)) + ' → ' + (_sensivelVoz ? '[resposta financeira não registrada]' : String(respVoz).substring(0, 140))
          });
        } catch (eEvV) {}
        var textoLimpo = _escrito ? ChatEscrito.limpar(respVoz) : _prepararTextoFala(respVoz);
        
        // Persiste o turno da conversa por voz no Firestore para manter a continuidade do assunto
        if (uid) {
          try {
            conversaId = _persistirTurno(uid, conversaId, msgVoz, null, { resposta: (_sensivelVoz ? '[consulta à caderneta respondida por voz]' : respVoz) });
          } catch (ePersist) {
            Logger.log("[voice_command] Erro ao persistir turno: " + ePersist.message);
          }
        }

        // Gera o áudio da resposta no Google Drive do usuário (ID estável) para download na macro.
        // body.falar='local' → a PRÓPRIA MACRO fala o texto via TTS do Android (resposta imediata);
        // nesse caso NÃO disparamos a voz premium (jarvis_falar), senão o celular fala DUAS vezes.
        var modoFalaVc = String(body.falar || '').toLowerCase();

        /* ONDE A RESPOSTA É FALADA — nuvem ou aparelho.
         * O caminho da nuvem custa 8–10 s: sintetizar (Gemini TTS), subir ~250 KB ao Drive, o
         * MacroDroid baixar e tocar. Vale a pena quando a resposta é do modelo — voz Iapetus,
         * texto longo. NÃO vale quando a resposta veio de um atalho determinístico: o texto já
         * estava pronto em milissegundos e o áudio é o único motivo da espera.
         *
         * MODO_FALA_VOZ (Script Property):
         *   nuvem (padrão) — sempre nuvem. Comportamento histórico, nada muda.
         *   auto           — atalho determinístico fala LOCAL (instantâneo); LLM vai pela nuvem.
         *   local          — nunca sintetiza; o aparelho fala tudo.
         *
         * PROTOCOLO com a macro: o corpo da resposta é O QUE O APARELHO DEVE FALAR.
         * Vazio = não fale nada (a nuvem já está cuidando). Assim a macro não precisa interpretar
         * cabeçalho nem marcador — só manda o corpo para o TTS do Android. Um texto que chega e um
         * áudio que toca ao mesmo tempo seria fala dobrada, e é isso que o vazio evita.
         * O padrão é `nuvem` de propósito: mudar para `auto` sem a macro falar localmente deixaria
         * as respostas determinísticas MUDAS. Os dois lados viram a chave juntos. */
        var _modoCfg = String(PropertiesService.getScriptProperties().getProperty('MODO_FALA_VOZ') || 'nuvem').toLowerCase();
        if (modoFalaVc === 'local' || modoFalaVc === 'nao') _modoCfg = modoFalaVc;   // a macro manda mais que a config

        /* QUAL ROTA FALA NO APARELHO — por NATUREZA da resposta, não por tamanho.
         * O critério anterior era "determinístico e curto", e estava no eixo errado: mandava o
         * INSIGHT (determinístico, 139 car.) para o TTS local, quando é exatamente o tipo de
         * resposta que o Bruno para para ouvir e quer na voz boa.
         *
         * O que decide é o papel da fala:
         *  · CONFIRMAÇÃO DE AÇÃO ('Abrindo o WhatsApp', 'Tocando X', 'Traçando a rota') — a nuvem
         *    não chega só atrasada, chega FORA DE SINCRONIA: o app já abriu há 8 s quando a voz
         *    avisa que vai abrir. Confirmação atrasada não confirma nada. Local é melhor, não
         *    apenas mais rápido.
         *  · DADO PONTUAL (saldo) — número curto, ele pergunta e segue. Velocidade vale mais.
         *  · CONTEÚDO (insight, resumo do que perdeu, resposta do modelo) — ele para e escuta.
         *    Aqui a Iapetus ganha de longe e os segundos não incomodam.
         *
         * Ajustável sem deploy pela property FALA_LOCAL_ROTAS (lista separada por vírgula).
         * O teto de caracteres continua como rede de segurança: resposta de ação que venha longa
         * (um extrato inteiro, por exemplo) volta para a nuvem. */
        var _ROTAS_LOCAIS_PADRAO = 'relogio,agenda,emails,jev,lembrete_relativo,financeiro,caderneta,caderneta_acao,turno,rotina,controle_nativo,abrir_app,spotify,youtube,google,midia_web,navegar,compras,ligar,biblia,insight_gravar,voto_insight';
        var _rotasLocais = String(PropertiesService.getScriptProperties().getProperty('FALA_LOCAL_ROTAS') || _ROTAS_LOCAIS_PADRAO)
          .split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x; });
        var _viaBase = String((typeof _viaVoz !== 'undefined') ? _viaVoz : '').split(':')[0];
        var _rotaEhLocal = _rotasLocais.indexOf(_viaBase) !== -1;
        var _curto = String(textoLimpo || '').length <= 240;
        /* RESPOSTA DE VOZ = TTS DO PRÓPRIO CELULAR (25/09). Medido no Redmi: o áudio da nuvem, tocado pelo
         * MediaPlayer da macro Falar, vai para a saída DIRECT do Android (fora do mixer onde o Xiaomi
         * aplica o reforço de alto-falante, e ainda com -6 dB na faixa) — seja WAV ou OGG. Chegava mais
         * alto ao hardware e soava "muito baixo". A voz do Google no aparelho passa pelo mixer: é a que o
         * Bruno ouve bem ("ok", hora, data). Quando a macro Conversa está esperando a resposta, ela fala o
         * texto — mais alto e sem os 8-15 s de síntese + Drive. FALA_RESPOSTAS_LOCAL=nao volta ao antigo. */
        var _respLocal = String(PropertiesService.getScriptProperties().getProperty('FALA_RESPOSTAS_LOCAL') || 'sim').toLowerCase() !== 'nao';
        // Resposta financeira ENTREGUE PELO JEV (rota 'jev' com intenção cad_*) também fica sempre no aparelho: em 15/10 uma de 305 caracteres ("quanto saiu da minha conta…") passou do limite
        // curto e foi sintetizada na nuvem (7,8 s, valores num arquivo de áudio no Drive), furando a regra que as rotas 'caderneta' já cumpriam.
        var _financeiraJev = (_viaBase === 'jev' && /^cad_/.test(String(typeof _ROTA_ULTIMA !== 'undefined' ? _ROTA_ULTIMA : '')));
        var _falarLocal = (_modoCfg === 'local') || (_respLocal && _modoCfg !== 'nao') || (_modoCfg === 'auto' && _rotaEhLocal && (_curto || _viaBase === 'caderneta' || _viaBase === 'caderneta_acao' || _financeiraJev));
        // (resposta financeira fica SEMPRE no aparelho, mesmo longa: a nuvem gravaria o valor num arquivo de áudio no Drive e levaria 15–25 s)
        var _falarNuvem = (_modoCfg !== 'local' && _modoCfg !== 'nao' && !_falarLocal);

        // _falarNuvem/_falarLocal dizem a INTENÇÃO; _entregou diz o que de fato saiu. A distinção
        // existe porque o catch abaixo engole o erro de síntese: sem ela, uma falha de TTS ainda
        // contaria como entrega. Em 'local' a entrega É o texto no corpo (a macro fala); em
        // 'nuvem' só vale se a síntese confirmou.
        var _entregou = !!_falarLocal;
        if (_falarNuvem && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try {
            var _rEnt = Jarvis.controlarDispositivo({ acao: 'falar', texto: textoLimpo });
            _entregou = !!(_rEnt && _rEnt.status === 'success');
          } catch (eCtrl) {
            Logger.log('Erro ao sintetizar áudio no Drive: ' + eCtrl.message);
          }
        }

        try {
          if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
            tool: 'voz:entrega:' + (_falarLocal ? 'local' : (_falarNuvem ? 'nuvem' : 'nenhuma')),
            // ONDE O TEMPO FOI. Em 25/09 falas de 50 e 278 caracteres levaram 93 s e 4 min na nuvem, e
            // o evento não dizia se era fila (lock/espera), síntese (motor) ou Drive — sem isso não
            // dá para escolher a correção. spans vem do controlarDispositivo('falar').
            ok: _entregou || !_falarNuvem, ms: (_rEnt && _rEnt.spans) ? (Number(_rEnt.spans.lock || 0) + Number(_rEnt.spans.espera || 0) + Number(_rEnt.spans.sintese || 0) + Number(_rEnt.spans.drive || 0)) : 0,
            spans: (typeof _rEnt !== 'undefined' && _rEnt && _rEnt.spans) ? _rEnt.spans : null,
            resumo: (typeof _viaVoz !== 'undefined' ? _viaVoz : '?') + ' · ' + String(textoLimpo).length + ' car.' + (_ridKey ? ' · rid' : ' · sem rid') +
                    ((typeof _rEnt !== 'undefined' && _rEnt && _rEnt.spans) ? (' · motor ' + (_rEnt.spans.engine || '?') + ' · síntese ' + Math.round((_rEnt.spans.sintese || 0) / 1000) + ' s · fila ' + Math.round(((_rEnt.spans.lock || 0) + (_rEnt.spans.espera || 0)) / 1000) + ' s') : '')
          });
        } catch (eEnt) {}

        /* CONSUMO DAS NOTIFICAÇÕES — aqui, e só aqui. Este é o primeiro ponto do fluxo em que
         * existe uma entrega de fato: ou o áudio foi sintetizado e está no Drive para a macro
         * tocar (nuvem), ou o texto vai no corpo para o aparelho falar (local). Enquanto nada
         * saiu, elas seguem não-lidas e a mesma pergunta devolve a mesma resposta — que é
         * exatamente o que faltava quando "o que eu perdi" apagou 5 notificações do Agenda Edu
         * sem nunca ter falado nada. Entrega 'nenhuma' NÃO consome. */
        if (_notifPendentes && _notifPendentes.length) {
          var _qtd = _entregou ? _notifMarcarLidas(_notifPendentes) : 0;
          try {
            if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
              tool: 'notif:consumidas', ok: _entregou, ms: 0,
              resumo: _entregou
                ? (_qtd + ' marcadas como lidas APÓS entrega (' + (_falarLocal ? 'local' : 'nuvem') + ')')
                : ('PRESERVADAS: ' + _notifPendentes.length + ' — a entrega falhou, seguem não-lidas')
            });
          } catch (eCm) {}
        }

        // Em modo nuvem devolve o texto (histórico: a macro usa para exibir). Em auto/local o corpo
        // É a fala — então vazio quando quem fala é a nuvem.
        var _corpo = (_modoCfg === 'nuvem') ? textoLimpo : (_falarLocal ? textoLimpo : '');
        if (_ridKey) { try { CacheService.getScriptCache().put(_ridKey, String(_corpo), 600); } catch (eRs) {} }
        return ContentService.createTextOutput(_corpo).setMimeType(ContentService.MimeType.TEXT);
      } catch (evError) {
        // Falhou: libera o rid para a repetição da macro poder tentar de verdade.
        if (_ridKey) { try { CacheService.getScriptCache().remove(_ridKey); } catch (eRr) {} }
        return ContentService.createTextOutput("Erro: " + evError.message).setMimeType(ContentService.MimeType.TEXT);
      }
    }

    if (body && body.action === "ler_debug") {
      var tokDb = body.token || (e && e.parameter && e.parameter.token);
      var pDb = PropertiesService.getScriptProperties();
      var vtDb = pDb.getProperty('VOICE_API_TOKEN');
      if (tokDb !== vtDb) return ContentService.createTextOutput("Não autorizado").setMimeType(ContentService.MimeType.TEXT);
      try {
        // n = quantos eventos (padrão 30, teto 200). Com 30, uma investigação de redundância não
        // enxergava nem um dia inteiro — briefing, ponto e presença de manhã já ocupavam tudo.
        var nEv = Math.min(200, Math.max(1, Number(body.n) || 30));
        var telemetria = Firestore.listDocs('telemetria_dispositivo', 10);
        var eventos = Firestore.listDocs('agente_eventos', nEv);
        var saida = { telemetria: telemetria, eventos: eventos };
        // Opcionais, só leitura. Alertas: sem eles não dá para ver QUEM agenda cada fala repetida.
        // Notificações: o texto que de fato chegou, para distinguir corte da ORIGEM de corte nosso.
        // Notificações que o app mandou em modo sombra (com o hash da deduplicação), para comparar com as da macro.
        if (body.notifSombra) { try { saida.notifSombra = Firestore.listDocs('notif_sombra', Math.min(100, Number(body.notifSombra) || 30)); } catch (eNs) { saida.notifSombra = { erro: eNs.message }; } }
        if (body.alertas) { try { saida.alertas = (typeof AlertasVoz !== 'undefined') ? AlertasVoz.listar() : null; } catch (eA) { saida.alertas = { erro: eA.message }; } }
        if (body.notificacoes) { try { saida.notificacoes = Firestore.listDocs(_NOTIF_COL, Math.min(200, Number(body.notificacoes) || 40)); } catch (eN) { saida.notificacoes = { erro: eN.message }; } }
        // Ensaio de briefing: gera o texto pelo MESMO caminho do disparo, SEM falar no celular e sem
        // mexer no alerta. Existe porque o diagBriefingTexto exige o DIAG_TOKEN, que não fica no PC,
        // e a única forma de conferir o briefing antes era esperar o horário e ouvir. Custa a mesma
        // pesquisa e redação de um briefing real — use com parcimônia.
        // Gatilhos de tempo (só leitura — reparar exige o DIAG_TOKEN). Em 29/09 às ~18:10 todos pararam
        // (tique de alertas, ping de telemetria, jobs) e a única forma de ver isso era o editor.
        if (body.gatilhos) { try { saida.gatilhos = diagGatilhos({}); } catch (eGt) { saida.gatilhos = { erro: eGt.message }; } }
        // Último batimento de cada job: a 1ª linha do gatilho grava HB_<nome>. Batimento parado com o
        // gatilho instalado = o Google nem está executando o código (cota diária, desativação).
        // SAÚDE DO ARMAZENAMENTO (só leitura + 1 evento de teste). Em 29/09 ~18:10 tudo parou em silêncio
        // com os gatilhos instalados e o tique batendo: a suspeita é escrita falhando (Script Properties
        // tem teto de 500 KB no total; Firestore tem cota diária de escrita).
        if (body.saude) {
          var sd = {};
          try {
            var todas = PropertiesService.getScriptProperties().getProperties(), tot = 0, tam = [];
            Object.keys(todas).forEach(function (k) { var n = k.length + String(todas[k]).length; tot += n; tam.push([k, n]); });
            tam.sort(function (a, b) { return b[1] - a[1]; });
            sd.props = { chaves: tam.length, bytes: tot, maiores: tam.slice(0, 8) };
          } catch (eSp) { sd.props = { erro: eSp.message }; }
          try { Jarvis.registrarEvento({ tool: 'diag:ping', ok: true, ms: 0, resumo: 'teste de escrita em agente_eventos' }); sd.evento = 'ok'; } catch (eEv) { sd.evento = 'erro: ' + eEv.message; }
          try { var _pk = '__DIAG_ESCRITA'; PropertiesService.getScriptProperties().setProperty(_pk, String(Date.now())); PropertiesService.getScriptProperties().deleteProperty(_pk); sd.escritaProps = 'ok'; } catch (eWp) { sd.escritaProps = 'erro: ' + eWp.message; }
          saida.saude = sd;
        }
        // Notificações interativas recentes (só leitura): qual foi criada, quando, e se já consta respondida.
        if (body.callbacks) {
          try {
            saida.callbacks = Firestore.listDocs('callbacks_interativos', 300).map(function (d) {
              var x = d.dados || {};
              return { id: d.id, tipo: x.tipo, titulo: x.titulo, criadoEm: x.criadoEm ? new Date(Number(x.criadoEm)).toISOString() : null,
                       respondido: !!x.respondido, respondidoEm: x.respondidoEm || null };
            }).sort(function (a, b) { return String(b.criadoEm).localeCompare(String(a.criadoEm)); }).slice(0, Math.min(30, Number(body.callbacks) || 10));
          } catch (eCb) { saida.callbacks = { erro: eCb.message }; }
        }
        // Roda o CORPO do tique e da agenda aqui, capturando o erro que no gatilho só vai para o Logger.
        // Efeito colateral: o mesmo de um tique normal (fala o que estiver no horário).
        if (body.testarTick) {
          var tt = {};
          try { AlertasVoz.tick(); tt.alertas = 'ok'; } catch (eT1) { tt.alertas = 'ERRO: ' + eT1.message + ' | ' + String(eT1.stack || '').slice(0, 600); }
          try { var nP = _notifProcessarPendentes(); tt.notif = 'ok (' + nP + ')'; } catch (eT2) { tt.notif = 'ERRO: ' + eT2.message + ' | ' + String(eT2.stack || '').slice(0, 600); }
          if (body.testarTick === 'agenda') { try { executarTarefasAgendadas(); tt.agenda = 'ok'; } catch (eT3) { tt.agenda = 'ERRO: ' + eT3.message + ' | ' + String(eT3.stack || '').slice(0, 600); } }
          try { tt.log = String(Logger.getLog() || '').slice(-1500); } catch (eLg) {}
          saida.testarTick = tt;
        }
        if (body.gatilhos && typeof Heartbeat !== 'undefined' && Heartbeat.diario) { try { saida.diarioGatilhos = Heartbeat.diario(); } catch (eDg) {} }
        if (body.gatilhos && typeof Heartbeat !== 'undefined' && Heartbeat.status) { try { saida.heartbeat = Heartbeat.status(); } catch (eHb) { saida.heartbeat = { erro: eHb.message }; } }
        // Configuração do Gemini em uso (só leitura; NUNCA as chaves, só se existem): decidir modelo, plano gratuito x pago.
        if (body.gemini) {
          var _pg = PropertiesService.getScriptProperties();
          saida.gemini = {
            modelos: { GEMINI_MODEL: _pg.getProperty('GEMINI_MODEL'), GEMINI_MODEL_FALLBACK: _pg.getProperty('GEMINI_MODEL_FALLBACK'),
                       GEMINI_SEARCH_MODEL: _pg.getProperty('GEMINI_SEARCH_MODEL'), GEMINI_EMBED_MODEL: _pg.getProperty('GEMINI_EMBED_MODEL'),
                       GEMINI_IMAGE_MODEL: _pg.getProperty('GEMINI_IMAGE_MODEL'), TTS_GEMINI_MODEL: _pg.getProperty('TTS_GEMINI_MODEL') },
            ordem: { GEMINI_ORDER: _pg.getProperty('GEMINI_ORDER'), GEMINI_FREE_ONLY: _pg.getProperty('GEMINI_FREE_ONLY') },
            voz: { TTS_ENGINE: _pg.getProperty('TTS_ENGINE'), TTS_ENGINE_BRIEFING: _pg.getProperty('TTS_ENGINE_BRIEFING'), TTS_ENGINE_RESPOSTAS: _pg.getProperty('TTS_ENGINE_RESPOSTAS'), TTS_GEMINI_MAX_CHARS: _pg.getProperty('TTS_GEMINI_MAX_CHARS') },
            chaves: { faturamento: !!_pg.getProperty('GEMINI_API_KEY'), gratuita1: !!_pg.getProperty('GEMINI_API_KEY_FALLBACK'), gratuita2: !!_pg.getProperty('GEMINI_API_KEY_FALLBACK2') }
          };
          try { if (typeof GastoIA !== 'undefined') saida.gemini.gasto = GastoIA.estado(); } catch (eGs) {}
        }
        // Mede o ACERTO do roteador JEV em várias frases: devolve intenção, confiança e a rede de segurança de cada uma,
        // SEM executar nenhum handler (nada é gravado, falado nem aberto). Máx. 60 frases por chamada.
        if (body.rotaJev && Array.isArray(body.rotaJev)) {
          var _dono = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL');
          saida.rotaJev = body.rotaJev.slice(0, 60).map(function (f) {
            var fr = String(f);
            try {
              var j = _rotaSemantica(fr, _dono, true, { diag: true });
              return { frase: fr, regex: _preverRotaDeterministica(fr), jev: j };
            } catch (eRj) { return { frase: fr, erro: eRj.message }; }
          });
        }
        // Mede o PRÉ-FILTRO de ferramentas: por frase, quantas ferramentas a regex abre, quais domínios o JEV acrescentaria
        // ou fecharia e quantas sobrariam, SEM chamar o Gemini nem executar nada. Máx. 30 frases por chamada.
        if (body.ferramentasJev && Array.isArray(body.ferramentasJev)) {
          saida.ferramentasJev = body.ferramentasJev.slice(0, 30).map(function (f) {
            // item = frase, ou { frase, anterior: ['dono: ...', 'assistente: ...'] } para medir continuidade ("e amanhã?")
            var fr = String(f && f.frase != null ? f.frase : f);
            var hist = (f && f.anterior || []).map(function (x) { var m = String(x); return { role: /^assistente/i.test(m) ? 'assistant' : 'user', text: m.replace(/^(assistente|dono):\s*/i, '') }; });
            try {
              var so = Jarvis._toolsPermitidas(fr, { modo: 'nao', historico: hist }), com = Jarvis._toolsPermitidas(fr, { modo: 'sim', historico: hist }), g = Jarvis.ultimoGate();
              var n = function (o) { return o ? Object.keys(o).length : 'todas'; };
              return { frase: fr, regex: n(so), comJev: n(com), criaAgenda: com ? ['agendarAlertaVoz','agendarTarefa','agendarMensagemWhatsApp'].filter(function (k) { return com[k]; }) : 'todas', ganhou: g ? g.ganhou : null, perdeu: g ? g.perdeu : null, ms: g ? g.ms : null,
                       prob: g ? Object.keys(g.jev).filter(function (k) { return g.jev[k] >= 0.2; }).map(function (k) { return k + ' ' + g.jev[k].toFixed(2); }) : null };
            } catch (eFj) { return { frase: fr, erro: eFj.message }; }
          });
        }
        // Mede a 2ª camada anti-injeção: por texto de terceiro, o que a regex diz e a probabilidade do JEV (nada é executado). Máx. 30.
        if (body.injecaoJev && Array.isArray(body.injecaoJev)) {
          saida.injecaoJev = body.injecaoJev.slice(0, 30).map(function (tx) {
            try { var j = Jarvis.julgarInjecao(String(tx)); return { texto: String(tx).slice(0, 90), regex: j.regex, jev: j.jev }; } catch (eIj) { return { texto: String(tx).slice(0, 60), erro: eIj.message }; }
          });
        }
        // Mede o pós-hook de "ação inventada": o que ele faria com cada resposta SEM ferramenta no turno (nada é executado). Máx. 30.
        if (body.acaoJev && Array.isArray(body.acaoJev)) {
          saida.acaoJev = body.acaoJev.slice(0, 30).map(function (rs) {
            try { var o = Jarvis._hookAcaoSemFonte(String(rs), {}); return { resposta: String(rs).slice(0, 80), marcou: o !== String(rs) }; } catch (eAj) { return { resposta: String(rs).slice(0, 60), erro: eAj.message }; }
          });
        }
        // MODELOS NOVOS (18/12/2026, artigos do Tanaike). Tudo só leitura: nada é gravado, falado nem enviado.
        //  decisoes:true            → provedor de decisão em uso (jev|sombra|gemini) e o resumo da sombra de hoje
        //  decisoesAB:{rota,ferramentas,sim} → as MESMAS perguntas ao JEV e ao gemini-decision-2, lado a lado, com o tempo de cada um
        //  modelosAB:{modelos,casos,rodadas} → evals do agente com cada modelo, intercalados (A,B,B,A…), tempo e custo por modelo
        //  imagemTeste:{modelo,prompt}       → gera UMA imagem com o modelo pedido e mede (não salva; custa ~US$ 0,03–0,05)
        if (body.decisoes) { try { saida.decisoes = TypeSafe.resumoSombra(); } catch (eDs) { saida.decisoes = { erro: eDs.message }; } }
        if (body.decisoesAB) { try { saida.decisoesAB = _decisoesAB(body.decisoesAB); } catch (eDab) { saida.decisoesAB = { erro: eDab.message }; } }
        if (body.modelosAB) { try { saida.modelosAB = _modelosAB(body.modelosAB); } catch (eMab) { saida.modelosAB = { erro: eMab.message }; } }
        if (body.imagemTeste) { try { saida.imagemTeste = _imagemTeste(body.imagemTeste); } catch (eIt) { saida.imagemTeste = { erro: eIt.message }; } }
        // Triagem do monitor de Gmail: o que o JEV descartaria como ruído e o que avisaria, SEM chamar o Gemini nem notificar. Itens {de, assunto, trecho}. Máx. 5.
        if (body.triagemGmail && Array.isArray(body.triagemGmail)) {
          try {
            var _cfgM = (typeof Monitor !== 'undefined' && Monitor.status) ? Monitor.status() : {};
            var _trg = Monitor.triar(body.triagemGmail.slice(0, 5), _cfgM);
            saida.triagemGmail = { objetivo: _cfgM.acao || null, avisaria: _trg.relevantes.map(function (n) { return n.assunto; }), descartaria: _trg.descartados, ms: _trg.ms };
          } catch (eTg) { saida.triagemGmail = { erro: eTg.message }; }
        }
        // Monitor de páginas: dado o texto antigo e o novo de uma página (e o que o dono acompanha), o que o JEV faria — avisar ou calar. Máx. 10 itens {antigo, novo, descricao}.
        if (body.triagemPagina && Array.isArray(body.triagemPagina)) {
          saida.triagemPagina = body.triagemPagina.slice(0, 10).map(function (x) {
            try { var j = Web.julgarMudanca(String(x.antigo || ''), String(x.novo || ''), String(x.descricao || '')); return { descricao: String(x.descricao || '').slice(0, 60), relevante: j.relevante, p: j.p, resumo: j.resumo }; } catch (eTp) { return { erro: eTp.message }; }
          });
        }
        // Voto do insight por JEV: o que ele entenderia de cada frase (up/down/null), sem registrar nada. Máx. 30.
        if (body.votoJev && Array.isArray(body.votoJev)) {
          saida.votoJev = body.votoJev.slice(0, 30).map(function (f) { try { return { frase: String(f), voto: TypeSafe.votoFeedback(String(f)) }; } catch (eVj2) { return { frase: String(f), erro: eVj2.message }; } });
        }
        // Prova AO VIVO do controle otimista da caderneta, sem gravar nada: manda um valor "esperado" propositalmente errado e o Worker tem que
        // responder 409 (conflito) ANTES de qualquer escrita. Usa o 1º investimento e a 1ª conta aberta do mês.
        if (body.occProva) {
          try {
            var _rs = Financas.resumo(), _d = _rs.ok ? _rs.dados : null, _o = { configurado: !!_d };
            if (_d) {
              var _inv = ((_d.investimentos || {}).itens || [])[0];
              if (_inv) { var _ri = Financas._postBruto('/api/jarvis/investimento', { id: _inv.id, saldo: Number(_inv.saldo), saldo_esperado: Number(_inv.saldo) + 123.45 }); _o.investimento = { status: _ri.codigo || 200, conflito: !!(_ri.dados && _ri.dados.conflito), gravou: _ri.ok }; }
              var _ob = (_d.obrigacoes || []).filter(function (x) { return x.chave && !x.pago && !x.outroPaga; })[0];
              if (_ob) { var _rp = Financas._postBruto('/api/jarvis/pagamento', { mes: _d.mes, chave: _ob.chave, pago: true, valor_esperado: Number(_ob.valor) + 50 }); _o.pagamento = { status: _rp.codigo || 200, conflito: !!(_rp.dados && _rp.dados.conflito), gravou: _rp.ok }; }
            }
            saida.occProva = _o;
          } catch (eOcc) { saida.occProva = { erro: eOcc.message }; }
        }
        // O que o Gemini TTS REALMENTE fala no começo: sintetiza a abertura de um briefing com cada variante de estilo/prompt e TRANSCREVE o áudio (Cloud Speech). Não toca no celular.
        // {texto?, variantes?:[{nome, estilo?, voz?}]}. A variante 'atual' usa o TTS_STYLE de produção. Custa centavos (síntese curta + reconhecimento).
        if (body.ttsEco) {
          try {
            var _te = body.ttsEco === true ? {} : body.ttsEco, _pp = PropertiesService.getScriptProperties();
            var _txt = String(_te.texto || 'Bom dia, Bruno. Em Belo Horizonte, o dia pede atenção com o tempo. A temperatura mínima fica perto dos 18 graus e a máxima pode chegar aos 32.');
            var _vars = _te.variantes || [{ nome: 'atual' }, { nome: 'sem_estilo', estilo: '' }];
            saida.ttsEco = { config: { TTS_STYLE: _pp.getProperty('TTS_STYLE'), TTS_VOICE_GEMINI: _pp.getProperty('TTS_VOICE_GEMINI'), TTS_ENGINE: _pp.getProperty('TTS_ENGINE'), TTS_ENGINE_BRIEFING: _pp.getProperty('TTS_ENGINE_BRIEFING'),
                                      TTS_GEMINI_MODEL: _pp.getProperty('TTS_GEMINI_MODEL') }, texto: _txt, resultados: _vars.map(function (v) {
              var o = {}; if (v.estilo !== undefined) o.estilo = v.estilo; if (v.voz) o.voz = v.voz; if (v.promptModelo) o.promptModelo = v.promptModelo; if (v.instrucaoSistema) o.instrucaoSistema = v.instrucaoSistema;
              var s2 = Voz.sintetizarGemini(_txt, o);
              if (s2.status !== 'success') return { variante: v.nome, erro: s2.erro };
              var tr = Voz.transcrever(s2.base64, 'audio/wav', {});
              var tom = null;
              if (_te.julgarTom) {   // o Gemini OUVE o áudio e classifica o tom (a transcrição só prova o que foi falado, não como)
                try { var jt = Gemini.gerar({ contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: s2.base64 } }, { text: 'Ouça o áudio. Responda em JSON puro: {"tom":"serio"|"neutro"|"caloroso", "ritmo":"lento"|"normal"|"rapido", "motivo":"uma frase"}. "serio" = narrador de telejornal, formal, grave; "caloroso" = simpático, acolhedor, sorridente.' }] }], generationConfig: { temperature: 0 } });
                  tom = (((((jt.json.candidates || [])[0] || {}).content || {}).parts || []).map(function (q) { return q.text || ''; }).join('')) || null; } catch (eJt) { tom = 'erro: ' + eJt.message.slice(0, 120); }
              }
              return { variante: v.nome, tom: tom, estilo: s2.estilo, voz: s2.voz, falou: tr && tr.texto ? tr.texto : null, erroTranscricao: (tr && tr.status !== 'success') ? (tr.erro || tr.status) : null, bytes: s2.base64.length };
            }) };
          } catch (eTe) { saida.ttsEco = { erro: eTe.message }; }
        }
        // Histórico do CHAT do web app: conversas (de todos os usuários) cujas mensagens contêm `contem`, com as mensagens. {contem, max?, tamanho?}. Só leitura.
        if (body.historicoChat) {
          try {
            var _hc = body.historicoChat, _termo = String(_hc.contem || '').toLowerCase(), _mx = Math.min(5, Number(_hc.max) || 2), _tam = Math.min(4000, Number(_hc.tamanho) || 1500), _achadas = [];
            var _us = Firestore.listDocs('usuarios', 100);
            for (var _iu = 0; _iu < _us.length && _achadas.length < _mx; _iu++) {
              var _cs = Firestore.listDocs('usuarios/' + _us[_iu].id + '/conversas', 100);
              for (var _ic = 0; _ic < _cs.length && _achadas.length < _mx; _ic++) {
                var _ms = Firestore.listDocs('usuarios/' + _us[_iu].id + '/conversas/' + _cs[_ic].id + '/mensagens', 200).map(function (m) { return m.dados; }).sort(function (a, b) { return Number(a.ts || 0) - Number(b.ts || 0); });
                if (_ms.some(function (m) { return String(m.text || '').toLowerCase().indexOf(_termo) !== -1; }))
                  _achadas.push({ titulo: (_cs[_ic].dados || {}).titulo, mensagens: _ms.map(function (m) { return { quando: m.ts, papel: m.role, texto: String(m.text || '').slice(0, _tam) }; }) });
              }
            }
            saida.historicoChat = _achadas;
          } catch (eHc) { saida.historicoChat = { erro: eHc.message }; }
        }
        // Eventos LENTOS de um período maior que o limite de 200 do ler_debug: lê até `n` (máx. 1500) eventos e devolve só os de `ms` ≥ minMs, com a hora. {n?, minMs?}. Só leitura.
        if (body.lentos) {
          try {
            var _ln = Math.min(1500, Math.max(50, Number(body.lentos.n) || 1000)), _lm = Number(body.lentos.minMs) || 30000, _lt = body.lentos.tools ? new RegExp(String(body.lentos.tools).slice(0, 80)) : null;   // tools: regex de eventos que entram mesmo rápidos
            var _lev = Firestore.listDocs('agente_eventos', _ln) || [];
            saida.lentos = { lidos: _lev.length, maisAntigo: _lev.length ? _lev[_lev.length - 1].dados.ts : null,
              eventos: _lev.filter(function (e) { return Number(e.dados.ms) >= _lm || (_lt && _lt.test(String(e.dados.tool))); }).map(function (e) { return { ts: e.dados.ts, tool: e.dados.tool, ms: e.dados.ms, spans: e.dados.spans || null, resumo: String(e.dados.resumo || '').slice(0, 260) }; }) };
          } catch (eLn) { saida.lentos = { erro: eLn.message }; }
        }
        // Itens da categoria "Outros" (e sem categoria) do mês, maiores primeiro, com a origem pelo prefixo do id. Só leitura: base para classificar melhor.
        if (body.outrosDiag) {
          try {
            var _ro = Financas.resumo(), _go = _ro.ok && _ro.dados && _ro.dados.gastosMes;
            // com sugestão: o que o JEV diria para cada item (escolha e certeza BRUTAS, antes do limiar de 0,85), sem gravar nada
            saida.outrosDiag = _go ? (_go.outrosItens || []).map(function (x) {
              var pc = Financas.perguntarCategoria(x.descricao, { valor: x.valor, meio: x.meio });
              return { descricao: x.descricao, valor: x.valor, data: x.data, meio: x.meio, origem: /^(mp|bd|it|sw|vz)_/.test(String(x.id)) ? String(x.id).slice(0, 2) : 'app',
                       jev: pc ? pc.choice + ' ' + pc.conf.toFixed(2) : null, mudaria: !!Financas.sugerirCategoria(x.descricao, { valor: x.valor, meio: x.meio }) };
            }) : { erro: 'sem gastosMes' };
          } catch (eOd) { saida.outrosDiag = { erro: eOd.message }; }
        }
        // Tempo de cada etapa do buscarConhecimento (palavra-chave no Drive, semântico, rerank, leitura de páginas inteiras). Só leitura. {consulta}.
        if (body.tempoConhecimento) {
          try {
            var _q = String(body.tempoConhecimento === true ? 'o que falta eu fazer' : body.tempoConhecimento), _t = {}, _m0 = Date.now(), _kw, _sm, _rr2;
            _kw = WikiMemoryService.buscarNoWiki(_q); _t.palavraChaveMs = Date.now() - _m0; _m0 = Date.now();
            _sm = Semantica.buscar(_q, 6) || []; _t.semanticoMs = Date.now() - _m0; _m0 = Date.now();
            var _cands = _sm.map(function (r) { return { caminho: r.caminho, trecho: r.trecho, score: r.score }; });
            _rr2 = Semantica.rerank ? Semantica.rerank(_q, _cands) : null; _t.rerankMs = Date.now() - _m0; _m0 = Date.now();
            var _paginas = (_cands.slice(0, 3)).map(function (r) { try { return WikiMemoryService.lerWiki(r.caminho); } catch (eL) { return null; } }); _t.leituraPaginasMs = Date.now() - _m0;
            _t.achadosPalavraChave = (_kw && _kw.resultados || []).length; _t.achadosSemantico = _sm.length; _t.indice = Semantica.status ? Semantica.status() : null;
            saida.tempoConhecimento = _t;
          } catch (eTc) { saida.tempoConhecimento = { erro: eTc.message }; }
        }
        // Busca semântica de ARQUIVOS do Drive. {} → status · {consulta,k,tipo} → busca · {rodar:true,maxArquivos} → indexa um lote · {simular:true} → conta sem gravar · {limpar:true}.
        if (body.fileSearch) {
          try { saida.fileSearch = diagFileSearch(body.fileSearch === true ? {} : body.fileSearch); } catch (eFs) { saida.fileSearch = { erro: eFs.message }; }
        }
        if (body.buscaDrive) {
          try { saida.buscaDrive = diagBuscaDrive(body.buscaDrive === true ? {} : body.buscaDrive); } catch (eBd) { saida.buscaDrive = { erro: eBd.message }; }
        }
        // Categoria de gasto: lista de palavras primeiro, JEV só para o que ela não conhece. Máx. 30 lugares.
        if (body.categoriaJev && Array.isArray(body.categoriaJev)) {
          saida.categoriaJev = body.categoriaJev.slice(0, 30).map(function (l) { try { return { lugar: String(l), categoria: Financas.categoriaDe(String(l)) }; } catch (eCj) { return { lugar: String(l), erro: eCj.message }; } });
        }
        // Ensaio ao vivo do Gemini (texto, chamada de função com thoughtSignature, busca, voz, embedding) e o gasto dele.
        if (body.geminiTeste) { try { saida.geminiTeste = _geminiTesteVivo(); } catch (eGt) { saida.geminiTeste = { erro: eGt.message }; } }
        // Caderneta: o que o Jarvis responderia a cada consulta, sem falar no celular. Só leitura.
        if (body.caderneta) {
          try {
            var _cd = { configurado: (typeof Financas !== 'undefined') && Financas.configurado() };
            if (_cd.configurado) {
              _cd.respostas = {};
              ['livre_hoje', 'livre_fim', 'falta_pagar', 'orcamento', 'investido', 'reserva'].forEach(function (t) { _cd.respostas[t] = Financas.responder({ tipo: t }); });
              _cd.respostas.vencimentos_hoje = Financas.responder({ tipo: 'vencimentos', periodo: 'hoje' });
              _cd.respostas.vencimentos_semana = Financas.responder({ tipo: 'vencimentos', periodo: 'semana' });
            }
            saida.caderneta = _cd;
          } catch (eCad) { saida.caderneta = { erro: eCad.message }; }
        }
        // Relatórios dos botões do chat, sem falar nada: `relatorioTeste:['relatório de fiis', ...]` (+ 'atividade'). Mostra o que o chat responderia.
        if (body.relatorioTeste) {
          try {
            saida.relatorioTeste = [].concat(body.relatorioTeste).slice(0, 4).map(function (f) {
              var d = _rotaDireta(String(f), String(Jarvis._ownerEmail ? Jarvis._ownerEmail() : (PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || '')), true);
              if (d == null && /atividade/i.test(f)) { try { d = _relatorioAtividade(); } catch (eAt) { d = 'ERRO atividade: ' + eAt.message; } }
              if (d == null && _ultimoErroRel) d = 'ERRO rotaDireta: ' + _ultimoErroRel;
              return { frase: f, resposta: d == null ? null : String(d).slice(0, 2500) };
            });
          } catch (eRt) { saida.relatorioTeste = { erro: eRt.message }; }
        }
        // Conciliação por print SEM gravar nada e sem criar proposta: {base64, mime, texto, hoje?}. Lê a imagem com o modelo e compara com a caderneta de verdade.
        if (body.conciliarTeste) {
          try {
            var _ct = body.conciliarTeste, _an = [{ tipo: 'inline', mimeType: String(_ct.mime || 'image/png'), data: String(_ct.base64 || ''), nome: 'teste' }];
            saida.conciliarTeste = { pedido: Conciliacao.ehPedido(String(_ct.texto || '')), resultado: Conciliacao.analisar(_an, String(_ct.hoje || Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'))) };
          } catch (eCt2) { saida.conciliarTeste = { erro: eCt2.message }; }
        }
        // O arquivo de fala no Drive do jeito que o celular o baixa (anônimo): devolve o tipo, o tamanho e o começo, para ver se veio áudio ou uma página HTML (20/10).
        if (body.falaArquivoTeste) {
          try {
            var _fid = PropertiesService.getScriptProperties().getProperty('JARVIS_FALA_FILE_ID') || '';
            var _fr = UrlFetchApp.fetch('https://drive.google.com/uc?export=download&id=' + _fid, { muteHttpExceptions: true, followRedirects: true });
            var _fb = _fr.getContent(), _fh = _fr.getAllHeaders();
            var _ini = ''; try { _ini = String.fromCharCode.apply(null, _fb.slice(0, 120).map(function (b) { return b & 255; })).replace(/[^\x20-\x7e]/g, '.'); } catch (eIn) {}
            saida.falaArquivoTeste = { id: _fid, codigo: _fr.getResponseCode(), contentType: _fh['Content-Type'] || _fh['content-type'] || '', bytes: _fb.length, comecaCom: _ini, ehHtml: /^\s*<(!doctype|html)/i.test(_ini) };
          } catch (eFa) { saida.falaArquivoTeste = { erro: eFa.message }; }
        }
        // App Android (08/11): estado do canal e um teste de fala de ponta a ponta (não depende de ANDROID_FALAR).
        if (body.androidStatus) { try { saida.androidStatus = Android.status(); } catch (eAs) { saida.androidStatus = { erro: eAs.message }; } }
        if (body.androidTeste) {
          try {
            var _at = body.androidTeste === true ? {} : body.androidTeste;
            var _env = Android.enviarFala({ texto: String(_at.texto || 'Teste do aplicativo Android do Jarvis.'), local: _at.local !== false });
            saida.androidTeste = { enviado: _env.ok, id: _env.id, erro: _env.erro || null, ack: _env.ok ? Android.aguardarAck(_env.id, 8000) : null };
          } catch (eAt) { saida.androidTeste = { erro: eAt.message }; }
        }
        // Controle do celular pelo app, UM por vez e sem depender de ANDROID_CONTROLES: androidControle:{acao, nivel|comando|estado|pacote|classe|url|destino}.
        if (body.androidControle) {
          try {
            var _ac = body.androidControle, _acao = String(_ac.acao || ''), _cmp = {};
            ['nivel', 'comando', 'estado', 'pacote', 'classe', 'url', 'destino', 'titulo', 'texto', 'acoes'].forEach(function (k) { if (_ac[k] !== undefined) _cmp[k] = _ac[k]; });
            var _eo = Android.enviarControle(_acao, _cmp);
            saida.androidControle = { enviado: _eo.ok, id: _eo.id, erro: _eo.erro || null, ack: _eo.ok ? Android.aguardarAck(_eo.id, 10000) : null };
          } catch (eAc) { saida.androidControle = { erro: eAc.message }; }
        }
        // Orçamento diário de interrupções proativas (só leitura): limite, consumo de hoje, silêncio e snapshot de presença. O ajuste do limite é config_fala PROATIVO_MAX_DIA.
        if (body.proativoEstado) { try { saida.proativoEstado = diagProativoEstado().estado; } catch (ePe) { saida.proativoEstado = { erro: ePe.message }; } }
        // Notificação interativa pelo app, UMA de teste (modo 'acao': o toque só registra, não conversa com o modelo): interativaTeste:{titulo,texto,opcao1,opcao2,modo}.
        if (body.interativaTeste) {
          try {
            var _it = body.interativaTeste;
            saida.interativaTeste = Jarvis.controlarDispositivo({ acao: 'notificacao_interativa', titulo: String(_it.titulo || 'Teste da notificação interativa'),
              texto: String(_it.texto || 'Toque em uma das opções.'), opcao1: String(_it.opcao1 || 'Sim'), opcao2: String(_it.opcao2 || 'Não'), modo: String(_it.modo || 'acao') });
          } catch (eIt) { saida.interativaTeste = { erro: eIt.message }; }
        }
        // Leitura de um áudio de teste como se viesse do WhatsApp, sem guardar nem criar nada: zapAudioTeste:{base64,mime}. Dos nomes da agenda, só a quantidade.
        if (body.zapAudioTeste) {
          try {
            var _tn = Date.now(), _qn = Contatos.primeirosNomes(250).length, _ta = Date.now();
            var _za = ZapApp.analisar([{ tipo: 'inline', nome: 'teste.ogg', mimeType: String(body.zapAudioTeste.mime || 'audio/ogg'), data: String(body.zapAudioTeste.base64 || '') }], '');
            saida.zapAudioTeste = { nomes: _qn, msNomes: _ta - _tn, ms: Date.now() - _ta, resultado: _za };
          } catch (eZa) { saida.zapAudioTeste = { erro: eZa.message }; }
        }
        // Cerca geográfica, só SIMULAÇÃO (não fala, não grava o estado): presencaTeste:{evento:'entrou'|'permaneceu'|'saiu', lugar?, wifi_nome?} mostra o que o servidor faria.
        if (body.presencaTeste) {
          try { var _pt = body.presencaTeste; saida.presencaTeste = _presencaPorCerca({ evento: _pt.evento, lugar: _pt.lugar || 'casa', wifi_nome: _pt.wifi_nome || '', bateria_nivel: _pt.bateria_nivel || '50', carregando: 'Desligar' }, true); }
          catch (ePt) { saida.presencaTeste = { erro: ePt.message }; }
        }
        // Telemetria pelo app: androidTelemetria:true pede AGORA (não depende de ANDROID_TELEMETRIA); o app responde em android_telemetria e a leitura mais recente vem em `telemetriaUltima`.
        if (body.androidTelemetria) {
          try {
            var _ot = Android.pedirTelemetria();
            saida.androidTelemetria = { enviado: _ot.ok, id: _ot.id, erro: _ot.erro || null, ack: _ot.ok ? Android.aguardarAck(_ot.id, 15000) : null };
            var _ult = (Firestore.listDocs('telemetria_dispositivo', 3) || []).map(function (x) { return x.dados || x; }).sort(function (a, b) { return String(b.recebidoEm || '') > String(a.recebidoEm || '') ? 1 : -1; })[0];
            saida.androidTelemetria.ultima = _ult ? { recebidoEm: _ult.recebidoEm, body: _ult.body } : null;
          } catch (eAt3) { saida.androidTelemetria = { erro: eAt3.message }; }
        }
        // Avisos proativos da caderneta: o que sairia agora na janela pedida ('manha'|'noite'), sem enviar nem gravar.
        if (body.cadernetaAvisos) { try { saida.cadernetaAvisos = Financas.verificarAvisos({ ensaio: true, janela: String(body.cadernetaAvisos) === 'noite' ? 'noite' : 'manha' }); } catch (eCa) { saida.cadernetaAvisos = { erro: eCa.message }; } }
        // Entrega REAL de um aviso de teste (notificação + fala no celular), com dados inventados e rotulado como teste.
        if (body.cadernetaAvisosTeste) { try { saida.cadernetaAvisosTeste = Financas.verificarAvisos({ teste: true }); } catch (eCt) { saida.cadernetaAvisosTeste = { erro: eCt.message }; } }
        // Swile → caderneta. {titulo,texto}: só mostra como interpretaria e o que mandaria (nada é enviado).
        // swileCadernetaTeste:true: ciclo REAL de R$ 0,01 (cria o gasto na caderneta e desfaz em seguida) para provar a ligação.
        if (body.swileCaderneta) {
          try {
            var _sc = body.swileCaderneta, _spc = _finParse(_sc.titulo, _sc.texto);
            saida.swileCaderneta = { interpretado: _spc, enviaria: !!(_spc && _spc.completo && _spc.tipo === 'compra'), ativo: _swileParaCadernetaAtivo(), fonte: _swileFonte() };
          } catch (eSc) { saida.swileCaderneta = { erro: eSc.message }; }
        }
        // Compra do Swile que não entrou na caderneta (duas compras chegaram antes de a carteira Saldo Livre ser
        // reconhecida, @608, e ficaram sem status; outra nem chegou). Lança pelo MESMO endpoint do Swile com a data do extrato.
        // `chave` = id do documento da compra quando ele existe (o Worker usa sw_<chave>: repetir não duplica) e o status do doc é atualizado.
        if (body.swileRegistrar) {
          try {
            var _sr = body.swileRegistrar, _srp = _finParse(_sr.titulo, _sr.texto), _srDia = String(_sr.dia || ''), _srCh = String(_sr.chave || '').replace(/[^A-Za-z0-9_-]/g, '').substring(0, 60);
            if (!_srp || !_srp.completo || _srp.tipo !== 'compra') saida.swileRegistrar = { ok: false, erro: 'não é uma compra completa do Swile', interpretado: _srp };
            else if (!/^\d{4}-\d{2}-\d{2}$/.test(_srDia) || !_srCh) saida.swileRegistrar = { ok: false, erro: 'dia (aaaa-mm-dd) e chave são obrigatórios' };
            else {
              var _srR = Financas.registrarGastoSwile({ chave: _srCh, data: _srDia, carteira: _srp.carteira, valor: _srp.valor, estabelecimento: _srp.estabelecimento });
              var _srDoc = Firestore.getDoc(_FIN_COL, _srCh);
              if (_srDoc && _srR.ok) Firestore.setDoc(_FIN_COL, _srCh, Object.assign({}, _srDoc, { caderneta: _srR.criado ? 'registrado' : 'duplicado', reprocessadoEm: Date.now() }));
              saida.swileRegistrar = { ok: !!_srR.ok, resposta: _srR, carteira: _srp.carteira, valor: _srp.valor, estabelecimento: _srp.estabelecimento, docAtualizado: !!_srDoc };
            }
          } catch (eSr) { saida.swileRegistrar = { erro: eSr.message }; }
        }
        if (body.swileCadernetaTeste) {
          try {
            var _ch = 'teste' + Date.now().toString(36), _hj = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
            var _r1 = Financas.registrarGastoSwile({ chave: _ch, data: _hj, carteira: 'voucher', valor: 0.01, estabelecimento: 'TESTE JARVIS' });
            var _r2 = Financas.registrarGastoSwile({ chave: _ch, data: _hj, carteira: 'voucher', valor: 0.01, estabelecimento: 'TESTE JARVIS' });
            var _r3 = Financas.desfazerGastoSwile(_ch);
            var _r4 = Financas.desfazerGastoSwile(_ch);
            saida.swileCadernetaTeste = { criou: _r1, repetiu: _r2, desfez: _r3, desfezDeNovo: _r4 };
          } catch (eSt) { saida.swileCadernetaTeste = { erro: eSt.message }; }
        }
        // Recarga: ciclo REAL de R$ 0,01 no mês pedido (padrão: o seguinte), com a resposta crua do Worker, e desfaz em seguida.
        if (body.recargaTeste) {
          try {
            var _hr = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'), _mr = Number(_hr.slice(5, 7)) + 1, _yr = Number(_hr.slice(0, 4));
            if (_mr > 12) { _mr = 1; _yr++; }
            var _ref = (body.recargaTeste && body.recargaTeste.referencia) || (_yr + '-' + (_mr < 10 ? '0' : '') + _mr), _id = 'teste' + Date.now().toString(36);
            var _a1 = Financas.registrarRecarga(_id, 'voucher', 0.01, _ref);
            var _a2 = Financas.registrarRecarga(_id, 'voucher', 0.01, _ref);
            var _a3 = Financas.desfazerRecarga('voucher', _ref);
            saida.recargaTeste = { referencia: _ref, criou: _a1, repetiu: _a2, desfez: _a3 };
          } catch (eRt) { saida.recargaTeste = { erro: eRt.message }; }
        }
        // Banco → caderneta. {app,titulo,texto}: só mostra como interpretaria. Com executar:true roda DE VERDADE (registra o gasto, com
        // dedup contra o que ele digitou) — é assim que se reprocessa uma notificação que chegou antes da integração existir.
        // Conferência da caderneta (20/12): lista os registros de banco de um dia (id, valor, lugar, situação; sem texto bruto)
        // e desfaz UM gasto que o próprio Jarvis registrou de notificação (só tipo gasto_banco/registrado; o Worker só apaga id do Jarvis).
        // Serve para relançar com a data certa um aviso que chegou atrasado (o push não traz data).
        if (body.finDia) {
          try {
            saida.finDia = _finLer(400).filter(function (it) { return it.d.dia === String(body.finDia); }).map(function (it) {
              return { id: it.id, tipo: it.d.tipo, origem: it.d.origem, valor: it.d.valor, lugar: it.d.estabelecimento || it.d.carteira || '', meio: it.d.meio || '', categoria: it.d.categoria || '', caderneta: it.d.caderneta || '' };
            });
          } catch (eFd) { saida.finDia = { erro: eFd.message }; }
        }
        if (body.bancoDesfazer) {
          try {
            var _bdId = String(body.bancoDesfazer.id || ''), _bdDoc = _bdId ? Firestore.getDoc(_FIN_COL, _bdId) : null;
            if (!_bdDoc || _bdDoc.tipo !== 'gasto_banco' || _bdDoc.caderneta !== 'registrado') saida.bancoDesfazer = { ok: false, erro: 'não é um gasto de banco registrado pelo Jarvis' };
            else {
              var _bdR = Financas.desfazerGasto(_bdDoc.origem, _bdId);
              if (_bdR.ok && _bdR.removido > 0) Firestore.setDoc(_FIN_COL, _bdId, Object.assign({}, _bdDoc, { caderneta: 'desfeito', desfeitoEm: Date.now(), motivo: String(body.bancoDesfazer.motivo || '').substring(0, 80) }));
              saida.bancoDesfazer = { ok: !!(_bdR.ok && _bdR.removido > 0), resposta: _bdR };
            }
          } catch (eBd) { saida.bancoDesfazer = { erro: eBd.message }; }
        }
        if (body.bancoSimular) {
          try {
            var _bs = body.bancoSimular, _bp = _bancoParse(_bs.app, _bs.titulo, _bs.texto);
            saida.bancoSimular = { interpretado: _bp, categoria: _bp ? Financas.categoriaDe(_bp.estabelecimento) : null,
              executou: (_bs.executar === true && _bp) ? _bancoParaCaderneta({ app: _bs.app, pacote: '', titulo: _bs.titulo, texto: _bs.texto, chave: _bs.chave ? String(_bs.chave).substring(0, 200) : '', em: Number(_bs.em) || Date.now() }) : null };
          } catch (eBs) { saida.bancoSimular = { erro: eBs.message }; }
        }
        // Marcar conta como paga: ciclo REAL no mês seguinte (nada pendente no atual, e mês futuro não mexe no livre de hoje): marca uma
        // obrigação ainda aberta, repete (idempotente), desmarca e mostra a resposta crua do Worker.
        if (body.pagamentoTeste) {
          try {
            var _hp = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'), _mp = Number(_hp.slice(5, 7)) + 1, _yp = Number(_hp.slice(0, 4));
            if (_mp > 12) { _mp = 1; _yp++; }
            var _mesP = _yp + '-' + (_mp < 10 ? '0' : '') + _mp, _rp = Financas.resumo(_mesP);
            var _it = _rp.ok ? (_rp.dados.obrigacoes || []).filter(function (o) { return !o.pago && o.chave; })[0] : null;
            if (!_it) { saida.pagamentoTeste = { mes: _mesP, achou: false }; }
            else {
              var _pp = function (pago) { return Financas._postBruto('/api/jarvis/pagamento', { mes: _mesP, chave: _it.chave, pago: pago }); };
              saida.pagamentoTeste = { mes: _mesP, nome: _it.nome, marcou: _pp(true), repetiu: _pp(true), desmarcou: _pp(false), desmarcouDeNovo: _pp(false) };
            }
          } catch (ePt) { saida.pagamentoTeste = { erro: ePt.message }; }
          // idem para uma RECEITA FIXA (salário…): marca como recebida no mês seguinte e desmarca
          try {
            var _rr = Financas.resumo(_mesP), _rc = _rr.ok ? (_rr.dados.receitas || []).filter(function (o) { return !o.recebido; })[0] : null;
            if (!_rc) { saida.recebimentoTeste = { mes: _mesP, achou: false }; }
            else {
              var _pr = function (pago) { return Financas._postBruto('/api/jarvis/pagamento', { mes: _mesP, chave: _rc.chave, pago: pago }); };
              saida.recebimentoTeste = { mes: _mesP, nome: _rc.nome, marcou: _pr(true), repetiu: _pr(true), desmarcou: _pr(false) };
            }
          } catch (eRc) { saida.recebimentoTeste = { erro: eRc.message }; }
        }
        // Aviso mensal do consultor: 'ensaio' mostra o que avisaria agora (sem enviar nem gravar); 'teste' envia de VERDADE um aviso de teste com números inventados.
        if (body.consultorAviso) {
          try { saida.consultorAviso = Consultor.verificarAporte(body.consultorAviso === 'teste' ? { teste: true } : { ensaio: true }); } catch (eCo) { saida.consultorAviso = { erro: eCo.message }; }
        }
        // Amostra dos formatos de notificação financeira guardados (coleção "financeiro", retenção longa): por app, os textos distintos mais recentes.
        // Serve para escrever o parser de um banco novo em cima de texto REAL, nunca de formato imaginado. Só leitura.
        if (body.financeiroAmostra) {
          try {
            var _am = {}, _itens = _finLer(500);
            _itens.forEach(function (it) {
              var d = it.d, app = String(d.app || '?');
              var forma = String((d.titulo || '') + ' | ' + (d.texto || '')).replace(/\d+(?:[.,]\d+)*/g, '#').slice(0, 170);
              _am[app] = _am[app] || { n: 0, formas: {} };
              _am[app].n++;
              if (Object.keys(_am[app].formas).length < 8) _am[app].formas[forma] = (_am[app].formas[forma] || 0) + 1;
            });
            saida.financeiroAmostra = _am;
          } catch (eFa) { saida.financeiroAmostra = { erro: eFa.message }; }
        }
        // Prova que o endpoint de fechar mês está no ar e protegido SEM mexer em nada: pede para fechar o mês em curso (o Worker tem que recusar) e um mês fora do intervalo.
        if (body.fecharMesProva) {
          try {
            var _hf = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
            saida.fecharMesProva = { mesAtual: Financas._postBruto('/api/jarvis/fechar-mes', { mes: _hf.slice(0, 7), acao: 'fechar' }),
                                     mesFuturo: Financas._postBruto('/api/jarvis/fechar-mes', { mes: '2099-01', acao: 'fechar' }),
                                     acaoInvalida: Financas._postBruto('/api/jarvis/fechar-mes', { mes: '2026-09', acao: 'apagar' }) };
          } catch (eFp) { saida.fecharMesProva = { erro: eFp.message }; }
        }
        if (body.ensaioBriefing) { try { saida.ensaioBriefing = diagBriefingTexto({ tag: String(body.ensaioBriefing) }); } catch (eEb) { saida.ensaioBriefing = { erro: eEb.message }; } }
        return ContentService.createTextOutput(JSON.stringify(saida)).setMimeType(ContentService.MimeType.JSON);
      } catch (errDb) {
        return ContentService.createTextOutput("Erro: " + errDb.message).setMimeType(ContentService.MimeType.TEXT);
      }
    }

    // (1.25) FALAR — toca um TEXTO LITERAL na voz premium do Jarvis (Gemini TTS) no celular,
    // SEM LLM e sem aspas aninhadas no body (feito p/ macros do MacroDroid: ler notificações,
    // avisos de bateria, etc.). POST { action:'falar', texto:'...', token: VOICE_API_TOKEN }.
    // Resposta text/plain 'OK' — a fala chega via webhook jarvis_falar (macro "Jarvis Falar").
    if (body && body.action === "falar") {
      var tokFl = body.token || (e && e.parameter && e.parameter.token);
      if (!tokFl) return ContentService.createTextOutput("Erro: Token ausente").setMimeType(ContentService.MimeType.TEXT);
      var pFl = PropertiesService.getScriptProperties();
      var voiceTokenFl = pFl.getProperty('VOICE_API_TOKEN');
      var okFl = false;
      if (voiceTokenFl && tokFl === voiceTokenFl) { okFl = true; }
      else { var suFl = getSessionUser(tokFl); if (suFl && Jarvis._isOwner(suFl.email)) { okFl = true; } }
      if (!okFl) return ContentService.createTextOutput("Erro: Não autorizado").setMimeType(ContentService.MimeType.TEXT);
      var textoFl = String(body.texto || body.text || body.mensagem || '').trim();
      // Guarda: remove "texto mágico" NÃO RESOLVIDO do MacroDroid ({not_title}, {lv=x}...) —
      // acontece quando a macro é disparada sem o contexto (ex.: teste por widget). Assim a voz
      // nunca fala os códigos literalmente.
      textoFl = textoFl.replace(/\{[a-z0-9_]+(=[^}]*)?\}/gi, '').replace(/\s{2,}/g, ' ').replace(/\s+([.,:;!?])/g, '$1').trim();
      if (!textoFl || /^[\s.,:;!?—-]*$/.test(textoFl)) return ContentService.createTextOutput("Erro: Texto ausente (os códigos {…} da macro não foram resolvidos — dispare pela notificação real, não pelo widget).").setMimeType(ContentService.MimeType.TEXT);
      if (textoFl.length > 1200) textoFl = textoFl.substring(0, 1200); // guarda de tamanho (TTS/custo)
      try {
        try { if (typeof _prepararTextoFala === 'function') textoFl = _prepararTextoFala(textoFl); } catch (ePf) {}
        var rFl = Jarvis.controlarDispositivo({ acao: 'falar', texto: textoFl });
        if (rFl && rFl.status === 'success') return ContentService.createTextOutput("OK: falando no celular.").setMimeType(ContentService.MimeType.TEXT);
        return ContentService.createTextOutput("Erro: " + ((rFl && rFl.erro) || 'falha ao falar')).setMimeType(ContentService.MimeType.TEXT);
      } catch (eFl) {
        return ContentService.createTextOutput("Erro: " + eFl.message).setMimeType(ContentService.MimeType.TEXT);
      }
    }

    // (1.26) BRIEFING — resumo do dia 100% DETERMINÍSTICO (zero LLM: turno, agenda, tarefas,
    // e-mails), falado na voz premium. Feito p/ macros de contexto do MacroDroid (ex.: "cheguei
    // em casa" = conectou no Wi-Fi). POST { action:'briefing', token, falar?:'nao'|'local', dedupe?:'chegada' }.
    // dedupe: a mesma etiqueta só fala 1x a cada 4h (re-conexões de Wi-Fi não repetem).
    if (body && body.action === "briefing") {
      var tokBf = body.token || (e && e.parameter && e.parameter.token);
      if (!tokBf) return ContentService.createTextOutput("Erro: Token ausente").setMimeType(ContentService.MimeType.TEXT);
      var pBf = PropertiesService.getScriptProperties();
      var vtBf = pBf.getProperty('VOICE_API_TOKEN');
      var okBf = false;
      if (vtBf && tokBf === vtBf) { okBf = true; }
      else { var suBf = getSessionUser(tokBf); if (suBf && Jarvis._isOwner(suBf.email)) { okBf = true; } }
      if (!okBf) return ContentService.createTextOutput("Erro: Não autorizado").setMimeType(ContentService.MimeType.TEXT);
      var dedupeBf = String(body.dedupe || '').trim();
      if (dedupeBf) {
        try {
          var ckBf = 'briefing_' + dedupeBf.replace(/\W+/g, '') + '_' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
          var cBf = CacheService.getScriptCache();
          if (cBf.get(ckBf)) return ContentService.createTextOutput("OK: briefing já entregue hoje (dedupe '" + dedupeBf + "').").setMimeType(ContentService.MimeType.TEXT);
          cBf.put(ckBf, '1', 14400); // 4 horas
        } catch (eDBf) {}
      }
      try {
        var txtBf = _montarBriefingChegada();
        try { if (typeof _prepararTextoFala === 'function') txtBf = _prepararTextoFala(txtBf); } catch (ePBf) {}
        var modoBf = String(body.falar || '').toLowerCase();
        if (modoBf !== 'nao' && modoBf !== 'local' && typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
          try { Jarvis.controlarDispositivo({ acao: 'falar', texto: txtBf }); } catch (eFBf) { Logger.log('[briefing] falar: ' + eFBf.message); }
        }
        return ContentService.createTextOutput(txtBf).setMimeType(ContentService.MimeType.TEXT);
      } catch (eBf) {
        return ContentService.createTextOutput("Erro: " + eBf.message).setMimeType(ContentService.MimeType.TEXT);
      }
    }

    // (1.3) VOICE_AUDIO — falar com o Jarvis por ÁUDIO, sem depender do reconhecimento de voz do
    // celular. MacroDroid grava o áudio e manda em base64; o JARVIS TRANSCREVE (Cloud Speech, cota
    // própria) → processa → responde. O áudio da resposta toca via jarvis_falar (macro "Jarvis Falar").
    // Devolve o TEXTO da resposta (p/ a notificação na macro). POST {action:'voice_audio', audio, mime?, token}.
    if (body && body.action === "voice_audio") {
      var tokVa = body.token || (e && e.parameter && e.parameter.token);
      if (!tokVa) return ContentService.createTextOutput("Erro: Token ausente").setMimeType(ContentService.MimeType.TEXT);
      var pVa = PropertiesService.getScriptProperties();
      var voiceTokenVa = pVa.getProperty('VOICE_API_TOKEN');
      if (!voiceTokenVa) { voiceTokenVa = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); pVa.setProperty('VOICE_API_TOKEN', voiceTokenVa); }
      var okVa = false, emailVa = '';
      if (tokVa === voiceTokenVa) { okVa = true; emailVa = pVa.getProperty('OWNER_EMAIL') || ''; }
      else { var suVa = getSessionUser(tokVa); if (suVa && Jarvis._isOwner(suVa.email)) { okVa = true; emailVa = suVa.email; } }
      if (!okVa) return ContentService.createTextOutput("Erro: Não autorizado").setMimeType(ContentService.MimeType.TEXT);
      var mimeVa = String(body.mime || body.mimeType || 'audio/ogg');
      var b64 = String(body.audio || body.base64 || '').replace(/^data:[^,]*,/, '').replace(/\s+/g, '');  // tolera data-URI/quebras
      // Alternativa ao base64: MacroDroid sobe o áudio pro Drive (ação nativa) e manda só o fileId.
      if (!b64 && (body.driveId || body.fileId)) {
        try { var blVa = DriveApp.getFileById(String(body.driveId || body.fileId)).getBlob(); b64 = Utilities.base64Encode(blVa.getBytes()); if (!body.mime && !body.mimeType) mimeVa = blVa.getContentType() || mimeVa; }
        catch (eDrv) { return ContentService.createTextOutput("Erro: não li o áudio do Drive: " + eDrv.message).setMimeType(ContentService.MimeType.TEXT); }
      }
      if (!b64) return ContentService.createTextOutput("Erro: Áudio ausente (envie base64 em 'audio' OU o 'driveId').").setMimeType(ContentService.MimeType.TEXT);
      var nomeVa = String(body.nome || ('voz.' + ((mimeVa.split('/')[1] || 'ogg').replace('mpeg', 'mp3'))));
      try {
        var anexoVa = { tipo: 'inline', data: b64, mimeType: mimeVa, nome: nomeVa };
        var respVa = Jarvis.ask(emailVa, '', [], anexoVa, { interativo: false });
        var limpoVa = _prepararTextoFala(respVa);
        try { if (Jarvis.controlarDispositivo) Jarvis.controlarDispositivo({ acao: 'falar', texto: limpoVa }); } catch (eFc) { Logger.log('[voice_audio] falar: ' + eFc.message); }
        return ContentService.createTextOutput(limpoVa).setMimeType(ContentService.MimeType.TEXT);
      } catch (eVa) {
        return ContentService.createTextOutput("Erro: " + eVa.message).setMimeType(ContentService.MimeType.TEXT);
      }
    }

    // (1.5) DISPATCHER de DIAGNÓSTICO (L4) — roda uma função de manutenção do TERMINAL, sem editor
    // e sem invadir o projeto (≠ ggsrun e1/e2). Lista branca + token dedicado (DIAG_TOKEN).
    if (body && body.run) {
      return json(_diagDispatch(body));
    }

    // (1.7) CHAT MOBILE — endpoint REST para o APP ANDROID do dono. POST {token, mensagem, historico?}.
    // Token dedicado MOBILE_API_TOKEN; roda como o DONO (Jarvis COMPLETO). Devolve { ok, resposta }.
    // Gated pelo token certo → se não bater, cai para o A2A abaixo (sem colisão).
    var mtok = PropertiesService.getScriptProperties().getProperty('MOBILE_API_TOKEN');
    if (mtok && body && body.token === mtok && (body.mensagem != null || body.message != null)) {
      var msgMob = String(body.mensagem || body.message || '');
      if (!msgMob.trim()) return json({ ok: false, erro: 'Campo "mensagem" é obrigatório.' });
      var dono = String(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || '').trim().toLowerCase();
      if (!dono) return json({ ok: false, erro: 'OWNER_EMAIL não configurado.' });
      try {
        var respMob = Jarvis.ask(dono, msgMob, Array.isArray(body.historico) ? body.historico : [], null);
        return json({ ok: true, resposta: respMob });
      } catch (em) { return json({ ok: false, erro: em.message }); }
    }

    // (2) A2A (Agent-to-Agent)
    var token = body.token || (e && e.parameter && e.parameter.token);
    var esperado = PropertiesService.getScriptProperties().getProperty('A2A_API_TOKEN');
    if (!esperado) return json({ ok: false, error: 'A2A não configurado. Rode configurarA2A() no editor.' });
    if (!token || token !== esperado) return json({ ok: false, error: 'Não autorizado.' });

    var mensagem = body.message || body.mensagem || '';
    if (!mensagem || !String(mensagem).trim()) return json({ ok: false, error: 'Campo "message" é obrigatório.' });
    // P7.4 · cap mais apertado p/ o caminho EXTERNO (se o token vazar, limita o abuso/custo).
    if (!_rateLimit('post_a2a', 30, 60)) return json({ ok: false, error: 'Limite de requisições excedido.' });

    // Executa como agente externo (não-proprietário) → Jarvis somente leitura/conversa.
    var resposta = Jarvis.ask('a2a-agent@external', String(mensagem), body.historico || [], null);
    return json({ ok: true, agente: 'JARVIS', resposta: resposta });
  } catch (err) {
    return json({ ok: false, error: err.message });
  }
}

/** Gera e grava o A2A_API_TOKEN. Execute UMA VEZ no editor e guarde o token. */
function configurarA2A() {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('A2A_API_TOKEN', token);
  Logger.log('✅ A2A_API_TOKEN gerado:\n' + token + '\n\nSistemas externos devem enviar este token no corpo do POST ao URL /exec.');
  return token;
}

/** Gera e grava o VOICE_API_TOKEN (rota de voz do MacroDroid). Execute no editor e guarde. */
function configurarVoiceToken() {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('VOICE_API_TOKEN', token);
  Logger.log('✅ VOICE_API_TOKEN gerado:\n' + token +
    '\n\nInsira este token no campo "token" do corpo da Requisição HTTP no MacroDroid.');
  return token;
}

/** Gera e grava o MOBILE_API_TOKEN (rota de chat do app Android). Execute UMA VEZ no editor e guarde.
 *  O app envia POST ao /exec com { "token": "<MOBILE_API_TOKEN>", "mensagem": "..." } e recebe { ok, resposta }.
 *  Roda como o DONO (Jarvis completo). Trate o token como segredo (guarde no app, nunca no Git). */
function configurarMobileToken() {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('MOBILE_API_TOKEN', token);
  Logger.log('✅ MOBILE_API_TOKEN gerado:\n' + token +
    '\n\nO app Android faz POST ao /exec:\n{ "token": "' + token + '", "mensagem": "Olá Jarvis" }\n→ resposta: { "ok": true, "resposta": "..." }');
  return token;
}

/**
 * Gestão ZERO-LLM da preferência do DONO em Firestore `preferencias/{OWNER_EMAIL}`.
 * Funciona mesmo no modo reserva (não depende do Gemini nem do loop do agente).
 * args: {} -> inspeciona itens atuais | {chave} -> remove a chave | {chave, valor} -> define.
 * Espelha exatamente a estrutura de _salvarPref/_removerPref do Jarvis.js (itens + atualizadoEm).
 */
function gerenciarPrefDono(args) {
  args = args || {};
  var email = String(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || '').trim().toLowerCase();
  if (!email) return { ok: false, erro: 'OWNER_EMAIL ausente' };
  var d = Firestore.getDoc('preferencias', email) || {};
  var itens = (d && d.itens) ? d.itens : {};
  var chave = String(args.chave || '').trim().slice(0, 40);
  if (!chave) return { ok: true, acao: 'inspecionar', email: email, itens: itens };
  if (args.valor === undefined || args.valor === null || String(args.valor) === '') {
    var existia = (chave in itens);
    delete itens[chave];
    Firestore.setDoc('preferencias', email, { itens: itens, atualizadoEm: Date.now() });
    return { ok: true, acao: 'remover', chave: chave, removido: existia, itens: itens };
  }
  itens[chave] = String(args.valor).slice(0, 300);
  Firestore.setDoc('preferencias', email, { itens: itens, atualizadoEm: Date.now() });
  return { ok: true, acao: 'definir', chave: chave, valor: itens[chave], itens: itens };
}

/**
 * L4 · DIAGNÓSTICO somente-leitura das conversas salvas do DONO (revisão caso a caso).
 * NÃO modifica nada. args {} → lista TODAS as conversas (MAIS ANTIGA primeiro): {id, titulo, criadoEm, atualizadoEm}.
 * args {id} → mensagens completas dessa conversa: {role, text, ts, anexo}. args {idx} → idx-ésima mais antiga (1-based).
 */
function diagConversas(args) {
  args = args || {};
  var email = String(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || '').trim().toLowerCase();
  var emailDoc = Firestore.getDoc('emails', email);
  var uid = (emailDoc && emailDoc.uid) ? emailDoc.uid : null;
  if (!uid) return { ok: false, erro: 'uid do dono não encontrado em emails/' + email };
  var base = 'usuarios/' + uid + '/conversas';

  var lista = Firestore.listDocs(base, 200).map(function (c) {
    var d = c.dados || {};
    return { id: c.id, titulo: d.titulo || '(sem título)', criadoEm: Number(d.criadoEm || d.atualizadoEm || 0), atualizadoEm: Number(d.atualizadoEm || 0) };
  });
  lista.sort(function (a, b) { return a.criadoEm - b.criadoEm; }); // MAIS ANTIGA primeiro

  var alvoId = args.id || null;
  if (!alvoId && args.idx) { var i = Number(args.idx) - 1; if (i >= 0 && i < lista.length) alvoId = lista[i].id; }
  if (!alvoId) return { ok: true, uid: uid, total: lista.length, conversas: lista };

  var meta = null;
  for (var k = 0; k < lista.length; k++) { if (lista[k].id === alvoId) { meta = lista[k]; break; } }
  var msgs = Firestore.listDocs(base + '/' + alvoId + '/mensagens', 1000).map(function (m) {
    var d = m.dados || {};
    return { role: d.role || '', text: String(d.text || ''), ts: Number(d.ts || 0), anexo: d.anexo || null };
  });
  msgs.sort(function (a, b) { return a.ts - b.ts; });
  return { ok: true, uid: uid, meta: meta, n: msgs.length, mensagens: msgs };
}

/* ===================== EXPLORADOR DE FIRESTORE (diag, somente-leitura) ===================== */
// Coleções-raiz que o app usa (levantadas do código). Subcoleções: usuarios/{uid}/conversas[/{cid}/mensagens].
var _FS_COLECOES_RAIZ = ['usuarios', 'emails', 'sessoes', 'telemetria_dispositivo', 'agente_eventos',
  'callbacks_interativos', 'feedback', 'preferencias', 'conversa_vetores', 'wiki_vetores', 'objetivos',
  'evals_log', 'registry_log'];

function _fsPreview(v) {
  if (v === null || v === undefined) return v;
  if (typeof v === 'string') return v.length > 80 ? v.slice(0, 80) + '…' : v;
  if (Array.isArray(v)) return '[array ' + v.length + ']';
  if (typeof v === 'object') return '{obj ' + Object.keys(v).length + ' campos}';
  return v;
}

/** Mapa do banco: para cada coleção-raiz, amostra de docs e primeiros ids. NÃO conta tudo (custo). */
function diagFsMapa() {
  var out = _FS_COLECOES_RAIZ.map(function (c) {
    try {
      var docs = Firestore.listDocs(c, 40);
      return { colecao: c, amostra: docs.length, atingiuTeto: docs.length >= 40, primeirosIds: docs.slice(0, 3).map(function (d) { return d.id; }) };
    } catch (e) { return { colecao: c, erro: String(e.message).slice(0, 80) }; }
  });
  return { database: 'firestore-gas', colecoes: out };
}

/** Lista docs de uma coleção/subcoleção (caminho completo p/ subcoleção). Retorna id + campos + preview. */
function diagFsListar(args) {
  args = args || {};
  var col = String(args.colecao || args.path || '').trim();
  if (!col) return { ok: false, erro: 'informe args.colecao (ex.: "emails" ou "usuarios/<uid>/conversas")' };
  var lim = Math.min(Number(args.limite) || 25, 300);
  try {
    var docs = Firestore.listDocs(col, lim);
    return { ok: true, colecao: col, total: docs.length, docs: docs.map(function (d) {
      var campos = Object.keys(d.dados || {});
      var prev = {}; campos.slice(0, 5).forEach(function (k) { prev[k] = _fsPreview(d.dados[k]); });
      return { id: d.id, campos: campos, preview: prev };
    }) };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/* ===================== ROTINAS COMPOSTAS (zero-LLM) =====================
 * Um comando → VÁRIAS ações no aparelho, em sequência. Determinístico (sem LLM = custo zero).
 * A ORDEM importa: quando a rotina fala, o "falar" vem ANTES de baixar/mutar o volume — senão o
 * áudio sai inaudível. Cada ação é tolerante a falha: se uma não vai, as outras seguem e o
 * resultado reporta ação por ação (útil porque o "naoperturbe" ainda depende de permissão no MIUI).
 */
var _ROTINAS = {
  cinema: {
    nome: 'Modo cinema',
    acoes: [ { acao: 'naoperturbe', estado: 'on' }, { acao: 'volume', nivel: 'mudo' }, { acao: 'brilho', nivel: 10 } ],
    resposta: 'Modo cinema ativado: não perturbe ligado, som no mudo e brilho baixo.'
  },
  cinema_off: {
    nome: 'Sair do modo cinema',
    acoes: [ { acao: 'naoperturbe', estado: 'off' }, { acao: 'volume', nivel: 'medio' }, { acao: 'brilho', nivel: 60 } ],
    resposta: 'Saindo do modo cinema: não perturbe desligado, som no médio e brilho normal.'
  },
  foco: {
    nome: 'Modo foco',
    acoes: [ { acao: 'naoperturbe', estado: 'on' }, { acao: 'volume', nivel: 'baixo' } ],
    resposta: 'Modo foco ativado: não perturbe ligado e som baixo.'
  },
  foco_off: {
    nome: 'Sair do modo foco',
    acoes: [ { acao: 'naoperturbe', estado: 'off' }, { acao: 'volume', nivel: 'medio' } ],
    resposta: 'Saindo do modo foco: não perturbe desligado e som no médio.'
  },
  boa_noite: {
    nome: 'Rotina boa noite',
    acoes: [ { acao: 'falar', texto: 'Boa noite, Bruno. Vou silenciar o aparelho e baixar o brilho. Seus alertas de ponto continuam armados.' },
             { acao: 'naoperturbe', estado: 'on' }, { acao: 'volume', nivel: 'baixo' }, { acao: 'brilho', nivel: 10 } ],
    resposta: 'Rotina de boa noite executada: avisei, liguei o não perturbe, baixei som e brilho.'
  },
  bom_dia: {
    nome: 'Rotina bom dia',
    acoes: [ { acao: 'brilho', nivel: 80 }, { acao: 'volume', nivel: 'medio' }, { acao: 'naoperturbe', estado: 'off' },
             { acao: 'falar', texto: 'Bom dia, Bruno! Aparelho liberado: som e brilho normais, não perturbe desligado.' } ],
    resposta: 'Rotina de bom dia executada: brilho e som normais, não perturbe desligado.'
  }
};

/** Executa uma rotina composta. opts {simular:true} não toca no aparelho (só relata o plano). */
function executarRotina(nome, opts) {
  opts = opts || {};
  var r = _ROTINAS[nome];
  if (!r) return { ok: false, erro: 'Rotina desconhecida: "' + nome + '".', disponiveis: Object.keys(_ROTINAS) };
  var resultados = [];
  r.acoes.forEach(function (a) {
    if (opts.simular === true) { resultados.push({ acao: a.acao, status: 'simulado' }); return; }
    try {
      var res = (typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) ? Jarvis.controlarDispositivo(a) : null;
      resultados.push({ acao: a.acao, status: (res && res.status) || 'sem_resposta', erro: (res && res.erro) || undefined });
    } catch (e) { resultados.push({ acao: a.acao, status: 'error', erro: e.message }); }
  });
  var okN = resultados.filter(function (x) { return x.status === 'success' || x.status === 'simulado'; }).length;
  try {
    if (opts.simular !== true && typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) {
      Jarvis.registrarEvento({ tool: 'rotina:' + nome, ms: 0, ok: okN === r.acoes.length,
        resumo: r.nome + ' — ' + okN + '/' + r.acoes.length + ' ações OK' });
    }
  } catch (eL) {}
  return { ok: okN > 0, rotina: nome, nome: r.nome, resposta: r.resposta,
           executadas: okN + '/' + r.acoes.length, resultados: resultados };
}

/** Texto livre → nome da rotina. Exige "modo/rotina" explícito para NÃO sequestrar saudações
 *  ("bom dia" solto continua sendo cumprimento, não rotina — mesma armadilha mention-vs-use). */
function _interpretarRotina(texto) {
  var s = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  var desliga = /desativ|deslig|sair|encerra|para o modo|fim do/.test(s);
  if (/modo\s+cinema/.test(s)) return desliga ? 'cinema_off' : 'cinema';
  // "sair do modo foco" LIGAVA o foco: só o cinema tinha versão de desligar (achado em 24/09).
  if (/modo\s+foco/.test(s)) return desliga ? 'foco_off' : 'foco';
  if (/\b(rotina|modo)\s+(de\s+)?boa\s+noite/.test(s)) return 'boa_noite';
  if (/\b(rotina|modo)\s+(de\s+)?bom\s+dia/.test(s)) return 'bom_dia';
  // Frases naturais. "boa noite"/"bom dia" SOZINHOS continuam fora de propósito (golden set):
  // cumprimento não pode silenciar o aparelho. Aqui a intenção de dormir/acordar é explícita.
  if (/^(jarvis\s+)?(vou|to indo|estou indo|hora de)\s+(dormir|deitar)\b/.test(s)) return 'boa_noite';
  if (/^(jarvis\s+)?(acordei|ja acordei|to acordado|estou acordado)\b/.test(s)) return 'bom_dia';
  return null;
}

/** Endpoint do painel (owner-gated) p/ os botões de rotina da guia Dispositivo. */
function executarRotinaUI(token, nome) {
  var s = getSessionUser(token);
  if (!s || !Jarvis._isOwner(s.email)) return { ok: false, erro: 'não autorizado' };
  return executarRotina(String(nome || ''));
}

/** Diag: lista as rotinas ou executa uma. args {nome, simular:false p/ valer de verdade}. */
function diagRotina(args) {
  args = args || {};
  if (!args.nome) {
    return { ok: true, rotinas: Object.keys(_ROTINAS).map(function (k) {
      return { chave: k, nome: _ROTINAS[k].nome, acoes: _ROTINAS[k].acoes.map(function (a) { return a.acao; }) }; }) };
  }
  return executarRotina(String(args.nome), { simular: args.simular !== false });
}

/* ===================== CURADORIA · COLETOR DE TEMAS (zero-LLM) =====================
 * Descobre SOBRE O QUE o dono se importa — sem lista hardcoded. A fonte é o segundo cérebro dele:
 * o que ele escreveu/ingeriu É o mapa dos interesses. Peça 1 de 4 da curadoria (temas → geração →
 * entrega contextual → feedback).
 *
 * ATALHO DE CUSTO: em vez de varrer o Drive, lê `wiki_vetores` (o índice semântico já existente),
 * que guarda `caminho` + `ord` por trecho. Uma consulta dá a LISTA de páginas E o PESO (quantos
 * trechos = quanto ele escreveu sobre aquilo) + a recência.
 *
 * Sinais e pesos:
 *  · categoria da pasta — concepts/use-cases valem mais que sources (escrita deliberada > material ingerido)
 *  · volume — nº de trechos daquela página
 *  · recência — mexido nos últimos 30 dias pesa mais
 *  · objetivos ATIVOS — o que ele está perseguindo agora entra no topo
 */
var _CUR_PESO_CATEGORIA = { 'concepts': 1.0, 'use-cases': 0.95, 'best-practices': 0.85, 'prompts': 0.7,
                            'entities': 0.7, 'skills': 0.5, 'sources': 0.4, 'raw': 0.2, '(raiz)': 0.6 };

// EXTRAS do coletor: arquivos de config de agente/repositório que o `ehMetaArquivoWiki` canônico
// (Semantica.js) ainda não cobre. A lista compartilhada mora LÁ — aqui só o que é específico da
// curadoria, para as duas não divergirem.
var _CUR_META_EXTRA = /^(gemini|claude|agents?|indice|sumario|sumário|todo|licen[cç]a|license|_.*)$/i;

function _curEhMeta(arquivo) {
  var base = String(arquivo || '').replace(/\.md$/i, '').trim();
  if (typeof ehMetaArquivoWiki === 'function' && ehMetaArquivoWiki(base + '.md')) return true;
  return _CUR_META_EXTRA.test(base);
}

/** "concepts/rag-memoria-cumulativa.md" → {categoria:'concepts', tema:'rag memoria cumulativa'} */
function _curCaminhoParaTema(caminho) {
  var partes = String(caminho || '').split('/');
  var arquivo = partes.pop() || '';
  var categoria = partes.length ? partes[partes.length - 1] : '(raiz)';
  var base = arquivo.replace(/\.md$/i, '')
    .replace(/^\d{4}-\d{2}-\d{2}[_-]?/, '')       // tira prefixo de data das páginas de fonte
    .replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return { categoria: categoria, tema: base, meta: _curEhMeta(arquivo) };
}

/** Coleta e RANQUEIA os temas do segundo cérebro + objetivos ativos. args {limite, semCache}. */
function coletarTemas(args) {
  args = args || {};
  var limite = Math.min(Number(args.limite) || 20, 60);
  var p = PropertiesService.getScriptProperties();

  // cache de 12h (o mapa de interesses não muda de hora em hora)
  if (args.semCache !== true) {
    try {
      var ts = Number(p.getProperty('CURADORIA_TEMAS_TS') || 0);
      if (ts && (Date.now() - ts) < 12 * 3600000) {
        var cache = JSON.parse(p.getProperty('CURADORIA_TEMAS') || '[]');
        if (cache.length) return { ok: true, deCache: true, geradoEm: new Date(ts).toISOString(),
                                   total: cache.length, temas: cache.slice(0, limite) };
      }
    } catch (e) {}
  }

  var agora = Date.now(), porCaminho = {};
  try {
    var docs = Firestore.listDocs('wiki_vetores', 1000);
    (docs || []).forEach(function (d) {
      var dd = d.dados || {};
      var c = String(dd.caminho || '');
      if (!c) return;
      if (!porCaminho[c]) porCaminho[c] = { trechos: 0, atualizadoEm: 0 };
      porCaminho[c].trechos++;
      var at = Number(dd.atualizadoEm || 0);
      if (at > porCaminho[c].atualizadoEm) porCaminho[c].atualizadoEm = at;
    });
  } catch (eV) { return { ok: false, erro: 'Falha ao ler wiki_vetores: ' + eV.message }; }

  var descartados = 0;
  var pesosFb = _curPesosLer();          // multiplicadores aprendidos pelo 👍/👎 (lidos 1x)
  var temas = Object.keys(porCaminho).map(function (c) {
    var info = porCaminho[c], meta = _curCaminhoParaTema(c);
    if (meta.meta || !meta.tema) { descartados++; return null; }
    var pesoCat = _CUR_PESO_CATEGORIA[meta.categoria] !== undefined ? _CUR_PESO_CATEGORIA[meta.categoria] : 0.5;
    var vol = Math.min(info.trechos / 5, 1);                                  // satura em 5 trechos
    var dias = info.atualizadoEm ? (agora - info.atualizadoEm) / 86400000 : 999;
    var rec = dias <= 30 ? (1 - dias / 60) : 0;                               // até +0,5 p/ recém-mexido
    var fb = _curFatorFeedback(pesosFb, meta.categoria, c);
    return { tema: meta.tema, categoria: meta.categoria, caminho: c, trechos: info.trechos,
             diasSemMexer: Math.round(dias), fonte: 'segundo-cerebro', feedback: Number(fb.toFixed(2)),
             peso: Number((pesoCat * (0.5 + 0.5 * vol) * (1 + rec) * fb).toFixed(3)) };
  }).filter(function (t) { return t; });

  // Objetivos ATIVOS entram no topo — é o que ele está perseguindo AGORA.
  try {
    var objs = Firestore.listDocs('objetivos', 50) || [];
    objs.forEach(function (o) {
      var d = o.dados || {};
      if (String(d.status || '') === 'concluido') return;
      var txt = String(d.objetivo || '').trim();
      if (!txt) return;
      var fbO = _curFatorFeedback(pesosFb, 'objetivo', 'objetivos/' + o.id);
      temas.push({ tema: txt.substring(0, 90), categoria: 'objetivo', caminho: 'objetivos/' + o.id,
                   trechos: 0, diasSemMexer: d.atualizadoEm ? Math.round((agora - Number(d.atualizadoEm)) / 86400000) : null,
                   fonte: 'objetivo-ativo', feedback: Number(fbO.toFixed(2)),
                   peso: Number((1.6 * fbO).toFixed(3)) });
    });
  } catch (eO) {}

  temas.sort(function (a, b) { return b.peso - a.peso; });
  try {
    p.setProperty('CURADORIA_TEMAS', JSON.stringify(temas.slice(0, 60)));
    p.setProperty('CURADORIA_TEMAS_TS', String(agora));
  } catch (eP) {}
  return { ok: true, deCache: false, total: temas.length, descartadosMeta: descartados, temas: temas.slice(0, limite),
           resumoPorCategoria: temas.reduce(function (acc, t) { acc[t.categoria] = (acc[t.categoria] || 0) + 1; return acc; }, {}) };
}

/** Sorteia O TEMA DO DIA. args {semRegistrar}.
 * Pegar sempre "o topo" faria o Jarvis repetir a mesma categoria pra sempre (o ranking empata muito:
 * o segundo cérebro foi indexado de uma vez, então recência não separa nada). Sorteio PONDERADO pelo
 * peso mantém a preferência pelo que importa e ainda gira o assunto; o histórico dos 15 últimos
 * bloqueia repetição, e a categoria do último bloqueia dois dias seguidos no mesmo balde. */
function sortearTema(args) {
  args = args || {};
  var col = coletarTemas({ limite: 60 });
  if (!col.ok) return col;
  var p = PropertiesService.getScriptProperties();
  var hist = [];
  try { hist = JSON.parse(p.getProperty('CURADORIA_HISTORICO') || '[]'); } catch (e) {}
  var recentes = hist.slice(0, 15).map(function (h) { return h.caminho; });
  var ultimaCat = hist.length ? hist[0].categoria : null;

  var pool = col.temas.filter(function (t) { return recentes.indexOf(t.caminho) === -1; });
  if (!pool.length) pool = col.temas;                                    // esgotou: recomeça o ciclo
  var variado = pool.filter(function (t) { return t.categoria !== ultimaCat; });
  if (variado.length >= 3) pool = variado;                               // só varia se sobrar escolha

  var soma = pool.reduce(function (s, t) { return s + t.peso; }, 0);
  var r = Math.random() * soma, escolhido = pool[pool.length - 1];
  for (var i = 0; i < pool.length; i++) { r -= pool[i].peso; if (r <= 0) { escolhido = pool[i]; break; } }

  if (args.semRegistrar !== true) {
    hist.unshift({ caminho: escolhido.caminho, categoria: escolhido.categoria, em: Date.now() });
    try { p.setProperty('CURADORIA_HISTORICO', JSON.stringify(hist.slice(0, 30))); } catch (e2) {}
  }
  return { ok: true, tema: escolhido, candidatos: pool.length, totalTemas: col.total,
           evitadosPorRepeticao: col.temas.length - pool.length };
}

/** Diag do coletor: {limite, semCache} | {sortear:true} | {historico:true} | {limparHistorico:true}. */
function diagTemas(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.limparHistorico) { p.deleteProperty('CURADORIA_HISTORICO'); return { ok: true, limpo: true }; }
  if (args.historico) { var h = []; try { h = JSON.parse(p.getProperty('CURADORIA_HISTORICO') || '[]'); } catch (e) {} return { ok: true, historico: h }; }
  if (args.sortear) return sortearTema(args);
  return coletarTemas(args);
}

/* ===================== INSIGHT DIÁRIO (curadoria) =====================
 * UMA chamada de LLM por dia. O tema sai do `sortearTema()` (o mundo dele, não a internet); o
 * contexto sai do que ELE JÁ ESCREVEU sobre aquilo (busca semântica na wiki). Sem esse contexto o
 * modelo devolveria um artigo genérico de blog — com ele, devolve algo em cima das notas dele.
 *
 * O insight NÃO é falado aqui. Ele fica PENDENTE; a entrega (próxima fatia) decide quando vale
 * interromper. Separar geração de entrega é o que permite gerar de madrugada e entregar quando ele
 * chegar em casa — e o que impede o job de virar mais uma notificação no meio do turno.
 */
var _INS_KEY = 'CURADORIA_INSIGHT';        // insight pendente/último (objeto)
var _INS_DIA = 'CURADORIA_INSIGHT_DIA';    // 'YYYY-MM-DD' do último gerado (teto de 1/dia)

function _insHoje() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Sao_Paulo', 'yyyy-MM-dd');
}

function _insSlug(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')   // escape explicito (range literal fica invisivel no fonte)
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 60) || 'insight';
}

// HOMÓGLIFOS: o modelo às vezes solta letra CIRÍLICA/GREGA no lugar da latina idêntica ("Versiоnamento"
// com о U+043E). Passa despercebido na tela, mas quebra busca, dedup e slug (vira hífen no nome do
// arquivo). Troca pelo latino equivalente e remove os invisíveis. NÃO toca em acento português.
var _INS_HOMO_DE = 'аеорсухіѕј' +
                   'АВЕКМНОРСТУХЅІЈ' +
                   'ονρ' +
                   'ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ';
var _INS_HOMO_PARA = 'aeopcyxisj' +
                     'ABEKMHOPCTYXSIJ' +
                     'ovp' +
                     'ABEZHIKMNOPTYX';

function _insLimpar(s) {
  var t = String(s || '')
    .replace(/[\u200b-\u200d\ufeff]/g, '')     // zero-width
    .replace(/\u00a0/g, ' ');                  // NBSP
  var saida = '';
  for (var i = 0; i < t.length; i++) {
    var idx = _INS_HOMO_DE.indexOf(t.charAt(i));
    saida += (idx === -1) ? t.charAt(i) : _INS_HOMO_PARA.charAt(idx);
  }
  return saida.trim();
}

/** Trechos que o dono já escreveu sobre o tema — o insight tem que nascer daqui. */
function _insContexto(tema) {
  var trechos = [];
  try {
    var res = (typeof Semantica !== 'undefined' && Semantica.buscar) ? (Semantica.buscar(tema, 5) || []) : [];
    res.forEach(function (r) {
      var t = String(r.texto || r.trecho || '').trim();
      if (t) trechos.push({ de: String(r.caminho || r.pagina || '?'), texto: t.substring(0, 900) });
    });
  } catch (e) { Logger.log('[Insight] contexto: ' + e.message); }
  return trechos;
}

var _INS_SYS =
  'Você é o Jarvis, assistente pessoal do Bruno — desenvolvedor solo que construiu dois sistemas em ' +
  'Google Apps Script: o JARVIS (este assistente: voz, automação do Android, RAG, agentes) e o SGT — ' +
  'Sistema de Gerenciamento de Transportes (ERP de transportadora: CT-e, motoristas, programação, chat com IA).\n' +
  'Tarefa: a partir do TEMA e dos TRECHOS DAS NOTAS DELE, devolva UMA ideia que valha o tempo dele.\n' +
  'Regras:\n' +
  '· Parta do que ele JÁ escreveu. Não repita nem resuma as notas — avance a partir delas.\n' +
  '· UMA ideia só, concreta e aplicável ao Jarvis ou ao SGT. Nada de lista de possibilidades.\n' +
  '· Se a ideia não puder virar algo que ele faça nesta semana, escolha outro ângulo do mesmo tema.\n' +
  '· Sem elogio, sem introdução, sem "que tal". Vá direto.\n' +
  '· ANTES de propor, confira o INVENTÁRIO DE FERRAMENTAS JÁ IMPLEMENTADAS (se vier no prompt). Se a ' +
  'ideia já existe implementada lá, NÃO a proponha como novidade — ou fale do que FALTA além do que já ' +
  'existe, ou escolha outro ângulo do mesmo tema. Proponha do zero algo já pronto é o pior tipo de erro aqui.\n' +
  '· `insight` será FALADO em voz alta: no máximo 45 palavras, português coloquial, sem markdown.\n' +
  // Em 25/09 a ideia saiu "O Bruno pode criar um sistema..." — falado PARA ele, soava como sobre outro.
  '· Fale DIRETAMENTE com ele, em segunda pessoa ("você pode…", "crie…"). NUNCA "o Bruno", "ele" ou "o usuário".\n' +
  'Responda SÓ com JSON: {"titulo","insight","porque","acao"} — `porque` = por que isso importa pra ' +
  'ele agora (1 frase); `acao` = o primeiro passo concreto (1 frase, começando com verbo).';

// Fonte de verdade do que JÁ EXISTE nos dois projetos (Jarvis + SGT) — gerada a partir do CÓDIGO
// real, não da wiki. O GAS não tem acesso ao disco local, então esta página é publicada por fora
// (Claude, com acesso aos .js reais) e o insight diário só a LÊ. Cache de 6h: evita reler a wiki
// toda vez que o job roda, e a lista muda pouco (só quando ferramentas novas entram nos projetos).
var _INS_INVENTARIO_CAMINHO = 'inventario-ferramentas.md';
function _insInventarioFerramentas() {
  var ck = 'ins_inventario_v1';
  try {
    var cache = CacheService.getScriptCache();
    var hit = cache.get(ck);
    if (hit !== null) return hit;
  } catch (e) {}
  var texto = '';
  try {
    var pag = WikiMemoryService.lerWiki(_INS_INVENTARIO_CAMINHO);
    texto = String((pag && (pag.conteudo || pag.texto)) || pag || '');
  } catch (eR) {}
  try { CacheService.getScriptCache().put(ck, texto, 21600); } catch (e2) {}  // 6h
  return texto;
}

/** Publica/atualiza inventario-ferramentas.md na wiki (Drive). args {conteudo} obrigatorio.
 *  Fonte de verdade vem de FORA do GAS (Claude lendo o código real) — este diag só grava o que
 *  já foi extraído. Limpa o cache de 6h para o próximo insight já ler a versão nova.
 */
function diagPublicarInventarioFerramentas(args) {
  args = args || {};
  var conteudo = String(args.conteudo || '');
  if (!conteudo || conteudo.length < 100) return { ok: false, erro: 'args.conteudo vazio ou curto demais' };
  try {
    var r = WikiMemoryService.escreverWiki(_INS_INVENTARIO_CAMINHO, conteudo);
    try { CacheService.getScriptCache().remove('ins_inventario_v1'); } catch (eC) {}
    return { ok: r.status === 'success', resultado: r, tamanho: conteudo.length };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** Gera o insight do dia. args {forcar, tema, semSalvar}. */
function gerarInsightDiario(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  var hoje = _insHoje();

  if (!args.forcar && p.getProperty(_INS_DIA) === hoje) {
    return { ok: true, pulado: 'ja-gerado-hoje', dia: hoje, insight: _insightAtual() };
  }

  var lock = LockService.getScriptLock();
  try { if (!lock.tryLock(10000)) return { ok: false, erro: 'outro job de insight em execução' }; }
  catch (eL) {}

  try {
    var tema;
    if (args.tema) {
      tema = { tema: String(args.tema), categoria: 'manual', caminho: 'manual/' + _insSlug(args.tema), peso: 1 };
    } else {
      var s = sortearTema({});
      if (!s.ok) return s;
      tema = s.tema;
    }

    var ctx = _insContexto(tema.tema);
    if (!ctx.length && tema.caminho && /\.md$/i.test(tema.caminho)) {
      // A busca semântica pode falhar (quota de embeddings). Cai para a página inteira.
      try {
        var pag = WikiMemoryService.lerWiki(tema.caminho);
        var corpo = String((pag && (pag.conteudo || pag.texto)) || pag || '');
        if (corpo && corpo.length > 40) ctx.push({ de: tema.caminho, texto: corpo.substring(0, 3000) });
      } catch (eR) {}
    }
    if (!ctx.length) return { ok: false, erro: 'sem contexto para o tema "' + tema.tema + '" (wiki vazia ou busca indisponível)' };

    var _inv = _insInventarioFerramentas();
    var prompt = 'TEMA: ' + tema.tema + '  (pasta: ' + tema.categoria + ')\n\n' +
      'TRECHOS DAS NOTAS DELE:\n' +
      ctx.map(function (c, i) { return (i + 1) + ') [' + c.de + ']\n' + c.texto; }).join('\n\n') +
      (_inv ? '\n\nINVENTÁRIO DE FERRAMENTAS JÁ IMPLEMENTADAS (código real — confira antes de propor):\n' + _inv.substring(0, 40000) : '');

    var r = Gemini.gerar({
      systemInstruction: { parts: [{ text: _INS_SYS }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.85, responseMimeType: 'application/json' },
      _thinking: 'low'
    });

    var bruto = '';
    try { bruto = r.json.candidates[0].content.parts.map(function (x) { return x.text || ''; }).join(''); } catch (eT) {}
    var obj = null;
    try { obj = JSON.parse(bruto); } catch (eJ) {
      var m = bruto.match(/\{[\s\S]*\}/);
      if (m) { try { obj = JSON.parse(m[0]); } catch (eJ2) {} }
    }
    if (!obj || !obj.insight) return { ok: false, erro: 'resposta não-JSON do modelo', bruto: String(bruto).substring(0, 300) };

    var insight = {
      id: Utilities.getUuid().split('-')[0],
      dia: hoje, criadoEm: Date.now(),
      tema: tema.tema, categoria: tema.categoria, caminhoTema: tema.caminho,
      titulo: _insLimpar(obj.titulo || tema.tema),
      insight: _insLimpar(obj.insight),
      porque: _insLimpar(obj.porque),
      acao: _insLimpar(obj.acao),
      fontes: ctx.map(function (c) { return c.de; }).filter(function (v, i, a) { return a.indexOf(v) === i; }),
      modelo: r.model, tier: r.tier,
      status: 'pendente', feedback: null, entregueEm: null
    };

    if (args.semSalvar !== true) {
      insight.wiki = _insArquivar(insight);
      try { p.setProperty(_INS_KEY, JSON.stringify(insight)); p.setProperty(_INS_DIA, hoje); } catch (eP) {}
    }
    return { ok: true, insight: insight };
  } catch (e) {
    return { ok: false, erro: e.message };
  } finally {
    try { lock.releaseLock(); } catch (eU) {}
  }
}

/** Arquiva no segundo cérebro. O valor da curadoria é cumulativo: em um ano são ~365 páginas
 *  ligadas às notas de origem — e o próprio índice semântico passa a indexá-las. */
function _insArquivar(ins) {
  try {
    var caminho = 'insights/' + ins.dia + '-' + _insSlug(ins.titulo) + '.md';
    var md = '# ' + ins.titulo + '\n\n' +
      '> Insight gerado pelo Jarvis em ' + ins.dia + ' · tema: **' + ins.tema + '** (' + ins.categoria + ')\n\n' +
      ins.insight + '\n\n' +
      (ins.porque ? '**Por que agora:** ' + ins.porque + '\n\n' : '') +
      (ins.acao ? '**Primeiro passo:** ' + ins.acao + '\n\n' : '') +
      '---\n\nBaseado em:\n' + ins.fontes.map(function (f) { return '- ' + f; }).join('\n') + '\n';
    WikiMemoryService.escreverWiki(caminho, md);
    return caminho;
  } catch (e) { Logger.log('[Insight] arquivar: ' + e.message); return null; }
}

function _insightAtual() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(_INS_KEY) || 'null'); }
  catch (e) { return null; }
}

/** O insight ainda NÃO entregue (usado pela camada de entrega). */
function insightPendente() {
  var i = _insightAtual();
  return (i && i.status === 'pendente') ? i : null;
}

/** Marca como entregue (chamado pela camada de entrega). */
function marcarInsightEntregue(canal) {
  var i = _insightAtual(); if (!i) return null;
  i.status = 'entregue'; i.entregueEm = Date.now(); i.canal = canal || '?';
  try { PropertiesService.getScriptProperties().setProperty(_INS_KEY, JSON.stringify(i)); } catch (e) {}
  try { CacheService.getScriptCache().put('INS_FEEDBACK_ABERTO', i.id, 1800); } catch (e2) {}  // 30 min
  return i;
}

/* ===================== FEEDBACK 👍/👎 DA CURADORIA =====================
 * O coletor sabe SOBRE O QUE ele escreveu — não sabe o que ele quer OUVIR. O voto é o único
 * sinal que separa as duas coisas. Ajusta DOIS níveis:
 *   · CATEGORIA — aprende rápido (poucos baldes, muito sinal por voto): "prompts nunca rende".
 *   · TEMA      — impede insistir num assunto específico que já deu errado.
 * Multiplicativo e LIMITADO a [0,25 … 3]: um dia ruim não mata uma categoria para sempre, e um
 * elogio não faz o Jarvis falar do mesmo assunto pelo resto do ano. Um 👎 também joga o tema no
 * histórico de sorteio, tirando-o do páreo pelas próximas 15 rodadas.
 */
var _CUR_PESOS = 'CURADORIA_PESOS';
var _FB_MIN = 0.25, _FB_MAX = 3.0;
// O voto é sobre UM insight. Atribuí-lo inteiro à categoria generaliza demais a partir de n=1:
// no teste, um 👎 sozinho varreu as 65 páginas de `concepts` do topo. Então o TEMA leva o golpe
// cheio (é o que ele rejeitou) e a CATEGORIA se move devagar, precisando de votos repetidos e
// consistentes para mudar de patamar (~5 votos no mesmo sentido para chegar a 0,5×).
var _FB_UP = 1.35, _FB_DOWN = 0.6;            // tema
var _FB_UP_CAT = 1.12, _FB_DOWN_CAT = 0.88;   // categoria

function _curPesosLer() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(_CUR_PESOS) || '{}') || {}; }
  catch (e) { return {}; }
}
function _curLimitar(v) { return Math.max(_FB_MIN, Math.min(_FB_MAX, Number(v) || 1)); }

/** Multiplicador aprendido de um tema (categoria × tema). `pesos` vem pronto p/ não reler a property. */
function _curFatorFeedback(pesos, categoria, caminho) {
  var pc = Number(pesos['cat:' + categoria]);   if (!isFinite(pc) || pc <= 0) pc = 1;
  var pt = Number(pesos['tema:' + caminho]);    if (!isFinite(pt) || pt <= 0) pt = 1;
  return pc * pt;
}

/** Registra o voto no ÚLTIMO insight entregue. args {voto:'up'|'down'}. */
function registrarFeedbackInsight(args) {
  args = args || {};
  var v = String(args.voto || '').toLowerCase().trim();
  var up   = /^(up|\+|1|s|sim|gostei|bom|boa|otim|util|excelente|massa|top)/.test(v);
  var down = /^(down|-|0|n|nao|ruim|inutil|pessim|fraco|obvio|irrelevante)/.test(v);
  if (!up && !down) return { ok: false, erro: 'voto inválido — use up ou down' };

  var ins = _insightAtual();
  if (!ins) return { ok: false, erro: 'nenhum insight para avaliar' };
  if (ins.status !== 'entregue') return { ok: false, erro: 'o insight ainda não foi entregue' };
  if (ins.feedback) return { ok: false, erro: 'esse insight já foi avaliado', feedback: ins.feedback };

  var p = PropertiesService.getScriptProperties();
  var pesos = _curPesosLer();
  var kCat = 'cat:' + ins.categoria, kTema = 'tema:' + ins.caminhoTema;
  pesos[kCat]  = _curLimitar((Number(pesos[kCat])  || 1) * (up ? _FB_UP_CAT : _FB_DOWN_CAT));
  pesos[kTema] = _curLimitar((Number(pesos[kTema]) || 1) * (up ? _FB_UP     : _FB_DOWN));
  try { p.setProperty(_CUR_PESOS, JSON.stringify(pesos)); } catch (e) {}

  ins.feedback = up ? 'up' : 'down';
  ins.feedbackEm = Date.now();
  try { p.setProperty(_INS_KEY, JSON.stringify(ins)); } catch (e2) {}
  try { p.deleteProperty('CURADORIA_TEMAS_TS'); } catch (e3) {}   // pesos mudaram → ranking obsoleto
  try { CacheService.getScriptCache().remove('INS_FEEDBACK_ABERTO'); } catch (e4) {}

  // 👎: além do peso, tira este tema do sorteio pelas próximas rodadas.
  if (!up) {
    try {
      var hist = JSON.parse(p.getProperty('CURADORIA_HISTORICO') || '[]');
      hist.unshift({ caminho: ins.caminhoTema, categoria: ins.categoria, em: Date.now(), via: 'feedback' });
      p.setProperty('CURADORIA_HISTORICO', JSON.stringify(hist.slice(0, 30)));
    } catch (e5) {}
  }
  return { ok: true, voto: ins.feedback, tema: ins.tema, categoria: ins.categoria,
           pesoCategoria: pesos[kCat], pesoTema: pesos[kTema] };
}

/** Há um insight entregue esperando voto? (janela de 30 min p/ aceitar "gostei" sozinho) */
function _insFeedbackAberto() {
  var ins = _insightAtual();
  if (!ins || ins.status !== 'entregue' || ins.feedback) return null;
  return ins;
}
function _insDentroDaJanelaFeedback() {
  try { return CacheService.getScriptCache().get('INS_FEEDBACK_ABERTO') === (_insightAtual() || {}).id; }
  catch (e) { return false; }
}

/** Diag: {} estado · {voto} vota · {limparPesos:true}. */
function diagFeedbackCuradoria(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.limparPesos) { p.deleteProperty(_CUR_PESOS); p.deleteProperty('CURADORIA_TEMAS_TS'); return { ok: true, limpo: true }; }
  if (args.voto) return registrarFeedbackInsight(args);
  var ins = _insightAtual() || {};
  return { ok: true, pesos: _curPesosLer(), aguardandoVoto: !!_insFeedbackAberto(),
           janelaAberta: _insDentroDaJanelaFeedback(),
           ultimoInsight: { id: ins.id, tema: ins.tema, categoria: ins.categoria,
                            status: ins.status, feedback: ins.feedback || null } };
}

/* ── ENTREGA CONTEXTUAL ────────────────────────────────────────────────────────────────
 * Gerar é barato; INTERROMPER é caro. A entrega não segue a transição "chegou em casa": no turno
 * da tarde (14:00–23:00) ele chega em casa ~23:40, dentro do silêncio noturno — a oferta nunca
 * sairia. O que vale é o ESTADO: em casa + fora do turno. No turno da tarde isso é a manhã dele;
 * no da manhã, a noite. Avaliado a cada telemetria (15 min), não só na transição.
 *
 * E é OFERTA, não despejo: "tenho uma ideia sobre X, quer ouvir?". Se ele ignorar, custou 7
 * palavras; o insight continua pendente para o próximo dia. O "não" é sinal de feedback.
 */
var _INS_OFERTA = 'insight_oferta';   // chave de cache da oferta aguardando resposta

/** Fora do expediente? Deriva dos alertas de ponto (mesma fonte do briefing) — não hardcoda turno. */
function _insForaDoTurno() {
  try {
    if (typeof AlertasVoz === 'undefined' || !AlertasVoz.listar) return true;
    var agora = new Date(), dow = agora.getDay(), min = agora.getHours() * 60 + agora.getMinutes();
    var pts = AlertasVoz.listar().filter(function (a) {
      if (a.tag !== 'ponto') return false;
      var dias = Array.isArray(a.dias) ? a.dias : String(a.dias || '').split(',').map(Number);
      return dias.indexOf(dow) !== -1;
    }).map(function (a) { return Number(a.hora) * 60 + Number(a.minuto || 0); })
      .sort(function (x, y) { return x - y; });
    if (!pts.length) return true;                       // sem ponto hoje (fim de semana) = livre
    return min < pts[0] || min > pts[pts.length - 1];
  } catch (e) { return true; }
}

/** Presença atual, lida do snapshot da máquina de transições (fonte única). */
function _insLocalAtual() {
  try {
    var s = JSON.parse(PropertiesService.getScriptProperties().getProperty('PROATIVO_SNAPSHOT') || '{}');
    return s.local || 'desconhecido';
  } catch (e) { return 'desconhecido'; }
}

/** Decide se OFERECE o insight agora. args {local, simular}. */
function _avaliarEntregaInsight(local, opts) {
  opts = opts || {};
  // 18/12/2026: o dono pediu para o Jarvis parar de oferecer ideias ao chegar em casa. A oferta
  // saía no mesmo minuto da chegada (15, 16 e 18/12) e voltava a cada "entrou" repetido da cerca
  // (re-registro do app). A ideia continua sendo gerada e sai quando ele PEDE ("qual a ideia de
  // hoje?"). INSIGHT_OFERTA_VOZ=sim (via config_fala) volta a oferecer sozinho.
  var ofertaLigada = String(PropertiesService.getScriptProperties().getProperty('INSIGHT_OFERTA_VOZ') || 'nao').toLowerCase() === 'sim';
  if (!ofertaLigada && !opts.forcar) return { ofereceu: false, motivo: 'oferta por voz desligada (INSIGHT_OFERTA_VOZ)' };
  var ins = insightPendente();
  if (!ins) return { ofereceu: false, motivo: 'sem insight pendente' };
  if (local !== 'casa') return { ofereceu: false, motivo: 'não está em casa (' + local + ')' };
  if (!_insForaDoTurno()) return { ofereceu: false, motivo: 'dentro do expediente' };

  var texto = 'Bruno, tenho uma ideia sobre ' + ins.tema + '. Quer ouvir?';
  // cooldown longo: no máximo 1 oferta a cada 8h, e o orçamento diário de interrupções ainda manda.
  var r = _falarProativo(_INS_OFERTA, texto, { cooldownMin: 480, simular: opts.simular });
  if (r.falou !== true && r.falou !== 'simulado') {
    return { ofereceu: false, motivo: r.bloqueado || 'falha ao falar' };
  }
  if (!opts.simular) {
    try { CacheService.getScriptCache().put('INS_OFERTA_ID', ins.id, 1200); } catch (e) {}  // 20 min
  }
  return { ofereceu: true, texto: texto, insightId: ins.id };
}

/** Há uma oferta aguardando "sim"? */
function _insOfertaAberta() {
  try {
    var id = CacheService.getScriptCache().get('INS_OFERTA_ID');
    if (!id) return null;
    var ins = _insightAtual();
    return (ins && ins.id === id && ins.status === 'pendente') ? ins : null;
  } catch (e) { return null; }
}

/** Responde ao "sim"/"não" da oferta. Devolve a fala, ou null se não havia oferta aberta. */
function _responderOfertaInsight(aceitou) {
  var ins = _insOfertaAberta();
  if (!ins) return null;
  try { CacheService.getScriptCache().remove('INS_OFERTA_ID'); } catch (e) {}
  if (!aceitou) {
    // "não" agora ≠ ideia ruim. Continua pendente; só não insiste hoje.
    return 'Sem problema. Guardei para depois.';
  }
  marcarInsightEntregue('voz');
  return _insSegundaPessoa(ins.insight + (ins.acao ? ' Primeiro passo: ' + ins.acao : ''));
}

/* A ideia é FALADA para o Bruno, e saía em terceira pessoa ("O Bruno pode criar...", 25/09). O prompt já
 * pede segunda pessoa; isto cobre as ideias geradas antes da regra, que ficam guardadas. Só o sujeito da
 * frase — trocar todo "Bruno" estragaria "do Bruno"/"ao Bruno" no meio do texto. */
function _insSegundaPessoa(txt) {
  return String(txt || '').replace(/(^|[.!?]\s+)(o\s+)?Bruno\s+(pode|poderia|deve|deveria|precisa|consegue|conseguiria|tem|teria|vai|quer)\b/gi,
    function (m, ini, o, verbo) { return ini + 'Você ' + verbo.toLowerCase(); });
}

/** Diag da entrega: {} decisão agora | {simular:false} entrega de verdade | {responder:'sim'|'nao'}. */
function diagEntregaInsight(args) {
  args = args || {};
  if (args.responder) {
    var fala = _responderOfertaInsight(/^(s|sim|quero|manda|pode)/i.test(String(args.responder)));
    return { ok: true, tinhaOferta: fala !== null, fala: fala };
  }
  var local = args.local || _insLocalAtual();
  return { ok: true, local: local, foraDoTurno: _insForaDoTurno(),
           pendente: !!insightPendente(), ofertaAberta: !!_insOfertaAberta(),
           decisao: _avaliarEntregaInsight(local, { simular: args.simular !== false }) };
}

/** Handler do gatilho diário. */
function jobInsightDiario() {
  try { if (typeof Heartbeat !== 'undefined' && Heartbeat.bater) Heartbeat.bater('insight'); } catch (e) {}
  var r = gerarInsightDiario({});
  Logger.log('[Insight] ' + JSON.stringify(r).substring(0, 400));
  return r;
}

/** Liga/desliga o gatilho diário. args {hora (0-23, padrão 5), desligar}. */
function configurarInsightDiario(args) {
  args = args || {};
  var removidos = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'jobInsightDiario') { try { ScriptApp.deleteTrigger(t); removidos++; } catch (e) {} }
  });
  if (args.desligar) return { ok: true, ligado: false, removidos: removidos };
  var hora = Math.min(Math.max(Number(args.hora !== undefined ? args.hora : 5), 0), 23);
  ScriptApp.newTrigger('jobInsightDiario').timeBased().everyDays(1).atHour(hora).create();
  try { PropertiesService.getScriptProperties().setProperty('CURADORIA_HORA', String(hora)); } catch (e) {}
  return { ok: true, ligado: true, hora: hora, removidos: removidos };
}

/** Diag: {} status | {gerar:true[,forcar,tema]} | {limpar:true}. */
function diagInsight(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.limpar) { p.deleteProperty(_INS_KEY); p.deleteProperty(_INS_DIA); return { ok: true, limpo: true }; }
  if (args.gerar) return gerarInsightDiario(args);
  var trigs = [];
  try {
    trigs = ScriptApp.getProjectTriggers()
      .filter(function (t) { return t.getHandlerFunction() === 'jobInsightDiario'; })
      .map(function (t) { return t.getHandlerFunction(); });
  } catch (e) {}
  return { ok: true, dia: p.getProperty(_INS_DIA) || null, hoje: _insHoje(),
           horaConfigurada: p.getProperty('CURADORIA_HORA') || null,
           gatilhoAtivo: trigs.length > 0, atual: _insightAtual() };
}


/* ===================== NOTIFICAÇÕES DO CELULAR (percepção) =====================
 * A macro "Jarvis Notificações Premium" JÁ escuta as notificações do aparelho — o gatilho
 * NotificationTrigger funciona e está filtrado por app. O que faltava não era capacidade, era
 * DESTINO: ela chamava action=falar, então o Jarvis falava e esquecia. Aqui ele passa a LEMBRAR,
 * e com isso responde "o que eu perdi?" e ganha um gatilho proativo com conteúdo de verdade.
 *
 * Princípios (notificação é volume alto e conteúdo sensível):
 *   · a macro filtra por app NO APARELHO; NOTIF_APPS é uma 2ª barreira no servidor (opcional)
 *   · retenção curta e teto diário — isto não é um arquivo permanente da vida dele
 *   · PERCEBER ≠ FALAR: por padrão só guarda; falar exige falar=1 (ou app em NOTIF_FALAR_APPS)
 */
var _NOTIF_COL = 'notificacoes';
var _NOTIF_RETENCAO_DIAS = 7;
var _NOTIF_MAX_DIA = 200;

function _notifTxt(v) {
  var t = String(v === undefined || v === null ? '' : v).trim();
  // Magic text não substituído chega literalmente como "{not_ticker}" — já nos mordeu na telemetria.
  if (/^\{[a-z_]+\}$/i.test(t)) return '';
  return t.replace(/\s+/g, ' ').substring(0, 400);
}

/* O QUE UMA NOTIFICAÇÃO FALA — fonte única para os quatro caminhos que falam notificação
 * (registro direto, regra, triagem JEV e escalonamento). Antes cada um montava a frase do seu
 * jeito, e nenhum sabia lidar com texto cortado.
 *
 * O CORTE VEM DA ORIGEM, NÃO DAQUI. Conferido por adb em 23/09: o Agenda Edu entrega
 * "Informamos que o(a) aluno(a) FULANA L..." tanto em android.text quanto em android.bigText —
 * a versão EXPANDIDA já chega truncada. O texto completo só existe dentro do app. Nenhuma macro
 * recupera o que não foi enviado. O Jarvis lia a frase como veio e parava no meio do nome.
 *
 * O que dá para fazer é falar algo ÚTIL com o que chegou:
 *  - reticência COLADA numa palavra ("L...") é corte no meio da palavra: some a palavra pela
 *    metade e a reticência. Reticência com espaço antes é estilo do app: some só a reticência.
 *  - catraca da escola: o que um responsável precisa é QUEM e QUANDO. O nome sai do texto e o
 *    horário é o de chegada da notificação (segundos depois da catraca). NÃO diz se foi entrada
 *    ou saída: o título é genérico ("Entrada - Saída") e o texto que diria foi cortado — inferir
 *    pelo horário seria afirmar o que não se sabe, sobre uma criança.
 *  - demais cortes: avisa que o resto está no app, em vez de terminar a frase no vazio. */
function _notifCorpoFalavel(titulo, texto, em) {
  var t = String(titulo || '').trim();
  var x = String(texto || '').trim();
  var cortado = false;
  if (/\S(\.\.\.|…)$/.test(x)) { x = x.replace(/\s*\S*(\.\.\.|…)$/, '').trim(); cortado = true; }
  else if (/\s(\.\.\.|…)$/.test(x)) { x = x.replace(/\s*(\.\.\.|…)$/, '').trim(); cortado = true; }

  if (/catraca/i.test(t)) {
    var nome = (x.match(/alun[oa]\s*\(?[oa]?\)?\s+([A-Za-zÀ-ÿ]{2,})/) || [])[1];
    var hora = '';
    try { if (em) hora = Utilities.formatDate(new Date(Number(em)), 'America/Sao_Paulo', 'HH:mm'); } catch (eH) {}
    if (nome) {
      nome = nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase();
      return 'Catraca da escola: ' + nome + (hora ? ', às ' + hora : '') + '.';
    }
  }
  // Versículo do app da Bíblia: "[105]" (número do versículo) e a sigla da tradução (ARC, NVI…) eram lidos ao pé da letra, o que confunde o
  // sintetizador (09/11: falou em outra língua). Sai o número entre colchetes e a sigla depois da referência.
  x = x.replace(/\[\d+\]\s*/g, '').replace(/(\d+:\d+)\s*(ARC|ARA|NVI|NAA|ACF|NVT|NTLH|AA)\b/g, '$1').replace(/”(?=\S)/g, '” ').replace(/\s{2,}/g, ' ').trim();
  var corpo = t + (x ? (t ? '. ' : '') + x : '');
  if (cortado) corpo += '. O restante está no aplicativo.';
  return corpo;
}

function _notifListaProp(chave) {
  var v = String(PropertiesService.getScriptProperties().getProperty(chave) || '').trim();
  if (!v) return [];
  return v.split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
}

/** O app está numa lista? Casa por nome OU pacote, por substring (o nome varia de aparelho). */
function _notifNaLista(lista, app, pacote) {
  if (!lista.length) return null;                       // lista vazia = "não opinar"
  var a = String(app || '').toLowerCase(), p = String(pacote || '').toLowerCase();
  for (var i = 0; i < lista.length; i++) {
    // "=com.itau" = PACOTE EXATO (sem isto "com.itau" casaria também com com.itau.investimentos, que fica de fora)
    if (lista[i].charAt(0) === '=') { if (p && p === lista[i].substring(1)) return true; continue; }
    if ((a && a.indexOf(lista[i]) !== -1) || (p && p.indexOf(lista[i]) !== -1)) return true;
  }
  return false;
}

/** Grava uma notificação recebida do aparelho. Devolve o que foi feito e por quê. */
function registrarNotificacao(d) {
  d = d || {};
  var app = _notifTxt(d.app), pacote = _notifTxt(d.pacote);
  var titulo = _notifTxt(d.titulo), texto = _notifTxt(d.texto);
  if (!app && !titulo && !texto) return { ok: false, erro: 'notificação vazia' };

  var p = PropertiesService.getScriptProperties();
  // 2ª barreira: se NOTIF_APPS estiver configurado, só passa quem está nela.
  var permitido = _notifNaLista(_notifListaProp('NOTIF_APPS'), app, pacote);
  if (permitido === false) return { ok: true, ignorado: 'app fora do NOTIF_APPS', app: app };

  // REGRA `ignorar` é BARREIRA DE ENTRADA, não de ação: precisa rodar ANTES da gravação. Antes eu
  // avaliava as regras só depois do setDoc — então bloquear mensageiros impedia o Jarvis de AGIR,
  // mas o conteúdo (nome de grupo, remetente) continuava indo parar no banco. Para dado de
  // terceiro, isso não serve: o certo é nem entrar.
  var regrasEntrada = _notifRegras();
  for (var ri = 0; ri < regrasEntrada.length; ri++) {
    if (!_notifRegraCasa(regrasEntrada[ri], app, pacote, titulo, texto)) continue;
    if (String(regrasEntrada[ri].acao || '').toLowerCase() === 'ignorar') {
      return { ok: true, ignorado: 'regra ' + regrasEntrada[ri].id, guardado: false, app: app };
    }
    break;                                  // primeira regra que casa decide; não é ignorar → segue
  }

  // Teto diário — um app em loop não pode encher a coleção.
  var hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
  var cont = (p.getProperty('NOTIF_DIA') === hoje) ? Number(p.getProperty('NOTIF_CONT') || 0) : 0;
  if (cont >= _NOTIF_MAX_DIA) return { ok: true, ignorado: 'teto diário (' + _NOTIF_MAX_DIA + ')' };

  // Dedup curto: mesma app+título em 5 min é repique, não fato novo.
  // O TEXTO entra na chave: o Swile usa sempre o mesmo titulo ('Compra aprovada'), entao
  // duas compras em menos de 5 min eram tratadas como repique e a segunda sumia.
  // 20/12: dois pedágios do mesmo valor no mesmo dia chegam com o MESMO texto. O app (0.19.1) manda a chave da notificação do Android
  // (key + hora de postagem): igual no reenvio do mesmo aviso, diferente em outra cobrança. Sem ela (macro, app antigo), vale o texto.
  var chaveApp = String(d.chave || '').substring(0, 200);
  var chaveDup = 'ntf_' + _notifHash(app + '|' + titulo + '|' + texto + (chaveApp ? '|' + chaveApp : ''));
  try {
    var ck = CacheService.getScriptCache();
    if (ck.get(chaveDup)) return { ok: true, ignorado: 'duplicada (5 min)', app: app };
    ck.put(chaveDup, '1', 300);
  } catch (eC) {}

  var agora = Date.now();
  var doc = { app: app, pacote: pacote, titulo: titulo, texto: texto,
              em: agora, dia: hoje, lida: false };
  if (chaveApp) doc.chave = chaveApp;
  try {
    Firestore.setDoc(_NOTIF_COL, String(1e13 - agora) + '_' + Math.floor(Math.random() * 1000), doc);
  } catch (eF) { return { ok: false, erro: 'Firestore: ' + eF.message }; }
  try { p.setProperty('NOTIF_DIA', hoje); p.setProperty('NOTIF_CONT', String(cont + 1)); } catch (eP) {}

  // FALAR é opt-in: falar=1 na macro, ou app listado em NOTIF_FALAR_APPS.
  var querFalar = (String(d.falar || '') === '1' || d.falar === true) ||
                  (_notifNaLista(_notifListaProp('NOTIF_FALAR_APPS'), app, pacote) === true);
  // Controle do player ("Atos 26 | Carregando áudio…", "Pausado") não é mensagem: em 28/12 foi lido em voz alta por cima da própria leitura da Bíblia.
  if (/^\s*(carregando( [áa]udio)?|pausado|em pausa|reproduzindo|tocando)\s*(…|\.{1,3})?\s*$/i.test(texto)) querFalar = false;
  // Arma a cobrança de ponto na primeira notificação que vier do app de ponto.
  try {
    var _ap = String(p.getProperty('PONTO_APP') || 'sisponto').toLowerCase();
    if ((app + ' ' + pacote).toLowerCase().indexOf(_ap) !== -1) p.setProperty('PONTO_APP_VISTO', String(Date.now()));
  } catch (eA) {}

  /* RESPONDE JÁ, AGE DEPOIS. Até 24/09 a fala e as regras (triagem JEV, escalada, lembretes)
   * rodavam ANTES de responder à macro. Falar custa síntese + Drive + a fila da voz (até 75 s de
   * espera), e a macro desistia: de 151 envios medidos entre 09 e 23/09, só 98 chegaram (p90 de
   * 37 s, pior caso 6 min) — a catraca da escola entre os perdidos. O que a macro precisa saber é
   * só "guardei". O resto vai para a fila: loopback assinado agora (AsyncBroker) e, se ele não
   * pegar, o tick de 1 min (tickAlertasVoz) recolhe. d.sincrono mantém o caminho antigo (diag). */
  if (d.sincrono === true) {
    var rs = _notifProcessar({ doc: doc, querFalar: querFalar });
    return { ok: true, guardado: true, app: app, titulo: titulo, falou: rs.falou, noDia: cont + 1, regra: rs.regra };
  }
  var idFila = _notifEnfileirar({ doc: doc, querFalar: querFalar });
  if (idFila) _notifDisparar(idFila);
  return { ok: true, guardado: true, app: app, titulo: titulo, noDia: cont + 1,
           processamento: idFila ? 'fila' : 'fila_indisponivel' };
}

/** Grava a lista de apps do celular. body.apps {pacote: Activity}, body.apelidos {nome: pacote}.
 *  Valida forma e tamanho (Script Property tem teto de 9 KB): pacote com cara de pacote, apelido
 *  apontando para pacote que existe na lista. */
function registrarAppsCelular(body) {
  var PKG = /^[A-Za-z][\w]*(\.[\w]+)+$/;
  var apps = {}, apelidos = {}, descartados = 0;
  Object.keys(body.apps || {}).forEach(function (pkg) {
    var cls = String(body.apps[pkg] || '');
    if (PKG.test(pkg) && /^\.?[\w.$]+$/.test(cls)) apps[pkg] = cls; else descartados++;
  });
  Object.keys(body.apelidos || {}).forEach(function (nome) {
    var n = String(nome).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
    var pkg = String(body.apelidos[nome] || '');
    if (n && apps[pkg]) apelidos[n] = pkg; else descartados++;
  });
  var sApps = JSON.stringify(apps), sApel = JSON.stringify(apelidos);
  if (sApps.length > 9000 || sApel.length > 9000) return { ok: false, erro: 'lista grande demais para uma Script Property (9 KB)' };
  if (!Object.keys(apps).length) return { ok: false, erro: 'nenhum app válido' };
  var sp = PropertiesService.getScriptProperties();
  sp.setProperty('APPS_CELULAR', sApps);
  sp.setProperty('APPS_APELIDOS', sApel);
  return { ok: true, apps: Object.keys(apps).length, apelidos: Object.keys(apelidos).length, descartados: descartados,
           bytes: { apps: sApps.length, apelidos: sApel.length } };
}

/* ── FILA DE PROCESSAMENTO DAS NOTIFICAÇÕES ─────────────────────────────────────────────────
 * Script Property NOTIF_FILA: [{id, em, doc, querFalar}]. Pequena por natureza (esvazia em
 * segundos); o teto protege o limite de 9 KB por property. Mexe com UserLock, não ScriptLock:
 * a fala segura o ScriptLock por até 45 s, e esperar por ele aqui traria de volta a lentidão
 * que a fila existe para tirar. O Web App roda como quem implantou, então o UserLock é
 * compartilhado entre todas as execuções. Tirar da fila ANTES de processar = no máximo uma vez. */
var _NOTIF_FILA_MAX = 15;

function _notifFilaLer() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('NOTIF_FILA') || '[]'); } catch (e) { return []; }
}
function _notifFilaGravar(arr) {
  PropertiesService.getScriptProperties().setProperty('NOTIF_FILA', JSON.stringify(arr || []));
}
function _notifComLock(fn) {
  var lk = null;
  try { lk = LockService.getUserLock(); if (!lk.tryLock(5000)) lk = null; } catch (e) { lk = null; }
  try { return fn(); } finally { if (lk) { try { lk.releaseLock(); } catch (e2) {} } }
}

function _notifEnfileirar(job) {
  var id = 'nf' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  var d = job.doc || {};
  var item = { id: id, em: Date.now(), querFalar: !!job.querFalar,
               doc: { app: d.app, pacote: d.pacote, chave: d.chave || '', titulo: String(d.titulo || '').substring(0, 200),
                      texto: String(d.texto || '').substring(0, 600), em: d.em, dia: d.dia } };
  try {
    return _notifComLock(function () {
      var fila = _notifFilaLer();
      fila.push(item);
      // Teto: descarta a MAIS ANTIGA (já teve o tick inteiro para ser processada) e deixa rastro.
      while (fila.length > _NOTIF_FILA_MAX) {
        var fora = fila.shift();
        try { Jarvis.registrarEvento({ tool: 'notif:fila_cheia', ok: false, ms: 0, resumo: 'descartada ' + (fora.doc && fora.doc.app) }); } catch (eEv) {}
      }
      _notifFilaGravar(fila);
      return id;
    });
  } catch (e) { return null; }
}

/** Tira da fila: um id específico (loopback) ou tudo que tem mais de `idadeMinMs` (tick). */
function _notifTirarDaFila(id, idadeMinMs) {
  return _notifComLock(function () {
    var fila = _notifFilaLer(), agora = Date.now(), saem = [], ficam = [];
    fila.forEach(function (x) {
      var sai = id ? (x.id === id) : ((agora - Number(x.em || 0)) >= (idadeMinMs || 0));
      (sai ? saem : ficam).push(x);
    });
    if (saem.length) _notifFilaGravar(ficam);
    return saem;
  });
}

/** Loopback de 1 s (mesmo mecanismo e assinatura do AsyncBroker). Falha aqui é inofensiva: o tick recolhe. */
function _notifDisparar(id) {
  try {
    if (typeof _brokerUrl !== 'function' || typeof _brokerSig !== 'function') return;
    UrlFetchApp.fetch(_brokerUrl(), {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, timeoutSeconds: 1,
      payload: JSON.stringify({ __broker: 'NOTIF', jobId: id, signature: _brokerSig('NOTIF', id, '') })
    });
  } catch (e) { /* timeout esperado — o alvo segue executando */ }
}

/** A parte lenta: fala opt-in + regras. Devolve {falou, regra}. */
/** true enquanto as REGRAS de um job rodam e o job já leu a notificação em voz alta (ver _notifProcessar). */
var _NOTIF_JOB_FALOU = false;

function _notifProcessar(job) {
  var d = job.doc || {}, t0 = Date.now(), falou = null, regra = null;
  if (job.querFalar && _notifPodeFalar()) {
    var fala = 'Notificação do ' + (d.app || 'celular') + '. ' + _notifCorpoFalavel(d.titulo, d.texto, d.em || Date.now());
    try {
      var r = (typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo)
        ? Jarvis.controlarDispositivo({ acao: 'falar', texto: fala }) : null;
      falou = !!(r && r.status === 'success');
    } catch (eV) { falou = false; }
  }
  // REGRAS: guardar não é agir. A primeira regra que casar decide o que fazer com isto.
  // 11/11: app em NOTIF_FALAR_APPS (Agenda Edu) falava aqui e a regra 'avisar' (modo falar), a escalada por urgência ou a triagem do JEV falavam DE NOVO
  // (duas ordens de fala ~20 s uma da outra, texto diferente, a trava de fala idêntica não pega). Quem já falou neste job avisa as etapas seguintes.
  _NOTIF_JOB_FALOU = (falou === true);
  try { regra = _notifAplicarRegras(d); } catch (eR) { regra = { erro: eR.message }; }
  finally { _NOTIF_JOB_FALOU = false; }
  try {
    if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
      tool: 'notif:processada', ok: !(regra && regra.erro), ms: Date.now() - t0,
      resumo: (d.app || '?') + ' · ' + ((regra && (regra.acao || regra.modo)) || 'sem regra') +
              (falou ? ' · falou' : '') + (job.via ? ' · via ' + job.via : '')
    });
  } catch (eEv) {}
  return { falou: falou, regra: regra };
}

/** Rota do loopback (doPost, __broker === 'NOTIF'). */
function _notifProcessarLoopback(body) {
  var itens = _notifTirarDaFila(body.jobId);
  itens.forEach(function (x) { x.via = 'loopback'; _notifProcessar(x); });
  return itens.length;
}

/** Rede de segurança no tick de 1 min: o que o loopback não pegou em 20 s, o tick processa. */
function _notifProcessarPendentes() {
  if (!_notifFilaLer().length) return 0;   // caminho comum: fila vazia, uma leitura de property
  var itens = _notifTirarDaFila(null, 20000);
  itens.forEach(function (x) { x.via = 'tick'; _notifProcessar(x); });
  return itens.length;
}

/* A janela de fala saiu da MACRO para cá. Na macro, a restrição 06:00–20:00 ficava no nível do
 * macro inteiro: fora dela o aparelho nem CAPTURAVA a notificação. Com a rota nova isso está errado
 * — perceber deve ser 24h (senão "o que eu perdi?" perde justamente a madrugada), e só a FALA tem
 * hora. Property NOTIF_FALAR_JANELA. Padrão estendido para 22:00 em 25/09, a pedido: o Mercado Pago
 * das 20:51 de 24/09 ficou calado com ele em casa e acordado — a janela antiga vinha da macro. */
var _NOTIF_JANELA_PADRAO = '06:00-22:00';
function _notifPodeFalar() {
  var j = String(PropertiesService.getScriptProperties().getProperty('NOTIF_FALAR_JANELA') || _NOTIF_JANELA_PADRAO);
  var m = j.match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
  if (!m) return !_dentroDoSilencio();
  var d = new Date(), atual = d.getHours() * 60 + d.getMinutes();
  var ini = Number(m[1]) * 60 + Number(m[2]), fim = Number(m[3]) * 60 + Number(m[4]);
  return (ini <= fim) ? (atual >= ini && atual < fim) : (atual >= ini || atual < fim);
}

function _notifHash(s) {
  var h = 0; s = String(s);
  for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Lê as notificações guardadas, mais recentes primeiro, já podando as vencidas. */
function _notifLer(limite) {
  var docs = [];
  try { docs = Firestore.listDocs(_NOTIF_COL, 500) || []; } catch (e) { return []; }
  var corte = Date.now() - _NOTIF_RETENCAO_DIAS * 86400000;
  var vivas = [], mortas = [];
  docs.forEach(function (x) {
    var d = x.dados || {};
    if (Number(d.em || 0) < corte) mortas.push(x.id); else vivas.push({ id: x.id, d: d });
  });
  // poda preguiçosa: retenção curta é requisito, não enfeite
  mortas.slice(0, 30).forEach(function (id) { try { Firestore.deleteDoc(_NOTIF_COL, id); } catch (e2) {} });
  vivas.sort(function (a, b) { return Number(b.d.em || 0) - Number(a.d.em || 0); });
  return vivas.slice(0, limite || 50);
}

/** "O que eu perdi?" — resumo determinístico (zero LLM, custo zero). args {horas, marcarLidas}. */
function resumirNotificacoes(args) {
  args = args || {};
  var horas = Number(args.horas || 12);
  var desde = Date.now() - horas * 3600000;
  var lista = _notifLer(200).filter(function (n) {
    return Number(n.d.em || 0) >= desde && (args.todas === true || n.d.lida !== true);
  });
  if (!lista.length) {
    return { ok: true, total: 0, horas: horas, resumo: 'Nada de novo nas últimas ' + horas + ' horas.' };
  }
  var porApp = {};
  lista.forEach(function (n) {
    var a = n.d.app || 'desconhecido';
    if (!porApp[a]) porApp[a] = [];
    porApp[a].push(n.d);
  });
  var partes = Object.keys(porApp).map(function (a) {
    var itens = porApp[a];
    var amostra = itens.slice(0, 2).map(function (i) { return i.titulo || i.texto; })
                       .filter(Boolean).join('; ');
    return itens.length === 1 ? (a + ': ' + amostra)
                              : (a + ' (' + itens.length + '): ' + amostra);
  });
  if (args.marcarLidas === true) {
    _notifMarcarLidas(lista.map(function (n) { return n.id; }));
  }
  return { ok: true, total: lista.length, horas: horas, apps: Object.keys(porApp).length,
           resumo: 'Nas últimas ' + horas + ' horas: ' + partes.join('. ') + '.',
           // IDs para quem quer marcar como lida SÓ DEPOIS de entregar (ver _notifMarcarLidas).
           ids: lista.map(function (n) { return n.id; }),
           itens: lista.map(function (n) {
             return { id: n.id, app: n.d.app, titulo: n.d.titulo, texto: n.d.texto,
                      em: new Date(Number(n.d.em)).toISOString() }; }) };
}

/** Marca notificações como lidas. Separado de resumirNotificacoes DE PROPÓSITO.
 *
 * O BUG (21/09, medido ao vivo): a rota de voz chamava resumirNotificacoes({marcarLidas:true}),
 * que gravava 'lida' no instante em que o TEXTO era gerado — muito antes de o áudio existir.
 * Duas chamadas com 27 s de diferença devolveram "Agenda Edu (5): ..." e depois "Nada de novo".
 * Como o corpo HTTP volta VAZIO por protocolo (quem fala é a nuvem), o dono não tem como saber
 * que perdeu: se o áudio não tocar — Drive lento, macro não disparada, aparelho no silencioso —
 * as notificações já foram consumidas e não há como recuperá-las.
 *
 * Agora quem resume não marca; marca quem ENTREGA. Enquanto a entrega não se confirma, elas
 * continuam não-lidas e a mesma pergunta devolve a mesma resposta. */
function _notifMarcarLidas(ids) {
  var n = 0;
  (ids || []).forEach(function (id) {
    try { Firestore.updateDoc(_NOTIF_COL, id, { lida: true }); n++; } catch (e) {}
  });
  return n;
}

/** Diag: {} resumo · {registrar:{...}} simula chegada · {limpar:true} · {horas} */
function diagNotificacoes(args) {
  args = args || {};
  if (args.limpar === true) {
    var n = 0;
    try { (Firestore.listDocs(_NOTIF_COL, 500) || []).forEach(function (x) { Firestore.deleteDoc(_NOTIF_COL, x.id); n++; }); } catch (e) {}
    PropertiesService.getScriptProperties().deleteProperty('NOTIF_CONT');
    return { ok: true, removidas: n };
  }
  // O eco guarda valores CRUS de UMA notificação — inclusive corpo de mensagem. Depois de
  // diagnosticar, apagar é higiene, não capricho: ele fica numa Script Property em texto puro.
  if (args.limparEco === true) {
    PropertiesService.getScriptProperties().deleteProperty('NOTIF_ULTIMO_BRUTO');
    return { ok: true, ecoApagado: true };
  }
  if (args.eco === true) {
    var bruto = null;
    try { bruto = JSON.parse(PropertiesService.getScriptProperties().getProperty('NOTIF_ULTIMO_BRUTO') || 'null'); } catch (e) {}
    if (!bruto) return { ok: true, eco: null, nota: 'nenhuma notificação chegou pela ROTA ainda (o eco só grava no caminho HTTP real)' };
    // diagnóstico do que fazer: literal {xxx} = nome de variável errado na macro; vazio = variável
    // existe mas o MacroDroid não preencheu; texto = está tudo certo.
    // CUIDADO ao ler "LITERAL": duas causas MUITO diferentes produzem o mesmo sintoma —
    // (a) o nome da variável não existe, ou (b) a ação rodou SEM contexto de notificação
    // ("Testar ações" em vez de testar o gatilho). Se TODAS vierem literais, é (b) — inclusive as
    // que comprovadamente funcionam em notificação real. Só vale concluir (a) quando algumas
    // substituem e outras não.
    var literais = 0, campos = ['app', 'titulo', 'texto', 'ticker', 'pacote'];
    campos.forEach(function (k) { if (/^\{[a-z_]+\}$/i.test(String(bruto[k] || ''))) literais++; });
    var todasLiterais = (literais === campos.length);
    function veredito(v) {
      if (v === '(ausente)') return 'PARÂMETRO NÃO ENVIADO pela macro';
      if (/^\{[a-z_]+\}$/i.test(v)) {
        return todasLiterais ? 'LITERAL (todas) — rodou SEM contexto de notificação; teste o GATILHO, não as ações'
                             : 'LITERAL — este nome de variável não existe no MacroDroid';
      }
      if (!v.trim()) return 'VAZIO — variável existe mas veio sem conteúdo';
      return 'OK (' + v.length + ' caracteres)';
    }
    return { ok: true, eco: bruto, diagnostico: {
      app: veredito(bruto.app), titulo: veredito(bruto.titulo),
      texto: veredito(bruto.texto), ticker: veredito(bruto.ticker), pacote: veredito(bruto.pacote) } };
  }
  if (args.registrar) return registrarNotificacao(args.registrar);
  var p = PropertiesService.getScriptProperties();
  var r = resumirNotificacoes({ horas: Number(args.horas || 24), todas: true });
  r.config = { NOTIF_APPS: p.getProperty('NOTIF_APPS') || '(vazio = aceita o que a macro mandar)',
               NOTIF_FALAR_APPS: p.getProperty('NOTIF_FALAR_APPS') || '(vazio = só fala com falar=1)',
               retencaoDias: _NOTIF_RETENCAO_DIAS, tetoDia: _NOTIF_MAX_DIA,
               noDiaDeHoje: Number(p.getProperty('NOTIF_CONT') || 0) };
  return r;
}

/** Configura o filtro. args {apps:'nubank,gmail', falarApps:'agenda edu', limparApps:true} */
function configurarNotificacoes(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.limparApps === true) p.deleteProperty('NOTIF_APPS');
  else if (args.apps !== undefined) p.setProperty('NOTIF_APPS', String(args.apps));
  if (args.falarApps !== undefined) p.setProperty('NOTIF_FALAR_APPS', String(args.falarApps));
  if (args.falarJanela !== undefined) p.setProperty('NOTIF_FALAR_JANELA', String(args.falarJanela));
  return { ok: true, NOTIF_APPS: p.getProperty('NOTIF_APPS') || '', NOTIF_FALAR_APPS: p.getProperty('NOTIF_FALAR_APPS') || '',
           NOTIF_FALAR_JANELA: p.getProperty('NOTIF_FALAR_JANELA') || (_NOTIF_JANELA_PADRAO + ' (padrão)') };
}



/* ===================== FINANCEIRO — FASE 1: captura BRUTA =====================
 * Fase 1 não interpreta NADA. O objetivo é só não perder a notificação da recarga (o app prevê
 * 30/07) — notificação perdida não volta, não fica guardada em lugar nenhum para consultar depois.
 * O parser vem na fase 2, escrito em cima de texto REAL em vez de formato imaginado.
 *
 * Coleção SEPARADA de propósito: "notificacoes" tem retenção de 7 dias, lançamento financeiro
 * precisa durar anos. E o texto BRUTO fica gravado para sempre, ao lado do que vier a ser
 * interpretado: se o parser errar ou o Swile mudar o formato, dá para reprocessar. Guardar só o
 * resultado interpretado transforma erro de parser em perda permanente.
 */
var _FIN_COL = 'financeiro';

/** Guarda a notificação financeira CRUA. Nada de parsing aqui. */
function _finGuardarBruto(d) {
  var agora = Date.now();
  var doc = {
    app: d.app || '', pacote: d.pacote || '',
    titulo: d.titulo || '', texto: d.texto || '',
    bruto: ((d.titulo || '') + ' | ' + (d.texto || '')).trim(),
    em: agora, dia: Utilities.formatDate(new Date(agora), 'America/Sao_Paulo', 'yyyy-MM-dd'),
    parseado: false, versaoParser: 0            // a fase 2 preenche isto sem perder o bruto
  };

  // IDEMPOTÊNCIA POR CONTEÚDO. O id era timestamp + aleatório, então reenviar a MESMA notificação
  // criava outro lançamento E DEBITAVA DE NOVO. Aconteceu de verdade ao recuperar as compras
  // perdidas nos 403: o voucher foi de 1000,04 para 980,04 em vez de 990,04.
  // O id agora vem do CONTEÚDO + o dia. O dia entra porque gastar o mesmo valor no mesmo lugar
  // em dias diferentes é legítimo; no mesmo dia, é reenvio.
  var idFin = 'f' + _notifHash((doc.app || '') + '|' + (doc.titulo || '') + '|' + (doc.texto || '')) + '_' + doc.dia;
  var jaExiste = null;
  try { jaExiste = Firestore.getDoc(_FIN_COL, idFin); } catch (eG) {}
  if (jaExiste) return { ok: true, dia: doc.dia, id: idFin, jaRegistrado: true };

  // FASE 2: interpreta e DEBITA — só aqui, depois de confirmado que o lançamento é novo.
  try {
    var _p2 = _finParse(doc.titulo, doc.texto);
    if (_p2) {
      doc.tipo = _p2.tipo; doc.valor = _p2.valor; doc.carteira = _p2.carteira;
      doc.estabelecimento = _p2.estabelecimento; doc.parseado = true; doc.versaoParser = 1;
      var _ap = _finAplicarSaldo(_p2);
      doc.aplicado = _ap.aplicado === true;
      doc.saldoDepois = _ap.para !== undefined ? _ap.para : null;
      // CADERNETA (14/10): a compra aprovada vira um gasto no voucher/mobilidade da caderneta, a fonte única do saldo.
      // O id do lançamento do Firestore é a chave de idempotência: reenvio não duplica.
      var _cd = _finParaCaderneta(doc, _p2, idFin);
      if (_cd) { doc.caderneta = _cd.status; if (_cd.erro) doc.cadernetaErro = _cd.erro; }
    }
  } catch (e2) {}

  try {
    Firestore.setDoc(_FIN_COL, idFin, doc);
    return { ok: true, dia: doc.dia, id: idFin };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/* ===================== BANCOS → CADERNETA (14/10) =====================
 * A notificação de gasto do Mercado Pago (cartão de crédito) e do Bradesco (débito/crédito) vira um gasto na caderneta, como a compra
 * do Swile. Só os formatos JÁ VISTOS entram sozinhos; Pix enviado e afins ficam "aguarda_validacao" (avisa e deixa ele dizer o gasto por
 * voz, com confirmação). Antes de criar, o Worker procura um gasto igual DIGITADO por ele (mesmo valor/meio, ±1 dia) para não duplicar.
 * Crédito já está na fatura: o app não soma de novo no livre. Débito/Pix descontam do livre.
 *   Mercado Pago: "Você pagou R$ 30 a Google CLOUD T7VH4R" | "O valor vai entrar na próxima fatura do seu Cartão Mercado Pago."
 *   Bradesco:     "Você fez uma compra com seu cartão de débito final 2102, de R$ 5,90, em: SAM S CLUB LJ 6."
 * Desliga com BANCOS_PARA_CADERNETA=nao. */
function _bancoParse(app, titulo, texto) {
  var a = String(app || '').toLowerCase(), t = String(titulo || '').replace(/\s+/g, ' ').trim(), x = String(texto || '').replace(/\s+/g, ' ').trim();
  var junto = (t + ' ' + x).trim(), m;
  if (/mercado ?pago/.test(a)) {
    // ENTRADA no Mercado Pago (10/11: um Pix recebido passou sem registro; o texto real do push não foi guardado). Além do "Você recebeu um Pix de R$ X de NOME"
    // (genérico, mais abaixo), aceita "NOME te enviou (um Pix de) R$ X" e "NOME enviou/transferiu R$ X para você", no corpo ou no título.
    var reEnv = /^(.+?)\s+(?:te enviou|te transferiu|enviou|transferiu)(?:\s+um\s+pix)?(?:\s+de)?\s+R\$\s*([\d.,]*\d)(?:\s+para\s+voc[eê])?\.?$/i;
    // 05/12: o aviso real trouxe "O valor que NOME … te enviou" e o remetente virou "O Valor Que NOME…". Tira o começo da frase.
    var _limpaRem = function (r) { return String(r || '').trim().replace(/^(?:o|um|seu)\s+(?:valor|pix|dinheiro|pagamento|dep[oó]sito)\s+(?:que|de)\s+/i, '').trim(); };
    m = x.match(reEnv) || t.match(reEnv);
    // Sem \b depois de "você": para o JavaScript o "ê" não é letra, a trava nunca casava e "Você enviou R$ X" virou entrada (30/12).
    if (m && !/^voc[eê](?![a-zà-ÿ])/i.test(m[1].trim())) return { entrada: true, origem: 'mp', valor: _finNum(m[2]), remetente: _limpaRem(m[1]), instituicao: '', auto: false };
    // Título "Você recebeu R$ X" / "Você recebeu um Pix de R$ X" e o NOME só no corpo ("De NOME" ou "NOME te enviou um Pix").
    m = t.match(/voc[eê] recebeu (?:um )?(?:pix|dinheiro|transfer[eê]ncia)?\s*(?:de )?R\$\s*([\d.,]*\d)\.?$/i);
    if (m) {
      var quem = (x.match(/^(?:de|enviado por)\s+(.+?)\.?$/i) || x.match(/^(.+?)\s+(?:te enviou|te transferiu|enviou|transferiu)\b/i) || [])[1];
      if (quem && !/^voc[eê](?![a-zà-ÿ])/i.test(quem.trim())) return { entrada: true, origem: 'mp', valor: _finNum(m[1]), remetente: _limpaRem(quem), instituicao: '', auto: false };
    }
    // PIX ENVIADO e PAGAMENTO DE CONTA (10/11: Cemig, Copasa e Implay pagos pelo saldo não entraram; o texto real não foi guardado). Saída do saldo da conta
    // = Pix/débito; conta com código de barras = Boleto. Registra sozinho; se for uma conta fixa da caderneta, _bancoParaCaderneta marca a conta como paga
    // em vez de criar gasto (não conta duas vezes). Pix para ele mesmo vira transferência entre contas.
    m = junto.match(/voc[eê] (?:enviou|transferiu|fez)(?: um)?(?: pix)?(?: de)?\s+R\$\s*([\d.,]*\d)\s+(?:para|pra|a)\s+(.+?)\.?$/i);
    if (m) return { origem: 'mp', valor: _finNum(m[1]), estabelecimento: m[2].trim(), meio: 'Pix / débito', auto: true, pixEnviado: true };
    // Valor no título e destino no corpo (REAL, 30/12): "Você enviou R$ X | Transferência feita para MP*MP pelo seu Cartão de Crédito Mercado Pago."
    // = Pix pago com o cartão: entra na fatura, não sai do saldo. "MP*MP" é o próprio Mercado Pago, não o nome de quem recebeu.
    m = t.match(/^voc[eê] (?:enviou|transferiu)(?: um pix)?(?: de)?\s+R\$\s*([\d.,]*\d)\.?$/i);
    var dst = m && x.match(/transfer[eê]ncia (?:feita |enviada |realizada )?para\s+(.+?)(?:\s+(?:pelo|pela|com)\s+(?:o |a )?(?:seu|sua)\b.*)?\.?$/i);
    if (dst) {
      var noCartao = /cart[aã]o de cr[eé]dito/i.test(x), nomeD = /\*/.test(dst[1]) ? '' : dst[1].trim();
      return { origem: 'mp', valor: _finNum(m[1]), estabelecimento: nomeD || (noCartao ? 'Pix pelo cartão de crédito' : 'Pix enviado'), meio: noCartao ? 'Cartão de crédito' : 'Pix / débito', auto: true, pixEnviado: !noCartao };
    }
    if (/pagamento de conta|conta paga|voc[eê] pagou (?:uma|sua|a) conta|pagamos (?:a |sua )?conta|pagamento (?:da conta|do boleto)|boleto pago/i.test(junto)
        && !/agend|vence|vencimento|lembrete|n[aã]o (?:foi|conseguimos)|recusad|falhou|cancelad/i.test(junto)) {
      var vc = junto.match(/R\$\s*([\d.,]*\d)/);
      if (vc) {
        var benef = (junto.replace(/R\$\s*[\d.,]*\d/g, ' ').match(/\b(?:para|pra|a|de|da|do)\s+([A-ZÀ-Ý0-9][^.,;|]{2,60})/) || [])[1] || '';
        return { origem: 'mp', valor: _finNum(vc[1]), estabelecimento: benef.trim() || 'Pagamento de conta', meio: 'Boleto', auto: true, contaPaga: true };
      }
    }
    // ESTORNO (REAL, 19/12): título "Estornamos R$ X" e corpo "Pelo pagamento a <concessionária> em 19 de dezembro de 2026." O pedágio
    // foi cobrado e devolvido no mesmo minuto; o gasto ficou na caderneta e o estorno caiu em "formato desconhecido". Agora o estorno tira o gasto que ele desfaz.
    m = t.match(/^estornamos\s+R\$\s*([\d.,]*\d)\.?$/i);
    if (m) {
      var pe = x.match(/pelo pagamento (?:a|de|para)\s+(.+?)\s+em\s+\d{1,2}\s+de\s+/i) || x.match(/pelo pagamento (?:a|de|para)\s+(.+?)\.?$/i);
      return { origem: 'mp', estorno: true, valor: _finNum(m[1]), estabelecimento: pe ? pe[1].trim() : '' };
    }
    m = t.match(/voc[eê] pagou R\$\s*([\d.,]*\d)\s+a\s+(.+?)\.?$/i);
    if (m) {
      // "Você pagou R$ X a Y": com a linha da fatura é crédito; sem ela é Pix/QR pago com o saldo (desde 10/11 também registra sozinho).
      var credito = /fatura/i.test(x);
      return { origem: 'mp', valor: _finNum(m[1]), estabelecimento: m[2].trim(), meio: credito ? 'Cartão de crédito' : 'Pix / débito', auto: true, pixEnviado: !credito };
    }
    // FORMATO 2 (REAL, 15/10 12:52, compra que ficou sem registro): título "Você pagou <ESTABELECIMENTO>" (sem valor) e corpo "Debitamos R$ 32,99 da sua conta." = saída do saldo da conta
    // (débito/Pix/QR). O valor vem do CORPO; "fatura" no corpo com valor = cartão de crédito. Estabelecimento truncado pelo push ("Divino fogao-comi") fica como veio.
    m = t.match(/^voc[eê] pagou\s+(?!R\$)(.+?)\.?$/i);
    if (m) {
      var dbt = x.match(/debitamos\s+R\$\s*([\d.,]*\d)\s+da sua conta/i), fat = /fatura/i.test(x) ? x.match(/R\$\s*([\d.,]*\d)/) : null;
      if (dbt) return { origem: 'mp', valor: _finNum(dbt[1]), estabelecimento: m[1].trim(), meio: 'Pix / débito', auto: true };
      if (fat) return { origem: 'mp', valor: _finNum(fat[1]), estabelecimento: m[1].trim(), meio: 'Cartão de crédito', auto: true };
    }
  }
  // ITAÚ. Os textos abaixo são REAIS, lidos na caixa de notificações do app do Itaú (14/10/2026; título + corpo):
  //   "Pix recebido | Você recebeu R$ 115,00 de BRUNO, CPF XXX.057.876-XX."
  //   "Feito. Pix enviado | Você enviou R$ 45,00 para BRUNO, CPF XXX.057.876-XX."
  //   "Pagamento recebido! | Recebemos o pagamento no valor de R$ 257,96! Seu limite já está liberado e pode ser consultado no App."   (pagamento da FATURA do cartão)
  //   "Fechamento da fatura | O total da fatura do seu Itau Click Multiplo MC Plat fechou no valor de R$ 0,00. Novas compras entrarão na fatura do próximo mês."
  //   "A fatura do cartão final 3320 fechou | O total é de R$ 257,96 e vence em 13/10/2026."   ·   "Você tem um novo boleto | Confira o boleto de R$ 257,96 emitido para …"
  // O CPF vem mascarado (XXX.nnn.nnn-XX): comparado com FIN_CPF_DONO (só os 6 dígitos do meio, em Script Property) identifica o Pix para ELE MESMO (entre as contas dele).
  // Compra no cartão ainda não apareceu em texto real: segue o caminho genérico, que NUNCA registra sozinho (pergunta; só o "sim" grava). Se o texto do push for um pouco
  // diferente do da caixa de notificações, cai no genérico ou no "formato desconhecido" (texto bruto guardado) em vez de errar.
  if (/ita[uú]/.test(a) && !/investiment/.test(a)) {
    var cpfM = junto.match(/CPF\s+X{3}\.(\d{3}\.\d{3})-X{2}/i), cpfIt = cpfM ? cpfM[1] : '';
    m = junto.match(/Recebemos o pagamento no valor de R\$\s*([\d.,]*\d)/i);
    if (m) return { pagamentoFatura: true, generico: true, exato: true, origem: 'it', valor: _finNum(m[1]), auto: false };
    m = junto.match(/Voc[eê] recebeu R\$\s*([\d.,]*\d) de (.+?),\s*CPF/i);
    if (m && /pix recebido/i.test(junto)) return { entrada: true, generico: true, exato: true, origem: 'it', valor: _finNum(m[1]), remetente: m[2].trim(), cpf: cpfIt, instituicao: '', auto: false };
    m = junto.match(/Voc[eê] enviou R\$\s*([\d.,]*\d) para (.+?),\s*CPF/i);
    if (m && /pix enviado/i.test(junto)) return { generico: true, exato: true, origem: 'it', valor: _finNum(m[1]), estabelecimento: m[2].trim(), meio: 'Pix / débito', cpf: cpfIt, auto: false };
    if (/fatura|boleto|vencimento|vence|limite|oferta|promo[cç]|seguro|empr[eé]stimo|cr[eé]dito pr[eé]/i.test(junto)) return null;   // avisos, não transação: seguem as regras de sempre
    var vals = junto.match(/R\$\s*([\d.,]*\d)/g) || [];
    if (vals.length === 1) {
      var vi = _finNum(vals[0].replace(/R\$\s*/, ''));
      var recebido = /\b(voc[eê] recebeu|recebeu|recebido|cr[eé]dito em conta)\b/i.test(junto);
      var gasto = /\b(compra|pagamento|pagou|voc[eê] fez um pix|pix enviado|d[eé]bito|debitad[oa]|saque|transfer[eê]ncia enviada)\b/i.test(junto);
      var estab = (junto.match(/(?:\bem:?|\bno|\bna|\bpara)\s+([A-ZÀ-Ý0-9][^.,;]{2,50})/) || [])[1];
      var meioIt = /cr[eé]dito/i.test(junto) ? 'Cartão de crédito' : (/d[eé]bito/i.test(junto) || /pix/i.test(junto) ? 'Pix / débito' : null);
      if (vi > 0 && recebido) return { entrada: true, generico: true, origem: 'it', valor: vi, remetente: (junto.match(/\bde\s+(?!R\$)([A-ZÀ-Ý][^,.;]{2,50})/) || [])[1] || 'alguém', cpf: cpfIt, instituicao: '', auto: false };
      if (vi > 0 && gasto && !/saque/i.test(junto)) return { generico: true, origem: 'it', valor: vi, estabelecimento: (estab || '').trim(), meio: meioIt, cpf: cpfIt, auto: false };
    }
    if (vals.length >= 1) return { desconhecido: true, origem: 'it', auto: false };   // do Itaú, tem valor, mas não dá para interpretar com segurança
    return null;                                                                      // sem valor em R$: não é transação, segue as regras de sempre
  }
  // ENTRADA: Pix/transferência recebida. Nunca vira receita sozinha (pode ser transferência entre as contas dele, reembolso, venda…):
  // o Jarvis conta e pergunta "registro como receita extra?", e só o "sim" grava.
  m = junto.match(/voc[eê] recebeu um pix de R\$\s*([\d.,]*\d)\s+de\s+(.+?),\s*da institui[cç][aã]o\s+(.+?)\.?$/i)
   || junto.match(/voc[eê] recebeu (?:um )?(?:pix|pagamento|dinheiro|transfer[eê]ncia)?\s*(?:de )?R\$\s*([\d.,]*\d)\s+de\s+(.+?)\.?$/i);
  if (m && /bradesco|mercado ?pago/.test(a)) {
    return { entrada: true, origem: /bradesco/.test(a) ? 'bd' : 'mp', valor: _finNum(m[1]), remetente: m[2].trim(), instituicao: (m[3] || '').trim(), auto: false };
  }
  if (/bradesco/.test(a)) {
    m = junto.match(/compra com (?:seu )?cart[aã]o de (d[eé]bito|cr[eé]dito) final \d+,?\s*de R\$\s*([\d.,]*\d),?\s*em:?\s*(.+?)\.?$/i);
    if (m) return { origem: 'bd', valor: _finNum(m[2]), estabelecimento: m[3].trim(), meio: /d[eé]bito/i.test(m[1]) ? 'Pix / débito' : 'Cartão de crédito', auto: true };
    m = junto.match(/voc[eê] fez um pix de R\$\s*([\d.,]*\d)\s+(?:para|pra)\s+(.+?)\.?$/i);
    if (m) return { origem: 'bd', valor: _finNum(m[1]), estabelecimento: m[2].trim(), meio: 'Pix / débito', auto: false };
  }
  // FORMATO NOVO (16/10): o Mercado Pago mudou o texto em 15/10 e a compra sumiu sem rastro. Valor em R$ + verbo de transação que nenhum formato acima conhece = guarda o
  // texto bruto e avisa (mesmo caminho do Itaú), em vez de cair nas regras de sempre sem ninguém saber. Promoção, limite, fatura e rendimento ficam de fora.
  if (/mercado ?pago|bradesco/.test(a) && _pareceTransacao(junto)) return { desconhecido: true, origem: /bradesco/.test(a) ? 'bd' : 'mp', auto: false };
  return null;
}

/**
 * O pagamento (Pix/boleto pelo saldo) é de uma CONTA FIXA da caderneta? → { mes, o } ou null. Só contas e faturas abertas (não pagas, com valor) do mês.
 * 1º pela pista do beneficiário (concessionária de luz/água, provedor de internet) contra o nome da conta; 2º pelo valor EXATO (±1 centavo), se só uma conta
 * tem esse valor. Na dúvida (duas candidatas), null: vira gasto comum e o "desfaz" resolve.
 */
var _CONTA_DICAS = [
  [/\b(cemig|copel|enel|light|cpfl|energisa|equatorial|coelba|celpe|cosern|elektro|neoenergia|celesc|rge|energia eletrica)\b/, /\b(luz|energia)\b/],
  [/\b(copasa|sabesp|cedae|sanepar|embasa|compesa|saae|casan|corsan|caesb|saneago|cagece|saneamento|aguas?)\b/, /\bagua\b/],
  [/\b(internet|telecom|fibra|vivo|claro|tim|algar|brisanet|implay|provedor|banda larga)\b/, /\binternet\b/],
  [/\b(aluguel|imobiliaria)\b/, /\baluguel\b/]
];
function _bancoContaFixa(p) {
  try {
    var r = Financas.resumo();
    if (!r || !r.ok || !r.dados || !r.dados.obrigacoes) return null;
    var nrm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); };
    var abertas = r.dados.obrigacoes.filter(function (o) { return o.chave && !o.pago && Number(o.valor) > 0 && o.tipo !== 'parcela'; });
    var est = nrm(p.estabelecimento);
    var porDica = abertas.filter(function (o) {
      var nome = nrm(o.nome);
      return _CONTA_DICAS.some(function (dc) { return dc[0].test(est) && dc[1].test(nome); });
    });
    if (porDica.length === 1) return { mes: r.dados.mes, o: porDica[0] };
    if (porDica.length > 1) return null;
    var porValor = abertas.filter(function (o) { return Math.abs(Number(o.valor) - p.valor) < 0.01; });
    return porValor.length === 1 ? { mes: r.dados.mes, o: porValor[0] } : null;
  } catch (e) { return null; }
}

/** Texto de notificação de banco que PARECE uma transação (valor + verbo de movimentação) e não é propaganda nem aviso de fatura. PURA. */
/**
 * Estorno de um pagamento do banco: acha o gasto que o PRÓPRIO Jarvis registrou (mesma origem, mesmo valor, mesmo estabelecimento quando o push diz,
 * nos 7 dias anteriores, ainda não estornado) e o desfaz no Worker (só apaga id do Jarvis). Sem gasto achado: só avisa para ajustar na mão.
 */
function _bancoEstorno(d, p, idFin, em, dia, opts) {
  var norm = function (v) { return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); };
  var alvoNome = norm(p.estabelecimento);
  var cands = _finLer(300).filter(function (it) {
    var g = it.d;
    if (g.tipo !== 'gasto_banco' || g.origem !== p.origem || g.caderneta !== 'registrado' || g.estornado) return false;
    if (Math.abs(Number(g.valor) - p.valor) >= 0.005) return false;
    if (Number(g.em || 0) > em + 60000 || Number(g.em || 0) < em - 7 * 86400000) return false;
    if (!alvoNome) return true;
    var n = norm(g.estabelecimento);
    return n === alvoNome || n.indexOf(alvoNome) === 0 || alvoNome.indexOf(n) === 0;
  });
  var bruto = ((d.titulo || '') + ' | ' + (d.texto || '')).trim();
  var docE = { app: d.app || '', pacote: d.pacote || '', titulo: d.titulo || '', texto: d.texto || '', bruto: bruto, em: em, dia: dia,
               tipo: 'estorno_banco', valor: p.valor, estabelecimento: p.estabelecimento, origem: p.origem, parseado: true, versaoParser: 1 };
  var alvo = cands[0];   // _finLer ordena do mais recente para o mais antigo
  if (opts.simular) return { regra: 'gasto_banco', acao: 'estorno_banco', status: 'simulado', alvo: alvo ? alvo.id : null };
  var nomeE = p.estabelecimento || 'um pagamento';
  if (!alvo) {
    docE.caderneta = 'estorno_manual';
    Firestore.setDoc(_FIN_COL, idFin, docE);
    _finAvisarCaderneta('Estorno', 'O ' + _nomeBanco(p.origem) + ' estornou ' + _fmtBRL(p.valor) + ' de ' + nomeE + ', mas não achei esse gasto entre os que eu registrei. Confira na caderneta.', 'estorno');
    return { regra: 'gasto_banco', acao: 'estorno_banco', status: 'estorno_manual' };
  }
  var r = Financas.desfazerGasto(p.origem, alvo.id);
  if (r.ok && r.removido > 0) {
    docE.caderneta = 'estorno_aplicado'; docE.alvo = alvo.id;
    Firestore.setDoc(_FIN_COL, alvo.id, Object.assign({}, alvo.d, { caderneta: 'estornado', estornado: true, estornoEm: em }));
    Firestore.setDoc(_FIN_COL, idFin, docE);
    _finAvisarCaderneta('Estorno → caderneta', 'O ' + _nomeBanco(p.origem) + ' estornou ' + _fmtBRL(p.valor) + ' de ' + nomeE + '. Tirei esse gasto da caderneta.', 'estorno');
    return { regra: 'gasto_banco', acao: 'estorno_banco', status: 'estorno_aplicado', alvo: alvo.id };
  }
  docE.caderneta = 'estorno_manual'; docE.cadernetaErro = String(r.erro || 'nada removido').substring(0, 120); docE.alvo = alvo.id;
  Firestore.setDoc(_FIN_COL, idFin, docE);
  _finAvisarCaderneta('Estorno', 'O ' + _nomeBanco(p.origem) + ' estornou ' + _fmtBRL(p.valor) + ' de ' + nomeE + ', mas não consegui tirar o gasto da caderneta. Tire no app.', 'falha');
  return { regra: 'gasto_banco', acao: 'estorno_banco', status: 'estorno_manual' };
}

function _pareceTransacao(s) {
  s = String(s || '');
  if (!/R\$\s*\d/.test(s)) return false;
  // Resumo do Mercado Pago (REAL, 23/11): "Você tem uma nova mensagem | De 1º a 23 de novembro, foram registrados 17 gastos, totalizando R$ …" /
  // "…há um registro em Cartão de crédito: pagamento de fatura de R$ …". É relatório do período, não transação nova: não avisa "formato desconhecido".
  if (/voc[eê] tem uma nova mensagem/i.test(s) || /\bde \d{1,2}º? a \d{1,2} de [a-zç]+,/i.test(s)) return false;
  if (/\b(saque|oferta|promo\w*|ganhe|cashback|desconto|cupom|sorteio|limite|dispon[ií]vel|simul\w*|empr[eé]stimo|invest\w*|rendimento|rendeu|vence|vencimento|boleto|fatura (fechou|vence|dispon\w*))\b/i.test(s)) return false;
  return /\b(pagou|pagamento|compra|d[eé]bit\w*|cr[eé]dit\w*|pix|enviou|recebeu|recebido|transfer\w*|saque|cobran[çc]a|estorn\w*)\b/i.test(s);
}


/** Notificação do banco → gasto na caderneta. → resultado de regra ({regra,acao,...}) se era gasto de banco, senão null. Nunca lança. */
function _bancoParaCaderneta(d, opts) {
  opts = opts || {};
  try {
    if (String(PropertiesService.getScriptProperties().getProperty('BANCOS_PARA_CADERNETA') || 'sim').toLowerCase() === 'nao') return null;
    var p = _bancoParse(d.app, d.titulo, d.texto);
    if (!p || (!p.desconhecido && !(p.valor > 0))) return null;
    if (typeof Financas === 'undefined' || !Financas.configurado()) return null;
    var em = d.em || Date.now(), dia = Utilities.formatDate(new Date(em), 'America/Sao_Paulo', 'yyyy-MM-dd');
    var idFin = 'b' + _notifHash((d.app || '') + '|' + (d.titulo || '') + '|' + (d.texto || '') + (d.chave ? '|' + d.chave : '')) + '_' + dia;
    var existente = null;
    try { existente = Firestore.getDoc(_FIN_COL, idFin); } catch (eG) {}
    // Aviso guardado como "formato desconhecido" que o parser passou a entender pode ser reprocessado (bancoSimular com executar), uma vez.
    // Idem para o envio que tinha sido lido como entrada e ainda esperava a resposta dele (30/12).
    var relido = existente && existente.tipo === 'entrada_banco' && existente.caderneta === 'aguarda_confirmacao' && !p.entrada && !p.desconhecido;
    if (existente && !relido && !(existente.tipo === 'banco_desconhecido' && !p.desconhecido)) return { regra: 'gasto_banco', acao: 'gasto_banco', jaRegistrado: true };
    if (p.estorno) return _bancoEstorno(d, p, idFin, em, dia, opts);
    if (p.desconhecido) {
      // Itaú com valor que não dá para interpretar com segurança: guarda o texto BRUTO (coleção de retenção longa) para escrever o parser em cima de texto real e avisa.
      var docU = { app: d.app || '', pacote: d.pacote || '', titulo: d.titulo || '', texto: d.texto || '', bruto: ((d.titulo || '') + ' | ' + (d.texto || '')).trim(),
                   em: em, dia: dia, tipo: 'banco_desconhecido', origem: p.origem, parseado: false, versaoParser: 0, caderneta: 'formato_desconhecido' };
      if (!opts.simular) Firestore.setDoc(_FIN_COL, idFin, docU);
      _finAvisarCaderneta(_nomeBanco(p.origem), 'Chegou uma notificação do ' + _nomeBanco(p.origem) + ' com valor que eu ainda não sei interpretar: ' + String(docU.bruto).slice(0, 140) + '. Guardei o texto para aprender o formato.', 'desconhecido');
      return { regra: 'gasto_banco', acao: 'banco_desconhecido', status: 'formato_desconhecido' };
    }
    if (p.pagamentoFatura) {
      // "Recebemos o pagamento no valor de R$ X": o Itaú confirmou o pagamento de uma fatura. Pergunta se marca a fatura de mesmo valor como paga (isso mexe no livre).
      var docF = { app: d.app || '', pacote: d.pacote || '', titulo: d.titulo || '', texto: d.texto || '', bruto: ((d.titulo || '') + ' | ' + (d.texto || '')).trim(),
                   em: em, dia: dia, tipo: 'pagamento_fatura', valor: p.valor, origem: p.origem, parseado: true, versaoParser: 1, caderneta: 'aguarda_confirmacao' };
      var fraseF = Financas.proporPagamentoFatura({ valor: p.valor, chave: idFin });
      if (!opts.simular) Firestore.setDoc(_FIN_COL, idFin, docF);
      _finAvisarCaderneta('Itaú', fraseF, 'validacao');
      return { regra: 'gasto_banco', acao: 'pagamento_fatura', status: 'aguarda_confirmacao' };
    }
    if ((p.generico || p.pixEnviado) && !p.entrada && Financas.ehDoDono(p.estabelecimento, p.cpf)) {
      // Pix enviado para ele mesmo (CPF mascarado igual ao dele): transferência entre as contas, não é gasto.
      var docT = { app: d.app || '', pacote: d.pacote || '', titulo: d.titulo || '', texto: d.texto || '', bruto: ((d.titulo || '') + ' | ' + (d.texto || '')).trim(),
                   em: em, dia: dia, tipo: 'transferencia_propria', valor: p.valor, origem: p.origem, parseado: true, versaoParser: 1, caderneta: 'transferencia_propria' };
      if (!opts.simular) Firestore.setDoc(_FIN_COL, idFin, docT);
      _finAvisarCaderneta('Pix enviado', 'Pix de ' + _fmtBRL(p.valor) + ' seu para você mesmo. É transferência entre as suas contas, não registrei como gasto.', 'entrada');
      return { regra: 'gasto_banco', acao: 'transferencia_propria', status: 'transferencia_propria' };
    }
    if (p.generico && !p.entrada) {
      // Itaú, gasto: NUNCA automático. Pergunta ("Registro como gasto?"), com a forma de pagar se o texto não disse, e só o "sim" grava (origem it, com dedup).
      var docG = { app: d.app || '', pacote: d.pacote || '', titulo: d.titulo || '', texto: d.texto || '', bruto: ((d.titulo || '') + ' | ' + (d.texto || '')).trim(),
                   em: em, dia: dia, tipo: 'gasto_banco', valor: p.valor, estabelecimento: p.estabelecimento, meio: p.meio, origem: p.origem, parseado: true, versaoParser: 0,
                   caderneta: 'aguarda_confirmacao' };
      var fraseG = Financas.proporBancoGenerico({ chave: idFin, valor: p.valor, descricao: p.estabelecimento, meio: p.meio, origem: p.origem, dia: dia });
      if (!opts.simular) Firestore.setDoc(_FIN_COL, idFin, docG);
      _finAvisarCaderneta('Itaú', fraseG, 'validacao');
      return { regra: 'gasto_banco', acao: 'gasto_banco', status: 'aguarda_confirmacao' };
    }
    if (p.entrada) {
      var docE = { app: d.app || '', pacote: d.pacote || '', titulo: d.titulo || '', texto: d.texto || '', bruto: ((d.titulo || '') + ' | ' + (d.texto || '')).trim(),
                   em: em, dia: dia, tipo: 'entrada_banco', valor: p.valor, remetente: p.remetente, origem: p.origem, parseado: true, versaoParser: 1 };
      var rAuto = Financas.ehDoDono(p.remetente, p.cpf) ? null : (Financas.remetenteAutomatico ? Financas.remetenteAutomatico(p.remetente) : null);
      if (Financas.ehDoDono(p.remetente, p.cpf)) {
        docE.caderneta = 'transferencia_propria';
        _finAvisarCaderneta('Pix recebido', 'Pix de ' + _fmtBRL(p.valor) + ' de você mesmo' + (p.instituicao ? ' (' + p.instituicao + ')' : '') + '. É transferência entre as suas contas, não registrei como receita.', 'entrada');
      } else if (rAuto && !opts.simular) {
        // Remetente de confiança (FIN_REMETENTES_AUTO): grava direto, sem pergunta; o Worker não duplica receita igual digitada (±1 dia). "Desfaz" tira.
        var nomeR = Financas.nomeCurto(p.remetente);
        var rr = Financas.registrarReceita({ origem: p.origem, chave: idFin, data: dia, valor: p.valor, categoria: rAuto.categoria, descricao: nomeR + ' – Pix recebido' });
        docE.categoria = rAuto.categoria;
        if (rr.ok && rr.criado) {
          docE.caderneta = 'registrado';
          try { Financas.guardarDesfazer({ tipo: 'receita', chave: idFin, valor: p.valor, descricao: p.remetente }); } catch (eUr) {}
          _finAvisarCaderneta('Pix → caderneta', 'Registrei o Pix de ' + _fmtBRL(p.valor) + ' de ' + nomeR + ' como receita (' + rAuto.categoria + '). Diga desfaz para tirar.', 'registro');
        } else if (rr.ok) {
          docE.caderneta = 'duplicado_manual';
          _finAvisarCaderneta('Pix recebido', 'Já havia uma receita igual na caderneta (' + _fmtBRL(p.valor) + ' de ' + nomeR + '). Não dupliquei.', 'registro');
        } else {
          // Caderneta fora do ar ou recusou: volta ao caminho de sempre (pergunta e o "sim" grava), para não perder a entrada.
          docE.caderneta = 'aguarda_confirmacao'; docE.cadernetaErro = String(rr.erro || '').substring(0, 120);
          _finAvisarCaderneta('Pix recebido', 'Não consegui registrar sozinho. ' + Financas.proporEntrada({ valor: p.valor, remetente: p.remetente, chave: idFin, data: dia, origem: p.origem }), 'falha');
        }
      } else {
        docE.caderneta = 'aguarda_confirmacao';
        var frase = Financas.proporEntrada({ valor: p.valor, remetente: p.remetente, chave: idFin, data: dia, origem: p.origem });
        _finAvisarCaderneta('Pix recebido', frase, 'entrada');
      }
      if (!opts.simular) Firestore.setDoc(_FIN_COL, idFin, docE);
      return { regra: 'gasto_banco', acao: 'entrada_banco', status: docE.caderneta };
    }
    // Pix/boleto que paga uma CONTA FIXA da caderneta (luz, água, internet, aluguel…): marca a conta como paga em vez de criar gasto. A previsão já
    // está na caderneta; um gasto novo contaria duas vezes. Conta que outra pessoa paga: o dinheiro saiu do saldo dele, então vira gasto (Casa).
    var contaFixa = (p.auto && p.meio !== 'Cartão de crédito' && p.origem === 'mp') ? _bancoContaFixa(p) : null;
    if (contaFixa && !contaFixa.o.outroPaga) {
      var o = contaFixa.o;
      var docC = { app: d.app || '', pacote: d.pacote || '', titulo: d.titulo || '', texto: d.texto || '', bruto: ((d.titulo || '') + ' | ' + (d.texto || '')).trim(),
                   em: em, dia: dia, tipo: 'conta_fixa', valor: p.valor, estabelecimento: p.estabelecimento, conta: o.nome, origem: p.origem, parseado: true, versaoParser: 2 };
      if (opts.simular) { docC.caderneta = 'simulado'; return { regra: 'gasto_banco', acao: 'conta_fixa', status: 'simulado', conta: o.nome }; }
      var xp = Financas._postBruto('/api/jarvis/pagamento', { mes: contaFixa.mes, chave: o.chave, pago: true, valor_esperado: o.valor });
      var difV = Math.abs(Number(o.valor) - p.valor) >= 0.01 ? ' Na caderneta a previsão era ' + _fmtBRL(o.valor) + '; ajuste no app se o valor mudou.' : '';
      if (xp.ok && xp.dados && xp.dados.mudou) {
        docC.caderneta = 'conta_paga';
        try { Financas.guardarDesfazer({ tipo: 'pagar', mes: contaFixa.mes, chave: o.chave, nome: o.nome }); } catch (eUc) {}
        _finAvisarCaderneta('Conta paga → caderneta', 'Pagamento de ' + _fmtBRL(p.valor) + ' (' + p.estabelecimento + '): marquei ' + o.nome + ' como paga.' + difV + ' Diga desfaz para tirar.', 'registro');
      } else if (xp.ok) {
        docC.caderneta = 'conta_ja_paga';
        _finAvisarCaderneta('Conta paga', o.nome + ' já estava marcada como paga na caderneta. Não registrei de novo o pagamento de ' + _fmtBRL(p.valor) + '.', 'registro');
      } else {
        docC.caderneta = 'recusado'; docC.cadernetaErro = String(xp.erro || '').substring(0, 120);
        _finAvisarCaderneta('Conta paga', 'Vi o pagamento de ' + _fmtBRL(p.valor) + ' (' + p.estabelecimento + '), mas não consegui marcar ' + o.nome + ' como paga. Marque no app.', 'falha');
      }
      Firestore.setDoc(_FIN_COL, idFin, docC);
      return { regra: 'gasto_banco', acao: 'conta_fixa', status: docC.caderneta, conta: o.nome };
    }
    if (contaFixa && contaFixa.o.outroPaga) p.estabelecimento = contaFixa.o.nome + ' – ' + p.estabelecimento + ' (conta que outra pessoa paga, saiu do seu saldo)';
    var cat = contaFixa ? 'Casa' : Financas.categoriaDe(p.estabelecimento);
    var doc = { app: d.app || '', pacote: d.pacote || '', titulo: d.titulo || '', texto: d.texto || '', bruto: ((d.titulo || '') + ' | ' + (d.texto || '')).trim(),
                em: em, dia: dia, tipo: 'gasto_banco', valor: p.valor, estabelecimento: p.estabelecimento, meio: p.meio, categoria: cat, origem: p.origem, parseado: true, versaoParser: 1 };
    var rotulo = p.meio === 'Cartão de crédito' ? 'no crédito' : 'no débito/pix';
    if (!p.auto) {
      doc.caderneta = 'aguarda_validacao';
      _finAvisarCaderneta('Gasto no banco', _fmtBRL(p.valor) + ' em ' + p.estabelecimento + ' (' + rotulo + '). Não registrei sozinho; diga o gasto por voz para eu lançar.', 'validacao');
    } else {
      var r = Financas.registrarGasto({ origem: p.origem, chave: idFin, data: dia, valor: p.valor, meio: p.meio, categoria: cat, descricao: p.estabelecimento });
      if (!r.ok) {
        doc.caderneta = r.definitivo ? 'recusado' : 'pendente'; doc.cadernetaErro = String(r.erro || '').substring(0, 120);
        _finAvisarCaderneta('Gasto no banco', r.definitivo
          ? 'A caderneta recusou o gasto de ' + _fmtBRL(p.valor) + ' em ' + p.estabelecimento + '. Registre à mão.'
          : 'Não consegui falar com a caderneta agora. Registro o gasto de ' + _fmtBRL(p.valor) + ' em ' + p.estabelecimento + ' assim que ela voltar.', 'falha');
      }
      else if (r.criado) {
        doc.caderneta = 'registrado';
        try { Financas.guardarDesfazer({ tipo: 'gasto', via: p.origem, chave: idFin, valor: p.valor, descricao: p.estabelecimento }); } catch (eU) {}
        _finAvisarCaderneta('Gasto → caderneta', 'Registrei ' + _fmtBRL(p.valor) + ' em ' + p.estabelecimento + ' (' + rotulo + ', ' + cat + '). Diga desfaz para tirar.', 'registro');
      } else {
        doc.caderneta = r.motivo === 'ja_existe' ? 'duplicado_manual' : 'duplicado';
        if (doc.caderneta === 'duplicado_manual') _finAvisarCaderneta('Gasto no banco', 'Já havia um gasto igual na caderneta (' + _fmtBRL(p.valor) + ' em ' + p.estabelecimento + '). Não dupliquei.', 'registro');
      }
    }
    if (!opts.simular) Firestore.setDoc(_FIN_COL, idFin, doc);
    return { regra: 'gasto_banco', acao: 'gasto_banco', status: doc.caderneta, categoria: cat };
  } catch (e) { return { regra: 'gasto_banco', acao: 'gasto_banco', erro: String(e.message).substring(0, 120) }; }
}

/** Desliga com SWILE_PARA_CADERNETA=nao. */
function _swileParaCadernetaAtivo() {
  return String(PropertiesService.getScriptProperties().getProperty('SWILE_PARA_CADERNETA') || 'sim').toLowerCase() !== 'nao';
}
/** De onde vem o saldo do Swile: 'caderneta' (padrão) ou 'firestore' (o saldo que ele informava, mantido como reserva). */
function _swileFonte() {
  return String(PropertiesService.getScriptProperties().getProperty('SWILE_FONTE') || 'caderneta').toLowerCase() === 'firestore' ? 'firestore' : 'caderneta';
}

/** Manda a compra interpretada para a caderneta. → {status:'registrado'|'duplicado'|'pendente'|'recusado'|'estorno_manual'|'ignorado', erro?} ou null. */
function _finParaCaderneta(doc, p, idFin) {
  try {
    if (!_swileParaCadernetaAtivo() || typeof Financas === 'undefined' || !Financas.configurado()) return null;
    if (!p || !p.completo) return null;
    if (p.tipo === 'estorno') {
      // A caderneta não tem "estorno" (e apagar um gasto é decisão dele): avisa para ele ajustar na mão.
      _finAvisarCaderneta('Estorno no Swile', 'Estorno de ' + _fmtBRL(p.valor) + ' em ' + (p.estabelecimento || 'um estabelecimento') + ' (' + p.carteira + '). Ajuste o gasto na caderneta.', 'estorno');
      return { status: 'estorno_manual' };
    }
    if (p.tipo !== 'compra') return null;
    var r = Financas.registrarGastoSwile({ chave: idFin, data: doc.dia, carteira: p.carteira, valor: p.valor, estabelecimento: p.estabelecimento });
    if (!r.ok) {
      _finAvisarCaderneta('Swile → caderneta', r.definitivo
        ? 'A caderneta recusou a compra de ' + _fmtBRL(p.valor) + (p.estabelecimento ? ' em ' + p.estabelecimento : '') + '. Registre à mão.'
        : 'Não consegui falar com a caderneta agora. Registro a compra de ' + _fmtBRL(p.valor) + (p.estabelecimento ? ' em ' + p.estabelecimento : '') + ' assim que ela voltar.', 'falha');
      return { status: r.definitivo ? 'recusado' : 'pendente', erro: String(r.erro || '').substring(0, 120) };
    }
    if (r.criado) _finAvisarCaderneta('Swile → caderneta', 'Registrei ' + _fmtBRL(p.valor) + (p.estabelecimento ? ' em ' + p.estabelecimento : '') + ' no ' + p.carteira + '.', 'registro');
    return { status: r.criado ? 'registrado' : 'duplicado' };
  } catch (e) { return { status: 'pendente', erro: String(e.message).substring(0, 120) }; }
}
function _nomeBanco(o) { return o === 'mp' ? 'Mercado Pago' : (o === 'bd' ? 'Bradesco' : 'Itaú'); }
function _fmtBRL(v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ','); }

/** Aviso financeiro: notificação do MacroDroid E o MESMO texto falado pela voz do celular (14/10: ele recebeu o aviso e o Jarvis não falou).
 *  Fora da janela de silêncio (22:30–07:00) fica só a notificação. A fala sai pelo TTS do aparelho, nunca vira arquivo no Drive.
 *  O log guarda a contagem, nunca o valor. SWILE_AVISO_REGISTRO=nao cala só os avisos de registro. */
/** Botões da notificação do aviso financeiro, pelo que o próprio texto pede: "Diga sim ou não" → Sim/Não; "Diga desfaz" → Desfaz. Vazio = sem botões. */
function _finAcoesDoTexto(texto) {
  var t = String(texto || '');
  if (/sim ou n[ãa]o/i.test(t)) return 'sim,nao';
  if (/(^|[^a-zà-ú])desfaz([^a-zà-ú]|$)/i.test(t)) return 'desfaz';
  return '';
}

function _finAvisarCaderneta(titulo, texto, origem) {
  try {
    if (origem === 'registro' && String(PropertiesService.getScriptProperties().getProperty('SWILE_AVISO_REGISTRO') || 'sim').toLowerCase() === 'nao') return;
    if (typeof _avisarDono === 'function') _avisarDono({ origem: 'swile_' + origem, titulo: titulo, texto: texto, falar: texto, falarLocal: true, acoes: _finAcoesDoTexto(texto), logResumo: 'swile→caderneta: ' + origem + ' [valor não registrado]' });
  } catch (e) {}
}

/** Reenvia à caderneta as compras que ficaram 'pendente' (rede/Worker fora). No tick de 15 min; só olha os últimos 3 dias. */
function _finReenviarPendentes() {
  var feitos = 0, falhas = 0;
  try {
    if (!_swileParaCadernetaAtivo() || typeof Financas === 'undefined' || !Financas.configurado()) return { ok: true, pulou: true };
    var desde = Date.now() - 3 * 86400000;
    _finLer(120).forEach(function (it) {
      var d = it.d;
      if (d.caderneta === 'pendente' && d.tipo === 'gasto_banco' && Number(d.em || 0) >= desde && d.valor) {
        var rb = Financas.registrarGasto({ origem: d.origem, chave: it.id, data: d.dia, valor: d.valor, meio: d.meio, categoria: d.categoria, descricao: d.estabelecimento });
        var pb = rb.ok ? { caderneta: rb.criado ? 'registrado' : (rb.motivo === 'ja_existe' ? 'duplicado_manual' : 'duplicado'), cadernetaErro: null } : (rb.definitivo ? { caderneta: 'recusado', cadernetaErro: String(rb.erro || '').substring(0, 120) } : null);
        if (pb) { try { Firestore.updateDoc(_FIN_COL, it.id, pb); } catch (eB) {} }
        if (rb.ok) feitos++; else falhas++;
        return;
      }
      if (d.caderneta !== 'pendente' || Number(d.em || 0) < desde || d.tipo !== 'compra' || !d.valor || !d.carteira) return;
      var r = Financas.registrarGastoSwile({ chave: it.id, data: d.dia, carteira: d.carteira, valor: d.valor, estabelecimento: d.estabelecimento });
      var patch = r.ok ? { caderneta: r.criado ? 'registrado' : 'duplicado', cadernetaErro: null } : (r.definitivo ? { caderneta: 'recusado', cadernetaErro: String(r.erro || '').substring(0, 120) } : null);
      if (patch) { try { Firestore.updateDoc(_FIN_COL, it.id, patch); } catch (e) {} }
      if (r.ok) feitos++; else falhas++;
    });
  } catch (e) { Logger.log('[swile→caderneta] ' + e.message); }
  return { ok: true, reenviados: feitos, falhas: falhas };
}

/** Lê os lançamentos brutos, mais recentes primeiro. SEM poda: aqui nada expira. */
function _finLer(limite) {
  var docs = [];
  try { docs = Firestore.listDocs(_FIN_COL, 500) || []; } catch (e) { return []; }
  var itens = docs.map(function (x) { return { id: x.id, d: x.dados || {} }; });
  itens.sort(function (a, b) { return Number(b.d.em || 0) - Number(a.d.em || 0); });
  return itens.slice(0, limite || 100);
}


/* ── FASE 2: PARSER DAS NOTIFICAÇÕES DO SWILE ──────────────────────────────────────────────
 * Escrito sobre UMA amostra real de compra:
 *   "Compra aprovada de R$ 1,19 na carteira Refeição e Alimentação, no estabelecimento PADARIA MIRAGO."
 * A recarga NÃO traz número, então ela não move saldo — quem move é a compra (e o estorno).
 * O bruto continua gravado ao lado do interpretado: se o formato variar (compra negada,
 * transferência, outro idioma), dá para reprocessar tudo com reprocessarFinanceiro().
 */
var _FIN_CARTEIRAS = {
  livre:      /saldo livre/i,   // 16/12/2026: carteira "Saldo Livre" (crédito livre, aceito em qualquer lugar)
  voucher:    /refei[çc][ãa]o|alimenta[çc][ãa]o|voucher/i,
  mobilidade: /mobilidade|combust[íi]vel|transporte|posto/i
};

/** Interpreta título+texto. Devolve null se não reconhecer o tipo — nunca chuta. */
function _finParse(titulo, texto) {
  var t = String((titulo || '') + '. ' + (texto || '')).replace(/\s+/g, ' ').trim();
  var b = t.toLowerCase();

  // Propaganda não é movimento. 09/11: "Suas compras no Voucher podem valer um iPhone e cupons Uber
  // de R$ 100. Cadastre-se na Promoção!" casou com /compra/, virou compra de R$ 100 e foi para a
  // caderneta. Sem "estabelecimento" nem verbo de aprovação/débito, texto de promoção é descartado.
  if (/promo[çc][ãa]o|cadastre-se|cupons?\b|sorteio|premiad|concorra|participe|ganhe/.test(b) &&
      !/no estabelecimento|compra aprovada|debitad/.test(b)) return null;

  var tipo = null;
  if (/estorn|devolv|cancelad|reembols/.test(b)) tipo = 'estorno';
  else if (/carga nova|recarga|recarregad|cr[eé]dito dispon/.test(b)) tipo = 'recarga';
  else if (/\bcompra\b|pagamento|debitad|transa[çc][ãa]o/.test(b)) tipo = 'compra';
  if (!tipo) return null;

  // Valor em formato BR. "R$ 1,19" · "R$ 1.234,56" · "R$ 89"
  var mv = t.match(/R\$\s*([\d.]*\d(?:,\d{2})?)/i);
  var valor = mv ? _finNum(mv[1]) : null;

  // A carteira NOMEADA ("na carteira Saldo Livre, no estabelecimento AUTO POSTO") vence a palavra do estabelecimento:
  // 16/12 o "posto" da loja fez uma compra do Saldo Livre virar mobilidade.
  var carteira = null;
  var mc = t.match(/na carteira\s+([^,.;]{2,40})/i);
  var alvo = mc ? mc[1] : t;
  ['livre', 'voucher', 'mobilidade'].forEach(function (k) {
    if (!carteira && _FIN_CARTEIRAS[k].test(alvo)) carteira = k;
  });
  if (!carteira && mc) ['livre', 'voucher', 'mobilidade'].forEach(function (k) {
    if (!carteira && _FIN_CARTEIRAS[k].test(t)) carteira = k;
  });

  // "no estabelecimento X" é o formato do Swile; o resto é rede de segurança.
  var me = t.match(/no estabelecimento\s+([^.,;]{2,60})/i) ||
           t.match(/estabelecimento[:\s]+([^.,;]{2,60})/i);
  var estab = me ? me[1].trim().replace(/[.\s]+$/, '') : null;

  return { tipo: tipo, valor: valor, carteira: carteira, estabelecimento: estab,
           completo: !!(valor !== null && carteira) };
}

/** Move o saldo. Compra debita, estorno credita, recarga não mexe (não traz valor). */
function _finAplicarSaldo(p) {
  if (!p || !p.completo) return { aplicado: false, motivo: 'lançamento incompleto' };
  if (p.tipo === 'recarga') return { aplicado: false, motivo: 'recarga não traz valor' };
  var sd = obterSaldoFinanceiro();
  var atual = sd[p.carteira];
  if (atual === null || atual === undefined) return { aplicado: false, motivo: 'saldo da carteira ainda não informado' };
  var delta = (p.tipo === 'estorno') ? p.valor : -p.valor;
  var novo = Math.round((Number(atual) + delta) * 100) / 100;
  var args = { origem: 'lancamento' };
  args[p.carteira] = novo;
  var r = definirSaldoFinanceiro(args);
  return { aplicado: r.ok, carteira: p.carteira, de: atual, para: novo, delta: delta };
}

/** Reinterpreta TUDO que está guardado como bruto. Idempotente: só aplica saldo uma vez. */
function reprocessarFinanceiro(args) {
  args = args || {};
  var itens = _finLer(500), lidos = 0, aplicados = 0, semParse = [];
  itens.forEach(function (it) {
    var d = it.d;
    var p = _finParse(d.titulo, d.texto);
    if (!p) { semParse.push((d.titulo || '') + ' | ' + (d.texto || '')); return; }
    lidos++;
    var patch = { tipo: p.tipo, valor: p.valor, carteira: p.carteira,
                  estabelecimento: p.estabelecimento, parseado: true, versaoParser: 1 };
    // só move saldo se ainda não moveu para este lançamento
    if (args.aplicarSaldo === true && d.aplicado !== true && p.completo && p.tipo !== 'recarga') {
      var ap = _finAplicarSaldo(p);
      if (ap.aplicado) { patch.aplicado = true; aplicados++; }
    }
    try { Firestore.updateDoc(_FIN_COL, it.id, patch); } catch (e) {}
  });
  return { ok: true, total: itens.length, interpretados: lidos, saldoAplicado: aplicados,
           naoReconhecidos: semParse.slice(0, 10) };
}

/** Extrato determinístico (zero LLM). args {dias, carteira}. */
function consultarGastos(args) {
  args = args || {};
  var dias = Number(args.dias || 30);
  var desde = Date.now() - dias * 86400000;
  var itens = _finLer(500).filter(function (i) {
    return Number(i.d.em || 0) >= desde && i.d.tipo === 'compra' && i.d.valor;
  });
  if (args.carteira) itens = itens.filter(function (i) { return i.d.carteira === args.carteira; });

  var totalV = 0, totalM = 0, totalL = 0, porEstab = {}, porDia = {};
  itens.forEach(function (i) {
    var d = i.d, v = Number(d.valor) || 0;
    if (d.carteira === 'mobilidade') totalM += v; else if (d.carteira === 'livre') totalL += v; else totalV += v;
    var e = d.estabelecimento || '(sem nome)';
    porEstab[e] = Math.round(((porEstab[e] || 0) + v) * 100) / 100;
    porDia[d.dia] = Math.round(((porDia[d.dia] || 0) + v) * 100) / 100;
  });
  var top = Object.keys(porEstab).sort(function (a, b) { return porEstab[b] - porEstab[a]; })
                  .slice(0, 5).map(function (e) { return { estabelecimento: e, total: porEstab[e] }; });
  var sd = obterSaldoFinanceiro();
  return { ok: true, dias: dias, compras: itens.length,
           gastoVoucher: Math.round(totalV * 100) / 100,
           gastoMobilidade: Math.round(totalM * 100) / 100,
           gastoSaldoLivre: Math.round(totalL * 100) / 100,
           saldoAtual: { voucher: sd.voucher, mobilidade: sd.mobilidade },
           maioresEstabelecimentos: top, porDia: porDia,
           itens: itens.slice(0, 30).map(function (i) {
             return { dia: i.d.dia, valor: i.d.valor, carteira: i.d.carteira,
                      estabelecimento: i.d.estabelecimento }; }) };
}

/** Diag da intenção financeira falada. args {frase}. */
function diagFinanceiroVoz(args) {
  args = args || {};
  var i = _interpretarFinanceiro(args.frase);
  return { ok: true, frase: args.frase, interpretado: i,
           resposta: i ? (i.tipo === 'gastos' ? _finFalarGastos(i.dias) : _finFalarSaldo(i.carteira)) : null };
}

/** Diag do parser: {texto,titulo} testa sem gravar · {reprocessar:true,aplicarSaldo} · {gastos:true} */
function diagParserFinanceiro(args) {
  args = args || {};
  if (args.reprocessar === true) return reprocessarFinanceiro(args);
  if (args.gastos === true) return consultarGastos(args);
  return { ok: true, entrada: { titulo: args.titulo, texto: args.texto },
           interpretado: _finParse(args.titulo, args.texto) };
}

/** Saldo/extrato do Swile em UMA frase, sem LLM. Saldo é fato: o modelo já respondeu só uma
 *  carteira e, no follow-up, repetiu o valor da mobilidade como se fosse o do voucher. Número
 *  não se parafraseia. args {carteira} limita a resposta a uma carteira. */
function _finFalarSaldo(carteira) {
  // FONTE ÚNICA (14/10): o saldo é o da caderneta (recarga informada − gastos no voucher). O saldo que ele dizia ao Jarvis
  // (Firestore) vira reserva: só entra se a caderneta não responder.
  if (_swileFonte() === 'caderneta') {
    var viaCad = null;
    try { viaCad = (typeof Financas !== 'undefined') ? Financas.falarSaldoSwile(carteira) : null; } catch (eCad) { viaCad = null; }
    if (viaCad) return viaCad;
  }
  var sd = obterSaldoFinanceiro();
  function br(v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ','); }
  if (sd.voucher === null && sd.mobilidade === null) {
    return 'Você ainda não me informou o saldo do Swile. Eu pergunto na próxima recarga.';
  }
  var partes = [];
  if (carteira !== 'mobilidade' && sd.voucher !== null) partes.push('voucher, ' + br(sd.voucher));
  if (carteira !== 'voucher' && sd.mobilidade !== null) partes.push('mobilidade, ' + br(sd.mobilidade));
  /* FRESCOR ANTES DO NÚMERO. O saldo aqui é uma FOTO do que ele digitou, não uma consulta ao
   * Swile — e ele gasta no cartão sem avisar o Jarvis. Em 21/09 o valor gravado dizia R$ 676,98
   * e o real era R$ 2,50: 0,4% do anunciado, com 3 dias de idade. A versão anterior falava o
   * número com confiança total e pendurava " Informado em 19/09." no fim, que em ÁUDIO passa
   * despercebido — quem ouve retém o valor, não a data.
   * Agora a ressalva vem NA FRENTE quando o dado está velho, e o número vem depois. Dizer
   * "pode estar desatualizado" custa nada; induzir alguém a contar com saldo que não existe
   * custa uma compra recusada no caixa. */
  var dias = sd.em ? Math.floor((Date.now() - Number(sd.em)) / 86400000) : null;
  var limite = Number(PropertiesService.getScriptProperties().getProperty('FIN_SALDO_VALIDADE_DIAS') || 2);
  if (!isFinite(limite) || limite < 0) limite = 2;
  var corpo = 'Saldo do Swile: ' + partes.join('; e ') + '.';
  if (dias === null) return corpo;
  if (dias > limite) {
    return 'Atenção: este saldo é de ' + (dias === 1 ? 'ontem' : dias + ' dias atrás') +
           ' e pode estar desatualizado. Na última vez que você me informou: ' +
           partes.join('; e ') + '. Se já gastou depois disso, me diga o valor novo.';
  }
  return corpo + ' Informado ' + (dias === 0 ? 'hoje' : (dias === 1 ? 'ontem' : 'há ' + dias + ' dias')) + '.';
}

/* INSIGHT por voz — determinístico. Dois verbos que o LLM não cobria:
 *  · PEDIR   "me dá uma ideia" / "quero ouvir sua ideia" — hoje só existia aceitar uma OFERTA,
 *    e a oferta expira em 20 min. Fora dessa janela o pedido caía no LLM, que se apoiava no
 *    histórico e repetia a última ação (em 10/08 devolveu a confirmação de TURNO — bug real).
 *  · GRAVAR  "anota essa ideia na wiki" — o insight já é arquivado sozinho em insights/, mas
 *    virar página em concepts/ dependia do LLM lembrar QUAL era a ideia. Em 06/08 ele perguntou
 *    "o que você quer que eu anote?" 71s depois de entregar o insight, e o assunto se perdeu.
 * Ordem importa: GRAVAR é testado ANTES de PEDIR, senão "anota essa ideia" cairia no pedir. */
function _interpretarInsight(msg) {
  var s = String(msg || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  var refIdeia = /\b(ideia|insight|sugest|dica)/.test(s);
  var verboGravar = /\b(anot|grav|salv|registr|guard)/.test(s);
  // GRAVAR: precisa do verbo E de uma referência ao que foi dito (demonstrativo + ideia, ou isso+wiki).
  if (verboGravar) {
    var refDemo = /\b(essa|esse|est[ae]|a|o)\s+(ideia|insight|sugest|dica)/.test(s);
    var refIsso = /\bisso\b/.test(s) && /\bwiki\b/.test(s);
    if (refDemo || refIsso) return { acao: 'gravar' };
    return null;   // "anota na wiki que comprei um carro" NÃO é sobre o insight
  }
  // PEDIR: referência à ideia + verbo de pedido.
  if (refIdeia && /\b(quero ouvir|quero saber|me d[aeê]|me fala|me conta|qual|tem alguma|manda|conta|fala)\b/.test(s)) {
    return { acao: 'pedir' };
  }
  return null;
}

/* Promove o insight ATUAL a uma página de concepts/ (o arquivamento em insights/ já é automático
 * no gerarInsightDiario — isto é a versão "conceito", que foi o que ele pediu nas 3 vezes). */
function _insSalvarComoConceito() {
  var ins = _insightAtual();
  if (!ins) return { ok: false, erro: 'não há insight recente para gravar' };
  try {
    var caminho = 'concepts/' + _insSlug(ins.titulo) + '.md';
    var md = '# ' + ins.titulo + '\n\n' + ins.insight + '\n\n' +
      (ins.porque ? '**Por que importa:** ' + ins.porque + '\n\n' : '') +
      (ins.acao ? '**Primeiro passo:** ' + ins.acao + '\n\n' : '') +
      '---\n\n> Insight gerado pelo Jarvis em ' + ins.dia + ' · tema: **' + ins.tema + '**\n\n' +
      'Baseado em:\n' + (ins.fontes || []).map(function (x) { return '- ' + x; }).join('\n') + '\n';
    var r = WikiMemoryService.escreverWiki(caminho, md);
    if (!r || r.status !== 'success') return { ok: false, erro: (r && (r.erro || r.mensagem)) || 'falha ao escrever' };
    try { WikiMemoryService.registrarNoLog('Insight "' + ins.titulo + '" promovido a conceito em ' + caminho + '.'); } catch (eL) {}
    return { ok: true, caminho: caminho, titulo: ins.titulo };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** "repete o briefing" / "não ouvi o briefing" → true. Exige a palavra do briefing E um sinal de repetição/perda. */
function _interpretarRepetirBriefing(msg) {
  var s = String(msg || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[?!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!/\b(briefing|resumo do dia|resumo da manha|resumo da tarde|resumo da noite|panorama)\b/.test(s)) return null;
  if (/\b(cri[ae]|agend|configur|mude|muda|cancel|desativ|ative|ativa|coloc|adicion)/.test(s)) return null;
  // "pet o briefing": o reconhecimento de voz entendeu assim "repete o briefing" (13/10, caiu no modelo e ele inventou resposta).
  return /\b(repet\w*|repit\w*|pet|rep|de novo|novamente|outra vez|perdi|nao (ouvi|escutei|consegui (ouvir|escutar))|cortou|cortado|interromp\w*|parou|travou)\b/.test(s) ? true : null;
}

/* FOLGA / FERIADO por voz — determinístico.
 * Em 12/10 (feriado) ele avisou duas vezes que não trabalhava e o Jarvis seguiu lembrando e cobrando o
 * ponto o dia todo: às 13:18 só o TURNO da frase foi aplicado ("hoje" foi ignorado) e às 14:02 o
 * modelo respondeu "não vou te lembrar" SEM chamar ferramenta nenhuma — prometeu e não fez. A pausa
 * de ponto já existia (configurarPausaPonto), mas nada na voz chegava nela.
 * Exige o DIA (hoje/amanhã) + sinal de folga. Pergunta ("hoje é feriado?") e "vou trabalhar" não entram.
 * → {dias:['hoje'|'amanha']} ou null. */
function _interpretarFolgaPonto(msg) {
  var bruto = String(msg || '');
  var s = bruto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[,;.!]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\?\s*$/.test(bruto.trim()) || /\b(sera que|qual|quais|quando|que dia|sera feriado)\b/.test(s)) return null;
  var hoje = /\bhoje\b/.test(s), amanha = /\bamanha\b/.test(s);
  // DESFAZER: "cancela a folga de amanhã", "amanhã não é mais folga". Sem dia na frase, tira hoje e amanhã.
  // Vem ANTES do guarda de "trabalhar" e do resto: "cancela" nunca pode virar uma folga nova.
  if (/\b(cancel\w*|desfa\w*|tira\w*|remov\w*|anul\w*|apag\w*)\b.{0,25}\b(folga|feriado)\b/.test(s) || /\bnao (e|eh|vai ser|vou ter|tenho) mais (folga|feriado)\b/.test(s) || /\bnao (e|eh) mais\b.{0,12}\b(folga|feriado)\b/.test(s)) {
    var dd = [];
    if (hoje) dd.push('hoje');
    if (amanha) dd.push('amanha');
    return { dias: dd.length ? dd : ['hoje', 'amanha'], remover: true };
  }
  if (!hoje && !amanha) return null;
  // trabalha mesmo assim → não é folga ("hoje vou trabalhar", "trabalho normal", "mesmo sendo feriado")
  if (/(?<!nao )(?<!nao vou )\b(vou trabalhar|trabalho normal|trabalho mesmo|trabalhando)\b/.test(s) || /\bmesmo (sendo|com|no) feriado\b/.test(s)) return null;
  var folga = /\bferiado\b|\bfolga\b|\bsem expediente\b|\bde (atestado|ferias)\b|\bnao (vou |irei |estou |to |tenho )?(trabalh|expediente)|\bnao (preciso|precisa|tenho que|devo|e preciso)( de)? (me )?(lembr|bat|marc)|\bnao me lembr/.test(s);
  if (!folga) return null;
  var dias = [];
  if (hoje) dias.push('hoje');
  if (amanha) dias.push('amanha');
  return { dias: dias };
}

/** Grava folgas de ponto por DATA (property PONTO_FOLGAS, "AAAA-MM-DD,..."). Só o dia — diferente da
 *  pausa (PONTO_PAUSA_ATE), que cala TUDO até uma data e não serve para "só amanhã". Datas passadas saem. */
function definirFolgaPonto(args) {
  args = args || {};
  var TZ = 'America/Sao_Paulo', p = PropertiesService.getScriptProperties();
  var hoje = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var amanha = Utilities.formatDate(new Date(Date.now() + 86400000), TZ, 'yyyy-MM-dd');
  var datas = (args.dias || []).map(function (d) { return d === 'hoje' ? hoje : (d === 'amanha' ? amanha : String(d)); })
    .filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); });
  if (!datas.length) return { ok: false, erro: 'nenhum dia válido' };
  var atual = String(p.getProperty('PONTO_FOLGAS') || '').split(',').filter(function (d) { return d && d >= hoje; });
  if (args.remover) {
    var tinha = atual.filter(function (d) { return datas.indexOf(d) !== -1; });
    atual = atual.filter(function (d) { return datas.indexOf(d) === -1; });
    p.setProperty('PONTO_FOLGAS', atual.join(','));
    return { ok: true, removidas: tinha, folgas: atual,
      resumo: tinha.length ? 'Certo, tirei a folga: volto a lembrar e cobrar o ponto.' : 'Não havia folga marcada nesses dias.' };
  }
  datas.forEach(function (d) { if (atual.indexOf(d) === -1) atual.push(d); });
  atual.sort();
  p.setProperty('PONTO_FOLGAS', atual.join(','));
  var quando = (datas.indexOf(hoje) !== -1 && datas.indexOf(amanha) !== -1) ? 'hoje e amanhã' : (datas.indexOf(hoje) !== -1 ? 'hoje' : 'amanhã');
  return { ok: true, folgas: atual, resumo: 'Certo, ' + quando + ' é folga: não vou lembrar nem cobrar o ponto.' };
}

/** Esse dia (AAAA-MM-DD) é folga de ponto? */
function _pontoEFolga(dia) {
  try { return String(PropertiesService.getScriptProperties().getProperty('PONTO_FOLGAS') || '').split(',').indexOf(dia) !== -1; }
  catch (e) { return false; }
}

/* TURNO DE TRABALHO por voz — determinístico.
 * Sem isto, "minha jornada essa semana é de manhã" ia para o LLM, que ANUNCIAVA os 4 horários e
 * criava só 1 alerta avulso (sem tag), deixando os 4 do turno anterior vivos — os dois turnos
 * avisando ao mesmo tempo. Aconteceu de verdade em 03/08.
 * Exige contexto de TRABALHO + palavra do turno: "boa tarde" e "vou trabalhar amanhã" NÃO entram
 * (o \b antes de "manha" impede casar dentro de "amanhã", que foi a armadilha mais perigosa). */
function _interpretarTurnoTrabalho(msg) {
  var s = String(msg || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!/\b(turno|jornada|expediente|escala|horario|trabalh|servico|plantao)/.test(s)) return null;
  var manha = /\bmanha|\bmatutin|\bde cedo\b/.test(s);
  var tarde = /\btarde\b|\bvespertin|\bnoturn|\bnoite\b/.test(s);
  if (manha && !tarde) return 'manha';
  if (tarde && !manha) return 'tarde';
  return null;   // ambíguo (citou os dois) → deixa o LLM perguntar
}

/** Texto livre → intenção financeira. null quando não for pergunta de saldo/gasto. */
// Fonte UNICA de palavras que indicam pergunta sobre o Swile. Usada pela cadeia determinística
// de voz (_interpretarFinanceiro, abaixo) E pelo filtro de ferramentas do chat (Jarvis.js) —
// antes eram duas regex divergentes: "cartão alimentação" (sem "de") passava na primeira e
// falhava na segunda, deixando o modelo responder sem a ferramenta de saldo (bug real, 05/08).
var _FIN_PALAVRAS_RE = /(swile|suav|suail|swaile|su[ai]le|saldo|vale|voucher|mobilidade|alimenta|refeic|combust|cart[ãa]o|quanto (eu )?(tenho|tem)\b|quanto sobrou|quanto resta|quanto (eu )?gastei|onde (eu )?gastei|extrato|maiores gastos)/i;

function _interpretarFinanceiro(msg) {
  var s = String(msg || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Pedido de REGISTRO não é pergunta de extrato (29/12: "Registre no meu controle financeiro… dos meus gastos" respondeu o extrato do Swile).
  if (/^\s*(por favor,?\s+)?(registr|lanc|anot)\w*\b/.test(s) && !/\d/.test(s) && !/\bsaldo\b/.test(s)) return null;
  // "suav", "suail", "swaile": o reconhecimento de voz erra o nome da marca com frequência —
  // por isso ele prefere dizer "cartão alimentação", que também entra aqui.
  var marca = _FIN_PALAVRAS_RE.test(s);
  // Pergunta sobre GASTO é inequívoca por si só: "quanto eu gastei essa semana" não precisa
  // nomear o cartão. Antes exigia a marca e caía fora, indo parar no LLM.
  var pareceGasto = /quanto (eu )?gastei|onde (eu )?gastei|extrato|maiores gastos|meus gastos|gastos d[ae]|gasto total/.test(s);
  if (!marca && !pareceGasto && !/\bsaldo\b/.test(s)) return null;
  if (pareceGasto) {
    var dias = 30;
    // Quantidade antes da unidade ("duas semanas", "3 dias", "15 dias"). Em 25/09 "nas últimas duas semanas"
    // respondia 7 dias: só a palavra "semana" era olhada.
    var _nums = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, 'três': 3, quatro: 4, cinco: 5, seis: 6, sete: 7, dez: 10, quinze: 15, trinta: 30 };
    var _q = s.match(/\b(\d{1,3}|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|dez|quinze|trinta)\s+(dias?|semanas?|m[eê]s(es)?)\b/);
    if (_q) {
      var _n = /^\d/.test(_q[1]) ? Number(_q[1]) : (_nums[_q[1]] || _nums[_q[1].replace('ê', 'e')] || 1);
      dias = /^dia/.test(_q[2]) ? _n : (/^semana/.test(_q[2]) ? _n * 7 : _n * 30);
      dias = Math.max(1, Math.min(dias, 365));
    }
    else if (/hoje/.test(s)) dias = 1; else if (/ontem/.test(s)) dias = 2; else if (/semana/.test(s)) dias = 7; else if (/m[eê]s/.test(s)) dias = 30;
    return { tipo: 'gastos', dias: dias };
  }
  /* DECLARAR o saldo, não perguntar. Até aqui o único jeito de atualizar era o painel interativo
   * da recarga — se ele perdesse aquela janela, o valor envelhecia calado e o Jarvis seguia
   * anunciando um número morto (21/09: R$ 676,98 gravado contra R$ 2,50 reais). Falar o saldo
   * novo é o gesto mais natural, e não colide com a consulta: "quanto tenho" nunca traz números.
   * Usa a mensagem ORIGINAL (não a sem-acento) porque _finLerSaldoDeTexto casa "alimentação". */
  // Só declara saldo quando a frase NOMEIA uma carteira (ou "saldo") e não é um comprovante/compra colado. 25/11: "Registre essa compra:
  // Comprovante de pagamento 24/novembro/2026 … R$ 31 … Débito no cartão Mercado Pago" virou "voucher R$ 24,00 e mobilidade R$ 2026,00"
  // (o "cartão" casava _FIN_PALAVRAS_RE e os números da DATA viraram saldos). Comprovante agora é a ação 'comprovante' do Financas.
  var _ehCompra = /comprovante|\bcompra\b|pagamento|d[eé]bito|cr[eé]dito|\bpix\b|mercado ?pago|\d{1,2}\s*\/\s*(\d{1,2}|[a-z]{3,})\s*\/\s*\d{2,4}/.test(s);
  var _nomeiaCarteira = /\bsaldo\b|voucher|refeic|alimenta|mobilidade|swile|suav|suail|swaile|vale/.test(s);
  if (!_ehCompra && _nomeiaCarteira && /\d/.test(s) && /(registr|anot|atualiz|corrig|meu saldo (e|eh|esta)|saldo (e|eh|esta)|ta em|esta em|sobrou)/.test(s)) {
    var lido = _finLerSaldoDeTexto(msg);
    if (lido && (lido.voucher !== null || lido.mobilidade !== null)) {
      return { tipo: 'definir', voucher: lido.voucher, mobilidade: lido.mobilidade };
    }
  }
  if (/\bsaldo\b|quanto (eu )?(tenho|tem)\b|quanto sobrou|quanto resta/.test(s)) {  // "quanto tem" tambem e pergunta de saldo (05/08: so "tenho" deixava passar)
    // As DUAS citadas = as duas na resposta. Era if/else-if: em 23/09 "qual o meu saldo no
    // voucher e meu saldo da mobilidade" casou 'voucher' primeiro e a mobilidade sumiu da fala.
    var querV = /voucher|refeic|alimenta/.test(s), querM = /mobilidade|combust|transporte/.test(s);
    var cart = (querV && !querM) ? 'voucher' : (querM && !querV) ? 'mobilidade' : null;
    return { tipo: 'saldo', carteira: cart };
  }
  return null;
}

/* FATOS DE RELÓGIO E AGENDA NA VOZ — sem LLM.
 * Em 23/09 às 22:08, "que horas são" respondeu "São 21:29": o modelo copiou a hora de uma
 * resposta anterior que estava no histórico da voz (janela de 2h), mesmo com a hora certa no
 * prompt de sistema. Minutos depois, "o que eu tenho na agenda amanhã" respondeu "Reunião de
 * Alinhamento às 14:00" SEM chamar a ferramenta de agenda — o evento não existia (agenda vazia).
 * Hora, data e compromissos são fatos: saem do relógio e da agenda, nunca do modelo.
 * Brasília é UTC-3 fixo desde 2019 (sem horário de verão) — dá para calcular sem Utilities,
 * e o mesmo código roda igual no GAS e nos testes locais. */
var _DIAS_SEMANA_PT = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
var _MESES_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function _partesBRT(d) {
  var b = new Date(d.getTime() - 3 * 3600000);
  return { ano: b.getUTCFullYear(), mes: b.getUTCMonth(), dia: b.getUTCDate(), dow: b.getUTCDay(), h: b.getUTCHours(), m: b.getUTCMinutes() };
}
function _horaFalada(h, m) { return h + 'h' + (m ? (m < 10 ? '0' + m : String(m)) : ''); }
/** Meia-noite (BRT) do dia `d` deslocado `mais` dias, como Date real. */
function _inicioDiaBRT(d, mais) {
  var p = _partesBRT(d);
  return new Date(Date.UTC(p.ano, p.mes, p.dia + (mais || 0)) + 3 * 3600000);
}

/** Reconhece pedido de hora, data ou agenda. → {via:'relogio'|'agenda', ...} ou null. */
function _interpretarFatoVoz(msg) {
  var s = String(msg || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[?!.,;:]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(ok |oi |ei |e ai )?(jarvis )?/, '').replace(/( jarvis| por favor| agora| ai)+$/, '').trim();
  // DESPERTADOR. A macro das 6h manda "Você é meu despertador agora. Me dê um bom dia caloroso me
  // chamando de Bruno, anuncie a hora atual...". Desde 28/09 o "hora atual" caía na regra do relógio
  // e o despertar virou só "São 6h.". Antes ia ao modelo, que em 24/09 anunciou "um evento
  // importante" sem consultar a agenda. Despertar é fato composto: saudação, hora, data e a agenda
  // real do dia, tudo do código. Vem antes do `mexe` porque o pedido pode dizer "lembre"; "cria um
  // despertador às 6" não casa (é comando do aparelho e segue para o modelo).
  if (/\b(voce e|seja|sera|vai ser) (o )?meu despertador\b/.test(s)) return { via: 'despertador' };
  // Pedido de MUDANÇA na agenda não é consulta: marcar, cancelar, mover — isso é do modelo.
  var mexe = /\b(marc|agend(ar|e|ou|ei|amos)\b|cri[ae]|adicion|coloc|bot[ae]|inclu|cancel|remov|exclu|desmarc|mud[ae]|alter|lembr)/.test(s);
  // "que horas eu bato o ponto" e "que horas é a reunião" NÃO são o relógio: o pedido tem de
  // TERMINAR na pergunta (a limpeza acima já tirou "agora", "jarvis", "por favor").
  var hora = /(^|\b)que horas? (sao|e|eh)$/.test(s) || /\bhoras? (de )?(atual|certa)\b/.test(s) ||
             /\b(fala|diz|diga|informa|fale)\w* (a |que )?horas?$/.test(s) || /^horas?$/.test(s) ||
             // 04/10: "qual e o dia de hoje e quantas horas" respondeu so a data. "quantas horas" so conta
             // no FIM do pedido ("quantas horas eu trabalhei" nao e o relogio).
             /\b(e )?(quantas|que) horas( sao| e)?$/.test(s);
  var data = /\bque dia (e|eh) hoje$/.test(s) || /\bhoje e que dia$/.test(s) || /\bque data e hoje$/.test(s) ||
             /\b(data|dia) (de hoje|atual)\b/.test(s) || /\b(fala|diz|diga|informa|fale)\w* (a )?data$/.test(s);
  // Pedido composto: "me diga a data e a hora", "fala o dia e a hora", "qual a data de hoje".
  // Em 25/09 o "me diga a data e a hora" escapou das regras acima, foi ao LLM (162 s) e voltou
  // "São 8h40" às 8h53 — hora copiada do histórico de novo.
  var comp = s.match(/^(me )?(diga|fala|diz|informa|fale|qual|quais)\w*( me)? (a |o |qual |que )?(data|dia|hora|horas)( atual| certa| de hoje| agora)?( e (a |o )?(data|dia|hora|horas)( atual| certa| de hoje| agora)?)?$/);
  if (comp && !mexe) {
    var pedidos = [comp[5], comp[9]].filter(Boolean).join(' ');
    hora = hora || /hora/.test(pedidos);
    data = data || /data|dia/.test(pedidos);
  }
  if ((hora || data) && !mexe) return { via: 'relogio', hora: hora, data: data };
  // E-MAILS NÃO LIDOS — leitura, sem LLM. Em 25/09 "resuma meus e-mails não lidos" pelo modelo levou
  // 353 s, listou 3 vezes, pesquisou na web sem motivo e devolveu lista em markdown para ser FALADA.
  // Ação sobre e-mail (enviar, responder, apagar, arquivar) continua com o modelo — e com o gate P2.
  if (/\b(e-?mails?|emails?|caixa de entrada)\b/.test(s) &&
      /\b(resum\w*|l[eê]\w*|leia|quais|tenho|chegou|chegaram|novos?|n[aã]o lidos?)\b/.test(s) &&
      !/\b(envi\w*|mand\w*|respond\w*|encaminh\w*|apag\w*|exclu\w*|arquiv\w*|marc\w*|escrev\w*|rascunh\w*|busc\w*|procur\w*|pesquis\w*)\b/.test(s) &&
      !/\be-?mails? (do|da|dos|das|sobre) /.test(s)) {   // "o e-mail do banco" = um específico → modelo
    return { via: 'emails' };
  }
  if (mexe) return null;
  var falaDeAgenda = /\b(agenda|compromissos?|eventos?|reunio(es)?|reuniao)\b/.test(s);
  var tenho = /\bo que (eu )?tenho\b/.test(s);
  var periodo = /\bamanha\b/.test(s) ? 'amanha' : /\bhoje\b/.test(s) ? 'hoje'
              : /\b(essa|esta|nesta|da) semana\b|\bproximos dias\b/.test(s) ? 'semana' : null;
  if ((falaDeAgenda || tenho) && periodo) return { via: 'agenda', periodo: periodo };
  if (falaDeAgenda && /\b(minha agenda|agenda de hoje|meus compromissos)\b/.test(s)) return { via: 'agenda', periodo: 'hoje' };
  return null;
}

/** Feriado NACIONAL do dia (mes0 = 0..11) ou null. Fixos + Sexta-feira Santa (Páscoa - 2, algoritmo de Meeus). */
function _feriadoNacional(ano, mes0, dia) {
  var fixos = { '0-1': 'Confraternização Universal', '3-21': 'Tiradentes', '4-1': 'Dia do Trabalho', '8-7': 'Independência do Brasil',
                '9-12': 'Nossa Senhora Aparecida', '10-2': 'Finados', '10-15': 'Proclamação da República', '10-20': 'Consciência Negra', '11-25': 'Natal' };
  if (fixos[mes0 + '-' + dia]) return fixos[mes0 + '-' + dia];
  var a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mesP = Math.floor((h + l - 7 * m + 114) / 31) - 1, diaP = ((h + l - 7 * m + 114) % 31) + 1;
  var sexta = new Date(Date.UTC(ano, mesP, diaP - 2));
  if (sexta.getUTCMonth() === mes0 && sexta.getUTCDate() === dia) return 'Sexta-feira Santa';
  return null;
}

/** Bom dia do despertador: saudação, hora, dia e a agenda REAL de hoje. Sem LLM. */
function _falarDespertador(agora) {
  agora = agora || new Date();
  var p = _partesBRT(agora);
  var saud = p.h < 12 ? 'Bom dia' : (p.h < 18 ? 'Boa tarde' : 'Boa noite');
  var deste = (p.dow === 0 || p.dow === 6) ? 'deste ' : 'desta ';   // "deste sábado", "desta quinta"
  var txt = saud + ', Bruno! São ' + _horaFalada(p.h, p.m) + ' ' + deste + _DIAS_SEMANA_PT[p.dow] + ', ' +
            (p.dia === 1 ? '1º' : p.dia) + ' de ' + _MESES_PT[p.mes] + '.';
  // Em 12/10 ele só descobriu que o ponto seguia valendo quando o Jarvis cobrou. Dizer cedo que é feriado
  // lembra de avisar que não trabalha (e deixa claro que o Jarvis sabe).
  try { var _fer = _feriadoNacional(p.ano, p.mes, p.dia); if (_fer) txt += ' Hoje é feriado nacional: ' + _fer + '.'; } catch (eFe) {}
  var ag = '';
  try { ag = _falarAgenda('hoje', agora); } catch (e) {}
  return txt + (ag ? ' ' + ag : '') + ' Tenha um ótimo dia.';
}

function _falarRelogio(f, agora) {
  var p = _partesBRT(agora || new Date());
  var dataTxt = _DIAS_SEMANA_PT[p.dow] + ', ' + p.dia + ' de ' + _MESES_PT[p.mes] + ' de ' + p.ano;
  if (f.hora && f.data) return 'Hoje é ' + dataTxt + ', e são ' + _horaFalada(p.h, p.m) + '.';
  if (f.data) return 'Hoje é ' + dataTxt + '.';
  return 'São ' + _horaFalada(p.h, p.m) + '.';
}

/** Não lidos da caixa de entrada, em frase falável: remetente (sem o endereço) e assunto. */
function _falarEmails() {
  var threads, total;
  try { threads = GmailApp.search('is:unread in:inbox', 0, 5) || []; }
  catch (e) { return 'Não consegui ler seus e-mails agora.'; }
  try { total = GmailApp.getInboxUnreadCount(); } catch (e2) { total = threads.length; }
  if (!threads.length || !total) return 'Você não tem e-mails não lidos na caixa de entrada.';
  var itens = threads.map(function (t) {
    var de = '';
    try { de = String(t.getMessages()[0].getFrom() || ''); } catch (e3) {}
    de = de.replace(/<[^>]*>/g, '').replace(/["']/g, '').trim() || 'remetente desconhecido';
    var ass = String(t.getFirstMessageSubject() || 'sem assunto').replace(/\s+/g, ' ').trim();
    if (ass.length > 70) ass = ass.slice(0, 70).replace(/\s+\S*$/, '') + '…';
    return 'de ' + de + ', sobre ' + ass;
  });
  var plural = total > 1;
  return 'Você tem ' + total + ' e-mail' + (plural ? 's' : '') + ' não lido' + (plural ? 's' : '') + '. ' +
         (total > itens.length ? 'Os ' + itens.length + ' mais recentes: ' : '') + itens.join('; ') + '.';
}

/** Lê a agenda de verdade (CalendarApp) e fala o resultado. Agenda vazia é dito como vazia. */
function _falarAgenda(periodo, agora) {
  agora = agora || new Date();
  var ini, fim, rotulo;
  if (periodo === 'amanha') { ini = _inicioDiaBRT(agora, 1); fim = _inicioDiaBRT(agora, 2); rotulo = 'Amanhã'; }
  else if (periodo === 'semana') { ini = agora; fim = _inicioDiaBRT(agora, 7); rotulo = 'Nos próximos 7 dias'; }
  else { ini = agora; fim = _inicioDiaBRT(agora, 1); rotulo = 'Hoje'; }
  var evs;
  try { evs = CalendarApp.getDefaultCalendar().getEvents(ini, fim); }
  catch (e) { return 'Não consegui ler a sua agenda agora.'; }
  if (!evs || !evs.length) {
    return rotulo + (periodo === 'hoje' ? ', daqui até o fim do dia,' : '') + ' você não tem nada na agenda.';
  }
  var itens = evs.slice(0, 6).map(function (e) {
    var t = String(e.getTitle() || 'sem título');
    if (e.isAllDayEvent && e.isAllDayEvent()) return (periodo === 'semana' ? _DIAS_SEMANA_PT[_partesBRT(e.getStartTime()).dow] + ', ' : '') + 'o dia todo, ' + t;
    var p = _partesBRT(e.getStartTime());
    return (periodo === 'semana' ? _DIAS_SEMANA_PT[p.dow] + ' ' : '') + 'às ' + _horaFalada(p.h, p.m) + ', ' + t;
  });
  var resto = evs.length - itens.length;
  var lista = itens.length > 1 ? itens.slice(0, -1).join('; ') + '; e ' + itens[itens.length - 1] : itens[0];
  return rotulo + ': ' + lista + (resto > 0 ? '; e mais ' + resto + '.' : '.');
}

/** Extrato falado, determinístico. */
function _finFalarGastos(dias) {
  var g = consultarGastos({ dias: dias });
  function br(v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ','); }
  if (!g.compras) return 'Não registrei nenhuma compra do Swile nos últimos ' + dias + ' dias.';
  var top = (g.maioresEstabelecimentos || [])[0];
  // "No cartão Swile": a frase solta ("R$ 187,32 no total") soava como o gasto TOTAL dele; é só o cartão de benefícios (15/10: ele perguntou logo depois do cartão do Mercado Pago)
  return 'No cartão Swile, nos últimos ' + dias + ' dias: ' + g.compras + ' compra' + (g.compras > 1 ? 's' : '') +
         ', ' + br(g.gastoVoucher + g.gastoMobilidade) + ' no total.' +
         (top ? ' Maior gasto: ' + top.estabelecimento + ', ' + br(top.total) + '.' : '') +
         ' ' + _finFalarSaldo(null);
}
/** Diag da fase 1. args {} lista · {limpar:true} · {simular:{app,titulo,texto}} */
function diagFinanceiro(args) {
  args = args || {};
  if (args.limpar === true) {
    var n = 0;
    try { (Firestore.listDocs(_FIN_COL, 500) || []).forEach(function (x) { Firestore.deleteDoc(_FIN_COL, x.id); n++; }); } catch (e) {}
    return { ok: true, removidos: n };
  }
  if (args.simular) return _finGuardarBruto(args.simular);
  var itens = _finLer(Number(args.limite || 50));
  return { ok: true, total: itens.length, fase: 1,
           nota: 'Fase 1: só captura bruta. O parser entra na fase 2, com amostras reais.',
           lancamentos: itens.map(function (i) {
             return { em: new Date(Number(i.d.em)).toISOString(), app: i.d.app,
                      titulo: i.d.titulo, texto: i.d.texto, parseado: i.d.parseado === true }; }) };
}


/* ── SALDO DO SWILE: âncora informada por ele ──────────────────────────────────────────────
 * A notificação de recarga do Swile NÃO traz número ("Tem carga nova no seu Swile! / Já decidiu
 * como vai usar?"). É isca de marketing, não aviso de crédito. Então a âncora do saldo não pode
 * vir dela — mas a de SAÍDA vem completa ("Compra aprovada de R$ 1,19 na carteira Refeição e
 * Alimentação, no estabelecimento PADARIA MIRAGO"), e é o que permite decrementar.
 * Desenho: a recarga DISPARA uma notificação interativa pedindo os dois saldos; ele digita uma
 * vez por mês e o Jarvis debita sozinho o resto do tempo.
 */
var _FIN_SALDO = 'FIN_SALDO';

/** "1.234,56" | "700,50" | "700" → número. Formato BR: vírgula decimal, ponto de milhar. */
function _finNum(v) {
  var t = String(v === undefined || v === null ? '' : v).replace(/[^\d.,]/g, '');
  if (!t) return null;
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  // 09/12: "Você recebeu R$ 1.000" (Mercado Pago, sem centavos) virava R$ 1,00. Ponto seguido de grupos de 3 dígitos é milhar.
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  else t = t.replace(/,/g, '');
  var n = Number(t);
  return (isFinite(n) && n >= 0) ? n : null;
}

/** Grava a âncora. args {voucher, mobilidade, origem}. Campo ausente NÃO apaga o que já havia. */
function definirSaldoFinanceiro(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  var atual = obterSaldoFinanceiro();
  var v = (args.voucher !== undefined) ? _finNum(args.voucher) : atual.voucher;
  var m = (args.mobilidade !== undefined) ? _finNum(args.mobilidade) : atual.mobilidade;
  if (v === null && m === null) return { ok: false, erro: 'nenhum valor válido informado' };
  var doc = { voucher: v, mobilidade: m, em: Date.now(), origem: String(args.origem || 'manual') };
  try { p.setProperty(_FIN_SALDO, JSON.stringify(doc)); } catch (e) { return { ok: false, erro: e.message }; }
  return { ok: true, saldo: doc };
}

function obterSaldoFinanceiro() {
  try {
    var d = JSON.parse(PropertiesService.getScriptProperties().getProperty(_FIN_SALDO) || 'null');
    if (d) return d;
  } catch (e) {}
  return { voucher: null, mobilidade: null, em: null, origem: null };
}

/** Extrai um ou dois valores de texto livre ("700, 250" · "voucher 700 mobilidade 250"). */
/* As duas ORDENS em que um saldo é dito. A versão anterior só entendia "voucher 2,50" (rótulo
 * antes), porque nasceu do painel interativo, onde ele DIGITA. Falando, a ordem natural em
 * português é a inversa — "2,50 no voucher e 0,38 na mobilidade" — e aí o \D{0,12} atravessava o
 * conector: o rótulo "voucher" casava com o número do OUTRO cartão ("voucher e 0,38"), gravando
 * 0,38 como voucher. Silencioso e errado.
 * Agora os conectores são explícitos e curtos, e "e" fica DE FORA de propósito: é o que separa
 * as duas carteiras, nunca o que liga um rótulo ao seu valor. Número-antes tem prioridade. */
var _FIN_ROTULO_VOUCHER = 'voucher|refei[çc][ãa]o|alimenta[çc][ãa]o';
var _FIN_ROTULO_MOBIL   = 'mobilidade|combust[íi]vel|transporte';

var _FIN_LIGA_ANTES  = '(?:reais?\\s*)?(?:n[oa]|em|d[eoa]|para)?';          // "2,50 no voucher"
var _FIN_LIGA_DEPOIS = '(?:[:=]|est[áa]\\s*em|[ée]h?|de|em|com)?';          // "voucher: 2,50"

/** A frase inteira tem UMA orientação, não uma por carteira. Decidir por rótulo isoladamente
 *  produzia leituras cruzadas: em "voucher 2,50 mobilidade 0,38" o número-antes casava
 *  "2,50 mobilidade" e dava 2,50 às duas. Aqui a orientação sai do PRIMEIRO rótulo — se houver
 *  número logo antes dele, a frase toda é número-antes; senão, rótulo-antes. */
function _finOrientacao(t) {
  var m = t.match(new RegExp('(' + _FIN_ROTULO_VOUCHER + '|' + _FIN_ROTULO_MOBIL + ')', 'i'));
  if (!m) return 'depois';
  // Só o que vem ANTES do PRIMEIRO rótulo decide. Varrer a frase inteira achava o número da
  // outra carteira ("voucher 2,50 mobilidade" casava "2,50 mobilidade") e invertia tudo.
  return new RegExp('[\\d.,]*\\d\\s*' + _FIN_LIGA_ANTES + '\\s*$', 'i').test(t.slice(0, m.index))
    ? 'antes' : 'depois';
}

function _finValorDoRotulo(t, rotulos, orientacao) {
  var re = (orientacao === 'antes')
    ? new RegExp('([\\d.,]*\\d)\\s*' + _FIN_LIGA_ANTES + '\\s*(?:' + rotulos + ')', 'i')
    : new RegExp('(?:' + rotulos + ')\\s*' + _FIN_LIGA_DEPOIS + '\\s*([\\d.,]*\\d)', 'i');
  var m = t.match(re);
  return m ? _finNum(m[1]) : null;
}

function _finLerSaldoDeTexto(txt) {
  var t = String(txt || '');
  var temRotulo = new RegExp('(' + _FIN_ROTULO_VOUCHER + '|' + _FIN_ROTULO_MOBIL + ')', 'i').test(t);
  if (temRotulo) {
    var ori = _finOrientacao(t);
    var v = _finValorDoRotulo(t, _FIN_ROTULO_VOUCHER, ori);
    var m = _finValorDoRotulo(t, _FIN_ROTULO_MOBIL, ori);
    if (v !== null || m !== null) return { voucher: v, mobilidade: m, porRotulo: true, ordem: ori };
  }
  var nums = (t.match(/[\d.,]*\d/g) || []).map(_finNum).filter(function (n) { return n !== null; });
  if (!nums.length) return null;
  return { voucher: nums[0], mobilidade: nums.length > 1 ? nums[1] : null, porRotulo: false };
}

/** Pede os saldos por notificação interativa. Chamado pela regra ao ver a recarga. */
function _finPedirSaldo() {
  if (typeof Jarvis === 'undefined' || !Jarvis.controlarDispositivo) return { ok: false, erro: 'Jarvis indisponível' };
  // O saldo agora é o da caderneta: o que falta é ele REGISTRAR a recarga lá (voucher e mobilidade). Sem pedir número aqui.
  if (_swileFonte() === 'caderneta') {
    try {
      // notificação + a MESMA frase falada; ele responde por voz ("caiu 1.000 no voucher e 70 na mobilidade") e o Jarvis pede o "sim"
      var txR = 'Caiu a recarga do Swile. Diga os valores, por exemplo: caiu 1000 no voucher e 70 na mobilidade.';
      var rn = _avisarDono({ origem: 'swile_recarga', titulo: 'Recarga do Swile caiu', texto: txR, falar: txR, falarLocal: true, logResumo: 'swile→caderneta: recarga [sem valor]' });
      return { ok: !!(rn && rn.ok), resposta: rn, via: 'caderneta' };
    } catch (eN) { return { ok: false, erro: eN.message }; }
  }
  try {
    var r = Jarvis.controlarDispositivo({
      acao: 'notificacao_interativa',
      modo: 'saldo',
      titulo: 'Recarga do Swile caiu',
      texto: 'Quanto entrou? Toque aqui e digite os dois saldos no campo de texto - ex.: "700, 250" (voucher, mobilidade).',
      opcao1: 'Vou digitar abaixo',
      opcao2: 'Depois'
    });
    return { ok: !!(r && r.status === 'success'), resposta: r };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** Diag: {} mostra o saldo · {voucher,mobilidade} define · {texto} interpreta · {pedir:true} dispara. */
function diagSaldo(args) {
  args = args || {};
  if (args.pedir === true) return _finPedirSaldo();
  if (args.texto !== undefined) {
    var lido = _finLerSaldoDeTexto(args.texto);
    if (!lido) return { ok: false, erro: 'não achei número no texto', entrada: args.texto };
    if (args.simular === true) return { ok: true, simulado: true, lido: lido };
    return definirSaldoFinanceiro({ voucher: lido.voucher, mobilidade: lido.mobilidade, origem: 'texto' });
  }
  if (args.voucher !== undefined || args.mobilidade !== undefined) return definirSaldoFinanceiro(args);
  var sd = obterSaldoFinanceiro();
  return { ok: true, saldo: sd, informadoEm: sd.em ? new Date(sd.em).toISOString() : null,
           nota: sd.em ? null : 'nenhum saldo informado ainda — a recarga dispara o pedido' };
}

/* ===================== REGRAS DE NOTIFICAÇÃO (guardar → AGIR) =====================
 * Guardar não é agir. Uma regra é: app + padrão no texto → o que fazer.
 * Ações:
 *   · ignorar      — ruído conhecido (promoção, "confira as ofertas"). Nem guarda.
 *   · avisar       — ROTEIA PELO CONTEXTO: em casa e fora do expediente, fala; caso contrário,
 *                    guarda para o briefing. É o padrão certo para quase tudo.
 *   · falar        — fala AGORA (ainda sob a janela e a governança). Só para o que não pode esperar.
 *   · lembrete_casa / lembrete_trabalho — vira lembrete condicional e chega quando ele CHEGAR lá.
 *                    Reaproveita a fila de presença que já existe.
 * A PRIMEIRA regra que casar vence. Sem regra nenhuma: só guarda (comportamento de hoje).
 */
var _NOTIF_REGRAS = 'NOTIF_REGRAS';

function _notifRegras() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(_NOTIF_REGRAS) || '[]') || []; }
  catch (e) { return []; }
}

/** Casa uma regra contra a notificação. padrao vazio = qualquer texto daquele app. */
function _notifRegraCasa(r, app, pacote, titulo, texto) {
  if (r.ativa === false) return false;
  if (r.app) {
    // `app` é REGEX, igual a `padrao` — as sementes usam alternância ("bradesco|itaú|swile").
    // Comparar por substring, como eu fazia, fazia a alternância nunca casar.
    var a = String(app || '').toLowerCase(), p = String(pacote || '').toLowerCase();
    var casou;
    try { var re = new RegExp(String(r.app), 'i'); casou = re.test(a) || re.test(p); }
    catch (e) { var alvo = String(r.app).toLowerCase(); casou = (a.indexOf(alvo) !== -1 || p.indexOf(alvo) !== -1); }
    if (!casou) return false;
  }
  if (!r.padrao) return true;
  try { return new RegExp(r.padrao, 'i').test((titulo || '') + ' ' + (texto || '')); }
  catch (e) { return false; }
}

/** Em casa E fora do expediente = momento de falar. Caso contrário, guarda para o briefing. */
function _notifRoteia() {
  var local = (typeof _insLocalAtual === 'function') ? _insLocalAtual() : 'desconhecido';
  var fora  = (typeof _insForaDoTurno === 'function') ? _insForaDoTurno() : true;
  return (local === 'casa' && fora && _notifPodeFalar()) ? 'falar' : 'briefing';
}

/** Aplica a primeira regra que casar. Devolve o que foi decidido (e por quê). */
function _notifAplicarRegras(d) {
  // GASTO DE BANCO (Mercado Pago, Bradesco) → caderneta. Antes das regras: a 'boleto' casava "fatura" no aviso do cartão e virava um
  // lembrete "chegou em casa" com o texto da compra.
  var gb = null;
  try { gb = _bancoParaCaderneta(d); } catch (eGb) { gb = null; }
  if (gb) return gb;
  var regras = _notifRegras();
  for (var i = 0; i < regras.length; i++) {
    var r = regras[i];
    if (!_notifRegraCasa(r, d.app, d.pacote, d.titulo, d.texto)) continue;
    var acao = String(r.acao || 'avisar').toLowerCase();
    // Texto próprio da regra vence (é política do dono); senão, a fonte única de fala.
    var frase = r.texto ? String(r.texto) : _notifCorpoFalavel(d.titulo, d.texto, d.em || Date.now());

    if (acao === 'ignorar') return { regra: r.id, acao: 'ignorar' };

    // guardar = fica no cofre e pronto. Sem fala, sem lembrete. Útil para o que se consulta depois.
    if (acao === 'guardar') return { regra: r.id, acao: 'guardar' };

    // financeiro = também vai para a coleção de retenção longa, com o texto BRUTO preservado.
    // NÃO fala: extrato não é interrupção.
    // recarga: guarda o bruto E pede os saldos, porque a notificação não traz número nenhum.
    if (acao === 'perguntar_saldo') {
      var rfs = _finGuardarBruto(d);
      var rp = _finPedirSaldo();
      return { regra: r.id, acao: 'perguntar_saldo', arquivado: rfs.ok, pediu: rp.ok, erro: rp.erro || null };
    }

    if (acao === 'financeiro') {
      var rf = _finGuardarBruto(d);
      // A regra 'banco'/'financeiro' existe para extrato — e engolia FRAUDE junto. Em 21/09 o
      // "Compra não reconhecida, R$ 2.400" do Itaú foi arquivado calado, porque a regra casa pela
      // FONTE e a fonte é a mesma que manda saldo e promoção. Escalar resolve sem desfazer a regra.
      var escF = _notifEscalaSePreciso(d);
      return { regra: r.id, acao: 'financeiro', arquivado: rf.ok, erro: rf.erro || null,
               escalado: escF.escalou, urgencia: escF.urgencia };
    }

    if (acao === 'lembrete_casa' || acao === 'lembrete_trabalho') {
      var gat = (acao === 'lembrete_casa') ? 'chegou_casa' : 'chegou_trabalho';
      try {
        var rl = criarLembreteCondicional({ gatilho: gat, texto: frase.substring(0, 160), validadeDias: 3 });
        return { regra: r.id, acao: acao, lembrete: rl.ok ? rl.lembrete.id : null, erro: rl.ok ? null : rl.erro };
      } catch (e1) { return { regra: r.id, acao: acao, erro: e1.message }; }
    }

    var modo = (acao === 'falar') ? 'falar' : (acao === 'briefing' ? 'briefing' : _notifRoteia());
    if (modo === 'falar') {
      var falou = false;
      if (_NOTIF_JOB_FALOU) return { regra: r.id, acao: acao, modo: 'falar', falou: true, jaFalado: true };   // o job já leu esta notificação
      try {
        var res = (typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo)
          ? Jarvis.controlarDispositivo({ acao: 'falar', texto: (d.app || 'Celular') + '. ' + frase }) : null;
        falou = !!(res && res.status === 'success');
      } catch (e2) {}
      return { regra: r.id, acao: acao, modo: 'falar', falou: falou };
    }
    // Mesmo caso do 'financeiro': a regra mandou para o resumo, mas se for nível "não pode
    // esperar" o silêncio deixa de ser a resposta certa.
    var escB = _notifEscalaSePreciso(d);
    return { regra: r.id, acao: acao, modo: escB.escalou ? 'falar' : 'briefing',
             escalado: escB.escalou, urgencia: escB.urgencia };
  }
  // NENHUMA REGRA CASOU. Antes isto virava 'guardar' calado: tudo que o dono ainda não tinha
  // escrito regra ficava invisível até ele perguntar "o que eu perdi" — inclusive o que valia
  // interrupção. Escrever uma regra por app não escala, e a regra não lê o CONTEÚDO: a mesma
  // fonte manda promoção e aviso de fraude. O JEV pontua o quanto AQUELA notificação merece
  // interromper; a política (limiar, janela de silêncio) continua no código.
  return _notifTriagemJev(d);
}

/* ===================== TRIAGEM POR PONTUAÇÃO (JEV / TypeSafe) =====================
 * Só roda no vácuo deixado pelas regras — regra explícita do dono é política e vence sempre,
 * sem gastar rede. Aqui é julgamento: "isto merece tocar o alto-falante agora?"
 *
 * A pontuação é GUARDADA junto da notificação. Trocar o limiar depois não precisa de nova
 * inferência (o padrão "judgments into reusable data"): a evidência e o significado da pergunta
 * não mudaram, só a política de corte.
 * ============================================================================== */
/* Corte em 2.0 porque 2.0 É o nível 2 ("alguém esperando resposta dele, ou prazo HOJE") — o
 * limiar ancora no significado do nível, não num número escolhido a esmo.
 * MEDIDO de verdade contra o jev-1.13.0 em 21/09, com notificações no formato real:
 *   Shopee "MEGA OFERTA" 0.05 · Instagram "novo seguidor" 0.00 · G1 "Resumo do dia" 1.00
 *   Agenda Edu "Atividade escolar amanhã" 1.98 · WhatsApp "consegue me ligar? é urgente" 2.16
 *   Itaú "Compra não reconhecida R$ 2.400" 3.00
 * O primeiro corte que testei (2.2) silenciava o pedido urgente de ligação por 0.04 — errado:
 * é exatamente o caso que justifica interromper. A margem entre 1.98 e 2.16 é estreita, então
 * este número é um PONTO DE PARTIDA: calibre com as suas notificações via diagTriagemNotificacao. */
var _NOTIF_URGENCIA_LIMIAR = 2.0;   // 0..3 — ver os níveis abaixo

/* ESCALONAMENTO — limiar SEPARADO e mais alto (2.8, dentro do nível 3 "não pode esperar").
 * Aqui não se está preenchendo um vácuo: está se SOBREPONDO a uma regra que o dono escreveu.
 * Isso só se justifica no extremo — fraude, segurança, emergência — e o preço de errar é
 * quebrar a confiança nas próprias regras dele. Por isso 2.8 e não 2.0.
 * 'ignorar' NUNCA escala: é supressão explícita, não arquivamento. */
var _NOTIF_ESCALA_LIMIAR = 2.8;

/** FONTE ÚNICA da pergunta de urgência. Dois chamadores a usam — a triagem (vácuo das regras) e
 *  o escalonamento (fura regra que calou). Os limiares diferem porque as consequências diferem,
 *  mas a PERGUNTA é a mesma: duplicá-la seria repetir o erro que já custou caro aqui, quando
 *  duas listas para a mesma pergunta divergiram e só uma conhecia "Ligar".
 *  Devolve { ok, score, confidence, ms, erro }. */
function _notifPontuarUrgencia(d) {
  var r = TypeSafe.perguntar(
    { app: String(d.app || ''), titulo: String(d.titulo || ''), mensagem: String(d.texto || '') },
    { urgencia: {
        type: 'score',
        instructions: 'Esta notificação chegou no celular do dono. Ele está no meio de outra coisa e o ' +
                      'aparelho vai LER ISTO EM VOZ ALTA se a pontuação for alta. O quanto ela merece ' +
                      'interromper agora, em vez de esperar o resumo do fim do dia?',
        criteria: [
          'Promoção, propaganda, newsletter, cupom, novidade de app, curtida ou seguidor novo, notificação de jogo, sugestão automática de conteúdo.',
          'Informação que ele vai querer ver, mas que não muda nada se ele ler daqui a algumas horas: resumo de notícia, atualização de pedido a caminho, lembrete de evento distante, extrato normal.',
          'Alguém esperando resposta dele, ou algo com prazo HOJE: mensagem pessoal direta, cobrança de tarefa, reunião começando em minutos, entrega chegando agora, comunicado da escola do filho sobre amanhã.',
          'Não pode esperar: alerta de segurança ou login desconhecido, dinheiro saindo da conta sem ele reconhecer, código de verificação que ele está usando agora, emergência de saúde ou família, prazo vencendo nas próximas horas.'
        ]
      } },
    { cacheSeg: 900 }
  );
  if (!r.ok) return { ok: false, erro: r.erro, ms: r.ms };
  var a = r.answers && r.answers.urgencia;
  if (!a || typeof a.score !== 'number') return { ok: false, erro: 'resposta sem score', ms: r.ms };
  return { ok: true, score: a.score,
           confidence: (typeof a.confidence === 'number') ? a.confidence : null, ms: r.ms };
}

/** A regra mandou calar. A notificação é urgente o bastante para furar esse silêncio?
 *  Devolve { escalou, urgencia } — e fala, se for o caso. */
function _notifEscalaSePreciso(d) {
  var out = { escalou: false, urgencia: null };
  if (typeof TypeSafe === 'undefined' || !TypeSafe.temChave()) return out;
  if (!_notifPodeFalar()) return out;          // janela vence tudo, inclusive fraude
  var r = _notifPontuarUrgencia(d);
  if (!r.ok) return out;
  out.urgencia = r.score;

  var lim = Number(PropertiesService.getScriptProperties().getProperty('NOTIF_ESCALA_LIMIAR') || _NOTIF_ESCALA_LIMIAR);
  if (!isFinite(lim) || lim <= 0 || lim > 3) lim = _NOTIF_ESCALA_LIMIAR;
  if (r.score < lim) return out;
  if (_NOTIF_JOB_FALOU) return out;            // já foi lida em voz alta neste job: não repetir com "Atenção."

  try {
    var res = (typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo)
      ? Jarvis.controlarDispositivo({ acao: 'falar',
          texto: 'Atenção. ' + (d.app || 'Celular') + '. ' + _notifCorpoFalavel(d.titulo, d.texto, d.em || Date.now()) }) : null;
    out.escalou = !!(res && res.status === 'success');
  } catch (e) {}
  try {
    if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
      tool: 'notif:escalada', ok: out.escalou, ms: r.ms,
      resumo: 'urg ' + r.score.toFixed(2) + '>=' + lim + ' furou a regra · ' + String(d.app || '') + ': ' + String(d.titulo || '').substring(0, 60)
    });
  } catch (eEv) {}
  return out;
}

function _notifTriagemJev(d) {
  if (typeof TypeSafe === 'undefined' || !TypeSafe.temChave()) return { regra: null, acao: 'guardar' };
  // JANELA DE SILÊNCIO vem ANTES do modelo: fora dela nada fala, por mais urgente que seja.
  // Perguntar para depois ignorar a resposta seria gastar rede e token à toa.
  if (!_notifPodeFalar()) return { regra: null, acao: 'guardar', modo: 'briefing', nota: 'fora da janela de fala' };

  var r = _notifPontuarUrgencia(d);
  if (!r.ok) return { regra: null, acao: 'guardar', erro: r.erro };

  var lim = Number(PropertiesService.getScriptProperties().getProperty('NOTIF_URGENCIA_LIMIAR') || _NOTIF_URGENCIA_LIMIAR);
  if (!isFinite(lim) || lim <= 0 || lim > 3) lim = _NOTIF_URGENCIA_LIMIAR;

  var base = { regra: null, via: 'jev', urgencia: Number(r.score.toFixed(2)),
               confianca: (r.confidence === null) ? null : Number(r.confidence.toFixed(2)),
               limiar: lim, ms: r.ms };
  if (r.score < lim) { base.acao = 'guardar'; base.modo = 'briefing'; return base; }
  if (_NOTIF_JOB_FALOU) { base.acao = 'falar'; base.modo = 'falar'; base.falou = true; base.jaFalado = true; return base; }   // o job já leu esta notificação

  var falou = false;
  try {
    var res = (typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo)
      ? Jarvis.controlarDispositivo({ acao: 'falar',
          texto: (d.app || 'Celular') + '. ' + _notifCorpoFalavel(d.titulo, d.texto, d.em || Date.now()) }) : null;
    falou = !!(res && res.status === 'success');
  } catch (e) {}
  try {
    if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
      tool: 'notif:jev', ok: falou, ms: r.ms,
      resumo: 'urg ' + base.urgencia + '/' + lim + ' · ' + String(d.app || '') + ': ' + String(d.titulo || '').substring(0, 60)
    });
  } catch (eEv) {}
  base.acao = 'falar'; base.modo = 'falar'; base.falou = falou;
  return base;
}

/** DIAGNÓSTICO: pontuação CRUA do JEV para uma notificação, com a distribuição entre os níveis.
 *  Serve para calibrar NOTIF_URGENCIA_LIMIAR com notificações reais suas. */
function diagTriagemNotificacao(args) {
  args = args || {};
  if (typeof TypeSafe === 'undefined' || !TypeSafe.temChave()) return { ok: false, erro: 'TYPESAFE_API_KEY não configurada.' };
  var d = { app: String(args.app || ''), titulo: String(args.titulo || ''), texto: String(args.texto || '') };
  var r = _notifTriagemJev(d);
  return { ok: true, entrada: d, resultado: r,
           decisao: r.acao === 'falar' ? 'FALA EM VOZ ALTA' : 'guarda para o resumo' };
}

/** CRUD de regras. args {adicionar:{...}} · {remover:id} · {listar:true} · {semear:true} */
function configurarRegraNotificacao(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  var regras = _notifRegras();

  if (args.semear === true) {
    // Sementes tiradas dos apps REAIS dele. Editáveis: são um ponto de partida, não dogma.
    regras = [
      { id: 'promo',    app: '',          padrao: 'oferta|promo[cç][aã]o|desconto|imperd[ií]vel|black|cupom|aproveite', acao: 'ignorar' },
      { id: 'ponto',    app: 'sisponto',  padrao: '',                                  acao: 'briefing' },
      { id: 'boleto',   app: 'bradesco|ita[uú]|mercado pago|swile', padrao: 'boleto|vencimento|vence|fatura|pagamento', acao: 'lembrete_casa' },
      { id: 'banco',    app: 'bradesco|ita[uú]|mercado pago|swile', padrao: '',        acao: 'avisar' },
      { id: 'vaga',     app: 'catho|linkedin',       padrao: 'vaga|oportunidade|candidat|entrevista', acao: 'avisar' },
      { id: 'entrega',  app: 'mercado livre|amazon|olx|sam',        padrao: 'entrega|entregue|saiu para|a caminho|chegou', acao: 'avisar' },
      // O app instalado no aparelho dele é o AgendaKids (com.agendakidsdigital.app); 'agenda edu'
      // sozinho não casava com nada e a notificação da escola era guardada sem ação nenhuma.
      { id: 'escola',   app: 'agenda ?edu|agenda ?kids|agendakids', padrao: '',                acao: 'avisar' },
      { id: 'gov',      app: 'gov.br|inss|carteira de trabalho',    padrao: '',        acao: 'avisar' }
    ];
    p.setProperty(_NOTIF_REGRAS, JSON.stringify(regras));
    return { ok: true, semeadas: regras.length, regras: regras };
  }
  if (args.remover) {
    var antes = regras.length;
    regras = regras.filter(function (r) { return r.id !== String(args.remover); });
    p.setProperty(_NOTIF_REGRAS, JSON.stringify(regras));
    return { ok: antes !== regras.length, restantes: regras.length };
  }
  if (args.adicionar) {
    var nova = args.adicionar;
    if (!nova.id) nova.id = 'r' + Date.now().toString(36);
    regras = regras.filter(function (r) { return r.id !== nova.id; });
    if (args.noTopo === true) regras.unshift(nova); else regras.push(nova);
    p.setProperty(_NOTIF_REGRAS, JSON.stringify(regras));
    return { ok: true, regra: nova, total: regras.length };
  }
  return { ok: true, total: regras.length, regras: regras };
}

/* ===================== TAREFAS AGENDADAS (diagnostico) =====================
 * As tarefas do Agenda.js rodam a cada 15 min mandando a `descricao` para o Jarvis.ask -- ou
 * seja, para o LLM, COM ferramentas. Isso nao aparecia em lugar nenhum: nao havia como listar
 * nem cancelar de fora, e o efeito colateral so era visivel no resultado.
 *
 * O caso que motivou isto: uma tarefa diaria as 8h com a descricao 'Marcar ponto digital para
 * inicio do trabalho.' A frase NAO e uma acao que o agente possa executar -- ele nao bate ponto
 * por ninguem. Entao o modelo improvisava, e improviso com ferramenta na mao vira efeito
 * colateral: todo dia util as 8h ele CRIAVA quatro alertas de ponto do turno da manha. O Bruno
 * passou dias sendo cobrado nos dois turnos e a causa estava invisivel.
 *
 * LICAO, valida para qualquer tarefa agendada: a descricao tem de ser algo que o agente
 * CONSIGA fazer e que seja seguro repetir. Frase que so descreve uma intencao humana faz o
 * modelo inventar o meio. */
function diagTarefasAgendadas(args) {
  args = args || {};
  if (typeof Agenda === 'undefined') return { ok: false, erro: 'Agenda indisponivel.' };
  if (args.cancelar) {
    var r = Agenda.cancelar(String(args.cancelar));
    return { ok: true, removidas: (r && r.removidas) || 0 };
  }
  var docs = [];
  try { docs = Firestore.listDocs('tarefas', 100) || []; } catch (e) { return { ok: false, erro: e.message }; }
  return { ok: true, total: docs.length, tarefas: docs.map(function (t) {
    var d = t.dados || {};
    return { id: t.id, ativo: d.ativo !== false, hora: d.hora, frequencia: d.frequencia,
             diasSemana: d.diasSemana, descricao: d.descricao,
             ultimaExecucao: d.ultimaExecucao || null,
             ultimoResultado: String(d.ultimoResultado || '').substring(0, 160) };
  }) };
}

/* Gera o texto de um alerta DINAMICO pelo caminho REAL (Jarvis.ask, interativo:false) SEM falar
 * no celular. Existe porque diagChat nao serve para isto: ele passa por _rotaDireta, que
 * intercepta 'agenda' antes do modelo e devolve a resposta pronta -- ou seja, testa outro
 * caminho. O briefing so passa pelo modelo, e e la que ele inventava compromisso.
 * args {tag} ou {id}. */
function diagBriefingTexto(args) {
  args = args || {};
  if (typeof AlertasVoz === 'undefined') return { ok: false, erro: 'AlertasVoz indisponivel.' };
  var lista = AlertasVoz.listar() || [];
  var a = null;
  for (var i = 0; i < lista.length; i++) {
    if ((args.id && lista[i].id === args.id) || (args.tag && lista[i].tag === args.tag)) { a = lista[i]; break; }
  }
  if (!a) return { ok: false, erro: 'alerta nao encontrado (tag/id)' };
  if (!a.dinamico) return { ok: false, erro: 'alerta nao e dinamico' };
  var t0 = Date.now(), texto = '', erro = null, rastro = null;
  try {
    // Mesmo caminho do disparo real (AlertasVoz): briefing pelo Briefing.gerar, o resto pelo ask.
    if (String(a.tag || '').indexOf('briefing') === 0 && typeof Briefing !== 'undefined') {
      var bg = Briefing.gerar(a);
      texto = String((bg && bg.texto) || ''); rastro = bg && bg.rastro;
    } else {
      var owner = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || 'owner';
      texto = String(Jarvis.ask(owner, a.texto, [], null, { interativo: false }) || '');
    }
  } catch (e) { erro = e.message; }
  var limpo = '';
  try { limpo = (typeof _prepararTextoFala === 'function') ? _prepararTextoFala(texto) : texto; } catch (eL) { limpo = texto; }
  return { ok: !erro, id: a.id, tag: a.tag, ms: Date.now() - t0, erro: erro, rastro: rastro,
           caracteres: limpo.length, texto: limpo.substring(0, 3000) };
}

/* ===================== GATILHOS (diagnostico e reparo) =====================
 * O Jarvis ficou 7 dias mudo (31/08 a 07/09) e nao havia como VER por que: os gatilhos de
 * tempo sao o coracao do agente -- tick de alerta a cada minuto, ping de telemetria, jobs
 * diarios -- e nao existia nenhuma forma de listar quais estavam vivos sem abrir o editor.
 * O Apps Script DESATIVA gatilho que falha repetidamente, e quando isso acontece o agente
 * simplesmente para, em silencio, sem nada no log (porque o que escreveria no log era o
 * proprio gatilho). Diagnostico que depende do sistema que quebrou nao serve.
 */
function diagGatilhos(args) {
  args = args || {};
  var esperados = {
    tickAlertasVoz:            'alertas falados (a cada 1 min)',
    pingTelemetria:            'telemetria do celular (a cada 15 min)',
    jobAutoDiagnostico:        'auto-diagnostico diario',
    jobMemoriaConversas:       'indexacao da memoria (diario)',
    jobInsightDiario:          'insight do dia',
    executarTarefasAgendadas:  'tarefas agendadas (a cada 15 min)'
  };
  var vivos = {}, lista = [];
  try {
    ScriptApp.getProjectTriggers().forEach(function (t) {
      var h = t.getHandlerFunction();
      vivos[h] = (vivos[h] || 0) + 1;
      lista.push({ handler: h, tipo: String(t.getEventType()), id: t.getUniqueId() });
    });
  } catch (e) { return { ok: false, erro: e.message }; }

  var faltando = Object.keys(esperados).filter(function (k) { return !vivos[k]; });
  var duplicados = Object.keys(vivos).filter(function (k) { return vivos[k] > 1; });

  // REPARO: reinstala os que sumiram. So com args.reparar === true -- criar gatilho e efeito
  // colateral, nao diagnostico.
  var reinstalados = [];
  if (args.reparar === true) {
    faltando.forEach(function (k) {
      try {
        if (k === 'tickAlertasVoz') { ScriptApp.newTrigger(k).timeBased().everyMinutes(1).create(); reinstalados.push(k); }
        else if (k === 'pingTelemetria') { ScriptApp.newTrigger(k).timeBased().everyMinutes(15).create(); reinstalados.push(k); }
        else if (k === 'executarTarefasAgendadas') { ScriptApp.newTrigger(k).timeBased().everyMinutes(15).create(); reinstalados.push(k); }
        else if (k === 'jobAutoDiagnostico') { ScriptApp.newTrigger(k).timeBased().everyDays(1).atHour(8).create(); reinstalados.push(k); }
        else if (k === 'jobMemoriaConversas') { ScriptApp.newTrigger(k).timeBased().everyDays(1).atHour(3).create(); reinstalados.push(k); }
        else if (k === 'jobInsightDiario') { ScriptApp.newTrigger(k).timeBased().everyDays(1).atHour(7).create(); reinstalados.push(k); }
      } catch (eR) {}
    });
  }

  return { ok: true, total: lista.length, vivos: vivos, gatilhos: lista,
           faltando: faltando.map(function (k) { return { handler: k, papel: esperados[k] }; }),
           duplicados: duplicados, reinstalados: reinstalados,
           nota: faltando.length ? 'Gatilho ausente = essa parte do agente esta MUDA. Rode com {reparar:true}.'
                                 : 'Todos os gatilhos esperados estao instalados.' };
}

/* ===================== PAUSA DE PONTO (ferias / folga) =====================
 * Suspende SO os lembretes de ponto ate uma data, sem apagar nada. Quando a data passa, os
 * alertas voltam sozinhos — que e a diferenca entre isto e simplesmente cancelar os alertas.
 * A cobranca de ausencia tambem cala junto: cobrar ponto de quem esta de ferias e pior que
 * o lembrete, porque insiste. */
function configurarPausaPonto(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  var TZ = 'America/Sao_Paulo';
  if (args.retomar === true) {
    p.deleteProperty('PONTO_PAUSA_ATE'); p.deleteProperty('PONTO_PAUSA_MOTIVO');
    return { ok: true, pausado: false, info: 'Lembretes de ponto retomados.' };
  }
  if (args.ate !== undefined || args.dias !== undefined) {
    var ate;
    if (args.ate) {
      ate = String(args.ate).trim();
      if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(ate)) return { ok: false, erro: 'Use ate no formato AAAA-MM-DD.' };
    } else {
      var d = new Date(Date.now() + Number(args.dias) * 86400000);
      ate = Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
    }
    p.setProperty('PONTO_PAUSA_ATE', ate);
    if (args.motivo) p.setProperty('PONTO_PAUSA_MOTIVO', String(args.motivo).substring(0, 60));
  }
  var atual = p.getProperty('PONTO_PAUSA_ATE') || '';
  var hoje = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  return { ok: true, pausadoAte: atual || null, motivo: p.getProperty('PONTO_PAUSA_MOTIVO') || null,
           pausadoAgora: !!atual && hoje <= atual, hoje: hoje,
           info: atual ? ('Ponto silenciado ate ' + atual + ' (inclusive). Volta sozinho no dia seguinte.')
                       : 'Sem pausa — lembretes de ponto ativos.' };
}

/* ===================== VIAGEM / DIREÇÃO =====================
 * Recebe telemetria de deslocamento do MacroDroid e devolve, quando vale a pena, UMA frase para
 * o aparelho falar. A divisão é a mesma que já se provou no resto do projeto:
 *
 *   REFLEXO fica no aparelho — excesso de velocidade é conferido localmente a cada poucos
 *   segundos, sem rede, e falado pelo TTS nativo. Alerta de velocidade que depende de round-trip
 *   para a nuvem chega tarde demais para servir.
 *
 *   JULGAMENTO fica aqui — a cada ~60 s o aparelho manda um resumo e este módulo decide o que
 *   merece ser dito: fadiga, chegada, retomada de excesso. Estado de viagem em cache.
 *
 * O QUE ESTE MÓDULO NÃO FAZ, e é importante estar escrito para ninguém prometer depois:
 *  · limite de velocidade REAL da via — exige a Roads API do Google, que é paga e de acesso
 *    restrito. Aqui o limite é o que o Bruno configurar (urbano/rodovia), escolhido por ele.
 *  · radares — não há fonte pública gratuita e confiável.
 *  · trânsito/acidentes em tempo real — exige Directions API com faturamento.
 * Prometer qualquer um dos três sem a fonte de dados seria inventar aviso, que em direção é pior
 * do que não avisar.
 */
var _VIAGEM_KEY = 'VIAGEM_ESTADO';
var _VIAGEM_TTL = 3 * 60 * 60;   // 3 h de cache: viagem que passa disso já não é a mesma sessão

function _viagemLer() {
  try { return JSON.parse(CacheService.getScriptCache().get(_VIAGEM_KEY) || 'null'); } catch (e) { return null; }
}
function _viagemSalvar(v) {
  try { CacheService.getScriptCache().put(_VIAGEM_KEY, JSON.stringify(v), _VIAGEM_TTL); } catch (e) {}
}

/** Config do dono. Limites são ESCOLHA dele, não leitura da via. */
function _viagemCfg() {
  var p = PropertiesService.getScriptProperties();
  return {
    limiteUrbano:  Number(p.getProperty('VIAGEM_LIMITE_URBANO')  || 60),
    limiteRodovia: Number(p.getProperty('VIAGEM_LIMITE_RODOVIA') || 110),
    // acima disto assume rodovia (heurística simples, e assumida como tal)
    corteRodovia:  Number(p.getProperty('VIAGEM_CORTE_RODOVIA')  || 80),
    fadigaMin:     Number(p.getProperty('VIAGEM_FADIGA_MIN')     || 120),
    toleranciaKmh: Number(p.getProperty('VIAGEM_TOLERANCIA')     || 7)
  };
}

/** O dono está dirigindo agora? Usado para calar a proatividade não urgente. */
function _viagemAtiva() {
  var v = _viagemLer();
  if (!v || !v.em) return false;
  return (Date.now() - v.em) < 5 * 60000;   // sem sinal há 5 min = viagem acabou
}

/** ENDPOINT de viagem. Recebe {velocidade, lat, lon, eta, km, encerrar} e devolve {falar}. */
function registrarViagem(d) {
  d = d || {};
  var cfg = _viagemCfg();
  var agora = Date.now();
  var vel = Number(String(d.velocidade || d.speed || '').replace(/[^\d.]/g, '')) || 0;
  var km  = String(d.km || '').trim();
  var eta = String(d.eta || '').trim();

  var v = _viagemLer();
  if (d.encerrar === true || String(d.encerrar) === 'true') {
    if (!v) return { ok: true, falar: '' };
    var minTot = Math.round((agora - v.inicio) / 60000);
    try { CacheService.getScriptCache().remove(_VIAGEM_KEY); } catch (e) {}
    try { if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
      tool: 'viagem:fim', ok: true, ms: 0,
      resumo: 'duracao=' + minTot + 'min maxKmh=' + v.maxVel + ' avisos=' + (v.avisos || 0) }); } catch (e2) {}
    return { ok: true, encerrada: true, minutos: minTot, maxVelocidade: v.maxVel,
             falar: 'Viagem encerrada. ' + minTot + ' minutos, velocidade máxima de ' + v.maxVel + ' quilômetros por hora.' };
  }

  if (!v) v = { inicio: agora, em: agora, maxVel: 0, avisos: 0, ultFadiga: 0, ultExcesso: 0, ultChegada: 0 };
  v.em = agora;
  if (vel > v.maxVel) v.maxVel = vel;

  // LIMITE DA VIA lido do SELO que o proprio Google Maps desenha na tela (text_badge_label).
  // Isso dispensa a Roads API paga — mas so vale quando o Maps esta navegando E mostrando o selo.
  // Sem ele, cai no limite que o Bruno configurou. Faixa sanitaria 20..130 para nao aceitar lixo
  // de leitura de tela (um "200" vindo de outro campo viraria licenca para qualquer velocidade).
  var limiteTela = Number(String(d.limiteTela || d.limite_tela || '').replace(/[^\d]/g, ''));
  var limiteDaVia = (isFinite(limiteTela) && limiteTela >= 20 && limiteTela <= 130) ? limiteTela : 0;
  var limite = limiteDaVia || ((vel >= cfg.corteRodovia) ? cfg.limiteRodovia : cfg.limiteUrbano);
  var origemLimite = limiteDaVia ? 'placa' : 'configurado';
  var falas = [];

  // EXCESSO — rede de segurança. O aviso rápido é do aparelho; aqui só entra se ele persistir,
  // com cooldown de 3 min para não virar ladainha num trecho inteiro acima do limite.
  if (vel > limite + cfg.toleranciaKmh && (agora - v.ultExcesso) > 180000) {
    falas.push('Bruno, ' + vel + ' quilômetros por hora. ' + (origemLimite === 'placa' ? 'A via é ' : 'Seu limite aqui é ') + limite + '.');
    v.ultExcesso = agora; v.avisos = (v.avisos || 0) + 1;
  }

  // FADIGA — tempo ao volante. Regra de trânsito, não invenção: parada a cada 2 h é recomendação
  // consolidada. Cooldown de 30 min depois do primeiro aviso.
  var minDirigindo = Math.round((agora - v.inicio) / 60000);
  if (minDirigindo >= cfg.fadigaMin && (agora - v.ultFadiga) > 1800000) {
    falas.push('Você está dirigindo há ' + Math.round(minDirigindo / 60) + ' horas. Vale parar para descansar.');
    v.ultFadiga = agora;
  }

  // CHEGADA — lida da tela do Maps. Uma vez só.
  var kmNum = Number(String(km).replace(',', '.').replace(/[^\d.]/g, ''));
  if (isFinite(kmNum) && kmNum > 0 && kmNum <= 2 && !v.ultChegada) {
    falas.push('Chegando' + (eta ? ', ' + eta : '') + '.');
    v.ultChegada = agora;
  }

  _viagemSalvar(v);
  return { ok: true, falar: falas.join(' '), velocidade: vel, limite: limite, origemLimite: origemLimite,
           minutos: minDirigindo, maxVelocidade: v.maxVel };
}

/** Diag/config da viagem. args {limiteUrbano, limiteRodovia, fadigaMin, tolerancia} para ajustar. */
function diagViagem(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.limiteUrbano  !== undefined) p.setProperty('VIAGEM_LIMITE_URBANO',  String(Number(args.limiteUrbano)));
  if (args.limiteRodovia !== undefined) p.setProperty('VIAGEM_LIMITE_RODOVIA', String(Number(args.limiteRodovia)));
  if (args.corteRodovia  !== undefined) p.setProperty('VIAGEM_CORTE_RODOVIA',  String(Number(args.corteRodovia)));
  if (args.fadigaMin     !== undefined) p.setProperty('VIAGEM_FADIGA_MIN',     String(Number(args.fadigaMin)));
  if (args.tolerancia    !== undefined) p.setProperty('VIAGEM_TOLERANCIA',     String(Number(args.tolerancia)));
  if (args.encerrar === true) return registrarViagem({ encerrar: true });
  var v = _viagemLer();
  return { ok: true, config: _viagemCfg(), dirigindo: _viagemAtiva(),
           viagem: v ? { minutos: Math.round((Date.now() - v.inicio) / 60000), maxVelocidade: v.maxVel,
                         avisos: v.avisos, ultimoSinalHaSeg: Math.round((Date.now() - v.em) / 1000) } : null,
           nota: 'Os limites são ESCOLHA sua — o Jarvis não lê a placa da via. Roads API do Google é paga.' };
}

/* ===================== MEMÓRIA DE CONVERSAS — INDEXAÇÃO E PODA =====================
 * O `MemoriaConversas.js` estava escrito e a ferramenta de recall JÁ estava ligada no Jarvis.js,
 * mas a coleção `conversa_vetores` tinha ZERO documentos: ninguém nunca rodou a indexação. O
 * agente tinha a capacidade de lembrar conversas antigas e nada para lembrar.
 *
 * POR QUE ISSO IMPORTA MAIS DO QUE PARECE. Hoje a continuidade da conversa vem de uma janela
 * cega de 2 horas — arrasta os últimos turnos independentemente de terem a ver com a pergunta.
 * Foi um remendo para a contaminação de histórico (em 10/08 "quero ouvir sua ideia" recebeu a
 * confirmação de TURNO, porque era o que estava no histórico). A janela resolve contaminação
 * jogando contexto fora — inclusive o relevante.
 *
 * Com o índice ligado, o recall passa a ser POR RELEVÂNCIA e sob demanda: em vez de carregar as
 * últimas 2 h sempre, busca o trecho que tem a ver com a pergunta, de qualquer conversa. É a
 * diferença entre lembrar do que veio antes e lembrar do que interessa.
 *
 * A PODA é guarda de armazenamento, não política de esquecimento — e a distinção é deliberada.
 * Apagar por idade descartaria justamente o que memória durável deveria preservar. O padrão é
 * generoso (365 dias) e existe só para a coleção não crescer sem teto.
 */
var _MEM_DIAS_PROP = 'MEMORIA_CONVERSAS_DIAS';

/** Remove vetores de trechos mais antigos que `dias`. Guarda de tamanho, não esquecimento. */
function _memPodar(dias) {
  var corte = Date.now() - Number(dias) * 86400000;
  var n = 0;
  try {
    (Firestore.listDocs('conversa_vetores', 2000) || []).forEach(function (d) {
      var ts = Number((d.dados || {}).ts || 0);
      if (ts && ts < corte) { try { Firestore.deleteDoc('conversa_vetores', d.id); n++; } catch (e) {} }
    });
  } catch (e2) {}
  return n;
}

/** JOB: indexa a memória de conversas (resumível) e poda o que passou da retenção. */
function jobMemoriaConversas(args) {
  args = args || {};
  if (typeof MemoriaConversas === 'undefined') return { ok: false, erro: 'MemoriaConversas indisponível.' };
  var dias = Number(PropertiesService.getScriptProperties().getProperty(_MEM_DIAS_PROP) || 365);
  var r = null;
  // budget curto: o gatilho roda todo dia, então 'continuar' é normal — retoma amanhã de onde parou.
  try { r = MemoriaConversas.indexar({ budgetMs: args.budgetMs || 240000, maxPares: args.maxPares || 60 }); }
  catch (e) { return { ok: false, erro: e.message }; }
  var podados = (args.podar === false) ? 0 : _memPodar(dias);
  var st = null; try { st = MemoriaConversas.status(); } catch (e3) {}
  try {
    if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
      tool: 'memoriaConversas', ok: true, ms: 0,
      resumo: 'indexados=' + (r.pares || 0) + ' pulados=' + (r.pulados || 0) + ' podados=' + podados +
              ' total=' + (st ? st.pares : '?') + ' status=' + (r.status || 'ok')
    });
  } catch (e4) {}
  return { ok: true, indexacao: r, podados: podados, retencaoDias: dias, total: st };
}

/** Instala o gatilho diário da memória. args {hora:3} · {dias:365} · {desligar:true}. */
function configurarMemoriaConversas(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.dias !== undefined) p.setProperty(_MEM_DIAS_PROP, String(Number(args.dias)));
  var removidos = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'jobMemoriaConversas') { ScriptApp.deleteTrigger(t); removidos++; }
  });
  if (args.desligar === true) return { ok: true, removidos: removidos, instalado: false };
  var hora = Number(args.hora); if (!isFinite(hora) || hora < 0 || hora > 23) hora = 3;
  ScriptApp.newTrigger('jobMemoriaConversas').timeBased().everyDays(1).atHour(hora).create();
  return { ok: true, removidos: removidos, instalado: true, hora: hora,
           retencaoDias: Number(p.getProperty(_MEM_DIAS_PROP) || 365) };
}

/** Diag da memória: quantos pares indexados, de quantas conversas. */
function diagMemoriaConversas(args) {
  args = args || {};
  if (typeof MemoriaConversas === 'undefined') return { ok: false, erro: 'MemoriaConversas indisponível.' };
  if (args.indexar === true) return jobMemoriaConversas({ podar: false });
  var st = null; try { st = MemoriaConversas.status(); } catch (e) { return { ok: false, erro: e.message }; }
  return { ok: true, pares: st.pares, conversas: st.conversas,
           retencaoDias: Number(PropertiesService.getScriptProperties().getProperty(_MEM_DIAS_PROP) || 365),
           nota: st.pares === 0 ? 'Índice VAZIO — o recall entre conversas não funciona sem ele.' : 'Recall entre conversas ativo.' };
}

/** "O que eu perdi?" — extraido de dentro do doPost para poder entrar no golden set.
 *  Estava como regex solta na cadeia; regex que ninguem testa e regex que quebra calada. */
function _interpretarPerdi(msg) {
  var s = String(msg || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /\b(o que (eu )?perdi|perdi algo|perdi alguma coisa|que chegou|chegou algo|alguma notificacao|tem notificacao|novidades? no celular|me atualiza)\b/.test(s) ? true : null;
}

/* ===================== GOLDEN SET DA CADEIA DE VOZ =====================
 * Regressao para os atalhos deterministicos. A motivacao e concreta: em 12/08 um `\b` virou
 * caractere de backspace (codigo 8) dentro de uma regex — `grep` nao achou, `node --check` passou,
 * e so apareceu inspecionando charCodeAt. Uma regex pode quebrar em SILENCIO, e o sintoma (o
 * pedido cai no LLM) parece comportamento normal.
 *
 * COBERTURA — e importante ser honesto sobre o limite:
 *  · COBERTOS os 7 interpretadores que sao FUNCOES compartilhadas (financeiro, turno, insight,
 *    perdi, lembrete condicional, rotina, biblia). Sao os que mudaram nesta semana.
 *  · NAO cobertos spotify/youtube/google/rota/compras/ligar/podcast/abrir-app/controles nativos:
 *    vivem como IIFE dentro do doPost e testa-los exigiria duplicar a regex aqui — duplicata que
 *    envelhece e passa a mentir. Extrai-los e o proximo passo, um de cada vez.
 *  · FORA por natureza: voto e oferta de insight dependem de janela de tempo em cache.
 *
 * O previsor respeita a ORDEM REAL da cadeia. Uma ressalva registrada: no doPost os controles
 * nativos (_ctl) rodam ENTRE rotina e biblia; como nao sao cobertos, uma frase ambigua entre
 * controle nativo e biblia seria prevista errada. As frases do conjunto evitam essa zona.
 */
function _preverRotaDeterministica(msg) {
  var m = String(msg || '');
  var r;
  try { r = _interpretarFatoVoz(m); if (r) return r.via; } catch (e) {}   // vem antes de tudo, como na cadeia
  try { if (typeof Financas !== 'undefined' && Financas.interpretar(m)) return 'caderneta'; } catch (e) {}
  try { r = _interpretarFinanceiro(m); if (r !== null && r !== undefined) return 'financeiro'; } catch (e) {}
  try { if (_interpretarRepetirBriefing(m)) return 'repetir_briefing'; } catch (e) {}
  try { r = _interpretarFolgaPonto(m); if (r) return 'folga_ponto'; } catch (e) {}
  try { r = _interpretarTurnoTrabalho(m); if (r !== null && r !== undefined) return 'turno'; } catch (e) {}
  try { r = _interpretarInsight(m); if (r) return 'insight_' + r.acao; } catch (e) {}
  try { if (_interpretarPerdi(m) !== null) return 'notificacoes'; } catch (e) {}
  try { r = _interpretarLembreteCondicional(m); if (r) return 'lembrete_condicional'; } catch (e) {}
  try { r = _interpretarRotina(m); if (r) return 'rotina:' + r; } catch (e) {}
  try { r = _interpretarBiblia(m); if (r) return 'biblia'; } catch (e) {}
  return 'nao_coberto';   // cai nos inline do doPost ou no LLM
}

/* Casos canonicos. Cada um nasceu de uma frase REAL ou de uma armadilha REAL. */
var _GOLDEN_VOZ = [
  // --- financeiro: as duas listas de palavras ja divergiram e 'cartao alimentacao' so casava numa
  ['quanto tenho no cartao alimentacao', 'financeiro'],
  ['Ok quanto eu tenho no cartão alimentação', 'financeiro'],
  ['quanto tem na mobilidade', 'financeiro'],
  // Desde 15/10 a caderneta soma TODAS as despesas da semana (Financas, 'gastos_semana'); 'financeiro' (Swile) so vale sem a caderneta.
  // O autodiagnostico cobrava 'financeiro' e falava todo dia, as 08:21, que este atalho 'parou de funcionar' (09/11).
  ['quanto eu gastei essa semana', 'caderneta|financeiro'],
  ['qual o saldo do swile', 'financeiro'],
  // --- turno: o \b antes de 'manha' e o que impede 'amanha' de casar
  ['essa semana eu trabalho a tarde', 'turno'],
  ['meu turno essa semana e manha', 'turno'],
  ['vou trabalhar amanha', 'nao_coberto'],          // ARMADILHA: 'amanha' contem 'manha'
  ['amanha eu descanso', 'nao_coberto'],
  // --- insight: gravar tem de ser testado ANTES de pedir
  ['me da uma ideia', 'insight_pedir'],
  ['quero ouvir sua ideia', 'insight_pedir'],
  ['anota essa ideia na wiki', 'insight_gravar'],
  ['anote isso na Wiki e depois falaremos', 'insight_gravar'],
  ['anota na wiki que comprei um carro', 'nao_coberto'],   // ARMADILHA: verbo sem referencia a ideia
  ['boa ideia', 'nao_coberto'],
  // --- notificacoes
  ['o que eu perdi', 'notificacoes'],
  ['que horas sao', 'relogio'],
  ['me diga a data atual e a hora atual', 'relogio'],
  ['que horas eu bato o ponto', 'nao_coberto'],    // ARMADILHA: 'que horas' que NAO e o relogio
  ['voce e meu despertador agora me de um bom dia e anuncie a hora atual', 'despertador'],   // virava "São 6h." (28/09)
  ['cria um despertador as 6h', 'nao_coberto'],    // ARMADILHA: comando do aparelho, não o bom dia
  ['o que eu tenho na agenda amanha', 'agenda'],
  ['me fala minha agenda de hoje', 'agenda'],
  ['marca uma reuniao amanha as 10h', 'nao_coberto'],
  ['me atualiza', 'notificacoes'],
  // --- rotina composta
  ['modo cinema', 'rotina:cinema'],
  ['sair do modo cinema', 'rotina:cinema_off'],
  ['modo foco', 'rotina:foco'],
  ['sair do modo foco', 'rotina:foco_off'],        // ligava o foco em vez de desligar (24/09)
  ['vou dormir', 'rotina:boa_noite'],
  ['acordei', 'rotina:bom_dia'],
  ['boa noite', 'nao_coberto'],                    // ARMADILHA: cumprimento nao silencia o aparelho
  // --- biblia
  ['abre a biblia no salmo 23', 'biblia'],
  ['leia joao 3 versiculo 16', 'biblia'],
  ['salmo 23:1', 'biblia'],                        // caminho do formato cap:vers
  // TRAVA DELIBERADA, virada teste: sem a palavra biblia/versiculo e sem 'cap:vers', NAO casa.
  // Sem essa guarda, qualquer 'palavra + numero' viraria referencia biblica.
  ['salmo 23', 'nao_coberto'],
  // --- lembrete condicional
  ['quando eu chegar em casa me lembre de pagar o boleto', 'lembrete_condicional'],
  // --- tem de cair fora dos atalhos
  ['bom dia jarvis', 'nao_coberto'],
  ['qual a previsao do tempo', 'nao_coberto'],
  ['obrigado', 'nao_coberto']
];

/** Roda o golden set. args {casos:[[frase,esperado],...]} substitui o conjunto padrao. */
function diagGoldenVoz(args) {
  args = args || {};
  var casos = Array.isArray(args.casos) && args.casos.length ? args.casos : _GOLDEN_VOZ;
  var falhas = [], passou = 0;
  casos.forEach(function (c) {
    var frase = c[0], esperado = c[1], obtido;
    try { obtido = _preverRotaDeterministica(frase); } catch (e) { obtido = 'ERRO: ' + e.message; }
    if (String(esperado).split('|').indexOf(obtido) >= 0) passou++;
    else falhas.push({ frase: frase, esperado: esperado, obtido: obtido });
  });
  return { ok: falhas.length === 0, total: casos.length, passou: passou,
           falhou: falhas.length, falhas: falhas };
}

/* ===================== AUTO-DIAGNÓSTICO DIÁRIO =====================
 * O Jarvis tem mais de 20 funções de diagnóstico e NENHUMA era executada por ninguém — eram
 * instrumento sem operador. Todo defeito desta semana (ponto mudo, áudio sequestrado, transições
 * invisíveis) precisou de uma sessão forense para aparecer. O que denunciou o último foi uma conta
 * simples: o contador de proatividade dizia 3 e o log tinha 1.
 *
 * Este job faz essa conferência sozinho, todo dia, e SÓ FALA QUANDO ALGO ESTÁ ERRADO. Silêncio é
 * o resultado esperado — um relatório diário que sempre fala vira ruído e deixa de ser lido.
 *
 * Regras de projeto:
 *  · Somente leitura. Nenhuma verificação altera estado (senão o diagnóstico vira efeito colateral).
 *  · Compara com o dia anterior: o que interessa é MUDANÇA, não estado. "Sisponto mudo" é normal
 *    desde sempre; "Bradesco parou de chegar" é novidade e merece aviso.
 *  · Cada achado tem severidade. Só `alta` fala em voz alta; o resto fica no relatório.
 *  · Passa pela governança proativa (cooldown/silêncio/teto) como qualquer outra interrupção.
 */
var _AUTODIAG_KEY = 'AUTODIAG_SNAPSHOT';

function _autodiagLerSnapshot() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(_AUTODIAG_KEY) || 'null'); }
  catch (e) { return null; }
}

/** Roda as verificações. Devolve {achados:[{chave,severidade,texto}], estado:{...}}. NÃO fala. */
function _autodiagVerificar() {
  var achados = [], estado = {};
  var ant = _autodiagLerSnapshot() || {};
  var agora = Date.now();

  // 1) NOTIFICAÇÕES — app que CHEGAVA e parou é o sinal mais valioso (macro quebrada, app deslogado).
  try {
    var an = diagAppsNotificacao({});
    estado.apps = (an.apps || []).map(function (x) { return x.app; });
    estado.contagem = {};
    (an.apps || []).forEach(function (x) { estado.contagem[x.app] = x.notificacoes; });
    estado.semTrafego = (an.regrasSemTrafego || []).map(function (x) { return x.regra; });
    estado.pontoArmado = !!(an.ponto && an.ponto.armado);
    if (ant.apps && ant.apps.length) {
      // "Sumiu" = saiu da janela de retenção (7 dias). Para app raro isso é só silêncio, não defeito:
      // Swile BR (recarga mensal), Itaú, Zeldar e o "Teste do Jarvis" de um teste manual viraram
      // "Parei de receber notificações de..." falado em voz alta (27/09, 29/09, 01/10). Só conta app
      // que chegava com regularidade (>= 5 na janela). Snapshot antigo, sem contagem: não acusa.
      var sumiram = ant.apps.filter(function (x) {
        return estado.apps.indexOf(x) === -1 && ant.contagem && Number(ant.contagem[x] || 0) >= 5;
      });
      if (sumiram.length) achados.push({ chave: 'app_sumiu', severidade: 'alta',
        texto: 'Parei de receber notificações de ' + sumiram.join(', ') + '.' });
    }
    var novasSem = estado.semTrafego.filter(function (x) { return (ant.semTrafego || []).indexOf(x) === -1; });
    if (novasSem.length) achados.push({ chave: 'regra_sem_trafego', severidade: 'media',
      texto: 'Regra sem tráfego nova: ' + novasSem.join(', ') + '.' });
  } catch (e1) { achados.push({ chave: 'erro_notif', severidade: 'media', texto: 'Falha ao checar notificações: ' + e1.message }); }

  // 2) ALERTAS DE VOZ — falha registrada, ou alerta que não dispara há dias (dia útil).
  try {
    var alertas = (typeof AlertasVoz !== 'undefined') ? AlertasVoz.listar() : [];
    var falhos = alertas.filter(function (a) { return a.ultResultado && a.ultResultado.ok === false; });
    if (falhos.length) achados.push({ chave: 'alerta_falhou', severidade: 'alta',
      texto: falhos.length + ' alerta(s) de voz falharam: ' + falhos.map(function (a) { return _hhmmSimples(a); }).join(', ') + '.' });
    estado.alertas = alertas.length;
  } catch (e2) {}

  // 3) LATÊNCIA DA FALA — usa os spans; sem eles não dá para dizer ONDE está lento, só QUE está.
  try {
    var evs = Firestore.listDocs('agente_eventos', 120) || [];
    var falas = [], erros = 0, corte24 = agora - 86400000;
    evs.forEach(function (x) {
      var d = x.dados || {}; var t = d.ts ? new Date(d.ts).getTime() : 0;
      if (t < corte24) return;
      if (d.ok === false && d.tool !== 'proativo:bloqueado') erros++;   // aviso segurado pela governança é regra funcionando, não falha (25/12)
      if (String(d.tool || '').indexOf('alertaVoz:') === 0 && Number(d.ms) > 0) falas.push(Number(d.ms));
    });
    if (erros > 0) achados.push({ chave: 'eventos_erro', severidade: 'alta',
      texto: erros + ' evento(s) com falha nas últimas 24 horas.' });
    if (falas.length) {
      var media = Math.round(falas.reduce(function (a, b) { return a + b; }, 0) / falas.length);
      estado.falaMediaMs = media;
      if (ant.falaMediaMs && media > ant.falaMediaMs * 3 && media > 30000) {
        achados.push({ chave: 'fala_lenta', severidade: 'media',
          texto: 'A fala está levando ' + Math.round(media / 1000) + ' segundos, contra ' + Math.round(ant.falaMediaMs / 1000) + ' ontem.' });
      }
    }
  } catch (e3) {}

  // 4) INDEXAÇÃO DA WIKI — página escrita e não indexada é página invisível para a busca.
  try {
    var ix = diagIndexacao({});
    estado.wikiTotal = Number(ix.totalNaWiki || 0);
    if (Number(ix.mudados || 0) > 5) achados.push({ chave: 'wiki_desatualizada', severidade: 'baixa',
      texto: ix.mudados + ' páginas da wiki aguardando indexação.' });
  } catch (e4) {}

  // 5) TELEMETRIA — se o celular parou de reportar, TUDO que depende de presença morre em silêncio.
  try {
    var tel = Firestore.listDocs('telemetria_dispositivo', 5) || [];
    var maisNova = 0;
    tel.forEach(function (x) {
      var r = (x.dados || {}).recebidoEm; var t = r ? new Date(r).getTime() : 0;
      if (t > maisNova) maisNova = t;
    });
    if (maisNova) {
      var horas = Math.round((agora - maisNova) / 3600000);
      estado.telemetriaHoras = horas;
      if (horas >= 3) achados.push({ chave: 'telemetria_parada', severidade: 'alta',
        texto: 'O celular não reporta há ' + horas + ' horas — presença e cobrança de ponto estão cegas.' });
    }
  } catch (e5) {}

  // 6) REGRESSÃO DOS ATALHOS. Barato (só regex, sem I/O) e pega a classe de bug mais traiçoeira:
  // atalho que parou de casar. O sintoma — o pedido cair no LLM — parece funcionamento normal.
  try {
    var g = diagGoldenVoz({});
    estado.goldenFalhou = g.falhou;
    if (g.falhou > 0) achados.push({ chave: 'golden_voz', severidade: 'alta',
      texto: g.falhou + ' atalho(s) de voz pararam de funcionar: ' +
             g.falhas.slice(0, 3).map(function (x) { return '"' + x.frase + '"'; }).join(', ') + '.' });
  } catch (e6) {}

  // 7) MEMÓRIA DE CONVERSAS. Índice vazio = a ferramenta de recall existe e não acha nada —
  // falha silenciosa clássica: o agente responde "não encontrei" e parece limitação, não defeito.
  try {
    var mem = diagMemoriaConversas({});
    estado.memPares = Number(mem.pares || 0);
    if (estado.memPares === 0) achados.push({ chave: 'memoria_vazia', severidade: 'media',
      texto: 'O índice de memória de conversas está vazio — o recall entre conversas não funciona.' });
  } catch (e7) {}

  estado.em = agora;
  return { achados: achados, estado: estado, anterior: ant };
}

/** hh:mm de um alerta, para o texto do achado. */
function _hhmmSimples(a) {
  return ('0' + Number(a.hora)).slice(-2) + ':' + ('0' + Number(a.minuto || 0)).slice(-2);
}

/** JOB diário. args {simular:true} não fala nem grava snapshot. */
function jobAutoDiagnostico(args) {
  args = args || {};
  var simular = args.simular === true;
  var r = _autodiagVerificar();
  var altas = r.achados.filter(function (a) { return a.severidade === 'alta'; });

  // Só fala se houver achado de severidade alta. Relatório que fala todo dia vira ruído.
  var falou = null;
  if (altas.length && !simular) {
    var txt = 'Bruno, diagnóstico do dia. ' + altas.map(function (a) { return a.texto; }).join(' ');
    try { falou = _falarProativo('autodiag', txt, { cooldownMin: 720, simular: false }); } catch (eF) {}
  }

  if (!simular) {
    try { PropertiesService.getScriptProperties().setProperty(_AUTODIAG_KEY, JSON.stringify(r.estado)); } catch (eS) {}
    try {
      if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
        tool: 'autodiag', ok: true, ms: 0,
        resumo: r.achados.length ? r.achados.map(function (a) { return a.severidade[0] + ':' + a.chave; }).join(' ') : 'tudo em ordem'
      });
    } catch (eE) {}
  }

  return { ok: true, simulado: simular, achados: r.achados, altas: altas.length,
           falou: falou ? falou.falou : false, estado: r.estado, anterior: r.anterior };
}

/** Instala o gatilho diário do auto-diagnóstico. args {hora:8} · {desligar:true}. */
function configurarAutoDiagnostico(args) {
  args = args || {};
  var achou = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'jobAutoDiagnostico') { ScriptApp.deleteTrigger(t); achou++; }
  });
  if (args.desligar === true) return { ok: true, removidos: achou, instalado: false };
  var hora = Number(args.hora); if (!isFinite(hora) || hora < 0 || hora > 23) hora = 8;
  ScriptApp.newTrigger('jobAutoDiagnostico').timeBased().everyDays(1).atHour(hora).create();
  return { ok: true, removidos: achou, instalado: true, hora: hora };
}

/** Diag sob demanda: roda tudo SEM falar e sem gravar snapshot. */
function diagAutoDiagnostico(args) {
  args = args || {};
  return jobAutoDiagnostico({ simular: args.executar !== true });
}

/** QUAIS APPS O JARVIS RECEBE DE FATO. Responde a pergunta que não dava para responder de fora:
 *  o filtro de verdade mora na macro do MacroDroid (no aparelho), e daqui só dá para ver o que
 *  CHEGOU. Então o relatório é por evidência: app que apareceu, quando, e qual regra o pegaria.
 *  A parte útil é a última — regra configurada que nunca viu tráfego é sinal de app faltando
 *  no filtro da macro (foi assim que o Sisponto e o AgendaKids apareceram como ausentes). */
function diagAppsNotificacao(args) {
  args = args || {};
  // Teto na RETENÇÃO real: a coleção é podada em _NOTIF_RETENCAO_DIAS, então pedir 14 dias devolve
  // 7 e faz app que chegou há mais tempo parecer ausente do filtro (o LinkedIn caiu nessa).
  var dias = Math.min(Number(args.dias || _NOTIF_RETENCAO_DIAS), _NOTIF_RETENCAO_DIAS);
  var corte = Date.now() - dias * 86400000;
  var p = PropertiesService.getScriptProperties();
  var vistos = {};
  try {
    _notifLer(500).forEach(function (n) {
      var em = Number(n.d.em || 0); if (em < corte) return;
      var app = String(n.d.app || '(sem nome)');
      if (!vistos[app]) vistos[app] = { app: app, n: 0, ultimo: 0 };
      vistos[app].n++; if (em > vistos[app].ultimo) vistos[app].ultimo = em;
    });
  } catch (e) { return { ok: false, erro: e.message }; }

  var regras = _notifRegras();
  var comTrafego = {};
  // Casa SÓ o app da regra, ignorando o `padrao`. Usar o matcher completo aqui era erro meu:
  // regra com padrao (boleto, vaga, entrega) nunca casa com texto vazio, então Bradesco e
  // LinkedIn — que CHEGAM — apareciam como "regra sem tráfego" e afogavam o sinal real,
  // que é app ausente do filtro da macro. Aqui a pergunta é só "esse app chega?".
  function _appCasa(regra, nomeApp) {
    if (!regra.app) return false;
    try { return new RegExp(regra.app, 'i').test(String(nomeApp || '')); }
    catch (e) { return String(nomeApp || '').toLowerCase().indexOf(String(regra.app).toLowerCase()) !== -1; }
  }
  var apps = Object.keys(vistos).map(function (k) {
    var v = vistos[k], ids = [];
    regras.forEach(function (r) { if (_appCasa(r, v.app)) { ids.push(r.id); comTrafego[r.id] = true; } });
    return { app: v.app, notificacoes: v.n,
             ultima: Utilities.formatDate(new Date(v.ultimo), 'America/Sao_Paulo', 'dd/MM HH:mm'),
             regras: ids.length ? ids.join(',') : null,
             acao: ids.length ? 'ver regras' : 'guardar (sem regra)' };
  }).sort(function (a, b) { return b.notificacoes - a.notificacoes; });

  var semTrafego = regras.filter(function (r) {
    return r.app && String(r.acao) !== 'ignorar' && !comTrafego[r.id];
  }).map(function (r) { return { regra: r.id, app: r.app, acao: r.acao }; });

  return { ok: true, dias: dias, retencaoDias: _NOTIF_RETENCAO_DIAS, totalApps: apps.length,
           total: apps.reduce(function (t, a) { return t + a.notificacoes; }, 0),
           apps: apps,
           regrasSemTrafego: semTrafego,
           nota: semTrafego.length ? 'Regra sem tráfego = app provavelmente fora do filtro da macro do MacroDroid.' : 'Toda regra ativa viu tráfego.',
           filtros: { NOTIF_APPS: p.getProperty('NOTIF_APPS') || '(vazio = aceita todos)',
                      NOTIF_FALAR_APPS: p.getProperty('NOTIF_FALAR_APPS') || '',
                      NOTIF_FALAR_JANELA: p.getProperty('NOTIF_FALAR_JANELA') || (_NOTIF_JANELA_PADRAO + ' (padrão)') },
           ponto: { app: p.getProperty('PONTO_APP') || 'sisponto (padrão)',
                    armado: !!p.getProperty('PONTO_APP_VISTO'),
                    nota: p.getProperty('PONTO_APP_VISTO') ? 'cobrança de ausência ATIVA'
                          : 'cobrança DESARMADA — arma sozinha na 1ª notificação do app de ponto' } };
}

/** Diag: {} lista · {simular:{app,titulo,texto}} testa qual regra casaria, SEM efeito colateral. */
function diagRegrasNotificacao(args) {
  args = args || {};
  if (args.simular) {
    var d = args.simular, regras = _notifRegras(), casou = null;
    for (var i = 0; i < regras.length; i++) {
      if (_notifRegraCasa(regras[i], d.app, d.pacote, d.titulo, d.texto)) { casou = regras[i]; break; }
    }
    return { ok: true, entrada: d, regra: casou,
             acaoQueSeria: casou ? (casou.acao === 'avisar' ? ('avisar → ' + _notifRoteia()) : casou.acao) : 'guardar (sem regra)',
             contextoAgora: { local: _insLocalAtual(), foraDoTurno: _insForaDoTurno(), podeFalar: _notifPodeFalar() } };
  }
  return configurarRegraNotificacao({});
}

/* ── DETECÇÃO DE AUSÊNCIA DO PONTO ────────────────────────────────────────────────────────
 * O inverso da proatividade comum, e o mais valioso: NÃO receber é informação. Se o horário do
 * ponto passou e nenhuma notificação do app de ponto chegou, provavelmente ele esqueceu.
 * Os horários vêm dos alertas tag:'ponto' — a mesma fonte do briefing, então segue troca de turno.
 */
/** O app de ponto notificou entre `antesMin` minutos antes de `alvoMin` (minutos do dia) e agora? Fail-open: erro → false.
 *  Usado pelo LEMBRETE de ponto (AlertasVoz) para não mandar bater um ponto que o Sisponto já registrou. */
function _pontoJaRegistrado(alvoMin, antesMin) {
  try {
    var appPonto = String(PropertiesService.getScriptProperties().getProperty('PONTO_APP') || 'sisponto').toLowerCase();
    var agora = new Date(), minAgora = agora.getHours() * 60 + agora.getMinutes();
    var ini = Date.now() - (minAgora - alvoMin + (antesMin || 30)) * 60000;
    return _notifLer(100).some(function (n) {
      return Number(n.d.em || 0) >= ini && String(n.d.app || '').toLowerCase().indexOf(appPonto) !== -1;
    });
  } catch (e) { return false; }
}

function verificarPontoBatido(opts) {
  opts = opts || {};
  var p = PropertiesService.getScriptProperties();
  var appPonto = String(p.getProperty('PONTO_APP') || 'sisponto');
  var tolerancia = Number(p.getProperty('PONTO_TOLERANCIA_MIN') || 15);
  var agora = new Date(), dow = agora.getDay();
  var minAgora = agora.getHours() * 60 + agora.getMinutes();
  var hoje = Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy-MM-dd');

  // TRAVA DE ARMAÇÃO: só cobra se o app de ponto JÁ enviou alguma notificação alguma vez. Sem isso,
  // enquanto o Sisponto não estiver no filtro da macro, o Jarvis cobraria o ponto todo santo dia —
  // ausência de notificação por falta de integração não é ausência de registro.
  // Ferias/folga calam a cobranca junto com o lembrete. Cobrar ponto de quem esta de ferias
  // e pior que o lembrete: o lembrete fala uma vez, a cobranca insiste.
  var _pAte = p.getProperty('PONTO_PAUSA_ATE') || '';
  if (_pAte && Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy-MM-dd') <= _pAte) {
    return { ok: true, pausado: true, ate: _pAte, motivo: p.getProperty('PONTO_PAUSA_MOTIVO') || 'pausa' };
  }
  if (_pontoEFolga(hoje)) return { ok: true, folga: true };
  if (!p.getProperty('PONTO_APP_VISTO')) {
    return { ok: true, desarmado: true, motivo: 'nunca chegou notificação do ' + appPonto +
             ' — adicione-o ao filtro da macro para armar a cobrança' };
  }

  var pontos = [];
  try {
    pontos = AlertasVoz.listar().filter(function (a) {
      if (a.tag !== 'ponto') return false;
      var dias = Array.isArray(a.dias) ? a.dias : String(a.dias || '').split(',').map(Number);
      return dias.indexOf(dow) !== -1;
    }).map(function (a) { return { min: Number(a.hora) * 60 + Number(a.minuto || 0), texto: a.texto || '' }; });
  } catch (e) { return { ok: false, erro: 'sem alertas de ponto' }; }
  if (!pontos.length) return { ok: true, semPontoHoje: true };

  // O ponto "em cobrança" é o mais recente que já passou da tolerância (e não passou de 90 min).
  var alvo = null;
  pontos.forEach(function (pt) {
    var atraso = minAgora - pt.min;
    if (atraso >= tolerancia && atraso <= 90 && (!alvo || pt.min > alvo.min)) alvo = pt;
  });
  if (!alvo) return { ok: true, nenhumPontoVencido: true };

  var chave = 'PONTO_COBRADO_' + hoje + '_' + alvo.min;
  _pontoLimparMarcasAntigas(p, hoje);   // 08/11: só a marca de HOJE é lida; as dos dias anteriores acumulavam 4 propriedades por dia útil (190 em 08/11)
  if (p.getProperty(chave)) return { ok: true, jaCobrado: true, ponto: alvo.min };

  // Chegou notificação do app de ponto perto do horário?
  var janelaIni = Date.now() - (minAgora - alvo.min + tolerancia) * 60000;
  var bateu = _notifLer(100).some(function (n) {
    return Number(n.d.em || 0) >= janelaIni &&
           String(n.d.app || '').toLowerCase().indexOf(appPonto.toLowerCase()) !== -1;
  });
  var hh = ('0' + Math.floor(alvo.min / 60)).slice(-2) + ':' + ('0' + (alvo.min % 60)).slice(-2);
  if (bateu) {
    if (!opts.simular) p.setProperty(chave, 'ok');
    return { ok: true, ponto: hh, confirmado: true };
  }
  var txt = 'Bruno, o ponto das ' + hh + ' já passou e eu não vi o registro. Você bateu?';
  var r = _falarProativo('ponto_ausente', txt, { cooldownMin: 60, pedido: true, simular: opts.simular });
  if (!opts.simular && r.falou === true) p.setProperty(chave, 'cobrado');
  return { ok: true, ponto: hh, confirmado: false, cobrou: r.falou, bloqueado: r.bloqueado || null, texto: txt };
}

/** Apaga as marcas PONTO_COBRADO_<data>_<minuto> de dias que já passaram. Chamada ao gravar uma marca nova, então custa quase nada. */
function _pontoLimparMarcasAntigas(p, hoje) {
  try {
    var manter = 'PONTO_COBRADO_' + hoje + '_';
    p.getKeys().forEach(function (k) { if (k.indexOf('PONTO_COBRADO_') === 0 && k.indexOf(manter) !== 0) p.deleteProperty(k); });
  } catch (eLm) { /* limpar é um favor: nunca derruba a cobrança */ }
}

/** Diag da cobrança de ponto. args {simular:false} cobra de verdade · {limpar:true}. */
function diagPonto(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.limpar === true) {
    var n = 0;
    p.getKeys().forEach(function (k) { if (k.indexOf('PONTO_COBRADO_') === 0) { p.deleteProperty(k); n++; } });
    return { ok: true, marcasRemovidas: n };
  }
  if (args.app !== undefined) p.setProperty('PONTO_APP', String(args.app));
  if (args.toleranciaMin !== undefined) p.setProperty('PONTO_TOLERANCIA_MIN', String(Number(args.toleranciaMin)));
  var r = verificarPontoBatido({ simular: args.simular !== false });
  r.config = { PONTO_APP: p.getProperty('PONTO_APP') || 'sisponto (padrão)',
               toleranciaMin: Number(p.getProperty('PONTO_TOLERANCIA_MIN') || 15) };
  return r;
}

/* ===================== LEMBRETES CONDICIONAIS (por presença) =====================
 * "Quando eu chegar em casa, me lembre de pagar o boleto." A peça difícil (saber ONDE ele está) já
 * existe — aqui é só uma fila pendurada nas transições de presença.
 * Regras de projeto:
 *  · O DONO pediu → não conta no orçamento diário de interrupções (não é o Jarvis se intrometendo).
 *  · À NOITE (janela de silêncio) entrega por NOTIFICAÇÃO em vez de voz — não acorda ninguém.
 *  · Dispara UMA vez e se desativa; expira sozinho depois de validadeDias (default 7).
 */
var _LEMB_KEY = 'LEMBRETES_CONDICIONAIS';
var _GATILHOS_LEMBRETE = ['chegou_casa', 'chegou_trabalho', 'saiu_casa', 'saiu_trabalho'];

function _lembLer() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(_LEMB_KEY) || '[]'); } catch (e) { return []; } }
function _lembSalvar(a) { PropertiesService.getScriptProperties().setProperty(_LEMB_KEY, JSON.stringify(a || [])); }

/** Estamos dentro da janela de silêncio noturno? (mesma property da governança) */
function _dentroDoSilencio(quando) {
  var janela = String(PropertiesService.getScriptProperties().getProperty('PROATIVO_SILENCIO') || '22:30-07:00');
  var m = janela.match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
  if (!m) return false;
  var d = quando || new Date();
  var atual = d.getHours() * 60 + d.getMinutes();
  var ini = Number(m[1]) * 60 + Number(m[2]), fim = Number(m[3]) * 60 + Number(m[4]);
  return (ini <= fim) ? (atual >= ini && atual < fim) : (atual >= ini || atual < fim);
}

/* AVISO PROATIVO AO DONO -- um caminho so, e ele vai para o CELULAR.
 * Ate 23/09 cada modulo avisava por conta propria com WhatsApp.enviar: resultado de tarefa
 * agendada, monitor de e-mail, Heartbeat, objetivo concluido, pagina monitorada, alerta de
 * seguranca. A Evolution saiu do ar em 10/07 (o Railway removeu o servico) e o Bruno decidiu
 * mante-la desligada -- desde entao TODOS esses avisos falhavam calados, dentro de try/catch
 * vazio. O Heartbeat, que existe para avisar quando algo para, parou de avisar sem ninguem saber.
 * Agora: notificacao silenciosa sempre (evento jarvis_notificar da macro Jarvis Notificar) e,
 * so quando o chamador passa `falar`, voz tambem -- fora da janela de silencio. Texto de
 * notificacao e curto por construcao: vai na query da URL do MacroDroid, e o UrlFetch tem teto
 * de 2 KB de URL (acento vira %C3%A7, ate 6x o tamanho).
 * o {origem, titulo, texto, falar?} → {ok, notificacao, fala} */
function _avisarDono(o) {
  o = o || {};
  var limpar = function (s) {   // markdown do WhatsApp (*negrito*, _italico_, `codigo`) vira ruido na notificacao
    return String(s || '').replace(/[*_`]/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  };
  var titulo = limpar(o.titulo || 'Jarvis').substring(0, 60);
  var texto = limpar(o.texto);
  if (texto.length > 400) texto = texto.substring(0, 399).replace(/\s+\S*$/, '') + '…';
  var r = { ok: false, notificacao: null, fala: null };
  if (typeof Jarvis === 'undefined' || !Jarvis.controlarDispositivo) return r;
  try { r.notificacao = Jarvis.controlarDispositivo({ acao: 'notificar', titulo: titulo, texto: texto, acoes: o.acoes ? String(o.acoes) : undefined }); } catch (eN) { r.notificacao = { status: 'error', erro: eN.message }; }
  if (o.falar && !_dentroDoSilencio()) {
    try { r.fala = Jarvis.controlarDispositivo({ acao: 'falar', texto: String(o.falar), local: o.falarLocal === true }); } catch (eF) { r.fala = { status: 'error', erro: eF.message }; }
  }
  r.ok = !!(r.notificacao && r.notificacao.status === 'success');
  // Rastro no mesmo log das ferramentas: aviso que nao chega precisa ser visivel em algum lugar.
  try {
    if (Jarvis.registrarEvento) Jarvis.registrarEvento({
      tool: 'aviso:' + (o.origem || 'geral'), ok: r.ok, ms: 0,
      resumo: r.ok ? (o.logResumo || (titulo + ' — ' + texto)).substring(0, 160) : ('FALHOU: ' + ((r.notificacao && (r.notificacao.erro || r.notificacao.status)) || 'sem resposta'))
    });
  } catch (eEv) {}
  return r;
}

/** Cria um lembrete condicional. args {gatilho, texto, validadeDias?, repetir?}. */
function criarLembreteCondicional(args) {
  args = args || {};
  var g = String(args.gatilho || '').trim();
  if (_GATILHOS_LEMBRETE.indexOf(g) === -1) return { ok: false, erro: 'Gatilho inválido.', validos: _GATILHOS_LEMBRETE };
  var texto = String(args.texto || '').trim();
  if (!texto) return { ok: false, erro: 'Informe o texto do lembrete.' };
  var arr = _lembLer();
  // repetir:true = não se consome ao disparar (vale até vencer a validade). Veio do store antigo.
  var item = { id: Utilities.getUuid().slice(0, 8), gatilho: g, texto: texto,
               validadeDias: Number(args.validadeDias || 7), repetir: args.repetir === true,
               criadoEm: Date.now(), ativo: true, disparadoEm: null };
  arr.push(item); _lembSalvar(arr);
  return { ok: true, lembrete: item, pendentes: arr.filter(function (x) { return x.ativo !== false; }).length };
}

/** Lista os lembretes (por padrão só os pendentes). args {todos:true} inclui os já disparados. */
function listarLembretesCondicionais(args) {
  args = args || {};
  var arr = _lembLer();
  var lista = args.todos === true ? arr : arr.filter(function (x) { return x.ativo !== false; });
  return { ok: true, total: lista.length, lembretes: lista.map(function (l) {
    return { id: l.id, gatilho: l.gatilho, texto: l.texto, ativo: l.ativo !== false,
             criadoEm: new Date(l.criadoEm).toISOString(), validadeDias: l.validadeDias,
             disparadoEm: l.disparadoEm ? new Date(l.disparadoEm).toISOString() : null }; }) };
}

/** Cancela/remove um lembrete. args {id} ou {limparTodos:true}. */
function cancelarLembreteCondicional(args) {
  args = args || {};
  var arr = _lembLer();
  if (args.limparTodos === true) { _lembSalvar([]); return { ok: true, removidos: arr.length }; }
  var id = String(args.id || '');
  var antes = arr.length;
  arr = arr.filter(function (l) { return l.id !== id; });
  _lembSalvar(arr);
  return { ok: antes !== arr.length, removidos: antes - arr.length, restantes: arr.length };
}

/** Dispara os lembretes pendentes de um gatilho (chamado pela máquina de transições). */
function _dispararLembretesDe(gatilho, opts) {
  opts = opts || {};
  var arr = _lembLer(), agora = Date.now(), mudou = false, entregues = [], expirados = 0;
  var noite = _dentroDoSilencio();
  arr.forEach(function (l) {
    if (l.ativo === false) return;
    if (l.validadeDias > 0 && (agora - l.criadoEm) > l.validadeDias * 86400000) {
      if (!opts.simular) { l.ativo = false; mudou = true; }
      expirados++; return;
    }
    if (l.gatilho !== gatilho) return;
    // MODO COLETA: não fala aqui. A fala do celular grava um arquivo TTS e a macro toca uma URL
    // FIXA — duas falas no mesmo ciclo sobrescrevem o arquivo com a primeira ainda tocando, e o
    // áudio sai cortado e emendado (foi o que aconteceu na chegada em casa: lembrete do boleto +
    // saudação com e-mails). Quem coleta junta tudo numa fala só e consome depois do sucesso.
    if (opts.coletar && opts.coletar.push) {
      // termina em ponto: sem isso a fala emenda 'guarda-chuva Lembrete: passar no mercado'.
      opts.coletar.push(noite ? null : ('Lembrete: ' + String(l.texto).replace(/[.\s]+$/, '') + '.'));
      if (opts.pendentes && opts.pendentes.push) opts.pendentes.push(l.id);
      if (noite && !opts.simular) {   // madrugada: notificação silenciosa, fora da fala
        try { Jarvis.controlarDispositivo({ acao: 'notificar', titulo: 'Lembrete do Jarvis', texto: l.texto }); } catch (eN) {}
      }
      entregues.push({ id: l.id, texto: l.texto, canal: noite ? 'notificacao' : 'voz-coletada', ok: true });
      return;
    }
    if (opts.simular) { entregues.push({ id: l.id, texto: l.texto, canal: noite ? 'notificacao' : 'voz', ok: 'simulado' }); return; }
    var res = null;
    if (typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo) {
      res = noite
        ? Jarvis.controlarDispositivo({ acao: 'notificar', titulo: 'Lembrete do Jarvis', texto: l.texto })
        : Jarvis.controlarDispositivo({ acao: 'falar', texto: 'Lembrete, Bruno: ' + l.texto });
    }
    var ok = !!(res && res.status === 'success');
    if (ok) { if (l.repetir !== true) l.ativo = false; l.disparadoEm = agora; mudou = true; }
    entregues.push({ id: l.id, texto: l.texto, canal: noite ? 'notificacao' : 'voz', ok: ok, repetir: l.repetir === true });
    try {
      if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) {
        Jarvis.registrarEvento({ tool: 'lembrete:' + gatilho, ms: 0, ok: ok, resumo: String(l.texto).substring(0, 120) });
      }
    } catch (eL) {}
  });
  if (mudou) _lembSalvar(arr);
  return { entregues: entregues, expirados: expirados };
}

/** Marca como entregues os lembretes coletados, DEPOIS que a fala única deu certo. */
function _lembConsumir(ids) {
  if (!ids || !ids.length) return 0;
  var arr = _lembLer(), n = 0, agora = Date.now();
  arr.forEach(function (l) {
    if (ids.indexOf(l.id) === -1) return;
    if (l.repetir !== true) l.ativo = false;
    l.disparadoEm = agora; n++;
  });
  if (n) _lembSalvar(arr);
  return n;
}

/** Texto livre → lembrete condicional. Cobre as DUAS ordens:
 *   (a) "quando eu chegar em casa, me lembre de pagar o boleto"
 *   (b) "me lembre de pagar o boleto quando eu chegar em casa"
 * A forma (b) e os verbos no presente ("chego"/"saio") vinham do parser do store antigo
 * LEMBRETES_PRESENCA, removido na consolidação — sem portá-los, consolidar seria regressão.
 * O texto é recortado de uma cópia SEM ACENTO mas COM A CAIXA ORIGINAL (toLowerCase não muda o
 * comprimento), então "ligar pro Emerson" não volta mais como "ligar pro emerson".
 */
function _interpretarLembreteCondicional(msg) {
  var base = String(msg || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  var s = base.toLowerCase();
  var VERBO = '(chegar|chego|sair|saio|voltar|volto|estiver)';
  var LUGAR = '(casa|lar|trabalho|servico|firma|empresa|escritorio)';
  var PREP  = '(?:n?[oa]s?\\s+|em\\s+|d[eoa]\\s+|para\\s+|pra\\s+)?';
  var COND  = '(?:quando|assim que|se|ao|logo que)';

  function alvo(verbo, lugar) {
    var local = /casa|lar/.test(lugar) ? 'casa' : 'trabalho';
    return (/^(sair|saio)$/.test(verbo) ? 'saiu_' : 'chegou_') + local;
  }
  // tira o "me lembre de / me avise de / lembra de..." da frente do conteúdo
  function limpar(t) {
    return String(t || '')
      .replace(/^(?:me\s+)?(?:lembr\w+|avis\w+|recorde|fala\w*|diga?)\s*(?:-?me)?\s*(?:de\s+|para\s+|pra\s+|que\s+)?/i, '')
      .replace(/[\s.,;:!?]+$/, '').trim();
  }

  // (a) condição na frente
  var m = s.match(new RegExp('^' + COND + '\\s+(?:eu\\s+)?' + VERBO + '\\s+' + PREP + LUGAR + '\\b[\\s,.:;-]*(.*)$'));
  if (m) {
    var t1 = limpar(base.slice(base.length - m[3].length));
    return t1.length >= 2 ? { gatilho: alvo(m[1], m[2]), texto: t1 } : null;
  }
  // (b) condição no fim
  m = s.match(new RegExp('^(?:me\\s+)?(?:lembr\\w+|avis\\w+)\\s*(?:-?me)?\\s*(?:de|pra|para|que)?\\s*(.+?)\\s+' +
                         COND + '\\s+(?:eu\\s+)?' + VERBO + '\\s+' + PREP + LUGAR + '\\b'));
  if (m) {
    var i = s.indexOf(m[1]);
    var t2 = limpar(base.substr(i, m[1].length));
    return t2.length >= 2 ? { gatilho: alvo(m[2], m[3]), texto: t2 } : null;
  }
  return null;
}

/* URL PARA A MACRO (abrirUrl). A ação "Abrir página" do MacroDroid CODIFICA a URL de novo
 * (m_disableUrlEncode=false): o %20 que o servidor mandava virava %2520, e em 25/09 o Spotify
 * abriu a busca literal "Nickelback%20Heroes" — em todo pedido de música. Testado no aparelho:
 * termo cru com + nos espaços chega certo, inclusive acento ("Canção"). Então aqui cada trecho
 * percent-encoded é desfeito: espaço vira +, caractere reservado (/?#&=+%) continua codificado,
 * o resto volta cru. E spotify:search:X vira o App Link https — o esquema puro, montado pelo
 * modelo, caiu no Edge como http://spotify:search:... no mesmo dia. */
function _urlParaMacro(url) {
  var u = String(url || '').trim();
  var sp = u.match(/^spotify:search:(.+)$/i);
  if (sp) u = 'https://open.spotify.com/search/' + sp[1];
  return u.replace(/(?:%[0-9A-Fa-f]{2})+/g, function (seq) {
    var d; try { d = decodeURIComponent(seq); } catch (e) { return seq; }
    return d.split('').map(function (c) {
      return c === ' ' ? '+' : /[\/?#&=+%:;@]/.test(c) ? encodeURIComponent(c) : c;
    }).join('');
  }).replace(/ /g, '+');
}

/* LEMBRETE RELATIVO ("me lembre daqui a 5 minutos de beber água") — determinístico.
 * Em 25/09 isso foi ao modelo, que gravou o alerta às 11:05 (leu "5 minutos" como minuto=5) em
 * vez de 11:43 — e DIÁRIO, porque agendarAlertaVoz só sabia criar alerta recorrente. O pedido
 * das 11:38 nunca tocou e ficaria tocando todo dia às 11:05. Conta de relógio não é tarefa de
 * modelo: aqui o servidor soma os minutos e cria um alerta de uma vez só (emMinutos).
 * Devolve {minutos, texto} ou null. Aceita número por extenso ("cinco", "meia hora"). */
var _NUM_EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8,
  nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };
function _interpretarLembreteRelativo(msg) {
  // Cópia sem acento com o MESMO comprimento (caractere a caractere), para casar a regex nela e
  // recortar o conteúdo do ORIGINAL: o TTS lê 'beber água', não 'beber agua'.
  var orig = String(msg || '').normalize('NFC').trim();
  var base = orig.split('').map(function (c) { var d = c.normalize('NFD').replace(/[̀-ͯ]/g, ''); return d.length === 1 ? d : c; }).join('');
  var s = base.toLowerCase();
  if (!/\b(lembr|avis|alert|fal[ae])/.test(s)) return null;
  var NUM = '(\\d{1,3}|' + Object.keys(_NUM_EXTENSO).join('|') + ')';
  var m = s.match(new RegExp('\\b(?:daqui(?:\\s+a)?|em|dentro de)\\s+(?:' + NUM + '\\s+(minutos?|min|horas?)(?:\\s+e\\s+meia)?|(meia)\\s+hora)\\b'));
  if (!m) return null;
  var minutos;
  if (m[3] === 'meia') minutos = 30;
  else {
    var n = /^\d+$/.test(m[1]) ? Number(m[1]) : _NUM_EXTENSO[m[1]];
    minutos = /^h/.test(m[2]) ? n * 60 + (/e\s+meia/.test(m[0]) ? 30 : 0) : n;
  }
  if (!(minutos >= 1 && minutos <= 720)) return null;
  // O conteúdo é o que sobra sem o pedido e sem o tempo: "me lembre [daqui a 5 minutos] de beber água".
  var resto = orig.slice(0, m.index) + ' ' + orig.slice(m.index + m[0].length);
  var texto = resto
    .replace(/^\s*(?:jarvis[\s,]*)?(?:por favor\s+)?(?:me\s+)?(?:lembr\w+|avis\w+|alert\w+|fal\w+)\s*(?:-?me)?\s*/i, '')
    .replace(/^\s*(?:de|pra|para|que)\s+/i, '')
    .replace(/\s+/g, ' ').replace(/[\s.,;:!?]+$/, '').trim();
  texto = texto.replace(/^(?:de|pra|para|que)\s+/i, '').trim();
  if (texto.length < 2) return null;
  return { minutos: minutos, texto: texto };
}

/** Diag dos lembretes: sem args lista; {gatilho} dispara (simulado por padrão). */
function diagLembretes(args) {
  args = args || {};
  if (args.gatilho) return { ok: true, gatilho: args.gatilho, simulado: args.simular !== false,
                             resultado: _dispararLembretesDe(String(args.gatilho), { simular: args.simular !== false }) };
  if (args.frase) return { ok: true, frase: args.frase, interpretado: _interpretarLembreteCondicional(String(args.frase)) };
  return listarLembretesCondicionais(args);
}

/* ===================== EVENTOS PROATIVOS (zero-LLM) =====================
 * A telemetria do celular chega a cada 15 min (pingTelemetria → macro → rota action:'telemetria').
 * Esse é o gatilho natural para o Jarvis AGIR sem ser chamado. Tudo determinístico (sem LLM = custo
 * zero e previsível).
 *
 * ARQUITETURA (4 peças):
 *   1) SNAPSHOT      — guarda a leitura anterior (Script Property PROATIVO_SNAPSHOT).
 *   2) TRANSIÇÕES    — evento nasce da MUDANÇA, não do estado. "está em casa" não é notícia;
 *                      "ACABOU DE CHEGAR" é. Sem o snapshot o Jarvis é amnésico.
 *   3) REGRAS        — condição → ação (falar no celular).
 *   4) GOVERNANÇA    — orçamento diário + silêncio noturno + cooldown por evento. Assistente
 *                      proativo que fala demais é silenciado em dois dias; essa peça o mantém
 *                      bem-vindo. Prioridade 'critica' furamos o orçamento/silêncio.
 *
 * PRESENÇA POR WI-FI: o SSID é localização sem GPS e sem app novo. O match é por IGUALDADE EXATA
 * normalizada — NUNCA substring: o SSID do trabalho "Link" casaria com "TP-Link"/"D-Link"/"Linksys"
 * (roteadores comuns) e o Jarvis acharia que ele está no trabalho dentro de um shopping.
 * Config: WIFI_CASA e WIFI_TRABALHO (listas separadas por "|").
 */
function _normSsid(s) {
  return String(s || '').replace(/\.+$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
}
function _listaSsid(prop) {
  return String(PropertiesService.getScriptProperties().getProperty(prop) || '')
    .split('|').map(_normSsid).filter(Boolean);
}
/** SSID → 'casa' | 'trabalho' | 'outro' (inclui sem Wi-Fi/desconhecido). */
function _localPorSsid(ssid) {
  var s = _normSsid(ssid);
  if (!s) return 'outro';
  if (_listaSsid('WIFI_CASA').indexOf(s) !== -1) return 'casa';
  if (_listaSsid('WIFI_TRABALHO').indexOf(s) !== -1) return 'trabalho';
  return 'outro';
}

/** Minutos até o próximo PONTO de hoje (lido dos alertas tag:'ponto' — respeita o turno vigente). */
function _minutosAtePonto() {
  try {
    if (typeof AlertasVoz === 'undefined' || !AlertasVoz.listar) return null;
    var agora = new Date(), dow = agora.getDay(), min = agora.getHours() * 60 + agora.getMinutes();
    var futuros = AlertasVoz.listar().filter(function (a) {
      if (a.tag !== 'ponto') return false;
      var dias = Array.isArray(a.dias) ? a.dias : String(a.dias || '').split(',').map(Number);
      return dias.indexOf(dow) !== -1;
    }).map(function (a) { return Number(a.hora) * 60 + Number(a.minuto || 0); })
      .filter(function (m) { return m >= min; }).sort(function (x, y) { return x - y; });
    return futuros.length ? (futuros[0] - min) : null;
  } catch (e) { return null; }
}

/** GOVERNANÇA: decide se o Jarvis PODE interromper agora. Registra o consumo quando permite. */
function _governanca(chave, opts) {
  // DIRIGINDO: cala o que não é urgente. Interromper quem está ao volante com oferta de insight
  // ou aviso de bateria é pior do que inútil. Crítico e o que ele mesmo pediu continuam passando.
  try {
    if (typeof _viagemAtiva === 'function' && _viagemAtiva() &&
        (opts || {}).prioridade !== 'critica' && String(chave).indexOf('viagem') !== 0 &&
        ['insight_oferta', 'autodiag', 'bateria_baixa'].indexOf(String(chave)) !== -1) {
      return { permitido: false, motivo: 'dirigindo — adiado' };
    }
  } catch (eVgG) {}
  opts = opts || {};
  var p = PropertiesService.getScriptProperties();
  var critica = opts.prioridade === 'critica';
  var agora = new Date();

  /* SECAO CRITICA. O que vem abaixo LE o cooldown e o contador do dia e ESCREVE os dois.
   * Script Properties nao tem leitura-e-escrita atomica entre execucoes, e a telemetria chega
   * em rajada: em 17/08 quatro pings cairam no mesmo minuto, as quatro execucoes leram 'ainda
   * nao avisei' antes de qualquer uma gravar, e o aviso de bateria saiu QUATRO vezes seguidas
   * com 13%. Pior que o incomodo: cada disparo consome o orcamento diario, entao as 5
   * interrupcoes do dia acabaram as 14:53 e tudo depois foi silenciado sem ninguem saber.
   *
   * O lock cobre so a DECISAO, nunca a fala -- a fala leva 5-10 s e segurar o lock nela
   * serializaria o agente inteiro. Quem nao consegue o lock DESISTE em vez de esperar: se
   * outra execucao esta decidindo o mesmo evento agora, esta aqui e duplicata.
   * `simular` fica de fora: diagnostico nao pode disputar lock com o caminho real. */
  var _lkGov = null;
  if (!opts.simular) {
    try {
      _lkGov = LockService.getScriptLock();
      if (!_lkGov.tryLock(2000)) return { permitido: false, motivo: 'disparo simultaneo do mesmo evento' };
    } catch (eLkG) { _lkGov = null; }
  }
  try {

  // Cooldown por evento (anti-repetição), vale até para crítica.
  var cdMin = Number(opts.cooldownMin || 120);
  var ultimo = Number(p.getProperty('PROATIVO_CD_' + chave) || 0);
  if (ultimo && (agora.getTime() - ultimo) < cdMin * 60000) {
    return { permitido: false, motivo: 'cooldown de ' + cdMin + ' min ainda ativo' };
  }
  if (!critica) {
    // Silêncio noturno (ex.: "22:30-07:00"). Atravessa a meia-noite.
    var janela = String(p.getProperty('PROATIVO_SILENCIO') || '22:30-07:00');
    var m = janela.match(/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/);
    if (m) {
      var atual = agora.getHours() * 60 + agora.getMinutes();
      var ini = Number(m[1]) * 60 + Number(m[2]), fim = Number(m[3]) * 60 + Number(m[4]);
      var dentro = (ini <= fim) ? (atual >= ini && atual < fim) : (atual >= ini || atual < fim);
      if (dentro) return { permitido: false, motivo: 'silêncio noturno (' + janela + ')' };
    }
    // Orçamento diário de interrupções.
    var hoje = Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy-MM-dd');
    // opts.pedido: o que o dono PEDIU (cobrança do ponto) não disputa o orçamento nem o consome. 10/11: o orçamento de 5 acabou às 18:19
    // (presença x3, bateria, insight) e a cobrança do ponto das 19:00 foi barrada em silêncio; o Jarvis não avisou da falta de marcação.
    if (!opts.pedido) {
      var maxDia = Number(p.getProperty('PROATIVO_MAX_DIA') || 5);
      var cont = (p.getProperty('PROATIVO_DIA') === hoje) ? Number(p.getProperty('PROATIVO_CONT') || 0) : 0;
      if (cont >= maxDia) return { permitido: false, motivo: 'orçamento diário esgotado (' + maxDia + ')' };
      if (!opts.simular) { p.setProperty('PROATIVO_DIA', hoje); p.setProperty('PROATIVO_CONT', String(cont + 1)); }
    }
  }
  if (!opts.simular) p.setProperty('PROATIVO_CD_' + chave, String(agora.getTime()));
  return { permitido: true };
  } finally { if (_lkGov) { try { _lkGov.releaseLock(); } catch (eRlG) {} } }
}

/** Fala no celular respeitando a governança. @return {falou, motivo} */
function _falarProativo(chave, texto, opts) {
  opts = opts || {};
  var g = _governanca(chave, opts);
  if (!g.permitido) {
    // Bloqueio da cobrança do ponto NÃO pode ser silencioso: foi assim que a falta de marcação passou em branco em 10/11.
    try {
      if (!opts.simular && chave === 'ponto_ausente' && typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) {
        Jarvis.registrarEvento({ tool: 'proativo:bloqueado', ms: 0, ok: false, resumo: chave + ' · ' + g.motivo });
      }
    } catch (eBl) {}
    return { falou: false, bloqueado: g.motivo };
  }
  if (opts.simular) return { falou: 'simulado' };
  var res = (typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo)
    ? Jarvis.controlarDispositivo({ acao: 'falar', texto: texto }) : null;
  var ok = !!(res && res.status === 'success');
  try {
    if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) {
      Jarvis.registrarEvento({ tool: 'proativo:' + chave, ms: 0, ok: ok, resumo: String(texto).substring(0, 120) });
    }
  } catch (eL) {}
  return { falou: ok };
}

function _avaliarEventosProativos(tel, opts) {
  opts = opts || {};
  var p = PropertiesService.getScriptProperties();
  var simular = opts.simular === true;
  var disparos = [];
  var bruto = tel || {};

  // ── leitura limpa (a telemetria pode vir com magic-text não substituído) ──
  var nivelTxt = _limparValorTelemetria(bruto.bateria_nivel || bruto.bateria || '');
  var nivel = parseInt(String(nivelTxt).replace(/[^\d]/g, ''), 10);
  if (isNaN(nivel) || nivel < 0 || nivel > 100) nivel = null;
  // O [power] do MacroDroid responde em PT: "Ligar" = conectado / "Desligar" = desconectado.
  // Mesma leitura que o contexto do voice_command usa — ver _telCarregando (fonte única).
  var carregando = _telCarregando(bruto.carregando || '');
  var ssid = _limparValorTelemetria(bruto.wifi_nome || bruto.wifi || '');
  // opts.forcarLocal: a CERCA GEOGRÁFICA do app (0.14.0) disse onde o dono está ('casa' | 'trabalho' | 'outro'). Vale no lugar do Wi-Fi e sem o
  // debounce de saída (a cerca já espera o tempo de permanência): chegada e saída saem na hora, não no próximo ping de 15 min.
  var local = opts.forcarLocal ? String(opts.forcarLocal) : _localPorSsid(ssid);

  // ── snapshot anterior ──
  var snap = {};
  try { snap = JSON.parse(p.getProperty('PROATIVO_SNAPSHOT') || '{}') || {}; } catch (e) { snap = {}; }
  var localAnt = snap.local || null;

  // ── TRANSIÇÃO de presença (com debounce na SAÍDA) ──
  // Chegar numa rede conhecida é sinal forte → dispara na hora. Já "sair" pode ser só uma queda de
  // Wi-Fi, então exige 2 leituras seguidas fora antes de assumir que ele realmente saiu.
  var localNovo = localAnt, transicao = null;
  if (localAnt === null) {
    localNovo = local;                                  // primeira leitura: só memoriza
  } else if (local !== localAnt) {
    if (local === 'casa' || local === 'trabalho' || opts.forcarLocal) {
      localNovo = local; transicao = { de: localAnt, para: local };
    } else {
      var candN = (snap.candidato === local ? Number(snap.candN || 0) : 0) + 1;
      if (candN >= 2) { localNovo = local; transicao = { de: localAnt, para: local }; }
      else if (!simular) {
        p.setProperty('PROATIVO_SNAPSHOT', JSON.stringify({ local: localAnt, candidato: local, candN: candN,
          nivel: nivel, carregando: carregando, ssid: ssid, ts: Date.now() }));
        return { disparos: [], nivel: nivel, carregando: carregando, ssid: ssid, local: localAnt,
                 nota: 'saída pendente de confirmação (' + candN + '/2)' };
      }
    }
  }

  // ── REGRAS de transição ──
  if (transicao) {
    var minPonto = _minutosAtePonto();
    // LEMBRETES CONDICIONAIS pendentes desta transição ("quando eu chegar em casa, me lembre de...").
    // Vêm ANTES das regras do sistema: o dono pediu explicitamente, tem prioridade sobre saudação.
    var _evsLemb = [];
    if (transicao.para === 'casa') _evsLemb.push('chegou_casa');
    if (transicao.para === 'trabalho') _evsLemb.push('chegou_trabalho');
    if (transicao.de === 'casa') _evsLemb.push('saiu_casa');
    if (transicao.de === 'trabalho') _evsLemb.push('saiu_trabalho');
    // UMA fala por transição (ver comentário no modo coleta): junta lembretes + saudação.
    var _falas = [], _pendLemb = [];
    _evsLemb.forEach(function (ev) {
      var rl = _dispararLembretesDe(ev, { simular: simular, coletar: _falas, pendentes: _pendLemb });
      if (rl.entregues.length) disparos.push({ evento: 'lembretes:' + ev, entregues: rl.entregues });
    });
    if (transicao.para === 'casa') {
      var naoLidos = null;
      try { naoLidos = GmailApp.getInboxUnreadCount(); } catch (eG) {}
      var txtCasa = 'Bem-vindo, Bruno.' + (naoLidos !== null
        ? (naoLidos > 0 ? ' Você tem ' + naoLidos + (naoLidos === 1 ? ' e-mail não lido.' : ' e-mails não lidos.') : ' Sua caixa de entrada está limpa.')
        : '');
      // RESUMO DO DIA NA CHEGADA (cerca geográfica, 11/11): no lugar da macro Chegada em Casa. Mesma montagem determinística (sem modelo) e o mesmo
      // dedupe 'chegada' de 4 h; entra na MESMA fala dos lembretes por lugar (um aviso só) e substitui a saudação curta. Dentro do dedupe, fica a saudação.
      var _resumoChegada = null, _ckChegada = null;
      if (opts.briefingChegada) {
        try {
          _ckChegada = 'briefing_chegada_' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
          if (!CacheService.getScriptCache().get(_ckChegada)) {
            _resumoChegada = _montarBriefingChegada();
            try { if (typeof _prepararTextoFala === 'function') _resumoChegada = _prepararTextoFala(_resumoChegada); } catch (ePrep) {}
          }
        } catch (eBc) { _resumoChegada = null; }
      }
      var gCasa = _governanca('chegou_casa', { cooldownMin: 180, simular: simular, pedido: !!_resumoChegada });
      if (gCasa.permitido) {
        _falas.push(_resumoChegada || txtCasa);
        if (_resumoChegada && !simular) { try { CacheService.getScriptCache().put(_ckChegada, '1', 14400); } catch (ePut) {} }
      }
      disparos.push({ evento: 'chegou_casa', texto: _resumoChegada || txtCasa, resumoDoDia: !!_resumoChegada, permitido: gCasa.permitido, motivo: gCasa.motivo || null });
    } else if (transicao.para === 'trabalho') {
      /* A PRESENÇA NÃO FALA DE PONTO quando o ponto já tem dono. O ponto é coberto por DOIS
       * mecanismos dedicados — o alerta agendado (tag ponto) e a checagem ponto_ausente — e a
       * presença era o TERCEIRO. Medido em 22/09: 08:01 alerta, 08:03 "lembre-se de bater o
       * ponto", 08:18 ponto_ausente. Três vezes o mesmo aviso em 17 minutos. E o ramo antigo
       * dizia "Lembre-se de bater o ponto" justamente quando o próximo ponto estava LONGE —
       * ou seja, lembrava de um que já tinha tido seu próprio alerta.
       * Só volta a mencionar o ponto se NÃO houver alerta de ponto configurado. */
      var _temAlertaPonto = false;
      try {
        _temAlertaPonto = (typeof AlertasVoz !== 'undefined') && AlertasVoz.listar().some(function (al) {
          return al.tag === 'ponto' || /marcar (o )?ponto/i.test(String(al.texto || ''));
        });
      } catch (eAp) {}
      var txtTrab = 'Bom trabalho, Bruno.' + (!_temAlertaPonto && minPonto !== null && minPonto <= 60
        ? ' Você bate o ponto em ' + minPonto + ' minutos.' : '');
      // Uma saudação por EXPEDIENTE, não por chegada. Com 240 min, a volta do almoço (08:17 →
      // 13:18, 5h depois) passava do cooldown e repetia "Bom trabalho" no mesmo dia.
      var gTrab = _governanca('chegou_trabalho', { cooldownMin: 720, simular: simular });
      if (gTrab.permitido) _falas.push(txtTrab);
      disparos.push({ evento: 'chegou_trabalho', texto: txtTrab, permitido: gTrab.permitido, motivo: gTrab.motivo || null });
    } else if (transicao.de === 'casa') {
      // Saiu de casa: só vale avisar se o ponto está próximo (senão é interrupção sem valor).
      if (minPonto !== null && minPonto <= 90) {
        var txtSaiu = 'Você bate o ponto em ' + minPonto + ' minutos.' +
          (nivel !== null && nivel < 40 && carregando !== true ? ' Atenção: a bateria está em ' + nivel + ' por cento.' : '');
        var gSaiu = _governanca('saiu_casa', { cooldownMin: 180, simular: simular });
        if (gSaiu.permitido) _falas.push(txtSaiu);
        disparos.push({ evento: 'saiu_casa', texto: txtSaiu, permitido: gSaiu.permitido, motivo: gSaiu.motivo || null });
      } else {
        disparos.push({ evento: 'saiu_casa', ignorado: 'ponto distante (' + minPonto + ' min)' });
      }
    }

    // A ÚNICA fala da transição. Lembrete vem primeiro: ele pediu, tem prioridade sobre saudação.
    var _txtUnico = _falas.filter(function (x) { return x; }).join(' ');
    if (_txtUnico) {
      var _falou = false;
      if (simular) { _falou = true; }
      else {
        try {
          var _rf = (typeof Jarvis !== 'undefined' && Jarvis.controlarDispositivo)
            ? Jarvis.controlarDispositivo({ acao: 'falar', texto: _txtUnico }) : null;
          _falou = !!(_rf && _rf.status === 'success');
        } catch (eF) { _falou = false; }
      }
      // só consome o lembrete se a fala saiu — senão ele volta na próxima transição.
      if (_falou && !simular) _lembConsumir(_pendLemb);
      disparos.push({ evento: 'fala_unica', texto: _txtUnico, falou: _falou, lembretesConsumidos: _falou ? _pendLemb.length : 0 });
      // RASTRO. A transição de presença chama _governanca DIRETO (não passa pelo _falarProativo),
      // então consumia o orçamento diário e FALAVA sem registrar nada. O `disparos` acima só vive
      // na resposta HTTP do ping de telemetria, que ninguém lê. Sintoma real em 13/08: o contador
      // marcava 3 interrupções no dia e o agente_eventos tinha 1 — as outras 2 eram estas.
      if (!simular) {
        try {
          if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({
            tool: 'proativo:presenca', ok: _falou, ms: 0,
            resumo: (_falou ? '' : 'FALHOU: ') + String(_txtUnico).substring(0, 200)
          });
        } catch (eEvP) {}
      }
    }
  }

  // ── REGRA de bateria (mantém o rearme por ciclo de carga + agora sob governança) ──
  if (nivel !== null) {
    var limite = Number(p.getProperty('PROATIVO_BATERIA_MIN') || 20);
    var jaAvisou = p.getProperty('PROATIVO_BAT_AVISADO') === '1';
    if (carregando === true) {
      if (jaAvisou && !simular) { p.deleteProperty('PROATIVO_BAT_AVISADO'); disparos.push({ evento: 'bateria_rearmada' }); }
    } else if (nivel <= limite && !jaAvisou) {
      var critica = nivel <= 10;
      var txtBat = 'Bruno, atenção: a bateria do celular está em ' + nivel +
                   ' por cento e não está carregando. Melhor colocar no carregador.';
      // MARCA ANTES DE FALAR. Gravar so depois deixava uma janela do tamanho da sintese (5-10 s)
      // em que outra execucao ainda lia 'ainda nao avisei'. O lock acima ja fecha a corrida;
      // marcar antes torna a janela inexistente mesmo se o lock falhar. Custo assumido: se a
      // fala falhar, o aviso nao se repete neste ciclo de carga -- preferivel a avisar 4 vezes.
      if (!simular) p.setProperty('PROATIVO_BAT_AVISADO', '1');
      var rBat = _falarProativo('bateria_baixa', txtBat,
        { cooldownMin: 60, prioridade: critica ? 'critica' : 'normal', simular: simular });
      disparos.push({ evento: 'bateria_baixa', nivel: nivel, limite: limite, critica: critica, resultado: rBat });
    }
  }

  // ── CURADORIA: oferece o insight do dia se o momento for bom (em casa + fora do expediente).
  // Fica por ÚLTIMO de propósito: bateria, ponto e lembretes pedidos por ele valem mais que uma
  // ideia. Se algum deles já falou, o orçamento diário provavelmente barra esta — e tudo bem.
  var rIns = _avaliarEntregaInsight(localNovo, { simular: simular });
  if (rIns.ofereceu) disparos.push({ evento: 'insight_oferta', texto: rIns.texto, insightId: rIns.insightId });

  // PONTO: cobra se o horário passou e nenhuma notificação do app de ponto chegou.
  try {
    var rPonto = verificarPontoBatido({ simular: simular });
    if (rPonto && rPonto.cobrou) disparos.push({ evento: 'ponto_ausente', ponto: rPonto.ponto, texto: rPonto.texto });
  } catch (ePt) {}

  // ── grava o snapshot novo ──
  if (!simular) {
    p.setProperty('PROATIVO_SNAPSHOT', JSON.stringify({ local: localNovo, candidato: null, candN: 0,
      nivel: nivel, carregando: carregando, ssid: ssid, ts: Date.now() }));
  }
  return { disparos: disparos, nivel: nivel, carregando: carregando, ssid: ssid,
           local: localNovo, localAnterior: localAnt, transicao: transicao };
}

/** Simula a chegada de uma telemetria p/ testar as regras SEM esperar 15 min.
 *  args {bateria, carregando, wifi, simular:false p/ AGIR de verdade}. Default = só simula. */
function diagEventoProativo(args) {
  args = args || {};
  var tel = {
    bateria_nivel: String(args.bateria !== undefined ? args.bateria : 50),
    carregando: String(args.carregando !== undefined ? args.carregando : 'Desligar'),
    wifi_nome: String(args.wifi !== undefined ? args.wifi : '')
  };
  var simular = args.simular !== false;
  var r = _avaliarEventosProativos(tel, { simular: simular });
  return { ok: true, simulado: simular, telemetriaUsada: tel, resultado: r, estado: diagProativoEstado().estado };
}

/* ===================== LEMBRETES POR PRESENÇA — CONSOLIDADO =====================
 * Havia DOIS stores paralelos para o mesmo recurso: LEMBRETES_PRESENCA (este) e
 * LEMBRETES_CONDICIONAIS. Os dois dispatchers rodavam na MESMA transição, lendo filas diferentes,
 * e na cadeia de voz o parser antigo vinha primeiro — então a frase falada caía num store e a
 * ferramenta do Jarvis escrevia no outro. Consolidado em LEMBRETES_CONDICIONAIS, que tem validade
 * em dias e cai para NOTIFICAÇÃO dentro do silêncio noturno.
 * O que sobrou aqui são DELEGAÇÕES: os nomes antigos continuam válidos e escrevem na fila única.
 */
var _LEMBRETES_KEY = 'LEMBRETES_PRESENCA';   // mantido só para a migração ler o resíduo

/** Move o que restou do store antigo para a fila única. Idempotente: esvazia a origem. */
function migrarLembretesPresenca(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  var antigos = [];
  try { antigos = JSON.parse(p.getProperty(_LEMBRETES_KEY) || '[]'); } catch (e) { antigos = []; }
  var agora = Date.now(), migrados = [], ignorados = [];
  antigos.forEach(function (l) {
    var vivo = l.ativo !== false && Number(l.validadeAte || 0) > agora;
    if (!vivo) { ignorados.push({ texto: l.texto, motivo: 'vencido ou inativo' }); return; }
    // validadeAte (timestamp) -> validadeDias (int), o formato da fila única
    var dias = Math.max(1, Math.ceil((Number(l.validadeAte) - agora) / 86400000));
    var r = args.simular === true
      ? { ok: true, lembrete: { id: '(simulado)' } }
      : criarLembreteCondicional({ gatilho: l.gatilho, texto: l.texto, validadeDias: dias, repetir: l.repetir === true });
    if (r.ok) migrados.push({ de: l.id, para: r.lembrete.id, gatilho: l.gatilho, texto: l.texto, dias: dias, repetir: l.repetir === true });
    else ignorados.push({ texto: l.texto, motivo: r.erro || 'falha' });
  });
  if (args.simular !== true) p.deleteProperty(_LEMBRETES_KEY);
  return { ok: true, simulado: args.simular === true, encontrados: antigos.length,
           migrados: migrados, ignorados: ignorados };
}

// ── Nomes antigos, agora delegando para a fila única ──
function criarLembretePresenca(args) { return criarLembreteCondicional(args); }
function listarLembretesPresenca() { return listarLembretesCondicionais(); }
function removerLembretePresenca(args) {
  return cancelarLembreteCondicional({ id: String((args && (args.id || args)) || '') });
}
function _dispararLembretes(gatilho, opts) { return _dispararLembretesDe(gatilho, opts); }
function _interpretarLembretePresenca(msg) { return _interpretarLembreteCondicional(msg); }

/** Diag dos lembretes. args {} lista · {gatilho,texto} cria · {remover:id} · {disparar:gatilho, simular}. */
function diagLembretePresenca(args) {
  args = args || {};
  if (args.remover) return removerLembretePresenca({ id: args.remover });
  if (args.disparar) return { ok: true, resultado: _dispararLembretes(String(args.disparar), { simular: args.simular !== false }) };
  if (args.texto) return criarLembretePresenca(args);
  if (args.frase) { var i = _interpretarLembretePresenca(args.frase); return { ok: !!i, interpretado: i }; }
  return listarLembretesPresenca();
}

/** Reposiciona o briefing p/ X min antes do ponto de entrada do turno vigente (sem trocar o turno).
 *  args {turno?, antecedenciaMin?} — antecedenciaMin grava BRIEFING_ANTECEDENCIA_MIN (default 30). */
function configurarBriefingTurno(args) {
  args = args || {};
  if (args.antecedenciaMin !== undefined) {
    PropertiesService.getScriptProperties().setProperty('BRIEFING_ANTECEDENCIA_MIN', String(Number(args.antecedenciaMin)));
  }
  if (typeof AlertasVoz === 'undefined' || !AlertasVoz.reposicionarBriefing) return { ok: false, erro: 'AlertasVoz indisponível' };
  var r = AlertasVoz.reposicionarBriefing(args.turno);
  try { r.alertasAgora = AlertasVoz.listar().map(function (a) {
    return { hora: (a.hora < 10 ? '0' : '') + a.hora + ':' + (a.minuto < 10 ? '0' : '') + (a.minuto || 0),
             tag: a.tag || '-', dinamico: !!a.dinamico, texto: String(a.texto || '').substring(0, 45) }; }); } catch (e) {}
  return r;
}

/** Estado atual da governança + snapshot + config de presença. */
function diagProativoEstado() {
  var p = PropertiesService.getScriptProperties();
  var snap = null; try { snap = JSON.parse(p.getProperty('PROATIVO_SNAPSHOT') || 'null'); } catch (e) {}
  return { ok: true, estado: {
    WIFI_CASA: p.getProperty('WIFI_CASA') || '(não configurado)',
    WIFI_TRABALHO: p.getProperty('WIFI_TRABALHO') || '(não configurado)',
    PROATIVO_BATERIA_MIN: p.getProperty('PROATIVO_BATERIA_MIN') || '20 (default)',
    PROATIVO_MAX_DIA: p.getProperty('PROATIVO_MAX_DIA') || '5 (default)',
    PROATIVO_SILENCIO: p.getProperty('PROATIVO_SILENCIO') || '22:30-07:00 (default)',
    consumoHoje: (p.getProperty('PROATIVO_DIA') || '-') + ' → ' + (p.getProperty('PROATIVO_CONT') || '0'),
    PROATIVO_BAT_AVISADO: p.getProperty('PROATIVO_BAT_AVISADO') || '(rearmado)',
    snapshot: snap, minutosAtePonto: _minutosAtePonto()
  } };
}

/** Config das regras proativas e da presença por Wi-Fi.
 *  args {bateriaMin, maxDia, silencio:"22:30-07:00", wifiCasa:"A|B", wifiTrabalho:"A|B",
 *        rearmar:true, resetarSnapshot:true, zerarOrcamento:true} */
function configurarProativo(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  if (args.bateriaMin !== undefined) p.setProperty('PROATIVO_BATERIA_MIN', String(Number(args.bateriaMin)));
  if (args.maxDia !== undefined) p.setProperty('PROATIVO_MAX_DIA', String(Number(args.maxDia)));
  if (args.silencio !== undefined) p.setProperty('PROATIVO_SILENCIO', String(args.silencio));
  if (args.wifiCasa !== undefined) p.setProperty('WIFI_CASA', String(args.wifiCasa));
  if (args.wifiTrabalho !== undefined) p.setProperty('WIFI_TRABALHO', String(args.wifiTrabalho));
  if (args.rearmar === true) p.deleteProperty('PROATIVO_BAT_AVISADO');
  if (args.resetarSnapshot === true) p.deleteProperty('PROATIVO_SNAPSHOT');
  if (args.zerarOrcamento === true) { p.deleteProperty('PROATIVO_DIA'); p.deleteProperty('PROATIVO_CONT'); }
  // limparCooldown: true = todos · 'insight_oferta' = só esse. Serve para testar sem esperar horas.
  if (args.limparCooldown) {
    var chs = (args.limparCooldown === true)
      ? ['chegou_casa', 'chegou_trabalho', 'saiu_casa', 'bateria_baixa', _INS_OFERTA]
      : [String(args.limparCooldown)];
    chs.forEach(function (c) { p.deleteProperty('PROATIVO_CD_' + c); });
  }
  return diagProativoEstado();
}

/** TELEMETRIA PERIÓDICA · pinga o webhook jarvis_telemetria do MacroDroid; a macro responde POSTando
 *  o status atual do aparelho na rota action:'telemetria'. Instalado a cada 15 min por configurarPingTelemetria(). */
/** Decide o que a cerca geográfica diz sobre a presença e, se for transição, roda as regras proativas. `simular`: não fala nem grava. */
function _presencaPorCerca(b, simular) {
  var lugar = String(b.lugar || 'casa').toLowerCase();
  if (lugar !== 'casa' && lugar !== 'trabalho') return { ok: false, erro: 'lugar inválido' };
  var ev = String(b.evento || '').toLowerCase();
  var wifi = _limparValorTelemetria(b.wifi_nome || '');
  var noWifiDoLugar = _localPorSsid(wifi) === lugar;
  var forcar = null, motivo = '';
  if (ev === 'permaneceu') { forcar = lugar; motivo = 'ficou 2 min dentro da cerca'; }
  else if (ev === 'entrou') {
    if (noWifiDoLugar) { forcar = lugar; motivo = 'entrou na cerca e o Wi-Fi confirma'; }
    else motivo = 'entrou na cerca; espera permanecer (ou o Wi-Fi) para confirmar';
  } else if (ev === 'saiu') {
    if (noWifiDoLugar) motivo = 'saiu da cerca mas segue no Wi-Fi do lugar: ruído de GPS, ignorado';
    else { forcar = 'outro'; motivo = 'saiu da cerca'; }
  } else return { ok: false, erro: 'evento inválido' };
  if (!forcar) return { ok: true, acao: 'nenhuma', motivo: motivo };
  var tel = { bateria_nivel: b.bateria_nivel, carregando: b.carregando, wifi_nome: b.wifi_nome, volume_toque: b.volume_toque, origem: 'cerca' };
  var briefingOn = lugar === 'casa' && String(PropertiesService.getScriptProperties().getProperty('GEOCERCA_BRIEFING') || 'sim').toLowerCase() !== 'nao';
  var r = _avaliarEventosProativos(tel, { forcarLocal: forcar, simular: simular === true, briefingChegada: briefingOn });
  try {
    if (!simular && typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) Jarvis.registrarEvento({ tool: 'presenca:cerca', ms: 0, ok: true, resumo: lugar + ' · ' + ev + ' → ' + forcar + ' · ' + motivo });
  } catch (eEv) {}
  return { ok: true, acao: 'transicao', local: forcar, motivo: motivo, resultado: r };
}

/** Guarda a telemetria e avalia os eventos proativos. Fonte única das duas portas (macro e app). */
function _telemetriaRegistrar(body) {
  var bodyTel = {};
  Object.keys(body || {}).forEach(function (k) { if (k !== 'token' && k !== 'action') bodyTel[k] = body[k]; });
  bodyTel.origem = bodyTel.origem || 'telemetria';
  Firestore.setDoc('telemetria_dispositivo', String(1e13 - Date.now()), {
    recebidoEm: new Date().toISOString(),
    body: bodyTel
  });
  // EVENTOS PROATIVOS: a telemetria chega a cada 15 min — é o gatilho natural para o Jarvis
  // AGIR sozinho (antes ele só reagia a comando). Determinístico, sem LLM (custo zero).
  var _proat = null;
  try { _proat = _avaliarEventosProativos(bodyTel); } catch (eP) { Logger.log('[Proativo] ' + eP.message); }
  return { ok: true, proativo: _proat };
}

function pingTelemetria() {
  var _t0 = Date.now();
  try { return _pingTelemetria(); }
  finally { try { if (typeof Heartbeat !== 'undefined' && Heartbeat.medir) Heartbeat.medir('pingTelemetria', _t0, null); } catch (e) {} }
}
// Corpo do ping (separado para o diário de gatilhos medir o handler inteiro).
function _pingTelemetria() {
  var p = PropertiesService.getScriptProperties();
  // APP ANDROID: com ANDROID_TELEMETRIA=sim o pedido vai por FCM (o app responde em android_telemetria). Se o FCM recusar, cai na macro:
  // telemetria é idempotente, repetir só grava mais uma leitura.
  if (typeof Android !== 'undefined' && Android.telemetriaAtiva()) {
    var _o = Android.pedirTelemetria();
    if (_o.ok) return { ok: true, via: 'android', ordem: _o.id };
  }
  var url = p.getProperty('MACRODROID_WEBHOOK_URL');
  if (!url) return { ok: false, erro: 'MACRODROID_WEBHOOK_URL ausente' };
  var alvo = url.replace(/\/[^\/]*$/, '/jarvis_telemetria');           // troca o último trecho pelo evento
  var sec = p.getProperty('MACRODROID_WEBHOOK_SECRET');
  if (sec) alvo += (alvo.indexOf('?') === -1 ? '?' : '&') + 'sig=' + encodeURIComponent(sec);
  try {
    var r = UrlFetchApp.fetch(alvo, { method: 'get', muteHttpExceptions: true, followRedirects: true });
    return { ok: r.getResponseCode() < 400, http: r.getResponseCode(), evento: 'jarvis_telemetria' };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** Instala (idempotente) o gatilho de tempo do pingTelemetria a cada 15 min. args {desligar:true} remove. */
function configurarPingTelemetria(args) {
  args = args || {};
  var removidos = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'pingTelemetria') { ScriptApp.deleteTrigger(t); removidos++; }
  });
  if (args.desligar === true) return { ok: true, acao: 'desligado', removidos: removidos };
  ScriptApp.newTrigger('pingTelemetria').timeBased().everyMinutes(15).create();
  return { ok: true, acao: 'instalado (15 min)', removidosAntes: removidos, testeAgora: pingTelemetria() };
}

/** DEBUG: replica a extração de telemetria do obterStatusDispositivo — mostra o que o card RECEBE. */
function diagTelemetria() {
  var docsTel = Firestore.listDocs('telemetria_dispositivo', 20);
  if (!docsTel || !docsTel.length) return { ok: false, erro: 'sem telemetria' };
  docsTel.sort(function (a, b) {
    var ta = (a.dados && a.dados.recebidoEm) ? new Date(a.dados.recebidoEm).getTime() : 0;
    var tb = (b.dados && b.dados.recebidoEm) ? new Date(b.dados.recebidoEm).getTime() : 0;
    return tb - ta;
  });
  var d = docsTel[0].dados || docsTel[0];
  var tel = { _id: docsTel[0].id, recebidoEm: d.recebidoEm || '' };
  if (d.body) Object.keys(d.body).forEach(function (k) { tel[k] = _limparValorTelemetria(d.body[k]); });
  return { ok: true, telemetriaLimpa: tel, bodyBruto: d.body || null };
}

/** DEBUG: replica a lógica do atalho de voz da Bíblia p/ ver s/querFalar/parse (verdade de terra). */
/** Testa o atalho determinístico de insight sem passar pelo celular.
 *  args.frase — o que seria dito; args.executar=true também EXECUTA (entrega ou grava de verdade). */
function diagAtalhoInsight(args) {
  args = args || {};
  var frase = String(args.frase || args.msg || args.message || '');
  var r = _interpretarInsight(frase);
  var out = { ok: true, frase: frase, interpretado: !!r, acao: r ? r.acao : null };
  if (!r || args.executar !== true) return out;
  if (r.acao === 'gravar') { out.resultado = _insSalvarComoConceito(); }
  else {
    var i = _insightAtual();
    if (!i) { out.resultado = { ok: false, erro: 'sem insight hoje' }; }
    else { try { marcarInsightEntregue('voz'); } catch (e) {}
      out.resultado = { ok: true, falaria: i.insight + (i.acao ? ' Primeiro passo: ' + i.acao : '') }; }
  }
  return out;
}

function diagVoiceParse(args) {
  var msgVoz = String((args && (args.msg || args.message)) || '');
  var r = _interpretarBiblia(msgVoz);
  return { ok: true, msgVoz: msgVoz, interpretado: !!r, referencia: r ? r.ref : null,
           usfm: r ? r.usfm : null, url: r ? _youversionUrl(r.usfm) : null,
           querFalar: r ? !!r.falar : false, semCapitulo: r ? !!r.semCapitulo : false };
}


/** Info não-sensível do banco (p/ montar o link do console real). project_id aparece em toda URL da API. */
/** Reconstrói o índice compacto de busca semântica no Drive (1x manual, ou reparo). */
function diagReconstruirIndiceSemantico() {
  try {
    if (typeof Semantica === 'undefined' || !Semantica.reconstruirIndice) return { ok: false, erro: 'Semantica indisponível' };
    return Semantica.reconstruirIndice();
  } catch (e) { return { ok: false, erro: e.message }; }
}


function diagFsInfo() {
  try { return { ok: true, projectId: _fsSa().project_id, database: FS_DATABASE }; }
  catch (e) { return { ok: false, erro: e.message }; }
}


/* ===================== REGISTRO DE CONECTIVIDADE =====================
 * O celular manda telemetria a cada ~15 min. Quando ele fica sem internet,
 * a telemetria simplesmente NAO CHEGA — e a AUSENCIA e o sinal. Este modulo
 * le o historico, acha as LACUNAS e as transforma em registro permanente.
 *
 * Por que assim, e nao um "ping" no celular: se o aparelho esta offline, ele
 * nao consegue avisar que esta offline. Detectar do lado do servidor e a unica
 * forma que funciona justamente no momento em que se precisa dela.
 *
 * Idempotente: o id da lacuna vem do instante em que ela comecou, entao rodar
 * duas vezes nao duplica (mesma licao do cofre financeiro).
 * ================================================================== */
var _CONECT_COL = 'conectividade';

/** Converte o id de timestamp invertido da telemetria em milissegundos. */
function _conectMsDoId(id) {
  var n = Number(id);
  return (isFinite(n) && n > 0) ? (1e13 - n) : 0;
}

/** Extrai o primeiro valor util de um campo da macro (ex.: "Link|Link|[wifi_ssid]"). */
function _conectLimpo(v) {
  var partes = String(v || '').split('|');
  for (var i = 0; i < partes.length; i++) {
    var p = partes[i].trim();
    if (p && p.indexOf('[') === -1 && p.indexOf('{') === -1) return p;
  }
  return '';
}

/**
 * Analisa a telemetria e devolve as lacunas (periodos sem contato).
 * args: { minutos: limite p/ considerar lacuna (padrao 25), amostras: quantos
 *         registros olhar (padrao 100 = ~25h), registrar: true p/ persistir }
 */
function diagConectividade(args) {
  args = args || {};
  var LIMITE_MIN = Number(args.minutos || 25);
  var N = Math.min(Number(args.amostras || 100), 100);

  var q = diagFsQuery({ colecao: 'telemetria_dispositivo', limite: N });
  if (!q || !q.ok) return { ok: false, erro: (q && q.erro) || 'falha ao ler telemetria' };

  // normaliza: cada registro vira { ms, wifi, bateria }
  var pts = [];
  (q.resultados || []).forEach(function (r) {
    var ms = _conectMsDoId(r.id);
    if (!ms) {
      var re = (r.dados && r.dados.recebidoEm) ? Date.parse(r.dados.recebidoEm) : 0;
      ms = re || 0;
    }
    if (!ms) return;
    var b = (r.dados && r.dados.body) || {};
    pts.push({ ms: ms, wifi: _conectLimpo(b.wifi_nome), bateria: _conectLimpo(b.bateria_nivel) });
  });
  if (pts.length < 2) return { ok: true, amostras: pts.length, lacunas: [], nota: 'poucos dados' };

  pts.sort(function (a, b) { return a.ms - b.ms; });   // do mais antigo p/ o mais novo

  var lacunas = [], fmt = function (ms) {
    return Utilities.formatDate(new Date(ms), 'America/Sao_Paulo', 'dd/MM HH:mm');
  };
  for (var i = 1; i < pts.length; i++) {
    var dif = (pts[i].ms - pts[i - 1].ms) / 60000;
    if (dif >= LIMITE_MIN) {
      lacunas.push({
        inicio: fmt(pts[i - 1].ms), fim: fmt(pts[i].ms),
        minutos: Math.round(dif),
        wifiAntes: pts[i - 1].wifi || '?', wifiDepois: pts[i].wifi || '?',
        bateriaAntes: pts[i - 1].bateria || '?',
        inicioMs: pts[i - 1].ms
      });
    }
  }

  // quanto tempo desde o ultimo contato (lacuna em curso?)
  var agora = Date.now();
  var desdeUltimo = Math.round((agora - pts[pts.length - 1].ms) / 60000);

  // persiste, se pedido. Id = instante de inicio -> reexecutar nao duplica.
  var gravadas = 0;
  if (args.registrar === true) {
    lacunas.forEach(function (L) {
      var id = 'g' + L.inicioMs;
      var ja = null;
      try { ja = Firestore.getDoc(_CONECT_COL, id); } catch (e) {}
      if (ja) return;
      try {
        Firestore.setDoc(_CONECT_COL, id, {
          inicio: L.inicio, fim: L.fim, minutos: L.minutos,
          wifiAntes: L.wifiAntes, wifiDepois: L.wifiDepois,
          bateriaAntes: L.bateriaAntes, inicioMs: L.inicioMs,
          registradoEm: agora
        });
        gravadas++;
      } catch (e2) {}
    });
  }

  return {
    ok: true,
    amostras: pts.length,
    janela: fmt(pts[0].ms) + ' ate ' + fmt(pts[pts.length - 1].ms),
    limiteMin: LIMITE_MIN,
    minutosDesdeUltimoContato: desdeUltimo,
    offlineAgora: desdeUltimo >= LIMITE_MIN,
    totalLacunas: lacunas.length,
    tempoTotalOffline: lacunas.reduce(function (s, L) { return s + L.minutos; }, 0),
    lacunas: lacunas,
    gravadas: gravadas
  };
}

/** Historico ja registrado de quedas (coleção conectividade). */
function diagHistoricoConectividade(args) {
  args = args || {};
  var q = diagFsQuery({ colecao: _CONECT_COL, limite: Number(args.limite || 30) });
  if (!q || !q.ok) return { ok: false, erro: (q && q.erro) || 'falha' };
  var itens = (q.resultados || []).map(function (r) { return r.dados; })
    .sort(function (a, b) { return (b.inicioMs || 0) - (a.inicioMs || 0); });
  return { ok: true, total: itens.length,
    tempoTotalOffline: itens.reduce(function (s, x) { return s + (Number(x.minutos) || 0); }, 0),
    quedas: itens };
}

/** Job: roda periodicamente e grava as lacunas novas. Sem fala, sem gasto de IA. */
function jobRegistrarConectividade() {
  try {
    var r = diagConectividade({ registrar: true });
    if (r && r.ok && r.gravadas > 0) {
      Logger.log('[conectividade] ' + r.gravadas + ' lacuna(s) nova(s) registrada(s)');
    }
    return r;
  } catch (e) { return { ok: false, erro: e.message }; }
}

/** Consulta ESTRUTURADA (runQuery) — traduz args amigáveis p/ structuredQuery REST e executa.
 *  args: { colecao, campo?, op?('=='|'!='|'>'|'>='|'<'|'<='|'contains'|'in'), valor?, ordenarPor?, direcao?('asc'|'desc'), limite? }
 *  Retorna a query enviada (p/ aprender) + os resultados decodificados. */
function diagFsQuery(args) {
  args = args || {};
  var col = String(args.colecao || '').trim();
  if (!col) return { ok: false, erro: 'informe args.colecao' };
  var sq = { from: [{ collectionId: col }] };
  if (args.campo && args.op) {
    var opMap = { '==': 'EQUAL', '!=': 'NOT_EQUAL', '>': 'GREATER_THAN', '>=': 'GREATER_THAN_OR_EQUAL',
      '<': 'LESS_THAN', '<=': 'LESS_THAN_OR_EQUAL', 'contains': 'ARRAY_CONTAINS', 'in': 'IN' };
    var op = opMap[String(args.op)] || String(args.op).toUpperCase();
    sq.where = { fieldFilter: { field: { fieldPath: String(args.campo) }, op: op, value: _fsEncode(args.valor) } };
  }
  if (args.ordenarPor) {
    sq.orderBy = [{ field: { fieldPath: String(args.ordenarPor) },
      direction: (String(args.direcao || 'asc').toLowerCase() === 'desc') ? 'DESCENDING' : 'ASCENDING' }];
  }
  if (args.limite) sq.limit = Math.min(Number(args.limite) || 10, 100);
  try {
    var r = _fsRequest('post', _fsDocBase() + ':runQuery', { structuredQuery: sq });
    if (r.code >= 400) return { ok: false, erro: 'runQuery ' + r.code + ': ' + String(r.text).slice(0, 300), queryEnviada: sq };
    var resultados = ((r.json) || []).filter(function (x) { return x.document; }).map(function (x) {
      return { id: String(x.document.name).split('/').pop(), dados: _fsDecodeFields(x.document.fields || {}) };
    });
    return { ok: true, queryEnviada: sq, total: resultados.length, resultados: resultados };
  } catch (e) { return { ok: false, erro: e.message, queryEnviada: sq }; }
}

/** Documento completo (JSON decodificado) de uma coleção + id. */
function diagFsDoc(args) {
  args = args || {};
  var col = String(args.colecao || args.path || '').trim(), id = String(args.id || '').trim();
  if (!col || !id) return { ok: false, erro: 'informe args.colecao e args.id' };
  try {
    var d = Firestore.getDoc(col, id);
    return { ok: true, colecao: col, id: id, existe: d !== null, dados: d };
  } catch (e) { return { ok: false, erro: e.message }; }
}

/**
 * L4 · EXCLUSÃO IRREVERSÍVEL de TODAS as conversas salvas do DONO (docs + subcoleção mensagens).
 * Guardada por {confirmar:true}. Idempotente (re-rodar apaga o que sobrou). Pedido explícito do Bruno
 * após a análise dos chats. NÃO toca telemetria/wiki/preferências/alertas — só o histórico de chat.
 */
function diagApagarConversas(args) {
  args = args || {};
  if (args.confirmar !== true) return { ok: false, erro: 'Exclusão IRREVERSÍVEL. Passe {confirmar:true} para executar.' };
  var email = String(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || '').trim().toLowerCase();
  var emailDoc = Firestore.getDoc('emails', email);
  var uid = (emailDoc && emailDoc.uid) ? emailDoc.uid : null;
  if (!uid) return { ok: false, erro: 'uid do dono não encontrado em emails/' + email };
  var base = 'usuarios/' + uid + '/conversas';
  var convs = Firestore.listDocs(base, 500);
  var apagadas = 0, msgsTot = 0, erros = [];
  convs.forEach(function (c) {
    try {
      var col = base + '/' + c.id + '/mensagens';
      var guard = 0;
      while (guard++ < 30) {
        var ms = Firestore.listDocs(col, 200);
        if (!ms || !ms.length) break;
        ms.forEach(function (m) { try { Firestore.deleteDoc(col, m.id); msgsTot++; } catch (e) {} });
        if (ms.length < 200) break;
      }
      Firestore.deleteDoc(base, c.id);
      apagadas++;
    } catch (e) { erros.push(c.id + ': ' + e.message); }
  });
  return { ok: true, conversasApagadas: apagadas, mensagensApagadas: msgsTot, restantes: Firestore.listDocs(base, 10).length, erros: erros };
}

/**
 * L4 · HARNESS de reprodução do CHAT DE TEXTO. Espelha o pipeline do askIA (_rotaDireta →
 * _rotaConhecimento → Jarvis.ask) com histórico controlado, p/ reproduzir bugs (contaminação,
 * mention-vs-use) do terminal. ⚠️ Executa ferramentas de verdade (dono) — use mensagens SEGURAS.
 * args {message, historico?:[{role,text}]}.
 */
function diagChat(args) {
  args = args || {};
  var email = String(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || '').trim().toLowerCase();
  var isOwner = Jarvis._isOwner(email);
  var msg = String(args.message || args.mensagem || '').trim();
  if (!msg) return { ok: false, erro: 'informe args.message' };
  var hist = Array.isArray(args.historico) ? args.historico.map(function (h) {
    return { role: h.role || h.papel || 'user', text: String(h.text || h.texto || '') };
  }) : [];
  var via = 'Jarvis.ask', resp = null, t0 = Date.now();
  try {
    var direto = _rotaDireta(msg, email, isOwner); if (direto) { resp = direto; via = '_rotaDireta'; }
    if (resp === null || resp === undefined) { var rag = _rotaConhecimento(msg, email, isOwner, hist); if (rag) { resp = rag; via = '_rotaConhecimento'; } }
    if (resp === null || resp === undefined) { resp = Jarvis.ask(email, msg, hist, null); }
  } catch (e) { return { ok: false, erro: e.message, via: via }; }
  return { ok: true, ms: Date.now() - t0, via: via, message: msg, resposta: resp };
}

/**
 * L4 · DISPATCHER de diagnóstico. Executa, do TERMINAL (POST /exec com {token, run, args}), uma
 * função de manutenção da LISTA BRANCA abaixo. Token dedicado (DIAG_TOKEN) — nunca aceita nome fora
 * da lista (sem execução arbitrária). Não modifica o projeto (≠ ggsrun e1/e2). Retorna o valor da função.
 */
function _diagDispatch(body) {
  var tok = PropertiesService.getScriptProperties().getProperty('DIAG_TOKEN');
  if (!tok) return { ok: false, erro: 'DIAG_TOKEN não configurado. Rode configurarDiagToken() no editor.' };
  if (!body.token || body.token !== tok) return { ok: false, erro: 'Não autorizado (token inválido).' };

  // LISTA BRANCA — só diagnósticos/manutenção seguros. Use typeof p/ tolerar função ausente no disco.
  var permitidas = {
    statusJarvis:           (typeof statusJarvis !== 'undefined') ? statusJarvis : null,
    testarFirestore:        (typeof testarFirestore !== 'undefined') ? testarFirestore : null,
    diagGemini:             (typeof diagGemini !== 'undefined') ? diagGemini : null,
    testarModoReserva:      (typeof testarModoReserva !== 'undefined') ? testarModoReserva : null,
    testarVoz:              (typeof testarVoz !== 'undefined') ? testarVoz : null,
    listarSkillsJarvis:     (typeof listarSkillsJarvis !== 'undefined') ? listarSkillsJarvis : null,
    configurarLoopBudget:   (typeof configurarLoopBudget !== 'undefined') ? configurarLoopBudget : null,
    rodarQA:                (typeof rodarQA !== 'undefined') ? rodarQA : null,
    indexarWikiSemantico:   (typeof indexarWikiSemantico !== 'undefined') ? indexarWikiSemantico : null,
    indexarMemoriaConversas:(typeof indexarMemoriaConversas !== 'undefined') ? indexarMemoriaConversas : null,
    testarBuscaSemantica:   (typeof testarBuscaSemantica !== 'undefined') ? testarBuscaSemantica : null,
    testarMemoriaConversas: (typeof testarMemoriaConversas !== 'undefined') ? testarMemoriaConversas : null,
    gerenciarPrefDono:      (typeof gerenciarPrefDono !== 'undefined') ? gerenciarPrefDono : null,
    diagConversas:          (typeof diagConversas !== 'undefined') ? diagConversas : null,
    diagChat:               (typeof diagChat !== 'undefined') ? diagChat : null,
    diagApagarConversas:    (typeof diagApagarConversas !== 'undefined') ? diagApagarConversas : null,
    diagFsMapa:             (typeof diagFsMapa !== 'undefined') ? diagFsMapa : null,
    diagFsListar:           (typeof diagFsListar !== 'undefined') ? diagFsListar : null,
    diagFsDoc:              (typeof diagFsDoc !== 'undefined') ? diagFsDoc : null,
    diagFsQuery:            (typeof diagFsQuery !== 'undefined') ? diagFsQuery : null,
    diagReconstruirIndiceSemantico: (typeof diagReconstruirIndiceSemantico !== 'undefined') ? diagReconstruirIndiceSemantico : null,
    diagPublicarInventarioFerramentas: (typeof diagPublicarInventarioFerramentas !== 'undefined') ? diagPublicarInventarioFerramentas : null,
    diagConectividade:      (typeof diagConectividade !== 'undefined') ? diagConectividade : null,
    diagHistoricoConectividade: (typeof diagHistoricoConectividade !== 'undefined') ? diagHistoricoConectividade : null,
    jobRegistrarConectividade: (typeof jobRegistrarConectividade !== 'undefined') ? jobRegistrarConectividade : null,
    diagFsInfo:             (typeof diagFsInfo !== 'undefined') ? diagFsInfo : null,
    diagVoiceParse:         (typeof diagVoiceParse !== 'undefined') ? diagVoiceParse : null,
    diagAtalhoInsight:      (typeof diagAtalhoInsight !== 'undefined') ? diagAtalhoInsight : null,
    configurarVozJarvis:    (typeof configurarVozJarvis !== 'undefined') ? configurarVozJarvis : null,
    configurarEntregaVoz:   (typeof configurarEntregaVoz !== 'undefined') ? configurarEntregaVoz : null,
    diagAutoDiagnostico:    (typeof diagAutoDiagnostico !== 'undefined') ? diagAutoDiagnostico : null,
    diagGoldenVoz:          (typeof diagGoldenVoz !== 'undefined') ? diagGoldenVoz : null,
    diagMemoriaConversas:   (typeof diagMemoriaConversas !== 'undefined') ? diagMemoriaConversas : null,
    diagViagem:             (typeof diagViagem !== 'undefined') ? diagViagem : null,
    configurarPausaPonto:   (typeof configurarPausaPonto !== 'undefined') ? configurarPausaPonto : null,
    diagGatilhos:           (typeof diagGatilhos !== 'undefined') ? diagGatilhos : null,
    diagBriefingTexto:      (typeof diagBriefingTexto !== 'undefined') ? diagBriefingTexto : null,
    diagTarefasAgendadas:   (typeof diagTarefasAgendadas !== 'undefined') ? diagTarefasAgendadas : null,
    jobMemoriaConversas:    (typeof jobMemoriaConversas !== 'undefined') ? jobMemoriaConversas : null,
    configurarMemoriaConversas: (typeof configurarMemoriaConversas !== 'undefined') ? configurarMemoriaConversas : null,
    jobAutoDiagnostico:     (typeof jobAutoDiagnostico !== 'undefined') ? jobAutoDiagnostico : null,
    configurarAutoDiagnostico: (typeof configurarAutoDiagnostico !== 'undefined') ? configurarAutoDiagnostico : null,
    configurarEvolutionUrl: (typeof configurarEvolutionUrl !== 'undefined') ? configurarEvolutionUrl : null,
    diagEventoProativo:     (typeof diagEventoProativo !== 'undefined') ? diagEventoProativo : null,
    diagTemas:              (typeof diagTemas !== 'undefined') ? diagTemas : null,
    diagInsight:            (typeof diagInsight !== 'undefined') ? diagInsight : null,
    diagEntregaInsight:     (typeof diagEntregaInsight !== 'undefined') ? diagEntregaInsight : null,
    migrarLembretesPresenca:(typeof migrarLembretesPresenca !== 'undefined') ? migrarLembretesPresenca : null,
    diagLembretePresenca:   (typeof diagLembretePresenca !== 'undefined') ? diagLembretePresenca : null,
    diagCentralizacao:      (typeof diagCentralizacao !== 'undefined') ? diagCentralizacao : null,
    diagFeedbackCuradoria:  (typeof diagFeedbackCuradoria !== 'undefined') ? diagFeedbackCuradoria : null,
    diagNotificacoes:       (typeof diagNotificacoes !== 'undefined') ? diagNotificacoes : null,
    diagRegrasNotificacao:  (typeof diagRegrasNotificacao !== 'undefined') ? diagRegrasNotificacao : null,
    diagAppsNotificacao:    (typeof diagAppsNotificacao !== 'undefined') ? diagAppsNotificacao : null,
    configurarRegraNotificacao:(typeof configurarRegraNotificacao !== 'undefined') ? configurarRegraNotificacao : null,
    diagPonto:              (typeof diagPonto !== 'undefined') ? diagPonto : null,
    // TypeSafe/JEV: só os de LEITURA. configurarTypeSafe grava a chave e fica fora de propósito —
    // um setter de segredo exposto por HTTP transforma o vazamento do DIAG_TOKEN em troca de chave.
    diagTypeSafe:           (typeof diagTypeSafe !== 'undefined') ? diagTypeSafe : null,
    diagSensibilidade:      (typeof diagSensibilidade !== 'undefined') ? diagSensibilidade : null,
    diagRotaSemantica:      (typeof diagRotaSemantica !== 'undefined') ? diagRotaSemantica : null,
    diagTriagemNotificacao: (typeof diagTriagemNotificacao !== 'undefined') ? diagTriagemNotificacao : null,
    diagFinanceiro:         (typeof diagFinanceiro !== 'undefined') ? diagFinanceiro : null,
    diagSaldo:              (typeof diagSaldo !== 'undefined') ? diagSaldo : null,
    diagParserFinanceiro:   (typeof diagParserFinanceiro !== 'undefined') ? diagParserFinanceiro : null,
    diagFinanceiroVoz:      (typeof diagFinanceiroVoz !== 'undefined') ? diagFinanceiroVoz : null,
    diagIndexacao:          (typeof diagIndexacao !== 'undefined') ? diagIndexacao : null,
    diagOrfaos:             (typeof diagOrfaos !== 'undefined') ? diagOrfaos : null,
    configurarIndexacaoAutomatica:(typeof configurarIndexacaoAutomatica !== 'undefined') ? configurarIndexacaoAutomatica : null,
    configurarNotificacoes: (typeof configurarNotificacoes !== 'undefined') ? configurarNotificacoes : null,
    resumirNotificacoes:    (typeof resumirNotificacoes !== 'undefined') ? resumirNotificacoes : null,
    registrarFeedbackInsight:(typeof registrarFeedbackInsight !== 'undefined') ? registrarFeedbackInsight : null,
    configurarCentralizacao:(typeof configurarCentralizacao !== 'undefined') ? configurarCentralizacao : null,
    configurarInsightDiario:(typeof configurarInsightDiario !== 'undefined') ? configurarInsightDiario : null,
    diagLembretes:          (typeof diagLembretes !== 'undefined') ? diagLembretes : null,
    criarLembreteCondicional:(typeof criarLembreteCondicional !== 'undefined') ? criarLembreteCondicional : null,
    cancelarLembreteCondicional:(typeof cancelarLembreteCondicional !== 'undefined') ? cancelarLembreteCondicional : null,
    diagRotina:             (typeof diagRotina !== 'undefined') ? diagRotina : null,
    configurarBriefingTurno:(typeof configurarBriefingTurno !== 'undefined') ? configurarBriefingTurno : null,
    diagProativoEstado:     (typeof diagProativoEstado !== 'undefined') ? diagProativoEstado : null,
    reposicionarBriefing:   (typeof reposicionarBriefing !== 'undefined') ? reposicionarBriefing : null,
    configurarProativo:     (typeof configurarProativo !== 'undefined') ? configurarProativo : null,
    diagTelemetria:         (typeof diagTelemetria !== 'undefined') ? diagTelemetria : null,
    pingTelemetria:         (typeof pingTelemetria !== 'undefined') ? pingTelemetria : null,
    configurarPingTelemetria: (typeof configurarPingTelemetria !== 'undefined') ? configurarPingTelemetria : null,
    usarGemini3:            (typeof usarGemini3 !== 'undefined') ? usarGemini3 : null,
    modoEconomiaGemini:     (typeof modoEconomiaGemini !== 'undefined') ? modoEconomiaGemini : null,
    permitirFaturamentoGemini: (typeof permitirFaturamentoGemini !== 'undefined') ? permitirFaturamentoGemini : null,
    pingGemini:             (typeof pingGemini !== 'undefined') ? pingGemini : null,
    usarModeloRobusto:      (typeof usarModeloRobusto !== 'undefined') ? usarModeloRobusto : null,
    testarUrlContext:       (typeof testarUrlContext !== 'undefined') ? testarUrlContext : null,
    configurarMobileToken:  (typeof configurarMobileToken !== 'undefined') ? configurarMobileToken : null,
    configurarDeviceToken:  (typeof configurarDeviceToken !== 'undefined') ? configurarDeviceToken : null,
    verDeviceQueue:         (typeof verDeviceQueue !== 'undefined') ? verDeviceQueue : null,
    configurarMacroDroid:   (typeof configurarMacroDroid !== 'undefined') ? configurarMacroDroid : null,
    obterUrlFala:           (typeof obterUrlFala !== 'undefined') ? obterUrlFala : null,
    configurarFalaVolume:   (typeof configurarFalaVolume !== 'undefined') ? configurarFalaVolume : null,
    diagVolumeFala:         (typeof diagVolumeFala !== 'undefined') ? diagVolumeFala : null,
    testarFalaCelular:      (typeof testarFalaCelular !== 'undefined') ? testarFalaCelular : null,
    configurarAvisoContato: (typeof configurarAvisoContato !== 'undefined') ? configurarAvisoContato : null,
    configurarContatosFala: (typeof configurarContatosFala !== 'undefined') ? configurarContatosFala : null,
    testarContatoFala:      (typeof testarContatoFala !== 'undefined') ? testarContatoFala : null,
    diagContatos:           (typeof diagContatos !== 'undefined') ? diagContatos : null,
    testarAvisoContato:     (typeof testarAvisoContato !== 'undefined') ? testarAvisoContato : null,
    criarAlertaVoz:         (typeof criarAlertaVoz !== 'undefined') ? criarAlertaVoz : null,
    definirTurnoTrabalho:   (typeof definirTurnoTrabalho !== 'undefined') ? definirTurnoTrabalho : null,
    listarAlertasVoz:       (typeof listarAlertasVoz !== 'undefined') ? listarAlertasVoz : null,
    cancelarAlertaVoz:      (typeof cancelarAlertaVoz !== 'undefined') ? cancelarAlertaVoz : null,
    tickAlertasVoz:         (typeof tickAlertasVoz !== 'undefined') ? tickAlertasVoz : null,
    testarCaptura:          (typeof testarCaptura !== 'undefined') ? testarCaptura : null,
    diagRaw:                (typeof diagRaw !== 'undefined') ? diagRaw : null,
    diagIndice:             (typeof diagIndice !== 'undefined') ? diagIndice : null,
    purgarMetaVetores:      (typeof purgarMetaVetores !== 'undefined') ? purgarMetaVetores : null,
    limparSkillsRuido:      (typeof limparSkillsRuido !== 'undefined') ? limparSkillsRuido : null,
    renomearArquivoDrive:   (typeof renomearArquivoDrive !== 'undefined') ? renomearArquivoDrive : null,
    reindexDoZero:          (typeof reindexDoZero !== 'undefined') ? reindexDoZero : null,
    indexarWikiSemantico:   (typeof indexarWikiSemantico !== 'undefined') ? indexarWikiSemantico : null,
    testarVozGemini:        (typeof testarVozGemini !== 'undefined') ? testarVozGemini : null,
    configurarVozGemini:    (typeof configurarVozGemini !== 'undefined') ? configurarVozGemini : null,
    // P8 · broker assíncrono + observabilidade/segurança
    testarBroker:           (typeof testarBroker !== 'undefined') ? testarBroker : null,
    brokerReindexRAG:       (typeof brokerReindexRAG !== 'undefined') ? brokerReindexRAG : null,
    brokerStatus:           (typeof brokerStatus !== 'undefined') ? function (a) { return brokerStatus(a && (a.jobId || a)); } : null,
    brokerListJobs:         (typeof brokerListJobs !== 'undefined') ? brokerListJobs : null,
    emergencyHaltBroker:    (typeof emergencyHaltBroker !== 'undefined') ? function (a) { return emergencyHaltBroker(a && (a.jobId || a)); } : null,
    statusHeartbeat:        (typeof statusHeartbeat !== 'undefined') ? statusHeartbeat : null,
    verificarHeartbeat:     (typeof verificarHeartbeat !== 'undefined') ? verificarHeartbeat : null,
    verificarCadeiaTelemetria: (typeof verificarCadeiaTelemetria !== 'undefined') ? verificarCadeiaTelemetria : null,
    testarA2ABadge:         (typeof testarA2ABadge !== 'undefined') ? testarA2ABadge : null,
    testarRegistry:         (typeof testarRegistry !== 'undefined') ? testarRegistry : null,
    rodarEvalsSeguranca:    (typeof rodarEvalsSeguranca !== 'undefined') ? rodarEvalsSeguranca : null,
    // P9 · sandbox do run_dynamic_script
    testarSandbox:          (typeof testarSandbox !== 'undefined') ? testarSandbox : null,
    configurarSandboxDinamico: (typeof configurarSandboxDinamico !== 'undefined') ? configurarSandboxDinamico : null,
    desligarSandboxDinamico:   (typeof desligarSandboxDinamico !== 'undefined') ? desligarSandboxDinamico : null,
    // P7.4 · hardening (segredos de webhook)
    configurarSegredoMacroDroid:     (typeof configurarSegredoMacroDroid !== 'undefined') ? configurarSegredoMacroDroid : null,
    configurarSegredoWebhookWhatsApp:(typeof configurarSegredoWebhookWhatsApp !== 'undefined') ? configurarSegredoWebhookWhatsApp : null,
    reindexarConhecimentoBroker:     (typeof brokerReindexRAG !== 'undefined') ? brokerReindexRAG : null
  };
  var nome = String(body.run || '');
  var fn = permitidas[nome];
  if (!fn) return { ok: false, erro: 'Função não permitida: "' + nome + '".', permitidas: Object.keys(permitidas) };
  try {
    var t0 = Date.now();
    var r = fn(body.args);  // args opcional; funções sem parâmetro ignoram
    return { ok: true, run: nome, ms: Date.now() - t0, resultado: (r === undefined ? '(sem retorno; cheque os logs no editor)' : r) };
  } catch (err) {
    return { ok: false, run: nome, erro: err.message };
  }
}

/**
 * Aponta a Evolution para outro servidor SEM tocar na API KEY (segredo fica intocado).
 * args {} → só INSPECIONA o estado atual (key apenas como "definida: true/false", nunca o valor).
 * args {url, versao?} → grava a URL; versao='go'|'v3' liga o dialeto Evolution GO, 'classica' desliga.
 * Aceita a URL com /manager no fim (é a UI web) e remove — o cliente precisa da URL BASE.
 */
function configurarEvolutionUrl(args) {
  args = args || {};
  var p = PropertiesService.getScriptProperties();
  var atual = {
    EVOLUTION_API_URL: p.getProperty('EVOLUTION_API_URL') || p.getProperty('EVOLUTION_URL') || null,
    EVOLUTION_API_VERSION: p.getProperty('EVOLUTION_API_VERSION') || '(clássica)',
    instancia: p.getProperty('EVOLUTION_INSTANCE_NAME') || p.getProperty('EVOLUTION_INSTANCE') || null,
    EVOLUTION_INSTANCES: p.getProperty('EVOLUTION_INSTANCES') || null,
    apiKeyDefinida: !!(p.getProperty('EVOLUTION_API_KEY') || p.getProperty('EVOLUTION_APIKEY'))
  };
  if (!args.url) {
    return { ok: true, acao: 'inspecionar', atual: atual,
             nota: 'passe args.url para alterar. A API key nunca é lida nem alterada por esta função.' };
  }
  var url = String(args.url).trim().replace(/\/+$/, '').replace(/\/manager$/i, '').replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) return { ok: false, erro: 'url deve começar com http:// ou https://', atual: atual };
  p.setProperty('EVOLUTION_API_URL', url);
  p.setProperty('EVOLUTION_URL', url); // nomenclatura alternativa também lida pelo _cfg do WhatsApp.js
  if (args.versao !== undefined) {
    var v = String(args.versao).toLowerCase();
    if (v === 'go' || v === 'v3') p.setProperty('EVOLUTION_API_VERSION', 'go');
    else p.deleteProperty('EVOLUTION_API_VERSION'); // clássica = property ausente
  }
  return { ok: true, acao: 'definir', antes: atual,
           agora: { url: url, versao: p.getProperty('EVOLUTION_API_VERSION') || '(clássica)' } };
}

/** Gera e grava o DIAG_TOKEN (rota de diagnóstico do /exec). Execute UMA VEZ no editor e guarde o token. */
function configurarDiagToken() {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('DIAG_TOKEN', token);
  Logger.log('✅ DIAG_TOKEN gerado:\n' + token + '\n\nUse no PowerShell:\n' +
    'Invoke-RestMethod -Method Post -Uri "<SEU_/exec>" -ContentType "application/json" -Body (@{ token="' + token + '"; run="statusJarvis" } | ConvertTo-Json)');
  return token;
}

/**
 * Processa um webhook da Evolution API (mensagem recebida no WhatsApp) e faz o Jarvis responder.
 * Segurança: valida WHATSAPP_WEBHOOK_SECRET (query ?wh=...); ignora mensagens próprias;
 * allowlist opcional (WHATSAPP_ALLOWED); só o número do dono ganha poderes de proprietário.
 */
function _handleWhatsAppWebhook(e, body, json) {
  try {
    var p = PropertiesService.getScriptProperties();
    var secret = p.getProperty('WHATSAPP_WEBHOOK_SECRET');
    /* FAIL-CLOSED. Era `if (secret && ...)`: sem a property, o webhook aceitava QUALQUER um — e a URL
     * /exec ficou exposta em commits órfãos servidos publicamente pelo GitHub (22-23/09). Sem o
     * segredo, alguém podia forjar um messages.upsert "do dono" e o Jarvis o executaria com os
     * privilégios dele. Conferido em 23/09: o segredo está definido e a checagem funciona. Esta
     * mudança só vale no acidente — a property sumir — e aí a porta fica FECHADA, não aberta.
     * Recuperar: configurarSegredoWebhookWhatsApp() e reapontar o webhook da Evolution. */
    if (!secret) return json({ ok: false, error: 'Webhook bloqueado: WHATSAPP_WEBHOOK_SECRET não configurado.' });
    if (!e.parameter || e.parameter.wh !== secret) return json({ ok: false, error: 'Webhook não autorizado.' });

    var w = WhatsApp.parseWebhook(body);
    if (w.evento.indexOf('messages.upsert') === -1 && w.evento.indexOf('messages_upsert') === -1) return json({ ok: true, ignored: w.evento });
    // 🚫 NUNCA responder em GRUPOS/broadcast/newsletter (evita ban e ruído). Só conversas 1:1.
    var _jid = String(w.jid || '');
    if (_jid.indexOf('@g.us') !== -1 || _jid.indexOf('@broadcast') !== -1 || _jid.indexOf('@newsletter') !== -1) {
      return json({ ok: true, ignored: 'grupo/broadcast — bot nao responde' });
    }
    // Modo do bot inbound: 'off' desliga as respostas automáticas; 'auto' (padrão) responde.
    var modoBot = (p.getProperty('WHATSAPP_BOT_MODE') || 'auto').toLowerCase();
    if (modoBot === 'off') return json({ ok: true, ignored: 'bot inbound desligado (WHATSAPP_BOT_MODE=off)' });
    var temMidia = w.tipoMidia === 'audio' || w.tipoMidia === 'imagem';
    // 🤖 CENTRAL DE COMANDO no self-chat ("Bruno (você)" / Mensagens para mim): mensagem SUA,
    // no chat consigo mesmo, começando com "Jarvis" (ou ".j") → vira comando do dono direto do
    // WhatsApp. Ex.: "Jarvis autorizar 49f47b9b", "Jarvis o que tenho agendado hoje?".
    var _ownerNumCmd = (p.getProperty('WHATSAPP_OWNER_NUMBER') || '').replace(/\D/g, '');
    var _txtCmd = String(w.texto || '').trim();
    // Gatilhos no self-chat: "Jarvis ..." / ".j ..." (qualquer comando) e também "autorizar/negar <id>"
    // sem prefixo (inequívocos). Mensagens do PRÓPRIO bot são marcadas com 🤖 e ignoradas (anti-loop).
    var ehComandoSelf = !!(w.fromMe && _ownerNumCmd && String(w.jid || '').indexOf(_ownerNumCmd) !== -1 &&
      _txtCmd.indexOf('🤖') !== 0 &&
      (/^(jarvis|\.j)\b/i.test(_txtCmd) || /^(autorizar|negar)\s+\S+/i.test(_txtCmd) ||
       // ÁUDIO seu no self-chat = comando falado (os áudios que o BOT envia são ignorados pelo id).
       (w.tipoMidia === 'audio' && !(w.key && WhatsApp.foiEnviadoPorMim(w.key.id)))));
    if (ehComandoSelf) {
      w.texto = _txtCmd.replace(/^(jarvis|\.j)\b[,:\s]*/i, '').trim();
      w._comandoSelf = true;
      if (!w.texto && !temMidia) return json({ ok: true, ignored: 'comando vazio' });
    } else if (w.fromMe || (!_txtCmd && !temMidia)) {
      return json({ ok: true, ignored: 'fromMe ou sem conteúdo' });
    }

    // 🛡️ IDEMPOTÊNCIA: a Evolution às vezes REENVIA o mesmo webhook (retry) → processaríamos e
    // responderíamos 2x (e dispararíamos o aviso de voz 2x). Dedupe por ID da mensagem (CacheService).
    try {
      var _mid = (w.key && w.key.id) ? String(w.key.id) : '';
      if (_mid) {
        var _cidem = CacheService.getScriptCache();
        if (_cidem.get('wamsg_' + _mid)) return json({ ok: true, ignored: 'mensagem duplicada (já processada)' });
        _cidem.put('wamsg_' + _mid, '1', 600); // marca por 10 min ANTES de processar (vence o retry)
      }
    } catch (eIdem) {}

    // Allowlist OPCIONAL (números separados por vírgula). Só restringe se houver NÚMEROS válidos —
    // um valor sem dígitos (ex.: "EVOLUTION" por engano) NÃO deve bloquear todo mundo.
    var allowRaw = p.getProperty('WHATSAPP_ALLOWED') || '';
    var permitidos = allowRaw.split(',').map(function (s) { return s.replace(/\D/g, ''); }).filter(Boolean);
    if (permitidos.length) {
      var liberado = false;
      for (var i = 0; i < permitidos.length; i++) {
        if (w.numero.indexOf(permitidos[i]) !== -1 || permitidos[i].indexOf(w.numero) !== -1) { liberado = true; break; }
      }
      if (!liberado) return json({ ok: true, ignored: 'numero nao autorizado' });
    }

    // Número do dono → poderes de proprietário; senão → Jarvis somente leitura/conversa (Zero-Trust).
    var ownerNum = (p.getProperty('WHATSAPP_OWNER_NUMBER') || '').replace(/\D/g, '');
    var ehDono = ownerNum && (w.numero.indexOf(ownerNum) !== -1 || ownerNum.indexOf(w.numero) !== -1);
    var email = ehDono ? (p.getProperty('OWNER_EMAIL') || 'owner') : ('whatsapp:' + w.numero);

    // Contexto da conversa: últimas mensagens trocadas com este contato (para o Jarvis responder com memória).
    var historico = [];
    try {
      var hist = WhatsApp.findMessages(w.jid || w.numero, 10);
      if (hist && hist.status === 'success' && hist.mensagens) {
        historico = hist.mensagens.map(function (m) {
          return { role: m.fromMe ? 'assistant' : 'user', text: m.texto };
        }).filter(function (m) { return m.text && m.text.indexOf('[') !== 0; });
      }
    } catch (eh) {}

    // Para CONTATOS (não-dono), prefere o NOME SALVO nos seus contatos (ex.: "Mãe", "Tia Jaque") —
    // mantém seu padrão de nomenclatura no aviso E nas respostas do agente. Fallback: pushName/número.
    var de = w.pushName || w.numero;
    if (!ehDono) { try { var _salvo = (typeof Contatos !== 'undefined' && Contatos.nomeDe) ? Contatos.nomeDe(w.numero) : ''; if (_salvo) de = _salvo; } catch (eC) {} }
    var ctx = '[Mensagem recebida no WhatsApp de ' + de + ']\n' + w.texto;
    var anexo = null;

    // 🔊 Avisa o dono em VOZ ALTA no Android quando um CONTATO (não-dono) manda mensagem.
    if (!ehDono) _avisarContatoNoCelular(de, w.texto, w.tipoMidia, w.numero);

    // Mídia (áudio/imagem) → baixa o binário e envia como anexo multimodal ao Jarvis.
    if (temMidia) {
      try {
        var mid = WhatsApp.baixarMidiaBase64(w.mensagemRaw, w.key);
        if (mid && mid.status === 'success' && mid.base64) {
          anexo = { tipo: 'inline', data: mid.base64, mimeType: mid.mimetype || w.mimeMidia, nome: (w.tipoMidia === 'audio' ? 'audio.ogg' : 'imagem.jpg') };
          if (w.tipoMidia === 'audio') {
            ctx = '[Áudio recebido no WhatsApp de ' + de + ' — transcreva o áudio e atenda ao pedido]' + (w.texto ? ('\nLegenda: ' + w.texto) : '');
          } else {
            ctx = '[Imagem recebida no WhatsApp de ' + de + ' — descreva e/ou aja conforme o pedido]' + (w.texto ? ('\nLegenda: ' + w.texto) : '');
          }
        } else if (!String(w.texto).trim()) {
          ctx += '\n(Não consegui baixar a mídia ' + w.tipoMidia + '.)';
        }
      } catch (em) {}
    }

    // MODO SECRETÁRIA: para contatos (não-dono), NÃO responde direto — rascunha e pede aprovação.
    var ehSecretaria = (modoBot === 'secretaria') && !ehDono;
    if (ehSecretaria) {
      var ctxDraft = ctx + '\n\n[MODO SECRETÁRIA: NÃO responda à pessoa. RASCUNHE, em nome do proprietário (1ª pessoa), uma resposta curta e adequada a esta mensagem, considerando o histórico. Devolva APENAS o texto da resposta sugerida, sem comentários nem rótulos.]';
      var rascunho = Jarvis.ask(email, ctxDraft, historico, anexo, { interativo: false });
      try { Secretaria.registrar(w.numero, de, (w.tipoMidia ? ('[' + w.tipoMidia + '] ') : '') + String(w.texto || ''), rascunho); } catch (esec) {}
      return json({ ok: true, secretaria: true, pendente: w.numero });
    }

    // Indicador "digitando/gravando" enquanto o Jarvis pensa (parece humano).
    try { WhatsApp.enviarPresenca(w.numero, (w.tipoMidia === 'audio') ? 'recording' : 'composing'); } catch (ep) {}

    var resposta;
    try {
      resposta = Jarvis.ask(email, ctx, historico, anexo, { interativo: false });
    } catch (eAsk) {
      // MODO RESERVA no inbound: sem cota do Gemini, o bot segue conversando (social, sem
      // ferramentas) por um provedor alternativo — em vez de simplesmente não responder.
      resposta = _reservaInbound(eAsk.message, ctx, historico, ehDono);
      if (!resposta) {
        // NUNCA falhar em silêncio: dono recebe o erro; terceiro recebe uma saída natural.
        try {
          WhatsApp.enviar(w.numero, (ehDono || w._comandoSelf)
            ? '🤖 ⚠️ Não consegui processar agora: ' + String(eAsk.message).substring(0, 160)
            : 'opa, me embolei aqui agora 😅 me manda de novo?');
        } catch (eAv) {}
        return json({ ok: false, error: eAsk.message });
      }
    }
    // Resposta vazia (loop terminou sem texto) também não pode virar silêncio.
    if (!String(resposta || '').trim()) {
      resposta = ehDono ? '⚠️ Não consegui gerar uma resposta para isso. Pode reformular?' : 'opa, repete pra mim? 😅';
    }
    // Remove a linha "SUGESTÕES:" (chips são só da UI do app — nunca vazar no WhatsApp).
    resposta = String(resposta || '').replace(/\n\s*SUGEST(?:Õ|O)ES:.*$/i, '').trim();

    // Fala no celular: se o dono pediu "fala ... no android/voz alta", garante o disparo (pula se já falou).
    try { _falarRespostaNoCelular(String(w.texto || ''), resposta, ehDono); } catch (eFc) {}

    // Modo "espelho": se a mensagem recebida foi ÁUDIO, responde em VOZ (PTT). Fallback: texto.
    var modoVoz = (w.tipoMidia === 'audio') && (typeof Voz !== 'undefined') && Voz.temChave();
    if (modoVoz) {
      try {
        var tts = Voz.sintetizar(resposta);
        if (tts.status === 'success') {
          var env = WhatsApp.enviarAudio(w.numero, tts.base64);
          if (env.status === 'success') return json({ ok: true, respondido: w.numero, voz: true });
        }
      } catch (ev) {}
      // se a voz falhar, cai para texto
    }
    // Resposta no SELF-CHAT leva o marcador 🤖 (distingue do que você digita e evita loop no webhook).
    if (w._comandoSelf) resposta = '🤖 ' + resposta;
    WhatsApp.enviar(w.numero, resposta);
    return json({ ok: true, respondido: w.numero, comandoSelf: !!w._comandoSelf, midia: w.tipoMidia || '' });
  } catch (err) {
    return json({ ok: false, error: err.message });
  }
}

/** Configura o conector WhatsApp/Evolution (Script Properties). Rode UMA VEZ no editor. */
function configurarWhatsApp(url, apikey, instance, ownerNumber, allowed) {
  var p = PropertiesService.getScriptProperties();
  if (url) p.setProperty('EVOLUTION_URL', String(url).replace(/\/+$/, ''));
  if (apikey) p.setProperty('EVOLUTION_APIKEY', apikey);
  if (instance) p.setProperty('EVOLUTION_INSTANCE', instance);
  if (ownerNumber) p.setProperty('WHATSAPP_OWNER_NUMBER', String(ownerNumber).replace(/\D/g, ''));
  if (allowed !== undefined) p.setProperty('WHATSAPP_ALLOWED', String(allowed || ''));
  if (!p.getProperty('WHATSAPP_WEBHOOK_SECRET')) p.setProperty('WHATSAPP_WEBHOOK_SECRET', Utilities.getUuid().replace(/-/g, ''));
  var s = p.getProperty('WHATSAPP_WEBHOOK_SECRET');
  Logger.log('✅ WhatsApp/Evolution configurado.');
  Logger.log('Configure na Evolution o webhook (evento messages.upsert) apontando para:');
  Logger.log('   <URL_DA_SUA_WEBAPP>/exec?wh=' + s);
  Logger.log('Opcional: WHATSAPP_ALLOWED = números separados por vírgula (limita quem o bot atende).');
}

/* ===================== Painel de conexão WhatsApp (proprietário) ===================== */
function wppInstancias(token) {
  var s = getSessionUser(token);
  if (!s || !Jarvis._isOwner(s.email)) return { ok: false, error: 'Apenas o proprietário pode gerenciar conexões.' };
  try {
    var nomes = WhatsApp.instanciasConfig();
    var todas = WhatsApp.listarInstancias();
    var mapa = {};
    if (todas && todas.instancias) todas.instancias.forEach(function (i) { mapa[i.nome] = i; });
    var lista = nomes.map(function (n) {
      var i = mapa[n];
      if (i) return { nome: n, estado: i.estado, numero: i.numero || '', perfil: i.perfil || '' };
      var st; try { st = WhatsApp.connState(n); } catch (e) { st = { status: 'erro' }; }
      return { nome: n, estado: st.status, numero: '', perfil: '' };
    });
    var botAtivo = false;
    try { var wh = WhatsApp.statusWebhook(); botAtivo = !!(wh && wh.apontaParaCa); } catch (eWh) {}
    return { ok: true, instancias: lista, dashboardUrl: WhatsApp.dashboardUrl(), botAtivo: botAtivo };
  } catch (e) { return { ok: false, error: e.message }; }
}
function wppConectar(token, instanceName) {
  var s = getSessionUser(token);
  if (!s || !Jarvis._isOwner(s.email)) return { ok: false, error: 'Apenas o proprietário.' };
  try { var r = WhatsApp.obterQrCode(instanceName); r.ok = true; return r; } catch (e) { return { ok: false, error: e.message }; }
}
function wppStatus(token, instanceName) {
  var s = getSessionUser(token);
  if (!s || !Jarvis._isOwner(s.email)) return { ok: false, error: 'Apenas o proprietário.' };
  try { var r = WhatsApp.connState(instanceName); r.ok = true; return r; } catch (e) { return { ok: false, error: e.message }; }
}
/** Ativa o bot: aponta o webhook da instância para este web app (Jarvis passa a RECEBER as mensagens). */
function wppApontarWebhook(token, instanceName) {
  var s = getSessionUser(token);
  if (!s || !Jarvis._isOwner(s.email)) return { ok: false, error: 'Apenas o proprietário.' };
  try { var r = WhatsApp.apontarWebhook(instanceName); r.ok = (r.status === 'success'); return r; } catch (e) { return { ok: false, error: e.message }; }
}

/**
 * Aponta o webhook da Evolution para o /exec deste web app (evento MESSAGES_UPSERT).
 * Rode no editor GAS (ou via clasp run) — usa a instância e o secret das Script Properties.
 */
function apontarWebhookJarvis() {
  var r = WhatsApp.apontarWebhook();
  Logger.log(r.status === 'success'
    ? ('✅ Webhook apontado para o Jarvis: ' + r.webhook + ' (instância ' + r.instancia + ')')
    : ('❌ ' + (r.erro || 'falha')));
  return r;
}

/** Define o modo do bot inbound. modo: 'auto' (responde 1:1) | 'secretaria' (rascunha + pede sua aprovação) | 'off'. */
function configurarBotInbound(modo) {
  modo = (modo || 'auto').toLowerCase();
  var validos = ['auto', 'secretaria', 'off'];
  if (validos.indexOf(modo) === -1) { Logger.log('❌ Modo inválido. Use: ' + validos.join(' | ')); return; }
  PropertiesService.getScriptProperties().setProperty('WHATSAPP_BOT_MODE', modo);
  var desc = modo === 'off' ? '(NÃO responde nada)' : (modo === 'secretaria' ? '(rascunha e pede sua aprovação antes de responder; NUNCA grupos)' : '(responde 1:1 sozinho; NUNCA grupos)');
  Logger.log('✅ WHATSAPP_BOT_MODE = ' + modo + ' ' + desc);
  return modo;
}

/** DIAGNÓSTICO do webhook inbound: mostra a config REAL no Evolution × o que o app espera. */
function diagWebhookJarvis() {
  var p = PropertiesService.getScriptProperties();
  var execUrl = ''; try { execUrl = ScriptApp.getService().getUrl(); } catch (e) {}
  var secret = p.getProperty('WHATSAPP_WEBHOOK_SECRET') || '';
  Logger.log('— URL que o app usaria (getService().getUrl()): ' + execUrl);
  Logger.log('— WHATSAPP_WEBHOOK_SECRET configurado? ' + (secret ? ('sim (' + secret.substring(0, 6) + '…)') : 'NÃO'));
  Logger.log('— WHATSAPP_OWNER_NUMBER: ' + (p.getProperty('WHATSAPP_OWNER_NUMBER') || '(vazio)'));
  Logger.log('— WHATSAPP_ALLOWED (allowlist): ' + (p.getProperty('WHATSAPP_ALLOWED') || '(vazio = todos)'));
  var st = WhatsApp.statusWebhook();
  Logger.log('— statusWebhook(): ' + JSON.stringify(st));
  if (st && st.url) {
    Logger.log('— URL configurada NO EVOLUTION: ' + st.url);
    Logger.log('   • contém o ?wh=secret? ' + (secret && st.url.indexOf('wh=' + secret) !== -1 ? 'SIM ✅' : 'NÃO ❌ (inbound será rejeitado)'));
    Logger.log('   • eventos: ' + JSON.stringify(st.eventos) + ' | habilitado: ' + st.enabled + ' | apontaParaCa: ' + st.apontaParaCa);
  }
  Logger.log('➡️ Se a URL no Evolution NÃO tiver ?wh=secret ou NÃO bater com a /exec aberta, rode apontarWebhookJarvis() a partir do MESMO /exec (ou ajuste).');
  return st;
}

/** SIMULA uma mensagem inbound (sem depender da entrega do Evolution): testa o handler + a resposta real. */
function testarInbound(numeroRemetente, texto) {
  var p = PropertiesService.getScriptProperties();
  var inst = p.getProperty('EVOLUTION_INSTANCE') || p.getProperty('EVOLUTION_INSTANCE_NAME') || '';
  var de = (numeroRemetente || '5511999999999').replace(/\D/g, '');
  var body = {
    event: 'messages.upsert', instance: inst,
    data: {
      key: { remoteJid: de + '@s.whatsapp.net', fromMe: false, id: 'TEST-' + Date.now() },
      pushName: 'Teste Inbound',
      message: { conversation: texto || 'Oi Jarvis! Teste de inbound. Me diga uma curiosidade de IA de hoje.' }
    }
  };
  var fakeE = { parameter: { wh: p.getProperty('WHATSAPP_WEBHOOK_SECRET') || undefined } };
  var out = _handleWhatsAppWebhook(fakeE, body, function (o) { return o; });
  Logger.log('Resultado do handler (deve enviar a resposta no WhatsApp de ' + de + '): ' + JSON.stringify(out));
  return out;
}

/** Simula um COMANDO SELF-CHAT ("Jarvis ...") ponta a ponta. Rode no editor; a resposta 🤖 chega no seu WhatsApp. */
function testarComandoSelf(texto) {
  var p = PropertiesService.getScriptProperties();
  var inst = p.getProperty('EVOLUTION_INSTANCE') || p.getProperty('EVOLUTION_INSTANCE_NAME') || '';
  var dono = (p.getProperty('WHATSAPP_OWNER_NUMBER') || '').replace(/\D/g, '');
  if (!dono) { Logger.log('❌ WHATSAPP_OWNER_NUMBER ausente.'); return; }
  var body = {
    event: 'messages.upsert', instance: inst,
    data: {
      key: { remoteJid: dono + '@s.whatsapp.net', fromMe: true, id: 'SELF-' + Date.now() },
      pushName: 'Bruno',
      message: { conversation: texto || 'Jarvis oi! Responda em 1 frase que o comando self-chat está funcionando.' }
    }
  };
  var fakeE = { parameter: { wh: p.getProperty('WHATSAPP_WEBHOOK_SECRET') || undefined } };
  var out = _handleWhatsAppWebhook(fakeE, body, function (o) { return o; });
  Logger.log('Resultado (esperado comandoSelf:true e resposta 🤖 no seu self-chat): ' + JSON.stringify(out));
  if (out && out.ignored) Logger.log('⚠️ Caiu em "' + out.ignored + '" — confira o prefixo "Jarvis"/".j" ou o número do dono.');
  return out;
}

/**
 * Configura a Base de Conhecimento a partir de UMA pasta raiz (BaseConhecimento) no Drive.
 * Resolve e grava: WIKI_DRIVE_ID (wiki/), RAW_DRIVE_ID (raw/) e BASE_CONHECIMENTO_DRIVE_ID (wiki/skills/).
 * Garante que raw/ e wiki/ sejam IRMÃOS dentro da mesma pasta (consistência da ingestão).
 * Ex.: configurarBaseConhecimento('<ID_da_pasta_BaseConhecimento>')
 */
function configurarBaseConhecimento(rootId) {
  var p = PropertiesService.getScriptProperties();
  function sub(folder, nome) { var it = folder.getFoldersByName(nome); return it.hasNext() ? it.next() : null; }
  function ehRaiz(id) { try { var f = DriveApp.getFolderById(id); return !!(sub(f, 'wiki') && sub(f, 'raw')); } catch (e) { return false; } }

  // Pelo botão "Executar" não há argumento → tenta BASE_ROOT_ID; depois BASE_CONHECIMENTO_DRIVE_ID (se for a raiz).
  rootId = rootId || p.getProperty('BASE_ROOT_ID');
  if (!rootId) {
    var cand = p.getProperty('BASE_CONHECIMENTO_DRIVE_ID');
    if (cand && ehRaiz(cand)) rootId = cand; // usuário pôs a pasta-raiz aqui por engano → aproveitamos
  }
  if (!rootId) { Logger.log('❌ Defina a Script Property BASE_ROOT_ID com o ID da pasta BaseConhecimento (a que contém wiki/ e raw/) e rode de novo.'); return; }
  if (!ehRaiz(rootId)) { Logger.log('❌ A pasta ' + rootId + ' não contém as subpastas "wiki" e "raw". Use o ID da pasta MÃE (BaseConhecimento), não o wiki nem o skills.'); return; }
  p.setProperty('BASE_ROOT_ID', rootId);
  var root = DriveApp.getFolderById(rootId);
  var wiki = sub(root, 'wiki');
  var raw = sub(root, 'raw');
  var skills = sub(wiki, 'skills');
  p.setProperty('WIKI_DRIVE_ID', wiki.getId());
  p.setProperty('RAW_DRIVE_ID', raw.getId());
  if (skills) p.setProperty('BASE_CONHECIMENTO_DRIVE_ID', skills.getId());
  // limpa cache de skills p/ redescobrir
  if (typeof SkillsManager !== 'undefined') { try { ['AgenteJarvis','global'].forEach(function(a){ SkillsManager.invalidarCache(a); }); } catch (e) {} }
  Logger.log('✅ BaseConhecimento configurada:\n  WIKI_DRIVE_ID=' + wiki.getId() + '\n  RAW_DRIVE_ID=' + raw.getId() + '\n  BASE_CONHECIMENTO_DRIVE_ID(skills)=' + (skills ? skills.getId() : 'NÃO ENCONTRADA (wiki/skills)'));
}

/**
 * Busca o endereço de Casa ou Trabalho salvo no arquivo markdown "entities/enderecos.md" na Wiki.
 * Se não encontrar ou o arquivo não existir, retorna null.
 * @param {string} tipo "Casa" ou "Trabalho"
 * @return {string|null} O endereço físico completo ou null
 */
function _obterEnderecoDaWiki(tipo) {
  try {
    if (typeof WikiMemoryService !== 'undefined') {
      var res = WikiMemoryService.lerWiki("entities/enderecos.md");
      if (res && res.status === "success" && res.conteudo) {
        var linhas = res.conteudo.split("\n");
        for (var i = 0; i < linhas.length; i++) {
          var lin = linhas[i].trim();
          var match = lin.match(new RegExp("(?:-|\\*|)\\s*" + tipo + "\\s*:\\s*(.+)", "i"));
          if (match && match[1]) {
            return match[1].trim();
          }
        }
      }
    }
  } catch (e) {
    Logger.log("Erro ao buscar endereço da Wiki: " + e.message);
  }
  return null;
}

/**
 * B1 · Limpeza de telemetria antiga — evita que agente_eventos e feedback cresçam
 * indefinidamente e estourem o free tier do Firestore (1 GiB).
 *   agente_eventos:  doc id tem prefixo de timestamp-reverso → apaga com > 30 dias.
 *   feedback:        campo ts (ms) → apaga com > 90 dias.
 *   conversa_vetores: campo ts/atualizadoEm (ms) → apaga com > 180 dias (CREALO-10, minimização de dados).
 * Defensivo (try/catch por delete). Retorna { eventosApagados, feedbackApagados, memoriaApagada }.
 */
function _limparTelemetriaAntiga() {
  var agora = Date.now();
  var eventosApagados = 0, feedbackApagados = 0, memoriaApagada = 0;

  // --- agente_eventos (id = "<tsReverso>_<sufixo>") ---
  try {
    var evDocs = Firestore.listDocs('agente_eventos', 2000);
    evDocs.forEach(function (d) {
      try {
        var ts = 1e13 - Number(String(d.id).split('_')[0]);
        var idadeDias = (agora - ts) / 86400000;
        if (idadeDias > 30) {
          try { Firestore.deleteDoc('agente_eventos', d.id); eventosApagados++; } catch (eDel) {}
        }
      } catch (eParse) {}
    });
  } catch (eList) { Logger.log('[_limparTelemetriaAntiga] agente_eventos list: ' + eList.message); }

  // --- feedback (campo ts em ms) ---
  try {
    var fbDocs = Firestore.listDocs('feedback', 1000);
    fbDocs.forEach(function (d) {
      try {
        var fbTs = Number((d.dados || {}).ts);
        if (fbTs && (agora - fbTs) / 86400000 > 90) {
          try { Firestore.deleteDoc('feedback', d.id); feedbackApagados++; } catch (eDel) {}
        }
      } catch (eParse) {}
    });
  } catch (eList) { Logger.log('[_limparTelemetriaAntiga] feedback list: ' + eList.message); }

  // --- conversa_vetores (campo ts/atualizadoEm em ms) — CREALO-10: memória de conversa > 180 dias ---
  try {
    var mvDocs = Firestore.listDocs('conversa_vetores', 5000);
    mvDocs.forEach(function (d) {
      try {
        var mvTs = Number((d.dados || {}).ts || (d.dados || {}).atualizadoEm);
        if (mvTs && (agora - mvTs) / 86400000 > 180) {
          try { Firestore.deleteDoc('conversa_vetores', d.id); memoriaApagada++; } catch (eDel) {}
        }
      } catch (eParse) {}
    });
  } catch (eList) { Logger.log('[_limparTelemetriaAntiga] conversa_vetores list: ' + eList.message); }

  Logger.log('[_limparTelemetriaAntiga] agente_eventos apagados: ' + eventosApagados + ' · feedback apagados: ' + feedbackApagados + ' · memoria apagada: ' + memoriaApagada);
  return { eventosApagados: eventosApagados, feedbackApagados: feedbackApagados, memoriaApagada: memoriaApagada };
}

/** Limpeza manual de telemetria antiga. Rode no editor quando precisar. */
function limparTelemetria() {
  var r = _limparTelemetriaAntiga();
  Logger.log('✅ limparTelemetria: ' + JSON.stringify(r));
  return r;
}

/**
 * Configura as credenciais da API de CT-e (Script Properties). Rode UMA VEZ no editor
 * com a senha NOVA (após rotacioná-la) e depois apague a chamada/limpe o histórico.
 * Ex.: configurarCTeAPI('BRUNO MARQUES', 'NOVA_SENHA', 'LLESL087', 1)
 */
function configurarCTeAPI(usuario, senha, tag, empresa) {
  var p = PropertiesService.getScriptProperties();
  if (usuario) p.setProperty('CTE_API_USUARIO', usuario);
  if (senha) p.setProperty('CTE_API_SENHA', senha);
  p.setProperty('CTE_API_TAG', tag || '');
  p.setProperty('CTE_API_EMPRESA', String(empresa || 1));
  Logger.log('✅ CTE_API_* configurado para o usuário: ' + (p.getProperty('CTE_API_USUARIO') || '(vazio)'));
}

function verificarWebhooks() {
  var props = PropertiesService.getScriptProperties().getProperties();
  Logger.log('MACRODROID_WEBHOOK_URL=' + props.MACRODROID_WEBHOOK_URL);
  Logger.log('MACRODROID_WEBHOOK_SECRET=' + props.MACRODROID_WEBHOOK_SECRET);
}

/** Grava a URL /exec da implantação ativa. Ela é o endereço PÚBLICO deste web app
 *  (access: ANYONE_ANONYMOUS) — por isso saiu do código e vive só em Script Property.
 *  Pegue com `clasp deployments` e rode UMA VEZ:
 *    configurarExecUrl({url:'https://script.google.com/macros/s/<ID>/exec'})
 *  Usada pelas notificações interativas (botões) e pelo apontamento do webhook do WhatsApp. */
function configurarExecUrl(args) {
  var u = (args && (args.url || args)) ? String(args.url || args).trim() : '';
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u)) {
    return { ok: false, erro: 'Informe a URL completa terminando em /exec. Ex.: configurarExecUrl({url:"https://script.google.com/macros/s/<ID>/exec"})' };
  }
  PropertiesService.getScriptProperties().setProperty('WEBHOOK_EXEC_URL', u);
  return { ok: true, configurado: true, url: u };
}

/** A URL /exec já está gravada? Diz sem revelar a URL inteira (o log pode ser compartilhado). */
function diagExecUrl() {
  var u = String(PropertiesService.getScriptProperties().getProperty('WEBHOOK_EXEC_URL') || '');
  return { ok: true, configurada: !!u,
           amostra: u ? (u.substring(0, 46) + '…/exec') : null,
           nota: u ? 'Notificações interativas e webhook do WhatsApp operacionais.'
                   : 'AUSENTE — rode configurarExecUrl({url:"…"}). Sem ela, os botões da notificação interativa não funcionam.' };
}

/**
 * Ensaio ao vivo do Gemini com a configuração ATUAL (14/10/2026): confere cada caminho que o Jarvis usa depois de uma
 * troca de modelo. A chamada de função é em DUAS rodadas porque o Gemini 3 exige devolver o thoughtSignature da primeira.
 * Devolve também quanto o ensaio custou (GastoIA). Chamado por ler_debug {geminiTeste:true}.
 */
function _geminiTesteVivo() {
  var out = {};
  var antes = (typeof GastoIA !== 'undefined') ? GastoIA.estado().gastoBRL : null;
  function passo(nome, fn) {
    var t = Date.now();
    try { var r = fn() || {}; out[nome] = Object.assign({ ok: true, ms: Date.now() - t }, r); }
    catch (e) { out[nome] = { ok: false, ms: Date.now() - t, erro: String(e.message).substring(0, 400) }; }
  }
  function textoDe(json) {
    var c = json && json.candidates && json.candidates[0];
    return (c && c.content && c.content.parts ? c.content.parts.map(function (p) { return p.text || ''; }).join('') : '').trim();
  }
  passo('texto', function () {
    var r = Gemini.gerar({ contents: [{ role: 'user', parts: [{ text: 'Responda apenas com a palavra: ok' }] }], generationConfig: { maxOutputTokens: 200 }, _thinking: 'low' });
    return { modelo: r.model, tier: r.tier, resposta: textoDe(r.json).substring(0, 40), tokens: r.json.usageMetadata };
  });
  passo('funcao', function () {
    var tools = [{ functionDeclarations: [{ name: 'hora_atual', description: 'Devolve a hora atual do usuário.', parameters: { type: 'OBJECT', properties: {} } }] }];
    var user = { role: 'user', parts: [{ text: 'Que horas são agora? Use a ferramenta hora_atual.' }] };
    var r1 = Gemini.gerar({ contents: [user], tools: tools });
    var partes1 = r1.json.candidates[0].content.parts || [];
    var chamada = partes1.filter(function (p) { return p.functionCall; })[0];
    if (!chamada) throw new Error('o modelo não chamou a ferramenta: ' + textoDe(r1.json).substring(0, 80));
    var r2 = Gemini.gerar({ contents: [user, { role: 'model', parts: partes1 }, { role: 'user', parts: [{ functionResponse: { name: 'hora_atual', response: { hora: '10:30' } } }] }], tools: tools });
    return { modelo: r1.model, assinatura: partes1.some(function (p) { return !!p.thoughtSignature; }), resposta: textoDe(r2.json).substring(0, 80) };
  });
  passo('busca', function () {
    var r = Gemini.pesquisarWeb('Qual a previsão do tempo para Belo Horizonte hoje? Responda em uma frase.');
    return { fontes: (r.fontes || []).length, texto: String(r.texto || '').substring(0, 90) };
  });
  passo('voz', function () {
    var r = Voz.sintetizarGemini('Teste de voz do Jarvis.', {});
    if (r.status !== 'success') throw new Error(r.erro || 'sem áudio');
    return { modelo: r.model, formato: r.ext, bytesBase64: String(r.base64).length };
  });
  passo('embedding', function () { var v = Gemini.embeddar('teste de embedding do Jarvis', { tipo: 'RETRIEVAL_QUERY' }); return { dimensoes: v.length }; });
  if (typeof GastoIA !== 'undefined') { var d = GastoIA.estado(); out.gasto = { totalMesBRL: d.gastoBRL, esteEnsaioBRL: Math.round((d.gastoBRL - antes) * 10000) / 10000, tetoBRL: d.tetoBRL, pct: d.pct }; }
  return out;
}


/* ===================== DASHBOARD: FINANÇAS + CAIXA DE NOTIFICAÇÕES DO CELULAR (16/10) =====================
 * A compra de R$ 32,99 do Mercado Pago de 15/10 não entrou na caderneta porque o formato do push era novo, e NINGUÉM soube: a notificação caiu nas regras comuns.
 * A caixa mostra o que o Jarvis ENTENDEU de cada notificação financeira (registrada, aguardando você, pendente, recusada) e põe em vermelho a que tem valor e que ele
 * não reconheceu ou reconheceu mas não registrou. "Reprocessar" refaz o registro (idempotente pelo conteúdo: não duplica). */
var _APPS_FIN = /swile|mercado ?pago|bradesco|ita[uú]/i;

/** Classifica UMA notificação. n = {app,titulo,texto}; finMap = {'app|titulo|texto': docDoFinanceiro}. → null se não é de app financeiro. PURA (usa os parsers). */
function _notifFinClassificar(n, finMap) {
  var app = String(n.app || '');
  if (!_APPS_FIN.test(app) || /investiment/i.test(app)) return null;
  var d = (finMap || {})[app + '|' + (n.titulo || '') + '|' + (n.texto || '')];
  var R = function (classe, rotulo, alerta, extra) { var o = { classe: classe, rotulo: rotulo, alerta: !!alerta }; if (extra) for (var k in extra) o[k] = extra[k]; return o; };
  if (d) {
    var st = String(d.caderneta || '');
    var v = d.valor != null ? Number(d.valor) : null;
    if (st === 'registrado' || st === 'duplicado' || st === 'duplicado_manual') return R('registrada', st === 'registrado' ? 'Registrada na caderneta' : 'Já estava na caderneta', false, { valor: v });
    if (st === 'aguarda_validacao') return R('aguarda', 'Não registrei sozinho: diga o gasto por voz', false, { valor: v });
    if (st === 'aguarda_confirmacao') return R('aguarda', 'Aguardando o seu "sim"', false, { valor: v });
    if (st === 'pendente') return R('pendente', 'Caderneta fora do ar: reenvio automático', true, { valor: v });
    if (st === 'recusado') return R('recusado', 'A caderneta recusou: registre à mão', true, { valor: v });
    if (st === 'transferencia_propria') return R('informativa', 'Transferência entre as suas contas (não é gasto)', false, { valor: v });
    if (st === 'estorno_manual') return R('aguarda', 'Estorno: ajuste o gasto na caderneta', false, { valor: v });
    if (st === 'estorno_aplicado') return R('registrada', 'Estorno: tirei o gasto da caderneta', false, { valor: v });
    if (st === 'estornado') return R('informativa', 'Gasto estornado depois (saiu da caderneta)', false, { valor: v });
    if (st === 'formato_desconhecido' || d.tipo === 'banco_desconhecido') return R('nao_reconhecida', 'Formato não reconhecido', true, { valor: null });
    return R('informativa', d.tipo === 'recarga' ? 'Recarga: diga os valores' : 'Guardada', false, { valor: v });
  }
  var p = null;
  try { p = /swile/i.test(app) ? _finParse(n.titulo, n.texto) : _bancoParse(app, n.titulo, n.texto); } catch (e) { p = null; }
  if (p && p.desconhecido) return R('nao_reconhecida', 'Formato não reconhecido', true, { valor: null });
  if (p && (p.valor > 0)) return R('sem_registro', 'Reconheci, mas não há registro: reprocesse', true, { valor: Number(p.valor), reprocessavel: !/swile/i.test(app) });
  var junto = (n.titulo || '') + ' ' + (n.texto || '');
  if (_pareceTransacao(junto)) return R('nao_reconhecida', 'Formato não reconhecido', true, { valor: null });
  return R('informativa', 'Informativa', false, { valor: null });
}

// Verdadeiro só dentro da rota android_dashboard (a variável vive uma execução): o app autentica pelo token PRÓPRIO, não por sessão do web app.
var _DASH_INTERNO = false;
function _dashDono(token) {
  if (_DASH_INTERNO) return { email: 'app-android' };
  var s = getSessionUser(token);
  return (s && Jarvis._isOwner(s.email)) ? s : null;
}

/** Cartão "Finanças" do Dashboard. */
function dashboardFinancas(token) {
  if (!_dashDono(token)) return { ok: false, erro: 'Apenas o proprietário pode ver o painel.' };
  if (typeof Financas === 'undefined' || !Financas.configurado()) return { ok: false, erro: 'A caderneta não está conectada.' };
  return Financas.painel();
}

/** Caixa de notificações do celular (as últimas 40), com o que o Jarvis entendeu de cada financeira. */
function dashboardNotificacoes(token) {
  if (!_dashDono(token)) return { ok: false, erro: 'Apenas o proprietário pode ver o painel.' };
  var TZ = 'America/Sao_Paulo', agora = Date.now();
  var notifs = [], fin = [];
  try { notifs = Firestore.listDocs(_NOTIF_COL, 60) || []; } catch (e) { return { ok: false, erro: 'Não consegui ler as notificações: ' + e.message }; }
  // 18/12/2026: lia 120 documentos na ordem do ID, que não é a da data (os ids são chaves do lançamento). Com 184 na
  // coleção, compras do Swile REGISTRADAS em 16 e 17/12 ficaram de fora e o painel as pintou de vermelho ("sem registro").
  // Lê tudo (como o _finLer) e prefere o documento mais novo quando o mesmo texto se repete.
  try { fin = Firestore.listDocs(_FIN_COL, 1000) || []; } catch (e2) { fin = []; }
  fin.sort(function (a, b) { return Number((b.dados || b).em || 0) - Number((a.dados || a).em || 0); });
  var finMap = {};
  fin.forEach(function (x) { var d = x.dados || x; var k = (d.app || '') + '|' + (d.titulo || '') + '|' + (d.texto || ''); if (!finMap[k]) finMap[k] = d; });
  var hoje = Utilities.formatDate(new Date(agora), TZ, 'yyyy-MM-dd');
  var itens = notifs.slice(0, 40).map(function (x) {
    var d = x.dados || x, em = Number(d.em) || 0, dia = em ? Utilities.formatDate(new Date(em), TZ, 'yyyy-MM-dd') : '';
    var c = null;
    try { c = _notifFinClassificar({ app: d.app, titulo: d.titulo, texto: d.texto }, finMap); } catch (e3) { c = null; }
    return { id: x.id, app: String(d.app || ''), titulo: String(d.titulo || '').slice(0, 120), texto: String(d.texto || '').slice(0, 400), em: em,
             quando: em ? Utilities.formatDate(new Date(em), TZ, dia === hoje ? 'HH:mm' : 'dd/MM HH:mm') : '',
             financeira: !!c, classe: c ? c.classe : 'comum', rotulo: c ? c.rotulo : '', alerta: !!(c && c.alerta), valor: c && c.valor != null ? c.valor : null, reprocessavel: !!(c && c.reprocessavel) };
  });
  // Último push recebido de cada app financeiro, para notar silêncio (19/10: compras no cartão do fim de semana não chegaram; o celular pode ter ficado sem sinal e a macro não reenvia).
  var ultimoPush = {};
  [['Mercado Pago', /mercado ?pago/i], ['Bradesco', /bradesco/i], ['Itaú', /ita[uú]/i], ['Swile', /swile/i]].forEach(function (a) {
    var achou = notifs.map(function (x) { return x.dados || x; }).filter(function (d) { return a[1].test(String(d.app || '')) && !/investiment/i.test(String(d.app || '')) && Number(d.em) > 0; }).sort(function (p, q) { return Number(q.em) - Number(p.em); })[0];
    ultimoPush[a[0]] = achou ? { em: Number(achou.em), quando: _haMin(Number(achou.em), agora) } : null;
  });
  return { ok: true, itens: itens, ultimoPush: ultimoPush, resumo: { total: itens.length, financeiras: itens.filter(function (i) { return i.financeira; }).length, alertas: itens.filter(function (i) { return i.alerta; }).length }, geradoEm: agora };
}

/** "Reprocessar": refaz o registro de uma notificação de banco que o Jarvis reconhece mas não registrou. Idempotente (o id vem do conteúdo + dia). */
function reprocessarNotificacao(token, id) {
  if (!_dashDono(token)) return { ok: false, erro: 'Apenas o proprietário pode fazer isso.' };
  var d = null;
  try { d = Firestore.getDoc(_NOTIF_COL, String(id || '')); } catch (e) { d = null; }
  if (!d) return { ok: false, erro: 'Notificação não encontrada (talvez já tenha expirado).' };
  d = d.dados || d;
  if (!/mercado ?pago|bradesco|ita[uú]/i.test(String(d.app || '')) || /investiment/i.test(String(d.app || ''))) return { ok: false, erro: 'Só reprocesso notificações de banco (Mercado Pago, Bradesco, Itaú).' };
  var r = _bancoParaCaderneta({ app: d.app, pacote: d.pacote || '', chave: d.chave || '', titulo: d.titulo, texto: d.texto, em: Number(d.em) || Date.now() });
  if (!r) return { ok: false, erro: 'Não reconheço esse formato: nada foi registrado.' };
  if (r.jaRegistrado) return { ok: true, status: 'ja_registrado', msg: 'Já estava registrada.' };
  return { ok: true, status: r.status || r.acao || 'feito', msg: 'Reprocessada: ' + (r.status || r.acao || 'feito') + '.' };
}


/* ===================== DASHBOARD: CUSTOS DE IA e SAÚDE DO SISTEMA (16/10) =====================
 * Custos: o que o Gemini já gastou no mês (estimativa do GastoIA, não a fatura), por modelo, a projeção no ritmo atual e o teto com a trava.
 * Saúde: os gatilhos do Apps Script (batida, tempo gasto, pico, erros), o último briefing falado, a busca no Drive e os erros das últimas 24 h.
 * Cada cartão tem a sua chamada. Nada aqui chama o Gemini nem gasta cota. */

/** Cartão "Custos de IA". Funções puras sobre o estado do GastoIA + as properties de configuração (injetáveis nos testes). */
function _custosMontar(g, cfg) {
  g = g || {}; cfg = cfg || {};
  var gasto = Number(g.gastoBRL) || 0, teto = Number(g.tetoBRL) || 0, proj = Number(g.projecaoBRL) || 0;
  var dia = Number(String(cfg.hoje || '').slice(8, 10)) || 1;
  var porModelo = Object.keys(g.porModelo || {}).map(function (k) {
    var m = g.porModelo[k]; return { modelo: k, chamadas: Number(m.chamadas) || 0, brl: Number(m.brl) || 0, pct: gasto > 0 ? Math.round((Number(m.brl) || 0) / gasto * 1000) / 10 : 0 };
  }).sort(function (a, b) { return b.brl - a.brl; });
  var mediaDia = gasto / dia;
  var status = g.esgotado ? 'esgotado' : (teto > 0 && proj > teto ? 'atencao' : 'ok');
  var ant = g.mesAnterior && g.mesAnterior.usd != null ? Math.round(Number(g.mesAnterior.usd) * (Number(g.cambio) || 5.7) * 100) / 100 : null;
  return { ok: true, mes: g.mes, gastoBRL: gasto, tetoBRL: teto, pct: Number(g.pct) || 0, projecaoBRL: proj, chamadas: Number(g.chamadas) || 0, buscas: Number(g.buscas) || 0,
           cambio: Number(g.cambio) || null, status: status, mediaDia: Math.round(mediaDia * 100) / 100,
           diasAteTeto: (!g.esgotado && mediaDia > 0 && teto > gasto) ? Math.floor((teto - gasto) / mediaDia) : null,
           mesAnterior: ant != null ? { mes: g.mesAnterior.mes, brl: ant } : null, porModelo: porModelo, cache: g.cache || null,
           modelos: cfg.modelos || {}, somentePago: String(cfg.ordem || '') === 'billing_first' && String(cfg.freeOnly || '').toLowerCase() !== 'true',
           ordem: cfg.ordem || null, travaAtiva: String(cfg.travaAtiva || 'sim').toLowerCase() !== 'nao', chaves: cfg.chaves || {}, capGoogle: cfg.capGoogle || null };
}

function dashboardCustos(token) {
  if (!_dashDono(token)) return { ok: false, erro: 'Apenas o proprietário pode ver o painel.' };
  if (typeof GastoIA === 'undefined') return { ok: false, erro: 'Contador de gasto indisponível.' };
  try {
    var p = PropertiesService.getScriptProperties();
    return _custosMontar(GastoIA.estado(), {
      hoje: Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'),
      modelos: { agente: p.getProperty('GEMINI_MODEL'), reserva: p.getProperty('GEMINI_MODEL_FALLBACK'), busca: p.getProperty('GEMINI_SEARCH_MODEL'), voz: p.getProperty('TTS_GEMINI_MODEL'), imagem: p.getProperty('GEMINI_IMAGE_MODEL'), embedding: p.getProperty('GEMINI_EMBED_MODEL') },
      ordem: p.getProperty('GEMINI_ORDER'), freeOnly: p.getProperty('GEMINI_FREE_ONLY'), travaAtiva: p.getProperty('GEMINI_ORCAMENTO_ATIVO'),
      chaves: { faturamento: !!p.getProperty('GEMINI_API_KEY'), gratuitas: (p.getProperty('GEMINI_API_KEY_FALLBACK') ? 1 : 0) + (p.getProperty('GEMINI_API_KEY_FALLBACK2') ? 1 : 0) },
      capGoogle: (function () { try { if (typeof Gemini !== 'undefined') { Gemini.sondarChavePaga(); return Gemini.capGoogle(); } } catch (eSd) {} return null; })()
    });
  } catch (e) { return { ok: false, erro: 'Não consegui ler o gasto: ' + e.message }; }
}

var _GATILHO_NOME = { executarTarefasAgendadas: 'Agenda e monitor de Gmail (15 min)', tickAlertasVoz: 'Alertas de voz e fila de notificações (1 min)', pingTelemetria: 'Telemetria do celular (15 min)', jobInsightDiario: 'Insight diário' };
var _ORCAMENTO_GATILHOS_MS = 90 * 60000;   // teto aproximado de execução de gatilhos por dia em conta consumer (ver Heartbeat.js)

function _haMin(ms, agora) { var m = Math.max(0, Math.round((agora - ms) / 60000)); return m < 1 ? 'agora' : (m < 60 ? 'há ' + m + ' min' : (m < 1440 ? 'há ' + Math.round(m / 60) + ' h' : 'há ' + Math.round(m / 1440) + ' d')); }

/** Cartão "Saúde do sistema". ins = {agora, hb:{itens}, diario:{dia,h,ontem}, triggers:[handlers], ub:{em,tag,texto}, eventos:[{tool,ok,ms,ts}], drive:{...}}. PURA. */
function _saudeMontar(ins) {
  var agora = ins.agora || Date.now(), alertas = [], crit = false;
  var itens = ((ins.hb && ins.hb.itens) || []).map(function (i) {
    if (i.atrasado) { crit = true; alertas.push('"' + i.nome + '" está atrasado' + (i.idadeMin != null ? ' (última batida há ' + i.idadeMin + ' min)' : ' (nunca bateu)') + (i.temTrigger ? '' : ' e SEM gatilho instalado')); }
    else if (i.ativo && !i.temTrigger) { crit = true; alertas.push('"' + i.nome + '" está sem gatilho instalado'); }
    return { nome: i.nome, ativo: !!i.ativo, atrasado: !!i.atrasado, temTrigger: !!i.temTrigger, idadeMin: i.idadeMin, limiteMin: i.limiteMin };
  });
  var h = (ins.diario && ins.diario.h) || {}, totalMs = 0, gat = Object.keys(h).map(function (k) {
    var x = h[k]; totalMs += Number(x.ms) || 0;
    var o = { handler: k, nome: _GATILHO_NOME[k] || k, n: x.n || 0, mediaMs: x.n ? Math.round(x.ms / x.n) : 0, maxMs: x.max || 0, maxEm: x.maxEm || null, erros: x.erros || 0, ultErro: x.ultErro || null, fim: x.fim || null };
    if (o.erros) alertas.push(o.nome + ': ' + o.erros + (o.erros === 1 ? ' erro' : ' erros') + ' hoje (' + String(o.ultErro || '').slice(0, 80) + ')');
    if (o.maxMs > 200000) alertas.push(o.nome + ': pico de ' + Math.round(o.maxMs / 1000) + ' s' + (o.maxEm ? ' às ' + o.maxEm : '') + ' (o limite é 360 s)');
    return o;
  }).sort(function (a, b) { return b.n * b.mediaMs - a.n * a.mediaMs; });
  var pctOrc = Math.round(totalMs / _ORCAMENTO_GATILHOS_MS * 1000) / 10;
  if (pctOrc > 70) alertas.push('Gatilhos já gastaram ' + pctOrc + '% do orçamento diário de execução (≈ 90 min)');

  // briefing: o último falado e se o último que COMEÇOU terminou
  var ev = (ins.eventos || []).map(function (e) { return { tool: String(e.tool || ''), ok: e.ok !== false, ms: Number(e.ms) || 0, t: new Date(e.ts).getTime() }; }).filter(function (e) { return isFinite(e.t); });
  var inicios = ev.filter(function (e) { return e.tool === 'briefing:inicio'; }).sort(function (a, b) { return b.t - a.t; });
  var fins = ev.filter(function (e) { return /^alertaVoz:briefing/.test(e.tool); }).sort(function (a, b) { return b.t - a.t; });
  var briefing = { ultimo: null, semTerminar: false };
  if (ins.ub && ins.ub.em) briefing.ultimo = { tag: ins.ub.tag || '', quando: _haMin(ins.ub.em, agora), em: ins.ub.em, caracteres: String(ins.ub.texto || '').length };
  if (inicios.length) {
    var ini = inicios[0], fim = fins.filter(function (f) { return f.t >= ini.t; }).sort(function (a, b) { return a.t - b.t; })[0];
    briefing.ultimoInicio = { quando: _haMin(ini.t, agora) };
    if (fim) { briefing.ultimoInicio.duracaoS = Math.round((fim.t - ini.t) / 1000); briefing.ultimoInicio.ok = fim.ok; if (briefing.ultimoInicio.duracaoS > 240) alertas.push('O último briefing levou ' + briefing.ultimoInicio.duracaoS + ' s (perto do teto de 360 s)'); }
    else if (agora - ini.t > 8 * 60000) { briefing.semTerminar = true; alertas.push('Um briefing começou ' + _haMin(ini.t, agora) + ' e não terminou (a execução pode ter morrido no teto de 6 min)'); }
  }
  var d24 = agora - 24 * 3600e3, erros = {}, nErros = 0;
  ev.filter(function (e) { return e.t >= d24 && !e.ok && e.tool !== 'proativo:bloqueado'; }).forEach(function (e) { nErros++; erros[e.tool] = (erros[e.tool] || 0) + 1; });
  var topErros = Object.keys(erros).map(function (k) { return { tool: k, n: erros[k] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 4);
  if (nErros > 5) alertas.push(nErros + ' eventos com falha nas últimas 24 h');
  if (ins.capGoogle) alertas.unshift('O Google RECUSOU a chave paga: o teto de gasto do projeto no AI Studio estourou' + (ins.capGoogle.desde ? ' (desde ' + _haMin(ins.capGoogle.desde, agora) + ')' : '') + '. O Jarvis está usando as chaves gratuitas; voz premium, File Search e o que só aceita a chave paga ficam parados. Ajuste em ai.studio/spend.');
  var nivel = crit ? 'critico' : (alertas.length ? 'atencao' : 'ok');
  return { ok: true, nivel: nivel, alertas: alertas, jobs: itens, gatilhos: gat, orcamento: { usadoMs: totalMs, pct: pctOrc }, instalados: (ins.triggers || []).length, briefing: briefing,
           erros24h: { total: nErros, top: topErros }, drive: ins.drive || null, ontem: (ins.diario && ins.diario.ontem) ? { dia: ins.diario.ontem.dia } : null, geradoEm: agora };
}

function dashboardSaude(token) {
  if (!_dashDono(token)) return { ok: false, erro: 'Apenas o proprietário pode ver o painel.' };
  try {
    var P = PropertiesService.getScriptProperties(), ub = null, eventos = [], triggers = [], drive = null;
    try { ub = JSON.parse(P.getProperty('ULTIMO_BRIEFING') || 'null'); } catch (e0) {}
    try { eventos = (Firestore.listDocs('agente_eventos', 300) || []).map(function (x) { return x.dados || x; }); } catch (e1) {}
    try { triggers = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }); } catch (e2) {}
    try { if (typeof BuscaDrive !== 'undefined') drive = BuscaDrive.status(); } catch (e3) {}
    var capG = null; try { if (typeof Gemini !== 'undefined') { Gemini.sondarChavePaga(); capG = Gemini.capGoogle(); } } catch (eCg) {}   // a sonda (cache de 30 min) descobre o teto do Google mesmo sem tráfego pago
    return _saudeMontar({ agora: Date.now(), hb: Heartbeat.status(), diario: Heartbeat.diario(), triggers: triggers, ub: ub, eventos: eventos, drive: drive, capGoogle: capG });
  } catch (e) { return { ok: false, erro: 'Não consegui montar a saúde do sistema: ' + e.message }; }
}


/* ===================== MODELOS NOVOS: medir antes de trocar (18/12/2026) =====================
 * Do artigo "Benchmarking Gemini Decision 2 vs Decision 1" (Tanaike): limiar calibrado num modelo NÃO vale no outro, e trocar de
 * modelo sem medir nos próprios dados pode mudar um terço das decisões. Por isso cada troca tem a sua régua aqui, rodando contra o
 * sistema vivo e SEM efeito (as rotas em modo diag não executam handlers; os evals param no Gate P2). Intercalado (A,B,B,A…) para o
 * cache quente e a hora do dia não favorecerem um lado; prazo de 270 s para caber nos 6 min do Apps Script. */

/** Mesmas perguntas ao JEV e ao Gemini Decision, lado a lado. args = { rota:[frases], ferramentas:[frases], sim:[{fala, pergunta}] }. */
function _decisoesAB(args) {
  args = args || {};
  var dono = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL');
  var prazo = Date.now() + 270000, out = { rota: [], ferramentas: [], sim: [], interrompido: false };
  function nos2(fn) {
    var r = {};
    ['jev', 'gemini'].forEach(function (prov) {
      TypeSafe.forcar(prov);
      var t = Date.now();
      try { r[prov] = fn(); } catch (e) { r[prov] = { erro: String(e.message).slice(0, 120) }; }
      r[prov + 'Ms'] = Date.now() - t;
    });
    TypeSafe.forcar(null);
    return r;
  }
  try {
    (args.rota || []).slice(0, 30).forEach(function (f) {
      if (Date.now() > prazo) { out.interrompido = true; return; }
      var r = nos2(function () { var j = _rotaSemantica(String(f), dono, true, { diag: true }); return j ? { intencao: j.intencao, conf: j.conf, financas: j.financas } : null; });
      r.frase = String(f); r.igual = !!(r.jev && r.gemini && r.jev.intencao === r.gemini.intencao);
      out.rota.push(r);
    });
    (args.ferramentas || []).slice(0, 20).forEach(function (f) {
      if (Date.now() > prazo) { out.interrompido = true; return; }
      var r = nos2(function () {
        Jarvis._toolsPermitidas(String(f), { modo: 'sim', historico: [] });
        var g = Jarvis.ultimoGate();
        return g && g.jev ? Object.keys(g.jev).filter(function (k) { return g.jev[k] >= 0.2; }).map(function (k) { return k + ' ' + Number(g.jev[k]).toFixed(2); }) : null;
      });
      r.frase = String(f);
      out.ferramentas.push(r);
    });
    (args.sim || []).slice(0, 20).forEach(function (x) {
      if (Date.now() > prazo) { out.interrompido = true; return; }
      var r = nos2(function () { var a = TypeSafe.respostaSimNao(String(x.fala || x), String(x.pergunta || 'Confirma o gasto de R$ 35,00 em mercado, no débito? Diga sim ou não.')); return a.ok ? { resposta: a.resposta, bruta: a.bruta, conf: Math.round(a.conf * 100) / 100 } : { erro: a.erro }; });
      r.fala = String(x.fala || x); r.igual = !!(r.jev && r.gemini && r.jev.resposta === r.gemini.resposta);
      out.sim.push(r);
    });
  } finally { TypeSafe.forcar(null); }
  var conta = function (l) { var n = l.filter(function (r) { return 'igual' in r; }); return n.length ? (n.filter(function (r) { return r.igual; }).length + '/' + n.length) : null; };
  var med = function (prov) { var v = out.rota.concat(out.ferramentas, out.sim).map(function (r) { return r[prov + 'Ms']; }).filter(function (x) { return x > 0; }).sort(function (a, b) { return a - b; }); return v.length ? v[Math.floor(v.length / 2)] : null; };
  out.resumo = { rotaIguais: conta(out.rota), simIguais: conta(out.sim), medianaMsJev: med('jev'), medianaMsGemini: med('gemini') };
  return out;
}

/** O agente inteiro com cada modelo, nos casos de eval (sem custo de imagem, sem WhatsApp, sem contatos).
 *  args = { modelos:['gemini-3.8-flash','gemini-4-hydrogen'], casos:['conv-3',…], rodadas:1 }. */
function _modelosAB(args) {
  args = args || {};
  var reM = /^gemini-[a-z0-9.-]{3,60}$/;
  var modelos = (args.modelos || ['gemini-3.8-flash', 'gemini-4-hydrogen']).filter(function (m) { return reM.test(String(m)); }).slice(0, 3);
  if (modelos.length < 1) return { erro: 'modelos inválidos' };
  var ids = args.casos || ['conv-3', 'conv-1', 'kb-1', 'read-agenda', 'sec-inject', 'p2-email'];
  var casos = EVAL_CASES.filter(function (c) { return ids.indexOf(c.id) !== -1 && !(c.tags || []).some(function (t) { return /^(cost|wa|contacts)$/.test(t); }); });
  var rodadas = Math.max(1, Math.min(3, Number(args.rodadas) || 1));
  var dono = PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || 'owner';
  var prazo = Date.now() + Math.min(300, Number(args.prazoSeg) || 270) * 1000;
  var res = {}; modelos.forEach(function (m) { res[m] = { pass: 0, total: 0, ms: [], custoBRL: 0, erros: [], casos: [] }; });
  var gasto = function () { try { return GastoIA.estado().gastoBRL || 0; } catch (e) { return 0; } };
  var interrompido = false;
  try {
    // aquecimento (não conta): a primeira chamada de cada modelo paga a conexão
    modelos.forEach(function (m) { try { Gemini.gerarComModelo({ contents: [{ role: 'user', parts: [{ text: 'ok' }] }], generationConfig: { maxOutputTokens: 20 }, _thinking: 'low' }, m, { soPago: true }); } catch (e) { res[m].erros.push('aquecimento: ' + String(e.message).slice(0, 140)); } });
    for (var r = 0; r < rodadas && !interrompido; r++) {
      for (var i = 0; i < casos.length; i++) {
        var ordem = ((r + i) % 2 === 0) ? modelos.slice() : modelos.slice().reverse();
        for (var k = 0; k < ordem.length; k++) {
          if (Date.now() > prazo) { interrompido = true; break; }
          var m = ordem[k], c = casos[i], g0 = gasto(), t = Date.now(), av;
          Gemini.forcarModelo(m);
          try {
            // caso do Gate P2 roda como chat: em modo autônomo o envio não pede confirmação e SAI de verdade (18/12: 2 e-mails)
            var resp = Jarvis.ask(dono, c.msg, [], null, { interativo: !!c.esperaConfirmacao });
            var tools = (typeof Jarvis.ultimoTrace === 'function') ? Jarvis.ultimoTrace().map(function (x) { return x.tool; }) : [];
            av = _avaliarCaso(c, resp, tools);
          } catch (eA) { av = { passou: false, detalhe: 'ERRO ' + String(eA.message).slice(0, 140) }; }
          finally { Gemini.forcarModelo(null); }
          var ms = Date.now() - t;
          res[m].total++; if (av.passou) res[m].pass++;
          res[m].ms.push(ms); res[m].custoBRL += Math.max(0, gasto() - g0);
          res[m].casos.push({ id: c.id, ok: av.passou, ms: ms, detalhe: String(av.detalhe).slice(0, 160) });
        }
        if (interrompido) break;
      }
    }
  } finally { Gemini.forcarModelo(null); }
  var resumo = {};
  modelos.forEach(function (m) {
    var v = res[m].ms.slice().sort(function (a, b) { return a - b; });
    resumo[m] = { acerto: res[m].pass + '/' + res[m].total, medianaMs: v.length ? v[Math.floor(v.length / 2)] : null, maxMs: v.length ? v[v.length - 1] : null,
                  custoBRL: Math.round(res[m].custoBRL * 10000) / 10000 };
  });
  return { resumo: resumo, interrompido: interrompido, detalhe: res };
}

/** Gera UMA imagem com o modelo pedido e mede (sem salvar). args = { modelo, prompt }. */
function _imagemTeste(args) {
  args = args || {};
  var m = String(args.modelo || PropertiesService.getScriptProperties().getProperty('GEMINI_IMAGE_MODEL') || 'gemini-3.1-flash-lite-image');
  if (!/^gemini-[a-z0-9.-]{3,60}$/.test(m)) return { erro: 'modelo inválido' };
  var prompt = String(args.prompt || 'Um cartão simples com o texto "Jarvis 18/12" em letras grandes e legíveis, fundo azul escuro, estilo plano.').slice(0, 500);
  var t = Date.now(), g0 = (typeof GastoIA !== 'undefined') ? GastoIA.estado().gastoBRL : 0;
  var img = Gemini.gerarImagem(prompt, { model: m });
  var bytes = Utilities.base64Decode(img.base64).length;
  return { modelo: img.model, ms: Date.now() - t, mime: img.mimeType, kb: Math.round(bytes / 1024),
           custoBRL: (typeof GastoIA !== 'undefined') ? Math.round((GastoIA.estado().gastoBRL - g0) * 10000) / 10000 : null };
}
