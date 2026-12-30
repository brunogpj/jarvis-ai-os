/**
 * ChatEscrito.js — o que muda quando o dono ESCREVE no Chat do app, em vez de falar.
 *
 * Até 29/12 a mensagem digitada seguia a receita da voz: 4 mensagens de histórico, 2 horas de memória, "2 a 4 frases" e o texto
 * achatado para ser falado (sem linhas nem listas). Fazia sentido para ouvir, não para ler, e era boa parte da sensação de
 * "ele não lembra do que a gente conversou". A cadeia de rotas fixas continua a mesma; só mudam memória, instrução e formato.
 * O app já marca a mensagem digitada com `cartoes:true`; a falada não tem a marca. CHAT_ESCRITO=nao volta ao jeito antigo.
 */
var ChatEscrito = (function () {
  var MAX_MSGS = 24, JANELA_MS = 3 * 24 * 3600 * 1000, MAX_MSG = 1500, MAX_TOTAL = 16000, MAX_RESPOSTA = 8000;

  function ativo(corpo) {
    if (!corpo || corpo.cartoes !== true || corpo.economico === true) return false;
    try { return String(PropertiesService.getScriptProperties().getProperty('CHAT_ESCRITO') || 'sim').toLowerCase() !== 'nao'; } catch (e) { return true; }
  }

  /** msgs: [{role, text, ts}] em qualquer ordem → {historico, ultimaTs}. Consulta à caderneta sai inteira (a pergunta também),
   *  senão o modelo vê uma pergunta sem resposta e tenta respondê-la com número inventado. */
  function historico(msgs, agora) {
    var l = (msgs || []).filter(function (m) { return m && m.text && agora - Number(m.ts || 0) <= JANELA_MS; })
      .sort(function (a, b) { return a.ts - b.ts; });
    var oculta = function (m) { return m && m.role !== 'user' && /^(\[|⚠️)/.test(String(m.text)); };
    l = l.filter(function (m, i) { return !/^(\[|⚠️)/.test(String(m.text)) && !(m.role === 'user' && oculta(l[i + 1])); }).slice(-MAX_MSGS);
    var total = 0, r = [];
    for (var i = l.length - 1; i >= 0; i--) {   // do mais novo para o mais velho: o que estoura o teto é o antigo
      var t = String(l[i].text); if (t.length > MAX_MSG) t = t.substring(0, MAX_MSG) + '…';
      total += t.length; if (total > MAX_TOTAL) break;
      r.unshift({ role: l[i].role, text: t });
    }
    while (r.length && r[0].role !== 'user') r.shift();
    return { historico: r, ultimaTs: r.length ? Number(l[l.length - 1].ts) : 0 };
  }

  function _haQuanto(ms) {
    var h = ms / 3600000;
    if (h < 2) return '';
    if (h < 36) return 'A última mensagem foi há cerca de ' + Math.round(h) + ' horas. ';
    return 'A última mensagem foi há ' + Math.round(h / 24) + ' dias. ';
  }

  /** O bloco começa em "\n\n[" de propósito: o filtro de ferramentas do Jarvis julga só o que vem antes dele. */
  function instrucao(msg, contexto, ultimaTs, agora) {
    return msg + (contexto || '') + '\n\n[Conversa escrita no Chat do app: ele vai LER a resposta. ' + (ultimaTs ? _haQuanto(agora - ultimaTs) : '') +
      'Responda por completo, no tamanho que o pedido merece: curto para o que é simples; desenvolvido, com motivos, exemplos e próximos passos, quando ele pede ideia, explicação, plano ou opinião. ' +
      'Converse como quem o conhece: use o perfil e o que já foi dito quando ajudar, sem listar os gostos dele nem forçar o assunto. Dê a sua recomendação em vez de só enumerar opções. ' +
      'Texto simples, em parágrafos curtos; use "- " para listas e nada de tabela, título ou negrito.\n' +
      'O histórico serve para entender a que ele se refere ("isso", "a segunda opção", "e amanhã?"). As ações de mensagens anteriores JÁ FORAM feitas: não as repita. Se ele mudou de assunto, siga o novo. Saldo, agenda, tarefa e e-mail de mensagens antigas podem ter mudado: consulte de novo.\n' +
      'Para agir no celular (abrir app, tocar, navegar, pesquisar em um app), chame controlarDispositivo nesta resposta; nunca diga que fez algo sem ter chamado a ferramenta. ' +
      'Só fale de bateria, Wi-Fi ou modo de som se ele perguntar.]' +
      '\n\nPEDIDO ATUAL: "' + String(msg).replace(/"/g, "'") + '"';
  }

  /** O balão do app é texto puro: tira a marcação e mantém linhas, listas e links. */
  function limpar(t) {
    t = String(t || '').replace(/\n\s*SUGEST(?:Õ|O)ES:.*$/i, '').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)')
      .replace(/^#{1,6}\s+/gm, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^(\s*)[*•]\s+/gm, '$1- ').replace(/`{1,3}/g, '')
      .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return t.length > MAX_RESPOSTA ? t.substring(0, MAX_RESPOSTA - 1) + '…' : t;
  }

  return { ativo: ativo, historico: historico, instrucao: instrucao, limpar: limpar, LER: 40 };
})();
