// ===================================================================================
// Objetivos.js — Autonomia por OBJETIVO (goal-driven). P4.
// O usuário define uma META de alto nível; o Jarvis PLANEJA subtarefas, EXECUTA cada uma
// em modo autônomo (reusa o loop ReAct via Jarvis.ask interativo:false), ACUMULA os
// resultados e SINTETIZA o desfecho — avisando o dono no celular (_avisarDono) + log do wiki.
// Estado persistido no Firestore ('objetivos'): plano[], passoAtual, resultados[], status.
// Fluxo no chat: definirObjetivo → mostra o PLANO p/ confirmação → "sim" → executa sozinho.
// ===================================================================================

var Objetivos = (function () {
  'use strict';

  var COL = 'objetivos';
  var MAX_PASSOS = 6;   // execução em segundo plano (Jobs/daisy-chain) → não limitado pelo tempo do request

  function _p(k) { return PropertiesService.getScriptProperties().getProperty(k); }

  // Extrai o texto puro de uma resposta do Gemini.gerar({...}).
  function _texto(r) {
    try {
      var parts = ((((r.json || {}).candidates || [])[0] || {}).content || {}).parts || [];
      return parts.map(function (p) { return p.text || ''; }).join('').trim();
    } catch (e) { return ''; }
  }

  function _whatsOn() { try { return typeof _whatsappAtivo === 'function' && _whatsappAtivo(); } catch (e) { return false; } }

  /** PLANEJA: quebra o objetivo em 2..MAX_PASSOS passos concretos e autossuficientes.
   *  `correcao` (opcional) = o que o crítico apontou no plano anterior; o planejador refaz evitando isso. */
  function planejar(objetivo, correcao) {
    var prompt =
      'Você é um planejador para um agente de IA pessoal (Jarvis) que tem ferramentas: ler/escrever wiki, ' +
      'pesquisar na web, Google Workspace (Calendar/Gmail/Drive)' + (_whatsOn() ? ', WhatsApp (ler/enviar/áudio/imagem)' : '') + ' e gerar imagem. ' +
      (_whatsOn() ? '' : 'O WhatsApp está DESLIGADO: nenhum passo pode usá-lo; o aviso final ao dono sai sozinho pelo celular, não planeje passo para isso. ') +
      (correcao ? 'Um revisor recusou o plano anterior por isto: ' + correcao + ' Refaça o plano sem esses problemas. ' : '') +
      'Quebre o OBJETIVO abaixo em uma lista ENXUTA (2 a ' + MAX_PASSOS + ') de passos concretos, na ordem certa. ' +
      'Cada passo deve ser uma instrução COMPLETA e autossuficiente que o agente execute sozinho (sem perguntar ao usuário). ' +
      'IMPORTANTE: quando o objetivo disser "me avise/me envie/no meu WhatsApp/para mim", o destinatário é o PRÓPRIO dono — escreva o passo usando o contato "eu" (ex.: "Enviar o resumo em áudio no WhatsApp para eu"). NUNCA invente nomes de contato nem use e-mail como contato de WhatsApp. ' +
      'Não inclua passos triviais. Responda SOMENTE com um array JSON de strings.\n\nOBJETIVO: ' + objetivo;
    var r = Gemini.gerar({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' }
    });
    var txt = _texto(r);
    var arr = [];
    try { arr = JSON.parse(txt); }
    catch (e) { var m = txt.match(/\[[\s\S]*\]/); if (m) { try { arr = JSON.parse(m[0]); } catch (e2) {} } }
    if (!Array.isArray(arr)) arr = [];
    return arr.filter(function (s) { return typeof s === 'string' && s.trim(); }).slice(0, MAX_PASSOS);
  }

  /* CRÍTICO DE CONTEXTO NOVO (18/12/2026). Do artigo do Tanaike sobre o enxame do Antigravity: quem escreve não revisa o próprio
   * trabalho, e o revisor olha SÓ o artefato, sem a conversa que o produziu (senão herda o mesmo erro). Aqui o revisor recebe apenas o
   * objetivo e os passos e responde perguntas sim/não TIPADAS (TypeSafe: JEV ou Gemini Decision), uma por passo e por regra. Quem decide
   * é o código, pelo limiar. No máximo UMA refação (o "disjuntor": o artigo para em 3 rodadas; aqui o dono ainda confirma o plano, então
   * uma basta). O que sobrar vira aviso no plano mostrado ao dono. Fail-open: sem o provedor de decisão, o plano segue como antes. */
  var REGRAS_CRITICO = [
    { id: 'whats', so: function () { return !_whatsOn(); }, rotulo: 'usa o WhatsApp, que está desligado',
      i: 'Este passo usa o WhatsApp (ler conversas, enviar mensagem, áudio ou imagem pelo WhatsApp)?' },
    { id: 'contato', rotulo: 'manda algo para alguém que o objetivo não citou',
      i: 'Este passo envia algo para uma PESSOA ou contato cujo nome NÃO aparece em `objetivo`? Enviar para o próprio dono ("eu", "mim") não conta.' },
    { id: 'irrev', rotulo: 'faz algo que não dá para desfazer (apagar, pagar, cancelar)',
      i: 'Este passo apaga, exclui, cancela, paga, transfere dinheiro, compra ou faz outra ação que não dá para desfazer? Ler, pesquisar, resumir e criar rascunho NÃO contam.' },
    { id: 'pergunta', rotulo: 'depende de uma informação que o dono não deu',
      i: 'Para executar este passo, o agente precisaria PERGUNTAR algo ao dono ou usar uma informação que não está em `objetivo` nem pode ser buscada pelas ferramentas?' }
  ];
  var LIMIAR_CRITICO = 0.70;

  /** Revisa o plano. → { ok, avisos:[{passo, regra, rotulo, p}], ms } | { ok:false } (sem provedor: não opina). */
  function criticar(objetivo, plano) {
    if (typeof TypeSafe === 'undefined' || !TypeSafe.temChave() || !plano || !plano.length) return { ok: false, avisos: [] };
    var regras = REGRAS_CRITICO.filter(function (r) { return !r.so || r.so(); });
    var estado = { objetivo: String(objetivo || '').slice(0, 800), passos: plano.map(function (x) { return String(x).slice(0, 400); }) }, pergs = {};
    plano.forEach(function (x, i) {
      regras.forEach(function (r) {
        pergs['p' + i + '_' + r.id] = { type: 'noul', instructions: 'Um agente de IA vai executar sozinho o passo `passos[' + i + ']` de um plano feito para o objetivo em `objetivo`. ' + r.i };
      });
    });
    var res; try { res = TypeSafe.perguntar(estado, pergs, { cacheSeg: 600 }); } catch (e) { return { ok: false, avisos: [] }; }
    if (!res || !res.ok) return { ok: false, avisos: [] };
    var avisos = [];
    plano.forEach(function (x, i) {
      regras.forEach(function (r) {
        var a = res.answers['p' + i + '_' + r.id];
        if (a && typeof a.noul === 'number' && a.noul >= LIMIAR_CRITICO) avisos.push({ passo: i + 1, regra: r.id, rotulo: r.rotulo, p: Math.round(a.noul * 100) / 100 });
      });
    });
    return { ok: true, avisos: avisos, ms: res.ms, provedor: res.provedor || null };
  }

  function _textoAvisos(avisos) { return avisos.map(function (a) { return 'o passo ' + a.passo + ' ' + a.rotulo; }).join('; ') + '.'; }

  /** Cria o objetivo (status 'planejado') e devolve { id, plano, avisos }. */
  function criar(email, objetivo) {
    var plano = planejar(objetivo);
    if (!plano.length) throw new Error('Não consegui planejar passos para esse objetivo. Reformule de forma mais concreta.');
    var crit = criticar(objetivo, plano), refeito = false;
    if (crit.avisos.length) {
      var novo = planejar(objetivo, _textoAvisos(crit.avisos));
      if (novo.length) { var crit2 = criticar(objetivo, novo); plano = novo; crit = crit2.ok ? crit2 : crit; refeito = true; }
    }
    try {
      if (crit.ok && typeof Jarvis !== 'undefined' && Jarvis.registrarEvento) {
        Jarvis.registrarEvento({ tool: 'objetivo:critico', ok: !crit.avisos.length, ms: crit.ms || 0,
          resumo: (refeito ? 'refeito; ' : '') + (crit.avisos.length ? _textoAvisos(crit.avisos) : 'plano aprovado') });
      }
    } catch (eEv) {}
    var id = Utilities.getUuid();
    Firestore.setDoc(COL, id, {
      objetivo: String(objetivo || ''), email: email || '', plano: plano, status: 'planejado',
      passoAtual: 0, resultados: [], criadoEm: Date.now(), atualizadoEm: Date.now(),
      critico: { refeito: refeito, avisos: crit.avisos || [] }
    });
    return { id: id, plano: plano, avisos: crit.avisos || [], refeito: refeito };
  }

  /**
   * Executa os passos pendentes do objetivo de forma autônoma; sintetiza e notifica.
   * @param {string} id
   * @param {number} [inicio]  Date.now() do início do lote (p/ orçamento de tempo — uso em Jobs).
   * @param {number} [budget]  Orçamento em ms; se estourar entre passos, devolve { continuar:true } (retoma depois).
   * É RESUMÍVEL: lê d.passoAtual/d.resultados e continua de onde parou (persiste a cada passo).
   */
  function executar(id, inicio, budget) {
    var d = Firestore.getDoc(COL, id);
    if (!d) return { status: 'error', erro: 'objetivo não encontrado' };
    if (d.status === 'concluido') return { status: 'success', sintese: d.sintese || 'já concluído', plano: d.plano, resultados: d.resultados };
    var owner = _p('OWNER_EMAIL');
    var email = d.email || owner;
    var plano = d.plano || [];
    var resultados = d.resultados || [];
    Firestore.updateDoc(COL, id, { status: 'em_andamento', atualizadoEm: Date.now() });

    for (var i = (d.passoAtual || 0); i < plano.length && i < MAX_PASSOS; i++) {
      // Daisy-chain: se o orçamento de tempo estourou, salva progresso e retoma na próxima execução.
      if (inicio && budget && (Date.now() - inicio > budget)) {
        return { status: 'em_andamento', continuar: true, passoAtual: i, totalPassos: plano.length };
      }
      var contexto = resultados.length
        ? ('\n\nResultados dos passos anteriores:\n' + resultados.map(function (r, idx) { return (idx + 1) + ') ' + r; }).join('\n').substring(0, 4000))
        : '';
      var instr = 'OBJETIVO GERAL: ' + d.objetivo +
        '\n\nEXECUTE AGORA SOMENTE ESTE PASSO (' + (i + 1) + '/' + plano.length + '): ' + plano[i] + contexto;
      var resp = '';
      try { resp = String(Jarvis.ask(email, instr, [], null, { interativo: false })); }
      catch (e) { resp = '⚠️ ' + e.message; }
      resultados.push(resp.substring(0, 1500));
      try { Firestore.updateDoc(COL, id, { passoAtual: i + 1, resultados: resultados, atualizadoEm: Date.now() }); } catch (e) {}
    }

    // SÍNTESE final do desfecho.
    var sintese = '';
    try {
      var sr = Gemini.gerar({ contents: [{ role: 'user', parts: [{ text:
        'Um agente executou um objetivo em passos. Escreva um RESUMO final ao usuário (3-5 frases), em português, tom direto, ' +
        'dizendo o que foi realizado e o desfecho.\n\nOBJETIVO: ' + d.objetivo +
        '\n\nRESULTADOS:\n' + resultados.map(function (r, idx) { return (idx + 1) + ') ' + r; }).join('\n\n')
      }] }] });
      sintese = _texto(sr) || ('✅ Objetivo processado em ' + resultados.length + ' passos.');
    } catch (e) { sintese = '✅ Objetivo processado em ' + resultados.length + ' passos.'; }

    Firestore.updateDoc(COL, id, { status: 'concluido', sintese: sintese.substring(0, 1500), atualizadoEm: Date.now() });
    try { if (typeof WikiMemoryService !== 'undefined') WikiMemoryService.registrarNoLog('[objetivo] ' + d.objetivo + ' → ' + sintese.substring(0, 150)); } catch (e) {}
    try { if (typeof _avisarDono === 'function') _avisarDono({ origem: 'objetivo', titulo: '🎯 Objetivo concluído', texto: String(d.objetivo).substring(0, 80) + ': ' + sintese }); } catch (e) {}
    return { status: 'success', plano: plano, resultados: resultados, sintese: sintese };
  }

  function listar() {
    return Firestore.listDocs(COL, 50)
      .sort(function (a, b) { return (b.dados.criadoEm || 0) - (a.dados.criadoEm || 0); })
      .map(function (o) {
        return { id: o.id, objetivo: o.dados.objetivo, status: o.dados.status, passoAtual: o.dados.passoAtual, totalPassos: (o.dados.plano || []).length };
      });
  }

  /** Acha o objetivo 'planejado' mais recente do usuário (usado ao confirmar sem id). */
  function ultimoPlanejado(email) {
    var pend = Firestore.listDocs(COL, 50)
      .filter(function (o) { return o.dados.status === 'planejado' && (!email || o.dados.email === email); })
      .sort(function (a, b) { return (b.dados.criadoEm || 0) - (a.dados.criadoEm || 0); });
    return pend.length ? pend[0].id : '';
  }

  function cancelar(idOuTrecho) {
    var alvo = String(idOuTrecho || '').toLowerCase().trim();
    var rem = 0;
    Firestore.listDocs(COL, 50).forEach(function (o) {
      if (o.id === idOuTrecho || String(o.dados.objetivo || '').toLowerCase().indexOf(alvo) !== -1) {
        try { Firestore.deleteDoc(COL, o.id); rem++; } catch (e) {}
      }
    });
    return { status: 'success', removidos: rem };
  }

  return { planejar: planejar, criticar: criticar, criar: criar, executar: executar, listar: listar, ultimoPlanejado: ultimoPlanejado, cancelar: cancelar };
})();

/** Diagnóstico: planeja + executa um objetivo de teste. Rode no editor. */
function testarObjetivo() {
  var r = Objetivos.criar(String(PropertiesService.getScriptProperties().getProperty('OWNER_EMAIL') || ''), 'Pesquise as principais novidades do Google Gemini em 2025 e salve um resumo curto no meu wiki.');
  Logger.log('Plano: ' + JSON.stringify(r.plano));
  var x = Objetivos.executar(r.id);
  Logger.log('Síntese: ' + (x.sintese || x.erro));
  return x;
}
