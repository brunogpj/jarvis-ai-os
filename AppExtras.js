// ===================================================================================
// AppExtras.js — o que o app Android 0.25 pede ao servidor (29/12/2026):
//  · COMPROVANTE lido pela câmera: o celular faz o OCR e manda só o TEXTO; aqui o código (sem modelo) acha valor, data e
//    quem pagou a quem, e diz se é gasto ou receita. Só o TOQUE do dono registra, e o "desfaz" vale igual ao da voz.
//  · ESTÚDIO: imagem pelo Gemini, com o preço ANTES. O /exec perde respostas depois de já ter executado; por isso cada
//    pedido tem um `rid` e a imagem fica no Drive: repetir o pedido devolve a mesma, sem pagar de novo.
//  · GOSTOS: temas do radar de jogos e artistas. São do dono, ficam em Script Property e nunca no repositório.
// ===================================================================================

var AppExtras = (function () {
  'use strict';

  var TZ = 'America/Sao_Paulo';
  function _p(k) { return PropertiesService.getScriptProperties().getProperty(k); }
  function _evento(tool, ok, resumo, ms) { try { Jarvis.registrarEvento({ tool: tool, ok: ok, ms: ms || 0, resumo: resumo }); } catch (e) {} }
  function _plano(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  // ---------------------------------------------------------------- comprovante
  var CATEGORIAS = ['Mercado', 'Alimentação', 'Transporte', 'Saúde', 'Lazer', 'Compras', 'Casa', 'Educação', 'Trabalho', 'Outros'];
  var _PAGOU = /^(origem|de|pagador|quem pagou|dados d[eo] (quem pagou|pagador)|remetente|quem enviou|conta de origem|enviado por)\b\s*:?\s*/;
  var _RECEBEU = /^(destino|para|recebedor|quem recebeu|dados d[eo] (quem recebeu|recebedor)|favorecido|destinatario|beneficiario|quem vai receber|conta de destino|estabelecimento)\b\s*:?\s*/;
  var _ROTULO = /^(nome|cpf|cnpj|cpf\/cnpj|instituicao|agencia|conta|chave|banco|tipo|valor|data|id|codigo|autenticacao|numero|horario|hora|descricao|mensagem)\b/;

  /** Um nome de pessoa ou empresa: letras, sem "R$", sem data e sem ser outro rótulo do comprovante. */
  function _nome(l) {
    var t = String(l || '').replace(/^nome\s*:?\s*/i, '').replace(/\s{2,}/g, ' ').trim(), n = _plano(t);
    if (t.length < 3 || t.length > 70 || /r\$|\d{2}\/\d{2}|\d{4,}|\*{2,}/i.test(t) || !/[a-z]{3}/.test(n)) return '';
    return (_ROTULO.test(n) || _PAGOU.test(n + ' ') || _RECEBEU.test(n + ' ')) ? '' : t;
  }
  /** Razão social comprida quebra em várias linhas, todas em MAIÚSCULAS: junta as seguintes até o próximo rótulo. */
  function _inteiro(linhas, i, nome) {
    if (nome !== nome.toUpperCase()) return nome;
    for (var j = i + 1; j <= i + 3 && j < linhas.length; j++) {
      var p = _nome(linhas[j]);
      if (!p || p !== p.toUpperCase()) break;
      nome += ' ' + p;
    }
    return nome;
  }
  /** Até 45 letras, sem cortar palavra nem terminar em "de". */
  function _curto(n) {
    if (n.length > 45) n = n.substring(0, 46).replace(/\s+\S*$/, '');
    return n.replace(/(\s+(d[aeo]s?|e|em|por|para))+$/i, '');
  }
  /** O nome que segue o rótulo, na mesma linha ou nas três de baixo (o OCR separa rótulo e valor). */
  function _depoisDe(linhas, re) {
    for (var i = 0; i < linhas.length; i++) {
      var n = _plano(linhas[i]).trim(), m = n.match(re);
      if (!m) continue;
      var resto = linhas[i].trim().substring(m[0].length), achado = /^[a-zà-ÿ]/.test(resto) ? '' : _nome(resto);   // "Para sua segurança…" não é nome
      if (achado) return _inteiro(linhas, i, achado);
      if (resto.replace(/[^A-Za-zÀ-ÿ]/g, '').length > 2) continue;         // "Para sua segurança…" não é o rótulo "Para"
      for (var j = i + 1; j <= i + 3 && j < linhas.length; j++) {
        var nj = _plano(linhas[j]).trim();
        if (_PAGOU.test(nj + ' ') || _RECEBEU.test(nj + ' ')) break;
        achado = _nome(linhas[j]);
        if (achado) return _inteiro(linhas, j, achado);
      }
    }
    return '';
  }

  /** PURA (fora o nome do dono). → {ok, valor, data, sentido: 'gasto'|'receita'|'proprio'|'duvida', nome, meio, categoria, chave} */
  function lerComprovante(texto) {
    var t = String(texto || '').substring(0, 6000), linhas = t.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    // A tela do Swile traz SALDO, não pagamento: em 30/12 ela foi registrada como receita e inflou o livre. A recarga tem o caminho dela.
    var nt = _plano(t);
    if (/swile|refeicao e alimentacao/.test(nt) && !/comprovante|compra (aprovada|realizada)|pagamento (aprovado|realizado|efetuado)/.test(nt))
      return { ok: false, mensagem: 'Isso parece a tela do Swile, não um comprovante. Recarga não é receita: escreva no Chat, por exemplo, "caiu 1000 no voucher e 200 na mobilidade", e responda sim.' };
    var c = Financas.lerComprovante('Comprovante ' + t.replace(/R\$\s*\n\s*/g, 'R$ ')
      .replace(/\b(\d{1,2})[ .]+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*[ .,]+(\d{4})\b/gi, '$1/$2/$3'));   // "03 DEZ 2026"
    if (!c) return { ok: false, mensagem: 'Não achei um valor em reais nesse comprovante. Tente uma foto mais reta e com mais luz.' };
    if (c.erro) return { ok: false, mensagem: c.erro };
    if (c.valor > 20000) return { ok: false, mensagem: 'Esse valor passa de vinte mil reais, o limite do Jarvis. Registre direto na caderneta.' };
    var pagou = _depoisDe(linhas, _PAGOU), recebeu = _depoisDe(linhas, _RECEBEU), n = _plano(t).replace(/\s+/g, ' ');
    var euPaguei = !!pagou && Financas.ehDoDono(pagou), euRecebi = !!recebeu && Financas.ehDoDono(recebeu), sentido;
    if (euPaguei && euRecebi) sentido = 'proprio';
    else if (euPaguei) sentido = 'gasto';
    else if (euRecebi) sentido = 'receita';
    else if (/pix recebido|voce recebeu|transferencia recebida|recebemos/.test(n)) sentido = 'receita';
    else if (/pix enviado|voce (enviou|pagou|transferiu)|pagamento (aprovado|realizado|efetuado)|compra aprovada|via (do )?(cliente|estabelecimento)|\b(debito|credito)\b/.test(n)) sentido = 'gasto';
    else sentido = 'duvida';
    var todo = sentido === 'receita' ? pagou : (recebeu || c.descricao || ''), nome = Financas.nomeCurto(_curto(todo));
    var e2e = t.replace(/\s/g, '').match(/E\d{20}[A-Za-z0-9]{11}/), dia = Utilities.formatDate(new Date(Date.now() - c.dias * 86400000), TZ, 'yyyy-MM-dd');
    var hora = (t.match(/\b([01]\d|2[0-3])[:h]([0-5]\d)\b/) || [''])[0];
    return { ok: true, valor: c.valor, data: dia, sentido: sentido, nome: nome, meio: c.meio || 'Pix / débito',
             categoria: sentido === 'receita' ? 'Outros' : (todo ? Financas.categoriaDe(todo) : 'Outros'),
             chave: _chave(e2e ? e2e[0] : [c.valor, dia, hora, _plano(nome)].join('|')) };
  }
  function _chave(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)).replace(/[^A-Za-z0-9]/g, '').substring(0, 20); }

  /** Já existe lançamento de mesmo valor perto dessa data? → frase, '' (não) ou null (a caderneta não respondeu). */
  function _igual(receita, valor, data) {
    if (receita) return Financas.receitaRecente(valor) ? 'O Jarvis já registrou uma receita desse mesmo valor nos últimos dias.' : '';
    var d = new Date(data + 'T12:00:00Z').getTime(), dia = function (n) { return new Date(d + n * 86400000).toISOString().substring(0, 10); };
    var l = Financas.lancamentos(dia(-1), dia(1));
    if (!l.ok) return null;
    var x = l.despesas.filter(function (g) { return Math.abs(Number(g.valor) - valor) < 0.005; })[0];
    return x ? 'Já existe um gasto desse valor: ' + (x.descricao || 'sem nome') + ', em ' + String(x.data).substring(8, 10) + '/' + String(x.data).substring(5, 7) + '.' : '';
  }

  function _registrar(b) {
    var valor = Math.round(Number(b.valor) * 100) / 100, data = String(b.data || ''), chave = String(b.chave || '');
    var nome = String(b.nome || '').replace(/\s+/g, ' ').trim().substring(0, 60), receita = b.sentido === 'receita';
    if (!(valor > 0 && valor <= 20000) || !/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^[A-Za-z0-9]{12,40}$/.test(chave) || (!receita && b.sentido !== 'gasto')) return { ok: false, mensagem: 'Faltam dados para registrar.' };
    if (b.confirmado !== true) {
      // A notificação do banco costuma já ter registrado o mesmo Pix: um segundo lançamento contaria duas vezes.
      var igual = _igual(receita, valor, data);
      if (igual === null) return { ok: false, mensagem: 'A caderneta não respondeu. Não gravei nada; tente de novo daqui a pouco.' };
      if (igual) return { ok: false, repetido: true, mensagem: igual + ' Registrar mesmo assim?' };
    }
    var r;
    if (receita) r = Financas.registrarReceita({ origem: 'vz', chave: chave, data: data, valor: valor, categoria: 'Outros', descricao: nome || 'Receita extra' });
    else r = Financas.registrarGasto({ origem: 'vz', chave: chave, data: data, valor: valor, meio: b.meio === 'Cartão de crédito' ? b.meio : 'Pix / débito', categoria: CATEGORIAS.indexOf(b.categoria) >= 0 ? b.categoria : (nome ? Financas.categoriaDe(nome) : 'Outros'), descricao: nome || 'Comprovante' });
    if (!r.ok) return { ok: false, mensagem: 'A caderneta não aceitou agora. Não gravei nada; tente de novo daqui a pouco.' };
    if (r.criado === false) return { ok: true, mensagem: 'Esse comprovante já estava na caderneta. Não dupliquei.' };
    Financas.guardarDesfazer(receita ? { tipo: 'receita', chave: chave, valor: valor, descricao: nome || 'Receita extra' } : { tipo: 'gasto', via: 'vz', chave: chave, valor: valor, descricao: nome });
    return { ok: true, criado: true, mensagem: (receita ? 'Receita registrada' : 'Gasto registrado') + ' na caderneta. Para tirar, use Desfazer na aba Hoje.' };
  }

  function documento(b) {
    var lock, r;
    try {
      if (b.op === 'ler') {
        r = lerComprovante(b.texto);
        // avisa ANTES do toque: a notificação do banco costuma já ter lançado o mesmo pagamento
        if (r.ok && (r.sentido === 'gasto' || r.sentido === 'receita')) r.aviso = _igual(r.sentido === 'receita', r.valor, r.data) || '';
        _evento('app:comprovante', r.ok, r.ok ? 'lido · ' + r.sentido + (r.aviso ? ' · já existe' : '') : 'não lido'); return r;
      }
      if (b.op !== 'registrar') return { ok: false, mensagem: 'Pedido desconhecido.' };
      lock = LockService.getScriptLock();
      if (!lock.tryLock(15000)) { lock = null; return { ok: false, mensagem: 'O Jarvis está ocupado. Toque de novo em instantes.' }; }
      r = _registrar(b); _evento('app:comprovante', r.ok, r.criado ? 'registrado · ' + b.sentido : (r.repetido ? 'valor repetido, perguntei' : 'não registrado'));
      return r;
    } catch (e) { _evento('app:comprovante', false, String(e.message).substring(0, 100)); return { ok: false, mensagem: b.op === 'registrar' ? 'Algo falhou no meio do registro. Confira a caderneta antes de tentar de novo.' : 'Não consegui ler agora. Tente de novo.' }; }
    finally { if (lock) lock.releaseLock(); }
  }

  // ---------------------------------------------------------------- estúdio
  // tokens de uma imagem de 1K na saída, medidos em 18/12/2026 (R$ 0,19 e R$ 0,25 com o dólar a 5,70)
  var QUALIDADES = { rapida: { modelo: 'gemini-3.1-flash-lite-image', usd: 0.0336 }, capricho: { modelo: 'gemini-nano-banana-3', usd: 0.0440 } };
  function precos() {
    var o = {}, g = GastoIA.estado();
    Object.keys(QUALIDADES).forEach(function (k) { o[k] = Math.round(QUALIDADES[k].usd * GastoIA.cambio() * 100) / 100; });
    return { ok: true, precos: o, gastoBRL: g.gastoBRL, tetoBRL: g.tetoBRL };
  }
  function _pasta() {
    var id = _p('ESTUDIO_PASTA_ID');
    if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
    var n = DriveApp.createFolder('Jarvis Estúdio');
    PropertiesService.getScriptProperties().setProperty('ESTUDIO_PASTA_ID', n.getId());
    return n;
  }
  function _doDrive(id) { var b = DriveApp.getFileById(id).getBlob(); return { ok: true, base64: Utilities.base64Encode(b.getBytes()), mime: b.getContentType() }; }

  function imagem(b) {
    if (b.op === 'precos') return precos();
    var rid = String(b.rid || ''), pedido = String(b.pedido || '').trim().substring(0, 1500), q = QUALIDADES[b.qualidade] || QUALIDADES.rapida;
    if (!/^\d{10,16}$/.test(rid) || pedido.length < 3) return { ok: false, mensagem: 'Descreva a imagem que você quer.' };
    var cache = CacheService.getScriptCache(), ch = 'estudio_' + rid, antes = cache.get(ch);
    if (antes === 'andando') return { ok: false, andando: true, mensagem: 'A imagem ainda está sendo feita.' };
    if (antes) return antes.indexOf('erro:') === 0 ? { ok: false, mensagem: antes.substring(5) } : _doDrive(antes);
    if (GastoIA.esgotado()) return { ok: false, mensagem: 'O gasto de IA do mês chegou ao teto. O Estúdio volta quando o mês virar.' };
    cache.put(ch, 'andando', 300);
    var t0 = Date.now(), g0 = GastoIA.estado().gastoBRL;
    try {
      var o = { model: q.modelo, aspecto: /^(1:1|9:16|16:9|3:4|4:3)$/.test(String(b.aspecto)) ? b.aspecto : '1:1' };
      if (b.base && /^[A-Za-z0-9+/=]{100,4000000}$/.test(String(b.base))) o.imagens = [{ data: b.base, mimeType: 'image/jpeg' }];
      var im = Gemini.gerarImagem(pedido, o);
      var ext = /jpe?g/.test(im.mimeType) ? 'jpg' : 'png';
      var arq = _pasta().createFile(Utilities.newBlob(Utilities.base64Decode(im.base64), im.mimeType, 'estudio-' + Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd-HHmmss') + '.' + ext));
      cache.put(ch, arq.getId(), 21600);
      _evento('app:estudio', true, q.modelo, Date.now() - t0);
      return { ok: true, base64: im.base64, mime: im.mimeType, custoBRL: Math.round((GastoIA.estado().gastoBRL - g0) * 100) / 100 };
    } catch (e) {
      var teto = /429|spending|quota|exhausted/i.test(e.message);
      var m = teto ? 'O Google recusou a chave paga agora (limite de gasto ou de uso). Nada foi gerado.' : 'O Gemini não gerou essa imagem. Tente descrever de outro jeito.';
      cache.put(ch, 'erro:' + m, 300);
      _evento('app:estudio', false, String(e.message).substring(0, 140), Date.now() - t0);
      return { ok: false, mensagem: m };
    }
  }

  // ---------------------------------------------------------------- gostos
  function _lista(l, max) { return (Array.isArray(l) ? l : []).map(function (x) { return String(x || '').replace(/\s+/g, ' ').trim().substring(0, 80); }).filter(Boolean).slice(0, max); }
  function gostos() { var g = {}; try { g = JSON.parse(_p('GOSTOS_APP') || '{}'); } catch (e) {} return { ok: true, jogos: _lista(g.jogos, 12), musicas: _lista(g.musicas, 40) }; }
  function gravarGostos(v) {
    var g = { jogos: _lista(v && v.jogos, 12), musicas: _lista(v && v.musicas, 40) };
    PropertiesService.getScriptProperties().setProperty('GOSTOS_APP', JSON.stringify(g));
    return { ok: true, jogos: g.jogos.length, musicas: g.musicas.length };
  }

  /** A rota do Code.js já conferiu o token do app. */
  function rota(b) {
    if (b.action === 'android_documento') return documento(b);
    if (b.action === 'android_imagem') return imagem(b);
    return gostos();
  }

  return { rota: rota, lerComprovante: lerComprovante, documento: documento, imagem: imagem, gostos: gostos, gravarGostos: gravarGostos };
})();
