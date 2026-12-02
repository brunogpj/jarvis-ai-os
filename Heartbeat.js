// ===================================================================================
// Heartbeat.js — ANTI-FALHA-SILENCIOSA (P7.1b).
// Gatilhos do GAS podem PARAR sem avisar (teto de ~90 min/dia de execução de gatilhos no
// consumer). Quando isso acontece, tarefas agendadas/alertas simplesmente deixam de rodar
// — sem erro, sem aviso. Este módulo transforma "falha silenciosa" em "falha avisada":
//   1) cada tick "bate o coração" (grava timestamp em Script Property);
//   2) um verificador detecta batidas ATRASADAS, AVISA o dono (WhatsApp, 1x/6h via cache)
//      e tenta RE-ARMAR o gatilho que sumiu;
//   3) o Dashboard lê o status() — é o observador FORA do sistema de gatilhos: mesmo que
//      TODOS os gatilhos morram, o dono vê o alerta (e o motor se re-arma) ao abrir o app.
// ===================================================================================

var Heartbeat = (function () {
  'use strict';

  var P = PropertiesService.getScriptProperties();

  // Jobs monitorados. limite = idade máx (min) antes de considerar atrasado (≈ 2+ batidas perdidas).
  // condicional = só cobra batida se o job DEVERIA estar rodando agora (ex.: alertasVoz some quando vazio).
  var JOBS = {
    agenda:     { handler: 'executarTarefasAgendadas', cadencia: 15, limite: 40 },
    alertasVoz: { handler: 'tickAlertasVoz',           cadencia: 1,  limite: 6, condicional: _temAlertasAtivos },
    // diario: re-armado com everyDays/atHour (everyMinutes não aceita 1440). Só é cobrado se o dono
    // tiver ligado a curadoria — senão o painel acusaria "atrasado" por um job que ele não quis.
    insight:    { handler: 'jobInsightDiario', diario: true, cadencia: 1440, limite: 2100, condicional: _curadoriaLigada }
  };

  function _temAlertasAtivos() {
    try { return (typeof AlertasVoz !== 'undefined') && AlertasVoz.listar().length > 0; } catch (e) { return false; }
  }

  function _curadoriaLigada() {
    try { return !!P.getProperty('CURADORIA_HORA'); } catch (e) { return false; }
  }

  /** Registra uma batida do job (chamar no INÍCIO de cada handler de tick). */
  function bater(nome) { try { P.setProperty('HB_' + nome, String(Date.now())); } catch (e) {} }

  /* DIÁRIO DE GATILHOS (30/09). Em 29/09 às ~18:10 todos os gatilhos pararam de executar e só
   * voltaram de madrugada: ponto das 19/20/23h e briefing das 21h perdidos, código sadio (testado
   * pela rota de diagnóstico) e nenhum rastro — o teto de ~90 min/dia de gatilhos do consumer não
   * avisa, e o histórico de execuções só existe no editor. Aqui cada handler principal soma, por
   * dia, quantas vezes rodou, o tempo total e o maior. Com isso dá para ver o orçamento sendo
   * gasto ANTES de acabar. Gatilho morto por cota não chega aqui: aparece como buraco no ultFim.
   * Aproximado de propósito (sem lock): dois gatilhos no mesmo instante podem perder uma soma. */
  function medir(nome, t0, erro) {
    try {
      var dia = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
      var d = JSON.parse(P.getProperty('DIARIO_GATILHOS') || '{}');
      if (d.dia !== dia) d = { dia: dia, ontem: d.dia ? { dia: d.dia, h: d.h } : null, h: {} };
      var x = d.h[nome] || (d.h[nome] = { n: 0, ms: 0, max: 0, erros: 0 });
      var ms = Date.now() - t0;
      x.n++; x.ms += ms;
      x.fim = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'HH:mm:ss');
      // guarda QUANDO foi o pico: ontem o tickAlertasVoz teve um de 220 s e não dava para saber o que o causou (só o tamanho ficava registrado)
      if (ms > x.max) { x.max = ms; x.maxEm = x.fim; }
      if (erro) { x.erros++; x.ultErro = String(erro).slice(0, 160); }
      P.setProperty('DIARIO_GATILHOS', JSON.stringify(d));
    } catch (e) {}
  }

  function diario() { try { return JSON.parse(P.getProperty('DIARIO_GATILHOS') || '{}'); } catch (e) { return {}; } }

  function _ultimo(nome) { var v = Number(P.getProperty('HB_' + nome) || 0); return isFinite(v) ? v : 0; }

  /** Status de saúde de todos os jobs (read-only) — usado pelo Dashboard. */
  function status() {
    var agora = Date.now(), itens = [], triggers = [];
    try { triggers = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }); } catch (e) {}
    Object.keys(JOBS).forEach(function (nome) {
      var j = JOBS[nome];
      var ativo = j.condicional ? !!j.condicional() : true;
      var ult = _ultimo(nome);
      var idadeMin = ult ? Math.round((agora - ult) / 60000) : null;
      var atrasado = ativo && (ult === 0 || idadeMin > j.limite);
      var temTrigger = triggers.indexOf(j.handler) !== -1;
      itens.push({ nome: nome, ativo: ativo, idadeMin: idadeMin, limiteMin: j.limite, atrasado: atrasado, temTrigger: temTrigger });
    });
    return { ok: !itens.some(function (i) { return i.atrasado; }), itens: itens };
  }

  /** Re-arma o gatilho de um job que deveria rodar mas não tem trigger. Idempotente. */
  function _rearmar(nome, forcar) {
    var j = JOBS[nome]; if (!j) return false;
    try {
      var tem = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === j.handler; });
      /* FORCAR = o gatilho EXISTE mas parou de executar. Em 07/10 o jobInsightDiario ficou 38 h sem
       * bater (duas manhas perdidas) com o gatilho instalado, e o Heartbeat so re-armava gatilho
       * AUSENTE: avisava a cada 6 h e nunca consertava. Apaga e recria. */
      if (tem && forcar) {
        ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === j.handler) { try { ScriptApp.deleteTrigger(t); } catch (eD) {} } });
        tem = false;
      }
      if (!tem) {
        if (j.diario) {
          var h = Number(P.getProperty('CURADORIA_HORA') || 5);
          ScriptApp.newTrigger(j.handler).timeBased().everyDays(1).atHour(isFinite(h) ? h : 5).create();
        } else {
          ScriptApp.newTrigger(j.handler).timeBased().everyMinutes(j.cadencia).create();
        }
        return true;
      }
    } catch (e) { Logger.log('[Heartbeat] rearmar ' + nome + ': ' + e.message); }
    return false;
  }

  /** Verifica a saúde; se algum job atrasou: re-arma (se faltar trigger) + AVISA o dono (1x/6h). */
  function verificarEAlertar() {
    var st = status(), avisados = [];
    st.itens.forEach(function (i) {
      if (!i.atrasado) return;
      var rearmou = !i.temTrigger ? _rearmar(i.nome) : false;
      // Gatilho DIARIO presente mas parado: recria, no maximo 1x por dia (nao entra em laco de recriar).
      /* A trava de 1x/dia fica em Script Property, NÃO no CacheService: ele guarda no máximo 6 h, então os 23 h pedidos
       * viravam 6 h e o gatilho diário era apagado e recriado a cada verificação (27/11 a 01/12: o insight ficou 4 dias
       * sem rodar e o dono recebeu "Rotina parada — re-armado" várias vezes por dia). Recriar sem parar pode adiar o
       * próprio disparo, porque o gatilho novo só roda na próxima janela do horário marcado. */
      if (!rearmou && JOBS[i.nome] && JOBS[i.nome].diario) {
        try {
          var kF = 'HB_FORCADO_' + i.nome, ultF = Number(P.getProperty(kF) || 0);
          if (!(ultF && Date.now() - ultF < 23 * 3600000)) { P.setProperty(kF, String(Date.now())); rearmou = _rearmar(i.nome, true); }
        } catch (eF) {}
      }
      // dedup do aviso: no máx 1 a cada 6h por job (não floodar o WhatsApp do dono).
      try { var ck = CacheService.getScriptCache(), chave = 'hb_aviso_' + i.nome; if (ck.get(chave)) return; ck.put(chave, '1', 6 * 3600); } catch (e) {}
      avisados.push({ nome: i.nome, idadeMin: i.idadeMin, rearmou: rearmou });
    });
    if (avisados.length) _notificarDono(avisados);
    return { avisados: avisados, status: st };
  }

  function _notificarDono(avisados) {
    var linhas = avisados.map(function (a) {
      var quando = (a.idadeMin == null) ? 'sem registro de batida' : ('parado há ~' + a.idadeMin + ' min');
      return '• ' + a.nome + ' (' + quando + ')' + (a.rearmou ? ' — gatilho re-armado ✅' : '');
    });
    // Ia para o WhatsApp — que caiu em 10/07 e levou junto justamente o aviso de que algo parou.
    try { if (typeof _avisarDono === 'function') _avisarDono({ origem: 'heartbeat', titulo: '🩺 Rotina do Jarvis parada', texto: linhas.join('\n') }); } catch (e) { Logger.log('[Heartbeat] notificar: ' + e.message); }
    try { if (typeof WikiMemoryService !== 'undefined') WikiMemoryService.registrarNoLog('[heartbeat] ' + linhas.join(' | ')); } catch (e) {}
  }

  return { bater: bater, status: status, verificarEAlertar: verificarEAlertar, medir: medir, diario: diario };
})();

/** Diagnóstico manual no editor: imprime a saúde dos gatilhos. */
function statusHeartbeat() { var s = Heartbeat.status(); Logger.log(JSON.stringify(s, null, 2)); return s; }
/** Força a verificação + aviso + re-arme (teste no editor). */
function verificarHeartbeat() { return Heartbeat.verificarEAlertar(); }
