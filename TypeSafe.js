// ===================================================================================
// TypeSafe.js — Cliente do TypeSafe System One (modelo JEV) para o Jarvis.
// ===================================================================================
// JEV não gera texto: devolve JULGAMENTOS TIPADOS com probabilidade. É o oposto do Gemini
// neste projeto — onde o Gemini escreve, o JEV decide. Serve exatamente aos pontos em que
// o código precisava de "senso comum programável" e só tinha regex.
//
// GAS não roda o SDK oficial (@typesafe-ai/sdk exige npm/Node), então falamos a HTTP API crua
// via UrlFetchApp — contrato conferido na doc ao vivo e no fonte do SDK (v0.6.0):
//   POST https://api.typesafe.ai/v1/systemone
//   Authorization: Bearer <TYPESAFE_API_KEY>
//   body  { state, model, questions: { <id>: { type, instructions, criteria? } } }
//   resp  { model, answers: { <id>: { type:'noul', noul:0..1 } }, usage:{input_tokens,output_tokens} }
//
// PRIMITIVAS (escolha pelo SIGNIFICADO da resposta, não pela conveniência):
//   noul   → probabilidade de uma condição valer (0..1). Sem "confidence" separado.
//   choice → escolhe UMA de um conjunto; traz probabilities + confidence.
//   score  → posição numa dimensão ordenada; traz legend + probabilities + confidence.
//
// SEGREDO em Script Property TYPESAFE_API_KEY. Nunca no código, nunca no git.
// LIMITE CONHECIDO: UrlFetchApp não expõe timeout configurável — quem chama no caminho quente
// precisa assumir que uma chamada ruim custa segundos, e ter fallback local (ver _CHAVE_CACHE).
// ===================================================================================

var TYPESAFE_URL = 'https://api.typesafe.ai/v1/systemone';
var TYPESAFE_MODELO = 'jev-latest';

// SEGUNDO PROVEDOR (18/12/2026): a Decisions API do Gemini (gemini-decision-2) faz a MESMA coisa que o JEV — noul, choice e score
// com probabilidade calibrada e zero token de saída — por US$ 0,10/1M de entrada e ~160 ms. O artigo do Tanaike (Decision 2 vs 1)
// mostrou que trocar de modelo de decisão muda a calibração: com o mesmo corte de 0,85 as escalações caíram de 54% para 34%, e na
// auditoria grande só 63% das decisões coincidiram. Por isso a troca é em três tempos, pela Script Property DECISOES_PROVEDOR:
//   jev    → só o JEV (padrão; comportamento de antes)
//   sombra → JEV e Gemini em PARALELO (UrlFetchApp.fetchAll, sem somar latência); quem decide é o JEV; a diferença vai para o log
//            (evento decisoes:sombra) e para o resumo do dia (DECISOES_SOMBRA). É assim que se mede antes de trocar.
//   gemini → o Gemini decide; se ele falhar (rede, teto do mês, sem chave), cai no JEV. Os limiares do código foram calibrados no
//            JEV: só ligar depois de medir na sombra.
// Só a chave de FATURAMENTO vai ao Gemini aqui: o estado leva frases do dono, e a chave gratuita pode usar o conteúdo para treinar.
var DECISOES_URL = 'https://generativelanguage.googleapis.com/v1beta/decisions';
var DECISOES_MODELO = 'gemini-decision-2';

var TypeSafe = (function () {
  'use strict';

  function _p(k) { try { return PropertiesService.getScriptProperties().getProperty(k); } catch (e) { return null; } }
  function _chave() { return String(_p('TYPESAFE_API_KEY') || '').trim(); }
  function _chaveGemini() {
    try { if (typeof GastoIA !== 'undefined' && GastoIA.esgotado()) return ''; } catch (e) {}
    return String(_p('GEMINI_API_KEY') || '').trim();
  }
  var _forcado = null;   // diagnóstico A/B: força 'jev' ou 'gemini' nesta execução (ler_debug decisoesAB)
  function forcar(prov) { _forcado = (prov === 'jev' || prov === 'gemini') ? prov : null; }
  function provedor() {
    if (_forcado) return _forcado;
    var v = String(_p('DECISOES_PROVEDOR') || 'jev').toLowerCase();
    return (v === 'gemini' || v === 'sombra') ? v : 'jev';
  }
  /** Há quem responda? JEV com chave, ou o Gemini quando o provedor é gemini. Quem chama usa isto como portão. */
  function temChave() {
    if (_chave()) return true;
    return provedor() === 'gemini' && !!_chaveGemini();
  }

  // ---------- tradução JEV → Decisions API (PURA, testada em tests-local/decisoes-gemini.test.js) ----------
  // JEV aceita critério de choice como objeto {what, not_for, examples}; o Gemini só aceita TEXTO por opção.
  function _txtCriterio(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    var partes = [];
    if (v.what) partes.push(String(v.what));
    if (v.not_for) partes.push('Não vale para: ' + v.not_for);
    if (v.examples && v.examples.length) partes.push('Exemplos: ' + v.examples.map(function (x) { return '"' + x + '"'; }).join('; ') + '.');
    return partes.join(' ').trim() || String(v);
  }
  function questoesGemini(questions) {
    var out = {};
    Object.keys(questions || {}).forEach(function (id) {
      var q = questions[id] || {}, nq = { type: q.type, instructions: String(q.instructions || '') };
      var c = q.criteria;
      if (q.type === 'noul' && c && typeof c === 'object' && !Array.isArray(c)) {
        // JEV: {true, false} → Gemini: {true_description, false_description}
        var t = c.true != null ? c.true : c.true_description, f = c.false != null ? c.false : c.false_description;
        if (t != null || f != null) nq.criteria = { true_description: _txtCriterio(t), false_description: _txtCriterio(f) };
      } else if (q.type === 'choice' && c && typeof c === 'object') {
        nq.criteria = {};
        Object.keys(c).forEach(function (k) { nq.criteria[k] = _txtCriterio(c[k]); });
      } else if (q.type === 'score' && Array.isArray(c)) {
        nq.criteria = c.map(_txtCriterio);
      }
      out[String(id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64)] = nq;
    });
    return out;
  }
  function _semUrl(r) { var o = {}; for (var k in r) if (k !== 'url') o[k] = r[k]; return o; }
  function _entradaGemini(state) { return typeof state === 'string' ? state : JSON.stringify(state); }

  function _reqJev(json, chave) {
    return { url: TYPESAFE_URL, method: 'post', contentType: 'application/json',
             headers: { Authorization: 'Bearer ' + chave, Accept: 'application/json' }, payload: json, muteHttpExceptions: true };
  }
  function _reqGemini(state, questions, chave) {
    var corpo = { model: String(_p('DECISOES_MODELO') || DECISOES_MODELO), input: _entradaGemini(state), questions: questoesGemini(questions) };
    return { url: DECISOES_URL, method: 'post', contentType: 'application/json',
             headers: { 'x-goog-api-key': chave }, payload: JSON.stringify(corpo), muteHttpExceptions: true };
  }
  /** Lê a resposta de um provedor no MESMO formato que o código já consome ({ok, answers, model, usage, ms}). */
  function _ler(res, t0, prov) {
    var code = res.getResponseCode(), txt = res.getContentText();
    if (code < 200 || code >= 300) {
      var msg = txt; try { var j = JSON.parse(txt); if (j.error) msg = j.error.message || JSON.stringify(j.error); } catch (e0) {}
      return { ok: false, erro: prov + ' HTTP ' + code + ': ' + String(msg).substring(0, 200), http: code, ms: Date.now() - t0, provedor: prov };
    }
    var d; try { d = JSON.parse(txt); } catch (eJ) { return { ok: false, erro: prov + ': resposta não-JSON', ms: Date.now() - t0, provedor: prov }; }
    if (prov === 'gemini') {
      var modelo = String(_p('DECISOES_MODELO') || DECISOES_MODELO);
      try { if (typeof GastoIA !== 'undefined') GastoIA.registrar(modelo, { promptTokenCount: (d.usage && d.usage.total_input_tokens) || 0 }, {}); } catch (eG) {}
      return { ok: true, answers: d.answers || {}, model: modelo, usage: d.usage || null, ms: Date.now() - t0, provedor: 'gemini' };
    }
    return { ok: true, answers: d.answers || {}, model: d.model || null, usage: d.usage || null, ms: Date.now() - t0, provedor: 'jev' };
  }

  /** Compara as respostas dos dois provedores pergunta a pergunta. PURA. → {n, iguais, divergentes:[{id, jev, gemini}]}.
   *  Igual = noul do mesmo lado de 0,5 e a menos de 0,25 de distância; choice com a mesma opção; score a menos de 0,5 nível. */
  function comparar(aJ, aG) {
    var out = { n: 0, iguais: 0, divergentes: [] };
    Object.keys(aJ || {}).forEach(function (id) {
      var j = aJ[id], g = (aG || {})[String(id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64)];
      if (!j || !g) return;
      out.n++;
      var igual, vj, vg;
      if (typeof j.noul === 'number' && typeof g.noul === 'number') {
        vj = Math.round(j.noul * 100) / 100; vg = Math.round(g.noul * 100) / 100;
        igual = ((j.noul >= 0.5) === (g.noul >= 0.5)) && Math.abs(j.noul - g.noul) < 0.25;
      } else if (j.choice != null || g.choice != null) {
        vj = j.choice + ' ' + Math.round(Number(j.confidence || 0) * 100) / 100; vg = g.choice + ' ' + Math.round(Number(g.confidence || 0) * 100) / 100;
        igual = j.choice === g.choice;
      } else if (typeof j.score === 'number' && typeof g.score === 'number') {
        vj = Math.round(j.score * 100) / 100; vg = Math.round(g.score * 100) / 100;
        igual = Math.abs(j.score - g.score) < 0.5;
      } else { igual = true; }
      if (igual) out.iguais++; else out.divergentes.push({ id: id, jev: vj, gemini: vg });
    });
    return out;
  }

  /** Soma a sombra do dia na property DECISOES_SOMBRA (sem lock: é estatística, perder uma soma não muda a leitura). */
  function _anotarSombra(cmp, msJ, msG, erroG) {
    try {
      var dia = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
      var st = {}; try { st = JSON.parse(_p('DECISOES_SOMBRA') || '{}') || {}; } catch (e0) { st = {}; }
      if (st.dia !== dia) st = { dia: dia, chamadas: 0, perguntas: 0, iguais: 0, falhasGemini: 0, msJev: 0, msGemini: 0, divergencias: [] };
      st.chamadas++;
      if (erroG) st.falhasGemini++;
      else {
        st.perguntas += cmp.n; st.iguais += cmp.iguais; st.msJev += msJ; st.msGemini += msG;
        cmp.divergentes.slice(0, 3).forEach(function (d) { st.divergencias.unshift(d); });
        st.divergencias = st.divergencias.slice(0, 15);
      }
      PropertiesService.getScriptProperties().setProperty('DECISOES_SOMBRA', JSON.stringify(st));
    } catch (e) {}
  }
  function resumoSombra() {
    var st = {}; try { st = JSON.parse(_p('DECISOES_SOMBRA') || '{}') || {}; } catch (e) {}
    if (!st.dia) return { provedor: provedor(), sombra: null };
    var ok = st.chamadas - st.falhasGemini;
    return { provedor: provedor(), modelo: String(_p('DECISOES_MODELO') || DECISOES_MODELO), dia: st.dia, chamadas: st.chamadas, falhasGemini: st.falhasGemini,
             perguntas: st.perguntas, concordancia: st.perguntas ? Math.round(st.iguais / st.perguntas * 1000) / 10 + '%' : null,
             msMedioJev: ok ? Math.round(st.msJev / ok) : null, msMedioGemini: ok ? Math.round(st.msGemini / ok) : null, divergencias: st.divergencias };
  }

  function _hash(s) {
    var h = 0; s = String(s);
    for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  /** Pergunta ao JEV. `questions` é o mapa {id: {type, instructions, criteria?}} — os IDs são
   *  SÓ para o código (não vão para o modelo), então a pergunta tem que se bastar sozinha.
   *  opts.cacheSeg > 0 memoiza por (state+questions): a mesma pergunta sobre o mesmo estado não
   *  muda de resposta e não vale uma ida à rede.
   *  Retorna SEMPRE um objeto — { ok:false, erro } em vez de lançar. Quem chama decide o fallback,
   *  porque o lado seguro depende do domínio (numa porta de privacidade, falhar é ser discreto). */
  function perguntar(state, questions, opts) {
    opts = opts || {};
    var t0 = Date.now();
    var chave = _chave();
    var prov = provedor();
    var chG = (prov === 'jev') ? '' : _chaveGemini();
    if (prov === 'sombra' && !chave) prov = 'gemini';           // sem JEV, a sombra não tem com quem comparar
    if (prov !== 'jev' && !chG) prov = 'jev';                   // sem chave paga (ou teto do mês): fica o JEV
    if (prov === 'jev' && !chave) return { ok: false, erro: 'TYPESAFE_API_KEY ausente', ms: 0 };
    if (!questions || !Object.keys(questions).length) return { ok: false, erro: 'nenhuma pergunta', ms: 0 };

    var corpo = { state: state, model: String(opts.modelo || TYPESAFE_MODELO), questions: questions };
    var json = JSON.stringify(corpo);

    var ck = null;
    if (opts.cacheSeg > 0) {
      ck = 'ts_' + (prov === 'gemini' ? 'g_' : '') + _hash(json);
      try {
        var hit = CacheService.getScriptCache().get(ck);
        if (hit) { var c = JSON.parse(hit); c.cache = true; c.ms = Date.now() - t0; return c; }
      } catch (eC) { ck = null; }
    }

    var out;
    if (prov === 'gemini') {
      try { out = _ler(UrlFetchApp.fetch(DECISOES_URL, _semUrl(_reqGemini(state, questions, chG))), t0, 'gemini'); }
      catch (eG) { out = { ok: false, erro: 'gemini rede: ' + eG.message, ms: Date.now() - t0 }; }
      // fail-open: o Gemini falhou → o JEV responde como sempre respondeu
      if (!out.ok && chave) {
        var erroG = out.erro;
        try { out = _ler(UrlFetchApp.fetch(TYPESAFE_URL, _semUrl(_reqJev(json, chave))), t0, 'jev'); }
        catch (eJ1) { return { ok: false, erro: 'rede: ' + eJ1.message, ms: Date.now() - t0 }; }
        out.erroGemini = erroG;
      }
    } else if (prov === 'sombra') {
      var rs;
      try { rs = UrlFetchApp.fetchAll([_reqJev(json, chave), _reqGemini(state, questions, chG)]); }
      catch (eS) { return { ok: false, erro: 'rede: ' + eS.message, ms: Date.now() - t0 }; }
      out = _ler(rs[0], t0, 'jev');
      var outG = _ler(rs[1], t0, 'gemini');
      try {
        var cmp = (out.ok && outG.ok) ? comparar(out.answers, outG.answers) : { n: 0, iguais: 0, divergentes: [] };
        _anotarSombra(cmp, out.ms, outG.ms, outG.ok ? null : outG.erro);
        if (typeof Jarvis !== 'undefined' && Jarvis.registrarEvento && (!outG.ok || cmp.divergentes.length)) {
          Jarvis.registrarEvento({ tool: 'decisoes:sombra', ms: out.ms, ok: outG.ok,
            resumo: outG.ok ? (cmp.divergentes.length + '/' + cmp.n + ' divergem: ' + cmp.divergentes.slice(0, 3).map(function (d) { return d.id + ' jev=' + d.jev + ' gem=' + d.gemini; }).join('; ')) : String(outG.erro).slice(0, 160) });
        }
      } catch (eCmp) {}
    } else {
      try { out = _ler(UrlFetchApp.fetch(TYPESAFE_URL, _semUrl(_reqJev(json, chave))), t0, 'jev'); }
      catch (e) { return { ok: false, erro: 'rede: ' + e.message, ms: Date.now() - t0 }; }
    }
    if (!out.ok) return out;
    if (ck) { try { CacheService.getScriptCache().put(ck, JSON.stringify(out), Math.min(opts.cacheSeg, 21600)); } catch (eP) {} }
    return out;
  }

  /** Atalho p/ UMA pergunta noul. Devolve { ok, prob, model, ms, erro }.
   *  prob é a probabilidade de SIM (0..1). Perto de 0,5 = o modelo dá chances parecidas para
   *  sim e não — NÃO significa "intensidade média". Quem chama aplica o limiar. */
  function noul(state, instructions, criteria, opts) {
    var q = { j: { type: 'noul', instructions: instructions } };
    if (criteria) q.j.criteria = criteria;
    var r = perguntar(state, q, opts);
    if (!r.ok) return r;
    var a = r.answers && r.answers.j;
    var prob = (a && typeof a.noul === 'number') ? a.noul : null;
    if (prob === null) return { ok: false, erro: 'resposta sem campo noul', ms: r.ms };
    return { ok: true, prob: prob, model: r.model, usage: r.usage, ms: r.ms, cache: !!r.cache };
  }

  /** "Ele disse SIM, NÃO ou outra coisa à pergunta que acabei de fazer?" — 14/10/2026.
   *  As regex de sim/não (`^sim|pode|certo…`) só pegam o começo da frase: "pode mandar bala", "fechado",
   *  "manda ver", "deixa pra lá", "melhor não", "peraí, o valor é outro" caíam fora e a proposta expirava ou a
   *  frase ia para o modelo. Aqui o JEV julga com a PERGUNTA como contexto.
   *  Devolve { ok, resposta: 'sim'|'nao'|'outra', conf, ms }. `outra` = não respondeu (mudou de assunto, corrigiu
   *  o valor, fez outra pergunta) — quem chama NÃO deve tratar como sim nem como não.
   *  Limiares: SIM é ação (grava dinheiro, envia), exige conf ≥ 0,85; NÃO é seguro (não faz nada), basta 0,70.
   *  Abaixo disso → 'outra'. Propriedades CONFIRMA_JEV_SIM / CONFIRMA_JEV_NAO ajustam. */
  function respostaSimNao(fala, pergunta, opts) {
    opts = opts || {};
    var limS = Number(_p('CONFIRMA_JEV_SIM') || 0.85), limN = Number(_p('CONFIRMA_JEV_NAO') || 0.70);
    if (!isFinite(limS) || limS <= 0 || limS >= 1) limS = 0.85;
    if (!isFinite(limN) || limN <= 0 || limN >= 1) limN = 0.70;
    var r = perguntar({ pergunta_do_assistente: String(pergunta || '').slice(0, 400), resposta_do_dono: String(fala || '').slice(0, 300) }, {
      resp: {
        type: 'choice',
        instructions: 'O assistente pessoal fez uma pergunta de confirmação ao dono, que respondeu em voz. Como a resposta deve ser entendida? ' +
                      'Na dúvida escolha "outra": é melhor não agir do que agir errado.',
        criteria: {
          sim:   { what: 'Aceita / autoriza claramente o que foi proposto.', examples: ['sim', 'pode mandar bala', 'fechado', 'manda ver', 'isso mesmo, pode gravar', 'tá certo'] },
          nao:   { what: 'Recusa / cancela / desiste do que foi proposto.', examples: ['não', 'melhor não', 'deixa pra lá', 'esquece isso', 'não precisa', 'cancela'] },
          outra: { what: 'Não é uma resposta à pergunta: mudou de assunto, fez outro pedido ou outra pergunta, corrigiu um dado ("o valor é outro", "na verdade foi 50"), ou está em dúvida.',
                   examples: ['que horas são', 'peraí, o valor é outro', 'na verdade foi no débito', 'quanto eu tenho livre', 'hum, não sei'] }
        }
      }
    }, { cacheSeg: opts.cacheSeg || 0 });
    if (!r.ok) return { ok: false, erro: r.erro, ms: r.ms };
    var a = r.answers && r.answers.resp;
    if (!a || !a.choice) return { ok: false, erro: 'resposta sem choice', ms: r.ms };
    var conf = (typeof a.confidence === 'number') ? a.confidence : 0;
    var resposta = 'outra';
    if (a.choice === 'sim' && conf >= limS) resposta = 'sim';
    else if (a.choice === 'nao' && conf >= limN) resposta = 'nao';
    return { ok: true, resposta: resposta, bruta: a.choice, conf: conf, ms: r.ms };
  }

  /** Voto sobre o insight que o Jarvis acabou de falar: 'up' | 'down' | null (null = não era um voto, ou JEV fora do ar).
   *  A regex do voto só tem as palavras da lista ("gostei", "ruim"); "foi bem legal essa dica", "já sabia disso", "não ajudou em
   *  nada" passavam. O voto mexe em pesos limitados (0,25–3×) e se recupera, então o limiar é 0,80 e não 0,85. CONFIRMA_JEV=nao desliga. */
  function votoFeedback(fala) {
    if (!temChave() || String(_p('CONFIRMA_JEV') || 'sim').toLowerCase() === 'nao') return null;
    var r = perguntar({ resposta_do_dono: String(fala || '').slice(0, 300) }, {
      voto: {
        type: 'choice',
        instructions: 'O assistente pessoal acabou de falar uma ideia ou dica ao dono, que respondeu em voz. A resposta é uma AVALIAÇÃO dessa ideia? Se não for claramente uma avaliação, escolha "nenhum".',
        criteria: {
          up:     { what: 'Gostou, achou útil, interessante ou quer mais assim.', examples: ['foi bem legal essa dica', 'gostei, manda mais disso', 'boa ideia'] },
          down:   { what: 'Não gostou, achou inútil, óbvio, repetido ou irrelevante.', examples: ['não ajudou em nada', 'já sabia disso', 'isso não me interessa'] },
          nenhum: { what: 'Não é uma avaliação: outro pedido, pergunta, comando ou conversa.', examples: ['que horas são', 'toca uma música', 'bom dia', 'quanto eu tenho livre'] }
        }
      }
    }, {});
    var a = r.ok && r.answers && r.answers.voto;
    if (!a || (a.choice !== 'up' && a.choice !== 'down') || !(a.confidence >= 0.80)) return null;
    return a.choice;
  }

  return { perguntar: perguntar, noul: noul, respostaSimNao: respostaSimNao, votoFeedback: votoFeedback, temChave: temChave, URL: TYPESAFE_URL,
           provedor: provedor, forcar: forcar, questoesGemini: questoesGemini, comparar: comparar, resumoSombra: resumoSombra };
})();

/** Configura a chave da API. A chave fica SÓ nas Script Properties, nunca no código.
 *
 * ATENÇÃO — o botão "Executar" do editor NÃO passa argumentos: rodar `configurarTypeSafe` pelo
 * menu cai sempre neste erro. A saída certa é uma função-ponte TEMPORÁRIA (ver instrucoesTypeSafe),
 * que você apaga logo depois. NÃO cole a chave dentro deste arquivo para contornar: aconteceu em
 * 21/09, a chave foi parar no corpo desta mensagem de erro e só não vazou para o git porque o
 * `clasp push` seguinte sobrescreveu o arquivo por acaso. */
function configurarTypeSafe(args) {
  var k = (args && (args.chave || args.key || args)) ? String(args.chave || args.key || args).trim() : '';
  if (!k) return { ok: false, erro: 'Sem argumento. O editor não passa args pelo botão Executar — rode instrucoesTypeSafe() para ver como fazer. NÃO cole a chave neste arquivo.' };
  if (k.indexOf('...') !== -1 || k.length < 20) return { ok: false, erro: 'Isso não parece uma chave.' };
  PropertiesService.getScriptProperties().setProperty('TYPESAFE_API_KEY', k);
  return { ok: true, configurado: true, tamanho: k.length, proximoPasso: 'Rode diagTypeSafe() para confirmar.' };
}
/** Imprime o passo a passo de como gravar a chave sem deixá-la no código. */
function instrucoesTypeSafe() {
  var txt = [
    '1. Crie uma função TEMPORÁRIA em qualquer arquivo .gs:',
    '',
    '     function _bootTypeSafe() {',
    '       return configurarTypeSafe({ chave: "COLE_A_CHAVE_AQUI" });',
    '     }',
    '',
    '2. Selecione _bootTypeSafe no menu e clique em Executar.',
    '3. Rode diagTypeSafe() — deve voltar ok:true com o nome do modelo.',
    '4. APAGUE a função _bootTypeSafe. A chave já está nas Script Properties;',
    '   deixá-la no código é o que o projeto inteiro evita.',
    '',
    'Chave gravada agora? ' + (String(PropertiesService.getScriptProperties().getProperty('TYPESAFE_API_KEY') || '') ? 'SIM' : 'NÃO')
  ].join('\n');
  Logger.log(txt);
  return txt;
}

/** DIAGNÓSTICO: a API responde? Usa uma pergunta trivial de ida-e-volta (custo mínimo). */
function diagTypeSafe(args) {
  args = args || {};
  if (!TypeSafe.temChave()) return { ok: false, erro: 'TYPESAFE_API_KEY não configurada. Rode configurarTypeSafe({chave:"..."}).' };
  var r = TypeSafe.noul(
    String(args.texto || 'Socorro! Meus pagamentos estão falhando há 3 dias.'),
    'A mensagem transmite urgência?'
  );
  return { ok: r.ok, prob: r.prob, model: r.model, ms: r.ms, usage: r.usage, erro: r.erro || null };
}
