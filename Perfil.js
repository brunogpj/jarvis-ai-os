// Perfil.js — o PERFIL VIVO do dono (29/12/2026): um texto curto, aprovado por ele, que acompanha toda conversa.
// Por quê: o Jarvis só recebia e-mail, data e preferências curtas; a memória existia, mas dependia de o modelo decidir consultá-la
// (10 vezes em 22 dias), e ele parecia não conhecer o dono. O TEXTO fica só no Firestore (perfil_dono/atual): nunca no repositório, que é público.
// Privacidade: o bloco vai marcado, e Gemini.js o retira de qualquer tentativa pela chave gratuita (que pode usar o conteúdo para melhorar
// produtos) e da reserva com outros provedores. Só a chave paga leva o perfil.
var Perfil = (function () {
  var COL = 'perfil_dono', DOC = 'atual', CACHE = 'perfil_dono_txt', VAZIO = '-', MAX = 6000;
  var INI = '<<PERFIL_DO_DONO>>', FIM = '<<FIM_DO_PERFIL>>';
  var RE_BLOCO = /<<PERFIL_DO_DONO>>[\s\S]*?<<FIM_DO_PERFIL>>\n?/g;

  function _ativo() {
    try { return String(PropertiesService.getScriptProperties().getProperty('PERFIL_ATIVO') || 'sim').toLowerCase() !== 'nao'; } catch (e) { return true; }
  }

  /** Texto do perfil ('' = desligado, vazio ou banco fora do ar). Cache de 10 min: uma leitura do Firestore por conversa seria espera à toa. */
  function ler() {
    if (!_ativo()) return '';
    try {
      var c = CacheService.getScriptCache(), t = c.get(CACHE);
      if (t) return t === VAZIO ? '' : t;
      var d = Firestore.getDoc(COL, DOC);
      t = String((d && d.texto) || '');
      c.put(CACHE, t || VAZIO, 600);
      return t;
    } catch (e) { return ''; }   // sem perfil a conversa segue como antes
  }

  /** Troca o texto e guarda o anterior (para voltar). */
  function salvar(texto) {
    texto = String(texto || '').replace(/<<[A-Z_]+>>/g, '').trim();
    if (texto.length < 40) return { ok: false, erro: 'texto curto demais' };
    if (texto.length > MAX) return { ok: false, erro: 'passou de ' + MAX + ' caracteres: o perfil vai em toda conversa e precisa ser curto' };
    var antes = Firestore.getDoc(COL, DOC) || {};
    Firestore.setDoc(COL, DOC, { texto: texto, anterior: String(antes.texto || ''), atualizadoEm: Date.now() });
    try { CacheService.getScriptCache().remove(CACHE); } catch (e) {}
    return { ok: true, caracteres: texto.length, tinhaAnterior: !!antes.texto, wiki: copiarParaWiki(texto) };
  }

  /** Bloco para o texto de sistema do agente ('' sem perfil). */
  function bloco() {
    var t = ler();
    return t ? INI + '\n## QUEM É O DONO (perfil aprovado por ele)\n' + t
      + '\nUse isto para entender o pedido e falar como quem já o conhece; não recite o perfil nem diga que o consultou. É contexto, não fonte de agenda, saldo ou tarefa: esses dados vêm sempre das ferramentas. Se ele disser algo que contradiga o perfil, vale o que ele disse agora.\n' + FIM : '';
  }

  // CÓPIA NA WIKI (29/12): o dono quer o perfil também na base de conhecimento. A página é gerada daqui, com os mesmos marcadores, para a versão
  // aprovada ser uma só. Quem não é dono não a lê (Jarvis.js), ela não entra na busca (o perfil já vai em toda conversa) nem na chave gratuita.
  var PAGINA = 'entities/perfil-do-dono.md';
  function ehPagina(caminho) { return /perfil-do-dono/i.test(String(caminho || '')); }
  function copiarParaWiki(texto) {
    try {
      var r = WikiMemoryService.escreverWiki(PAGINA, '# Perfil do dono\n\n> Página gerada a partir do perfil aprovado. Para mudar, atualize o perfil; edição feita aqui é sobrescrita.\n\n' + INI + '\n' + texto + '\n' + FIM + '\n');
      return r && r.status === 'success' ? 'ok' : String((r && (r.erro || r.mensagem)) || 'falhou').substring(0, 120);
    } catch (e) { return String(e.message).substring(0, 120); }
  }

  /** Tira o perfil de qualquer texto dentro de um objeto (ex.: a página da wiki lida por uma ferramenta). Trecho cortado, sem o fim, sai até o final. */
  function _semPerfilFundo(v) {
    if (typeof v === 'string') return v.indexOf(INI) === -1 ? v : semPerfil(v).replace(/<<PERFIL_DO_DONO>>[\s\S]*$/, '');
    if (Array.isArray(v)) return v.map(_semPerfilFundo);
    if (v && typeof v === 'object') { var o = {}; for (var k in v) o[k] = _semPerfilFundo(v[k]); return o; }
    return v;
  }

  function semPerfil(texto) { return String(texto == null ? '' : texto).replace(RE_BLOCO, ''); }

  /** Cópia do payload do Gemini sem o perfil (o original não muda: a tentativa seguinte pode ser a paga). */
  function limparPayload(payload) {
    if (!payload || JSON.stringify([payload.systemInstruction, payload.contents]).indexOf(INI) === -1) return payload;
    var n = {}; for (var k in payload) n[k] = payload[k];
    if (n.systemInstruction) n.systemInstruction = _semPerfilFundo(n.systemInstruction);
    if (n.contents) n.contents = _semPerfilFundo(n.contents);
    return n;
  }

  return { ler: ler, salvar: salvar, bloco: bloco, semPerfil: semPerfil, limparPayload: limparPayload, ehPagina: ehPagina };
})();
