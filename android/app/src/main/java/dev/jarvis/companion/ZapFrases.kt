package dev.jarvis.companion

/**
 * Entende os pedidos de WhatsApp falados ou digitados (0.21). Só texto, sem Android, para ter teste no computador.
 * Na dúvida devolve null e o pedido segue ao servidor como sempre: melhor não reconhecer do que mandar mensagem errada.
 */
object ZapFrases {
    sealed class Pedido {
        object Quem : Pedido()
        /** `explicito`: a frase cita WhatsApp, conversa, grupo ou mensagens; sem isso só vale se `nome` for uma conversa liberada. */
        data class Resumir(val nome: String, val explicito: Boolean) : Pedido()
        data class Enviar(val nome: String, val texto: String, val explicito: Boolean) : Pedido()
    }

    private const val COM = "áàâãäéèêëíìîïóòôõöúùûüçñ"
    private const val SEM = "aaaaaeeeeiiiiooooouuuucn"
    /** Minúsculas sem acento, letra por letra: o tamanho não muda, então a posição achada aqui vale no texto original. */
    fun plano(s: String): String {
        val sb = StringBuilder(s.length)
        for (c in s) { val m = c.lowercaseChar(); val i = COM.indexOf(m); sb.append(if (i >= 0) SEM[i] else m) }
        return sb.toString()
    }
    fun palavras(s: String): List<String> = plano(s).split(Regex("[^a-z0-9]+")).filter { it.isNotEmpty() }

    private val ENVIAR = Regex("^(jarvis[, ]+)?(por favor[, ]+)?(responde|responda|responder|diz|diga|fala|fale|avisa|avise|manda|mande|mandar|envia|envie|enviar)( (uma |um )?(mensagem|msg|whatsapp|whats|zap))?( (no|pelo) (whatsapp|whats|zap))? (para o grupo|pro grupo|no grupo|ao grupo|para a|para o|para|pra|pro|ao|a|o) (da |do |de )?")
    private val INVERTIDO = Regex("^(manda|mande|envia|envie|diz|diga) (.+) (para a|para o|para|pra|pro) ([^,:]+) (no|pelo) (whatsapp|whats|zap)$")
    // " e diga que " antes de " e diga ": no empate de posição vale a primeira da lista
    private val E_DIGA = listOf("diga", "diz", "fala", "fale", "avisa", "avise").flatMap { listOf(" e $it que ", " e $it: ", " e $it ") }
    private val MARCAS = E_DIGA + listOf(" dizendo que ", " falando que ", " avisando que ", " dizendo ", " que ", ": ", ", ")
    private val RESUMIR = Regex("^(jarvis[, ]+)?(por favor[, ]+)?(resume|resuma|resumir|le|leia|ler|mostra|mostre|o que (falaram|disseram|rolou|mandaram)|o que (a |o )?(tem|ha) de novo)( para mim| pra mim)?( (a|o|as|os))?( (conversa|conversas|grupo|mensagem|mensagens|ultimas mensagens|whatsapp|whats|zap))?( (do|no|pelo) (whatsapp|whats|zap))? ?(com a|com o|com|da|do|de|na|no|a|o) (grupo )?(da |do |de )?")
    // "o que a tia Ana falou no WhatsApp" (24/12: seguia ao servidor, que respondia "o WhatsApp está desligado")
    private val FALOU = Regex("^(jarvis[, ]+)?(por favor[, ]+)?((ve|veja|vejo|me diz|me fala|diga|fala) )?(o )?que (a |o )?(.+?) (falou|disse|mandou|escreveu|respondeu)( para mim| pra mim| comigo)?( (no|pelo) (whatsapp|whats|zap)( dela| dele)?)?$")
    private val QUEM = Regex("(quem (me )?(mandou|enviou|escreveu|chamou)|tenho (alguma )?(mensagem|mensagens)|(tem|chegou|chegaram) (alguma )?(mensagem|mensagens)|(quais|le|leia|mostra|mostre|resume|resuma) (sao )?(as |minhas |as minhas |as ultimas )?mensagens( novas)?( (do|no) (whatsapp|whats|zap))?$)")
    private val CITA = Regex("(whatsapp|whats|\\bzap\\b)")

    fun citaZap(s: String) = CITA.containsMatchIn(plano(s))

    fun interpretar(frase: String): Pedido? {
        val f = frase.trim().trimEnd('.', '!', '?').trim()
        if (f.length < 6 || f.length > 700) return null
        val p = plano(f)
        if (p.contains("email") || p.contains("e-mail") || p.contains("sms")) return null
        ENVIAR.find(p)?.let { m ->
            val resto = p.substring(m.range.last + 1)
            val achado = MARCAS.map { it to resto.indexOf(it) }.filter { it.second > 0 }.minByOrNull { it.second } ?: return null
            val nome = limparNome(f.substring(m.range.last + 1, m.range.last + 1 + achado.second))
            val texto = f.substring(m.range.last + 1 + achado.second + achado.first.length).trim().trim('"', '“', '”').trim()
            if (nome.isBlank() || palavras(nome).size > 6 || texto.isBlank() || nome.lowercase() in setOf("mim", "eu", "nós")) return null
            return Pedido.Enviar(nome, texto.replaceFirstChar { it.uppercase() }, citaZap(p) || m.value.contains("mensagem") || m.value.contains("grupo") || achado.first in E_DIGA)
        }
        // "manda um oi para a Maria no WhatsApp": o texto vem antes do nome; só com o WhatsApp citado, para não pegar outro pedido
        INVERTIDO.find(p)?.let { m ->
            val texto = f.substring(m.groups[2]!!.range).trim(); val nome = limparNome(f.substring(m.groups[4]!!.range))
            if (nome.isNotBlank() && palavras(nome).size <= 6 && texto.isNotBlank()) return Pedido.Enviar(nome, texto.replaceFirstChar { it.uppercase() }, true)
        }
        if (QUEM.containsMatchIn(p) && (citaZap(p) || p.contains("mensage"))) {
            if (!Regex("mensage(m|ns) (da|do|de) (?!whats|zap)").containsMatchIn(p)) return Pedido.Quem
        }
        FALOU.find(p)?.let { m ->
            val nome = limparNome(f.substring(m.groups[7]!!.range))
            if (nome.isNotBlank() && palavras(nome).size <= 6 && plano(nome) !in setOf("voce", "eu", "ele", "ela", "jarvis")) return Pedido.Resumir(nome, citaZap(p))
        }
        RESUMIR.find(p)?.let { m ->
            val nome = limparNome(f.substring(m.range.last + 1))
            if (nome.isBlank() || palavras(nome).size > 6 || plano(nome) in setOf("conversa", "conversas", "mensagem", "mensagens", "grupo", "whatsapp")) return null
            return Pedido.Resumir(nome, Regex("(conversa|grupo|mensage|whats|zap)").containsMatchIn(m.value) || citaZap(p))
        }
        return null
    }

    private fun limparNome(n: String): String {
        var s = n.trim().trim(',', ':').trim()
        for (fim in listOf(" no whatsapp", " pelo whatsapp", " do whatsapp", " no whats", " no zap", " pelo zap")) if (plano(s).endsWith(fim)) s = s.dropLast(fim.length).trim()
        return s
    }

    /** Conversas cujo nome contém todas as palavras ditas; nome igual ganha. "Maria" não casa "Mariana". */
    fun casar(dito: String, nomes: Collection<String>): List<String> {
        val alvo = palavras(dito).filter { it !in setOf("o", "a", "do", "da", "de", "grupo", "numero", "final", "nao", "salvo") }
        if (alvo.isEmpty()) return emptyList()
        val l = nomes.filter { n -> val w = palavras(n); alvo.all { it in w } }
        return l.filter { palavras(it) == palavras(dito) }.ifEmpty { l }
    }

    /** "🎤 Mensagem de voz (0:05)" é o que a notificação mostra de um áudio. */
    fun ehAudio(t: String) = t.startsWith("🎤") || plano(t).let { it.startsWith("mensagem de voz") || it.startsWith("voice message") }
    fun segundos(t: String): Int? = Regex("\\((\\d+):(\\d\\d)\\)").find(t)?.let { it.groupValues[1].toInt() * 60 + it.groupValues[2].toInt() }

    private val SIM = setOf("sim", "confirmo", "pode enviar", "pode mandar", "pode sim", "envia", "manda", "sim pode", "sim envia", "sim manda", "sim pode enviar", "sim pode mandar", "isso", "ok")
    private val NAO = setOf("nao", "cancela", "nao envia", "nao manda", "deixa", "deixa pra la", "esquece", "nao precisa")
    fun ehSim(s: String) = palavras(s).joinToString(" ") in SIM
    fun ehNao(s: String) = palavras(s).joinToString(" ") in NAO

    /** Contato não salvo chega como "+55 31 99999-1234": em voz alta, "o número final 1234" (que `casar` também entende). */
    fun falado(nome: String): String {
        val d = nome.filter { it.isDigit() }
        return if (d.length >= 8 && nome.none { it.isLetter() }) "o número final " + d.takeLast(4) else nome
    }

    /** "Família (3 mensagens)" → "Família"; "Família: Ana" fica com o grupo quando `grupo`. */
    fun nomeConversa(titulo: String, grupo: Boolean): String {
        var t = titulo.replace(Regex(" \\(\\d+ (mensagens|mensagem|messages|message|novas mensagens)[^)]*\\)"), "").trim()
        if (grupo && t.contains(": ")) t = t.substringBefore(": ")
        return t.trim('\u200e', '\u200f', '\u202a', '\u202c', ' ')
    }
}
