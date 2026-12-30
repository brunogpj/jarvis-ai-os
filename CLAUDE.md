# Web_App_Projeto — Jarvis (AI Personal OS em Google Apps Script)

Projeto Google Apps Script gerenciado localmente via clasp.

> **Nota de reconstrução (21/09/2026):** a versão anterior deste arquivo foi
> escrita a partir de metadados do Drive e descrevia um "Sistema de Gestão de
> Transportes". Isso estava **errado** — o código no repositório é o **Jarvis**,
> um assistente de IA pessoal. Este arquivo foi reescrito a partir da leitura
> real do código.

## Identidade do projeto

| Campo | Valor |
|---|---|
| Nome no Drive | `App_Web_Aplication` |
| Script ID | `<SCRIPT_ID>` |
| Editor | https://script.google.com/d/<SCRIPT_ID>/edit |
| Dono | <seu-email> |
| Pasta local | `C:\Users\Bruno\projetos\Web_App_Projeto` |
| Runtime | V8, timezone `America/Sao_Paulo` |
| Web App | `executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS` |
| Repositório | https://github.com/brunogpj/jarvis-ai-os — **público** (ver "Repositório público" em Segurança) |

## Implantações (`clasp deployments`, 11/11/2026)

| Deployment ID | Versão | Descrição |
|---|---|---|
| `<DEPLOYMENT_ID>` | **@630** | **ATIVA** (30/12) — "Recarga do Swile por foto e por voz, envio pelo cartao nao vira entrada". Anteriores: **@629** (30/12) — "Comprovante avisa repetido na leitura e acerta nome e categoria". Anteriores: **@628** (30/12) — "Busca no Spotify deixa de dizer que está tocando". Anteriores: **@627** (29/12) — "App 0.25: comprovante pela câmera, Estúdio de imagens e gostos". Anteriores: **@626** (29/12) — "Chat escrito com memória maior e perfil na wiki". Anteriores: **@625** (29/12) — "Jarvis conhece o dono pelo perfil aprovado". Anteriores: **@624** (29/12) — "Jarvis lê as mensagens mais recentes da conversa". Anteriores: **@623** (29/12) — "Registro falso barrado, comprovante anexado e aviso de gatilhos parados". Anteriores: **@622** (26/12) — "Gasto de IA desconta o cache do Gemini". Anteriores: **@621** (23/12) — "Voz do Jarvis direto na resposta ao app". Anteriores: **@620** (23/12) — "Troca de voz do Jarvis num comando so". Anteriores: **@619** (23/12) — "Camera por voz no Ao vivo e caderneta fora das frases de WhatsApp". Anteriores: **@618** (23/12) — "Audio do WhatsApp com a grafia dos nomes da agenda". Anteriores: **@617** (22/12) — "Conversa do WhatsApp vira resposta, agenda e tarefa por toque". Anteriores: **@616** (22/12) — "Anexos no Chat e no Ao vivo do app, áudio com resposta sugerida, lançamento manual do Swile", **@615** (21/12) — "Modo economico do Ao vivo, Live enxuto, estorno do Mercado Pago, localizacao na conversa, pedagio em Transporte, cobrancas iguais no mesmo dia". Anteriores: **@614**/@613 (webrtc do Ao vivo pelo servidor), **@612** (marca do Jarvis no web app, Dashboard mais rapido), **@611** (voz sem o cabeçalho de estilo do TTS e sem oferta de ideia ao chegar em casa), @610 (eval do Gate P2 roda como chat), @609 (Gemini Decision como 2o provedor, modelos aposentados fora, thinking do Gemini 4, critico dos objetivos, A/B de modelos), @608 (Swile: carteira Saldo Livre), @601 (cache novo das buscas de midia), **@600** (assunto do pedido de fotos e videos para em "e o que", "quando", virgula), **@599** (cartoes de fotos e videos no chat do app Android e titulos do YouTube sem entidades HTML), **@598** (fotos, videos e links de um assunto sem o Gemini, Midia.js, e rota android_viagem do modo viagem do app), **@597** (retorno da notificacao interativa pelo app nao manda mais o aviso redundante de acao executada), **@596** (notificacao interativa pelo app nao exige a WEBHOOK_EXEC_URL; o @595 subiu sem essa correcao), **@594** (notificacao interativa pelo app: ordem de controle e rota `android_callback`), **@593** (cerca geografica: rota `android_presenca` e resumo do dia ao chegar em casa), **@592** (botao Sim/Nao/Desfaz so consulta a confirmacao pendente, nunca cai no modelo), **@591** (botoes Sim/Nao/Desfaz nas notificacoes da caderneta), **@590** (notificacao lida uma vez so, cobranca do ponto fora do orcamento diario, `PROATIVO_MAX_DIA` no `config_fala`, `proativoEstado` no `ler_debug`), Anteriores: **@589** (gancho androidControle do ler_debug repassa titulo e texto), **@588** (telemetria e avisos pelo app Android: rota `android_telemetria`, ordens `telemetria` e `notificar`, interruptores `ANDROID_TELEMETRIA` e `ANDROID_NOTIFICAR`), **@587** (lanterna por voz manda estado ligar/desligar quando a frase diz; controles do app Android ligados), **@586** (controles do celular pelo app Android: ordem `controle`, canal desligado ao subir), @585 (Pix enviado e pagamento de conta do Mercado Pago), @584 (remetente de confiança no Pix recebido), **@583** (parser do Swile ignora propaganda: o cupom de R$ 100 virava compra), @582/@581 (rota `android_dashboard`), @580 (autodiagnóstico, idioma da voz e limpeza do versículo; o @579 subiu código velho por um `clasp pull` antes do push e foi substituído) |
| `<DEPLOYMENT_ID>` | @578 | Antiga ATIVA (até @580) — "Notificacoes do app Android em modo sombra (guarda sem processar)". Anterior: @577 |  **ATIVA-ANTERIOR** — "Lista de apps propria do app Android (ANDROID_NOTIF_APPS)". Anterior: @575 |  **ATIVA-ANTERIOR** — "Notificacoes pelo app Android: rotas android_notif_config e android_notificacao (canal desligado)". Anterior: @574 |  **ATIVA-ANTERIOR** — "Voz premium na conversa do app Android: rota android_voz". Anterior: @573 |  **ATIVA-ANTERIOR** — "Conversa por toque do app Android: rota android_conversa com token proprio". Anterior: @572 |  **ATIVA-ANTERIOR** — "Fala pelo app: ordem aceita pelo FCM sem ack nao e falha; token proprio do app Android (ANDROID_API_TOKEN)". Anterior: @571 |  **ATIVA-ANTERIOR** — "Ponto nao acumula marcas antigas; app Android registra o projeto do Firebase sozinho". Anteriores: @570 (canal Android, desligado), @569 (nova cara fases 2 a 4). Anteriores: @568 (fase 1, sem Laboratorio e Automacoes), @566 (File Search desligado, aviso do teto do Google) |
| `<DEPLOYMENT_ID>` | @25 | Antiga — "TesteJobs" |
| `<DEPLOYMENT_ID>` | @HEAD | Cabeça (muda a cada push, não é a de produção) |

Atualizar a de produção:

```bash
clasp deploy -i <DEPLOYMENT_ID> -d "descrição"
```

## O que é

**Jarvis** — agente de IA pessoal, 100% em Apps Script, sem servidor próprio.
Frontend e backend em HtmlService; memória em **Cloud Firestore** (REST +
service account, JWT RS256 assinado no próprio GAS); inteligência via **Gemini**
num **loop ReAct** próprio com dezenas de ferramentas.

Interfaces: **chat web** e **voz no Android** (MacroDroid via webhook, sem app
nativo). O **WhatsApp** (Evolution API) está **desligado por decisão do dono**
desde 24/09/2026 — sem chip, risco de ban. O projeto no Railway foi mantido;
religar = pagar o Railway e gravar `WHATSAPP_ATIVO=sim`. Com ele desligado, as
ferramentas de WhatsApp somem do modelo e devolvem o motivo; **não reativar nem
sugerir canal de mensagem**. Avisos proativos saem pelo celular (`_avisarDono`).

Documentação longa já existe no repo — leia antes de mexer em área desconhecida:
`README.md` (front-door), `DOCUMENTACAO.md` (técnica completa),
`SEGURANCA_OWASP_JARVIS.md` (modelo de ameaças), `TESTES_JARVIS.md` +
`ROTEIRO_QA_JARVIS.md` (QA), `MELHORIAS_JARVIS.md` (roadmap).

## Mapa dos arquivos

O `.claspignore` é um **allowlist**: ignora tudo (`**/**`) e libera arquivo a
arquivo. **Arquivo novo que precise subir tem que ser adicionado lá**, senão o
`clasp push` simplesmente não o envia.

### Núcleo

| Arquivo | LOC | Papel |
|---|---:|---|
| `Code.js` | 8481 | `doGet`/`doPost`, todas as rotas do Web App, UI-bridge (`google.script.run`), dashboard, cadeia determinística da voz, e ~300 funções de feature/diagnóstico |
| `Jarvis.js` | 3677 | O agente: system prompt, declaração de ferramentas, `_execTool`, loop ReAct (`ask`), hooks pré/pós, `controlarDispositivo` (webhooks do MacroDroid) |
| `Index.html` / `Javascript.html` / `Stylesheet.html` | 527 / 2721 / 1188 | Frontend (neumorphism + glassmorphism, tema claro/escuro) |
| `PainelInterativo.html` | 371 | Página de callback para notificações interativas do celular |

### Infra / plataforma

| Arquivo | Papel |
|---|---|
| `Firestore.js` | Wrapper REST do Firestore (SA em `FIRESTORE_SA`, banco `firestore-gas`) |
| `Gemini.js` | Caller central com **cascata** de chaves/modelos (free-tier first) |
| `Auth.js` | Login/sessão próprios (SHA-256 iterado com salt, sessões no Firestore, TTL 7d) |
| `AsyncBroker.js` | "1-second timeout hack" — loopback POST assinado por HMAC para escapar do limite de 6 min; token-bucket, dead-letter, reducer, MapReduce |
| `Jobs.js` | Daisy-chain de jobs (orçamento ~4,5 min, reagenda sozinho) |
| `Heartbeat.js` | Vigia os jobs de fundo e **re-arma gatilhos** que morreram |
| `Registry.js` | Config/modelos em Script Properties |

### Agente / conhecimento

| Arquivo | Papel |
|---|---|
| `WikiMemoryService.js` | Segundo cérebro no Drive: `/raw/` (imutável) + `/wiki/` (curado) |
| `Semantica.js` | RAG híbrido (embeddings + BM25, fundidos por RRF). Índice compacto cacheado **num arquivo do Drive** — evitava p90 de 8s indo ao Firestore a cada pergunta |
| `MemoriaConversas.js` | Indexa pares P→R de conversas passadas como vetores (recall entre sessões) |
| `SkillsManager.js` | Skills dinâmicas descobertas recursivamente no Drive (`SKILL.md`), com subagentes |
| `Sandbox.js` | Sandbox para `run_dynamic_script`: APIs envolvidas (`_wrapped*`) + allowlist |
| `Objetivos.js` | Autonomia por meta: planeja → confirma → executa em 2º plano → sintetiza |
| `Consultor.js` | Fase 4 da caderneta: o consultor da estratégia do dono (carteira × alvo, aporte do mês, simulações, reserva, metas), só leitura, 100% no código |
| `Briefing.js` | Briefings falados com **dados buscados pelo código** (agenda, tarefas, notícias locais e nacionais, tempo, versículo); o modelo só redige notícias — ver "Briefings" |
| `Live.js` | **Ao vivo** (18/12): conversa por voz/câmera em tempo real pela Live Interactions API (`gemini-live-1`, `gemini-live-duplex-1`), no orbe do Chat do app Android; o servidor cria a interação e o token temporário, o aparelho fala direto com o Gemini por WebRTC — ver "Ao vivo" |
| `Midia.js` | "Me mostra fotos / vídeos / links de X" sem o Gemini: YouTube Data API, Wikipédia/Wikimedia Commons e links prontos da busca do Google — ver "Fotos, vídeos e links sem o Gemini" |
| `MercadoFii.js` | Mercado dos FIIs (cotação, P/VP, valor patrimonial, último rendimento, DY) lido do HTML público do Funds Explorer, com fonte e hora — ver "Relatórios dos botões do chat" |
| `Conciliacao.js` | "Reajuste a caderneta com os gastos deste print": o modelo só lê a imagem, o código compara e propõe — ver "Conciliação por print" |
| `FileSearchDrive.js` | Busca no CONTEÚDO dos PDFs e Google Docs (File Search da Gemini API), desligada por padrão — ver "File Search e o teto de gasto do Google" |
| `BuscaDrive.js` | Busca SEMÂNTICA nos arquivos do Drive ("acha o documento sobre X"): 1 vetor int8 por arquivo num índice único no Drive, com o `file_id` para abrir o arquivo vivo — ver "Busca semântica no Drive" |
| `Evals.js` / `QA.js` | `rodarEvals()` (comportamento, via `toolTrace` real) e `rodarQA()` (saúde funcional) |

### Integrações

`WhatsApp.js` (Evolution API), `Voz.js` (Cloud TTS, OAuth via `TTS_SA` — TTS
**não** aceita API key), `AlertasVoz.js` (falas agendadas, tick de 1 min),
`Gmail.js`, `Agenda.js` (tarefas agendadas, tick de 15 min), `Tarefas.js`
(Google Tasks), `Contatos.js` (People API), `Formularios.js`, `Web.js` (leitura
+ monitor de páginas, com anti-SSRF), `Monitor.js` (monitor de Gmail),
`DriveUploads.js`, `Autorizacoes.js`, `Secretaria.js`, `A2ABadge.js`, `Financas.js`
(a **caderneta**, o app de finanças pessoais do dono, só leitura — ver "Caderneta").

> `Agenda.js` (tarefas **agendadas** do Jarvis) ≠ `Tarefas.js` (app **Google
> Tarefas**). O system prompt insiste nessa distinção porque o modelo confundia.

## Entradas do sistema

**`doGet`** — Web App (`Index.html`) + rotas por `action`: `ler_debug`,
`painel_interativa`, `callback_interativa`, `fala_texto` (texto de uma fala
proativa guardado por id no CacheService, 10 min), e polling da fila do
dispositivo (`?dispositivo=fila`, entrega *at-most-once*, esvazia ao ler).

**`doPost`** — ordem importa: rota `__broker` (HMAC, **antes** do rate limit, é
tráfego interno; inclui `NOTIF` da fila de notificações) → rate limit global
(240/min) → webhook da Evolution (`body.event`) → `get_voice_token` /
`telemetria` / `viagem` / `notificacao` / `voice_command` / `apps_celular` /
`janela_notificacoes` / `fala_direta` / `config_fala` / `config_financas` / `config_gemini` / `ler_debug` (todas com
`VOICE_API_TOKEN`) → diag (`DIAG_TOKEN`). `config_fala` troca, por HTTP, só uma
lista fechada de chaves da entrega da fala (`FALA_PROATIVA_LOCAL`,
`FALA_RESPOSTAS_LOCAL`, `MODO_FALA_VOZ`, `FALA_VOLUME_DB` 0–16, `FALA_FORMATO`, `FALA_ARQUIVO_UNICO`, `ROTA_JEV_NOVAS` sim|nao, `FIN_AVISOS_ATIVO` sim|nao, `FIN_NOME_DONO`, `FIN_CPF_DONO`, `ANDROID_FALAR`, `ANDROID_NOTIF`, `ANDROID_CONTROLES`, `ANDROID_CONTROLES_FALLBACK`, `ANDROID_TELEMETRIA` e `ANDROID_NOTIFICAR` sim|nao, `PROATIVO_MAX_DIA` 1–20 e `GEOCERCA_BRIEFING` sim|nao).

## Voz no Android (estado em 28/09/2026)

**O `/exec` perde respostas.** O POST responde 302 para
`script.googleusercontent.com`, e esse segundo salto devolve 404 em ~40% dos
pedidos em horários ruins — **depois** de o comando já ter executado. Nunca
repetir um `voice_command` às cegas (o resumo de e-mails já saiu 3x). A
Conversa manda `rid` (`{system_time_ms}`); o servidor guarda a resposta por
`rid`+hash da mensagem (10 min) e devolve a mesma sem re-executar
(`voz:repeticao` nos eventos). `rid` não numérico é ignorado
(`voz:rid_invalido`).

**Voz premium da nuvem, num arquivo só no celular.** Estado ligado em 28/09:
`FALA_PROATIVA_LOCAL=nao`, `FALA_RESPOSTAS_LOCAL=nao`, `MODO_FALA_VOZ=auto`
(confirmações rápidas de ação — "Abrindo o WhatsApp" — ainda saem pelo TTS do
celular, que não chega atrasado; conteúdo, briefings e avisos vão pela nuvem).
`controlarDispositivo('falar')` sintetiza (Cloud/Gemini TTS), grava no MESMO
arquivo do Drive (ID estável) e dispara `jarvis_falar?id=<drive>&arq=<nome>`. A
macro Falar v6 baixa pelo `{lv=id}` para `Download/Jarvis/{lv=arq}` e toca esse
arquivo. Desde 02/10 o `arq` é sempre `jarvis-fala.wav`: cada fala sobrescreve a
anterior. Um arquivo por fala, com data e hora no nome, enchia o gerenciador de
arquivos. O conteúdo pode ser OGG ou WAV; o Android reconhece pelo conteúdo, não
pela extensão. Para voltar a um arquivo por fala, gravar `FALA_ARQUIVO_UNICO=nao`
pelo `config_fala`.

**O volume baixo era o canal, não o arquivo** (medido por adb em 28/09). A ação
"Tocar som" do MacroDroid é `MediaPlayer.setAudioStreamType(canal)`. No canal 3
(música) o Android usa uma saída **DIRECT** (`AudioOut_485`, type 1), fora do
mixer onde o Xiaomi aplica o reforço de alto-falante: quase inaudível. O mesmo
arquivo aberto no Files (AudioTrack) vai pelo **MIXER** e soa alto. A Falar v6
toca no canal de **alarme** (4) → `USAGE_ALARM`, mixer `AudioOut_D`, volume
confirmado de ouvido. Efeitos: toca mesmo no silencioso e sai no alto-falante
mesmo com fone Bluetooth. Para medir: `dumpsys audio` (player do MacroDroid
`state:started`, `usage=`) e a thread ativa em `dumpsys media.audio_flinger`.

Os ramos de fala pelo TTS do celular (`jarvis_falar_direto?texto_fala=` e
`jarvis_falar_texto?id=` + `fala_texto`) continuam na macro; voltar a eles =
`config_fala` com `FALA_*_LOCAL=sim`.

**Cadeia determinística antes do modelo** (Code.js, `voice_command`): fato
(hora/agenda/e-mails) → financeiro → turno → insight → lembrete condicional →
**lembrete relativo** ("daqui a N minutos" → `AlertasVoz.criar({emMinutos})`,
alerta de uma vez só) → rotinas → controles nativos (mídia pausar/tocar/
próxima são comandos distintos) → Bíblia → Spotify/YouTube/Google/rota →
abrir app → JEV (TypeSafe) → LLM. O evento `voz:<rota>` diz quem atendeu.

**Alertas de voz** (`AlertasVoz.js`): `emMinutos` ou `unico:true` gravam
`data`; o tick só dispara nesse dia e **remove** o alerta depois de falar.
Sem isso o alerta é diário.

**Briefings** (`Briefing.js`, tags `briefing*` dos alertas). Até 27/09 eram um
`Jarvis.ask(prompt)` e o modelo decidia se consultava: os de 25/09 e 28/09 à
noite saíram **sem nenhuma ferramenta**, com o mesmo texto fabricado e
compromissos que não existiam ("nunca invente" estava no prompt). Agora o
código busca tudo (agenda do calendário padrão — "amanhã" é o dia seguinte
inteiro; Google Tasks; `Gemini.pesquisarWeb` para notícias **locais**
(`BRIEFING_REGIAO`, padrão BH + região metropolitana + MG, lidas primeiro) e
nacionais e para o tempo; versículo de uma lista curta via `lerBiblia`). Frases
de agenda e tarefas são montadas no código; o modelo só redige as notícias, sem
ferramentas e com `_thinking:'low'`. Frases dele sobre "sua agenda / você tem"
e saudação repetida são cortadas. Sem volta para o ask em caso de falha: fala
que não conseguiu. Cada briefing deixa o evento `briefing:fontes` (o que foi
consultado e ms por etapa). Ensaiar sem falar: `ler_debug` com
`ensaioBriefing:'<tag>'`.

**Trava de agenda inventada no chat e na voz** (`_hookAgendaSemFonte`, pós-hook):
frase que afirma agenda/tarefas do dono sem ferramenta de agenda com sucesso
no MESMO turno é cortada, com aviso; evento `hook:agenda_sem_fonte`.

**Caderneta (fase 1, só leitura, desde 14/10).** `Financas.js` consulta o Worker da
caderneta (`GET /api/jarvis/resumo`, `Authorization: Bearer`) e fala: livre hoje, previsão do
fim do mês, o que vence (hoje/amanhã/semana, com atrasadas), quanto falta pagar, orçamento do
mercado, investido e reserva. **O número vem do código**: a caderneta calcula no servidor
(`src/calculos.js`, igual ao `app.js`, com teste de paridade) e o Jarvis só formata a frase.
Nenhuma resposta passa pelo Gemini e o modelo não ganhou ferramenta financeira. A rota de voz
`caderneta` vem ANTES do Swile e só pega o inequívoco ("livre", "vence", "falta pagar",
"orçamento do mercado", "investido"); "saldo do voucher" e "quanto gastei no swile essa semana" seguem no
Swile. Fala no aparelho (`caderneta` está em `FALA_LOCAL_ROTAS`) e o log guarda
"[resposta financeira não registrada]", sem o valor. Endereço e token ficam em Script Properties
(`FIN_API_URL`, `FIN_API_TOKEN`), gravados pela rota `config_financas` (token da voz) a partir do
`provisionar-jarvis.mjs` da caderneta, que gera o token e não o mostra. `ler_debug` com
`caderneta:true` mostra o que ele responderia a cada pergunta, sem falar. Fases seguintes
(avisos, registro por voz com confirmação) ainda não existem; escrita só por ações estreitas.

**Gemini pago e teto de gasto (desde 14/10).** Tudo roda no plano pago: `GEMINI_FREE_ONLY=false`,
`GEMINI_ORDER=billing_first` (as chaves gratuitas ficam de reserva), agente em `gemini-3.8-flash`
(reserva `gemini-2.5-flash`), busca em `gemini-3.5-flash-lite`, voz em `gemini-3.8-flash-lite-tts`
(o `gemini-2.5-flash-preview-tts` desliga em 17/11/2026), imagem em `gemini-3.1-flash-lite-image`.
O `gemini-2.0-flash` foi desligado em 01/06/2026 e saiu das reservas. `GastoIA.js` soma tokens ×
preço de cada chamada (tabela copiada da página de preços; o preço do 3.8 Flash e da voz dobra em
01/01/2027) e guarda o mês em `GEMINI_GASTO`. **Teto** `GEMINI_ORCAMENTO_BRL` (padrão 29,65 = 2% do
limite de R$ 1.482,74), câmbio `GEMINI_USD_BRL` (padrão 5,70). Avisa em 50%, 80% e 100%; aos 100% a
chave de faturamento sai da cascata até o mês virar (`GEMINI_ORCAMENTO_ATIVO=nao` desliga a trava).
Desde o @622 a entrada que veio do cache implícito do Gemini (`cachedContentTokenCount`, já incluída no `promptTokenCount`) entra com o desconto oficial (campo `c` da tabela: 90% no 3.8/3.6-flash e nos flash-lite, 95% nos Gemini 4; sem preço publicado = sem desconto); `gasto.cache` mostra a parte com desconto e a economia, e o gasto anterior não foi recalculado. É estimativa, não fatura: o Google só mostra o custo horas depois. O teto real da Google é o
pré-pagamento. Rota `config_gemini` (token da voz) troca modelos, ordem e teto numa lista fechada
(nunca chaves de API nem o modelo de embedding, que exigiria reindexar). `ler_debug` com `gemini:true`
mostra a configuração e o gasto; com `geminiTeste:true` roda um ensaio vivo (texto, chamada de função
com thoughtSignature, busca, voz, embedding) e diz quanto ele custou.

**Roteador semântico (JEV) para caderneta, rota, repetir briefing e folga (desde 14/10).**
Só roda DEPOIS que a cadeia de padrões falhou (`_rotaSemantica` em Code.js, TypeSafe `perguntar`
com todas as perguntas numa requisição só). Intenções novas: `cad_livre`, `cad_vencimentos`,
`cad_falta_pagar`, `cad_mercado`, `cad_investido`, `repetir_briefing`, `folga_ponto`, `navegar`
(as quatro últimas só por voz/ação). Leitura exige confiança 0,70 (`ROTA_LIMIAR_LEITURA`), ação
(folga, navegar, repetir) 0,85 (`ROTA_LIMIAR_ACAO`). Pergunta financeira que nenhuma intenção cobre mas
com `financas` ≥ 0,85 responde "Ainda não sei responder isso pela caderneta" + ajuda, em vez de cair
no Gemini (que poderia inventar número); evento `rota:jev:cad_guarda`. Resposta de caderneta pelo
JEV é mascarada no log como a da rota fixa. **Interruptor** `ROTA_JEV_NOVAS=nao` (via `config_fala`)
desliga só as intenções novas. **Medir antes de ligar**: `ler_debug` com `rotaJev:['frase',…]`
devolve regex × JEV por frase sem executar nada (medido em 14/10: 24/24 positivos certos, 0 falso
positivo acima do limiar em 16 controles).

**Swile na caderneta (desde 14/10).** A compra aprovada do Swile ("Compra aprovada de R$ X na carteira … no estabelecimento Y")
é interpretada por `_finParse` e vira um **gasto no voucher/mobilidade da caderneta** (`_finParaCaderneta` →
`Financas.registrarGastoSwile` → `POST /api/jarvis/gasto-voucher`). É a **única escrita** do Jarvis na caderneta, e estreita:
só cria uma Despesa paga com voucher (id `sw_<chave>`; a chave é o id do lançamento do Firestore, então reenvio não duplica),
valor até R$ 5.000, data de hoje ±45 dias, no máximo 60 por 24 h; `/desfazer` só apaga o que o próprio Jarvis criou (`sw_`).
Categoria "Alimentação" (voucher) ou "Transporte" (mobilidade), descrição = estabelecimento. Caderneta fora do ar → o doc
fica `caderneta:'pendente'` e o tick de 15 min reenvia (3 dias); 4xx → `recusado`; estorno → só avisa (`estorno_manual`).
O saldo do Swile falado passa a vir da caderneta (`resumo.vouchers` = recarga informada − gastos do mês); o saldo antigo do
Firestore fica de reserva (`SWILE_FONTE=firestore` volta a ele). A **recarga** ele informa por voz (ver "Ações por voz na caderneta") ou
na caderneta: a notificação de recarga só avisa para registrar. Interruptores: `SWILE_PARA_CADERNETA=nao`,
`SWILE_AVISO_REGISTRO=nao` (notificação "Registrei R$ X em Y"). Teste vivo sem sujar a caderneta: `ler_debug` com
`swileCadernetaTeste:true` (cria R$ 0,01, repete, desfaz) e `swileCaderneta:{titulo,texto}` (mostra o que enviaria). O extrato
("onde gastei") ainda sai do Firestore (só compras com notificação). Código do Worker em `src/swile.js` do app da caderneta.

**Ações por voz na caderneta, com confirmação (desde 14/10) — o molde das fases futuras.** `Financas.conversar` fica no
INÍCIO da cadeia da voz (`_afn`, rota `caderneta_acao`; calada no log e falada pelo aparelho, nunca pela nuvem/Drive). Três
tempos, sempre: **propor** (entende a frase, guarda a proposta 3 min e REPETE o que vai gravar, pedindo sim/não), **confirmar**
(só um "sim" explícito executa; "não" ou o tempo descartam sem tocar em nada), **desfazer** ("desfaz" nos 10 min seguintes).
Cada tipo é um objeto no registro `ACOES` (`propor/executar/desfazer`); banco, ação, gasto por voz entram ali. A primeira é a
**recarga do Swile**: "caiu 1.002,50 no voucher e 67,98 na mobilidade" (ou "recarga de novembro, …"). O mês de uso é o citado
ou, sem citar, o seguinte a partir do dia 20. No Worker (`POST /api/jarvis/recarga-voucher`, `src/swile.js`) usa o MESMO id do
app (`voucher<AAAAMM><alim|mob>`): uma recarga por carteira e mês, e se já existe NÃO altera (devolve o valor que está lá);
mês de uso só anterior/atual/seguinte, até R$ 5.000, 6 por dia; o desfazer só remove recarga criada na última hora. Exige o
rótulo (voucher/mobilidade) junto do número e números em dígitos ("mil" por extenso pede de novo). Fora do JEV de propósito:
extrair valor de fala livre é seleção de número no código, não julgamento. Teste vivo: `ler_debug` com `recargaTeste:true`
(cria R$ 0,01 no mês seguinte, repete, desfaz).

**Gastos avulsos e bancos → caderneta (desde 14/10).** Duas portas para o mesmo `POST /api/jarvis/gasto` do Worker
(`src/gasto.js`; Despesa e só despesa, meios Pix/débito, Cartão de crédito, Dinheiro, Boleto; categorias do formulário do app;
ids `mp_`/`bd_`/`vz_` + chave; até R$ 20.000, 60 por dia; `/desfazer` só apaga esses prefixos):
- **Notificação do banco** (`_bancoParse` + `_bancoParaCaderneta`, chamado ANTES das regras em `_notifAplicarRegras`): registra sozinho
  só os formatos já vistos — Mercado Pago "Você pagou R$ X a Y / vai entrar na próxima fatura" (crédito) e Bradesco "compra com seu
  cartão de débito|crédito final N, de R$ X, em: Y". Pix enviado e "Você pagou" sem a linha da fatura ficam `aguarda_validacao`
  (avisa; ele diz o gasto por voz). Pix recebido, saque, extrato e promoção não são gasto e seguem as regras de sempre. Antes de criar, o
  Worker procura um gasto igual DIGITADO por ele (mesmo valor e meio, ±1 dia, id que não é do Jarvis) e não duplica. Categoria por
  palavras do lugar (`Financas.categoriaDe`), sem pista = Outros. Crédito não mexe no livre (já está na fatura); débito/Pix descontam.
  Mesmo esquema de pendente/recusado/retentativa do Swile; `BANCOS_PARA_CADERNETA=nao` desliga; teste/reprocesso:
  `ler_debug` com `bancoSimular:{app,titulo,texto,executar?,em?}`.
- **Voz com confirmação** (`ACOES.gasto`): "gastei 35 reais no mercado no débito" → "Confirma o gasto de R$ 35,00 em mercado, no débito,
  categoria Mercado, hoje? Diga sim ou não." Sem a forma de pagar ele pergunta; "ontem" muda a data; voucher/mobilidade vão pelo endpoint do
  Swile. Não pega pergunta ("quanto gastei"), nem fatura, aluguel, luz, água, internet, dízimo (têm previsão própria; lançar de novo contaria
  duas vezes). O "desfaz" vale também para o gasto que veio de notificação.

**Aviso financeiro = notificação do MacroDroid + o MESMO texto falado (14/10).** Todo aviso de gasto/entrada/recarga/falha
sai por `_finAvisarCaderneta` → `_avisarDono({falar: texto, falarLocal: true})`: a notificação e a fala são a mesma frase, a fala
vai pela voz do celular (`a.local` em `controlarDispositivo('falar')`; nunca vira arquivo no Drive) e fica só a notificação na janela de
silêncio (22:30–07:00). Cobre: registro de gasto (banco e Swile, com "Diga desfaz para tirar"), estorno, Pix de você mesmo, Pix
recebido (pergunta), recarga do Swile ("Diga os valores…") e falha ao falar com a caderneta (fica pendente e reenvia no tick).

**Entradas (Pix recebido) e receita por voz — sempre com confirmação.** `Pix recebido` do Bradesco/Mercado Pago NUNCA vira receita
sozinho (pode ser transferência entre as contas dele, reembolso, venda): o Jarvis avisa "Você recebeu um Pix de R$ X de Y. Registro como
receita extra? Diga sim ou não." e a proposta espera 15 min (`fin_pend_entrada`). "Sim" grava (`POST /api/jarvis/receita`, tipo
Receita, id `rc_`, categorias do formulário "Receita extra"; "sim, é reembolso" escolhe a categoria; dedup contra receita digitada
igual); "não" descarta. Se o remetente é ele mesmo (`FIN_NOME_DONO`, Script Property com 2+ palavras do nome; não vai ao repositório),
avisa que é transferência entre contas e não pergunta. Por voz: "recebi 450 da Maria no pix" propõe do mesmo jeito (salário,
rendimento, recarga e aluguel têm previsão própria e ficam de fora). "Desfaz" vale para a receita.
**Exceção (10/11, @584): remetente de confiança.** `FIN_REMETENTES_AUTO` (Script Property, minúsculas, `nome[=categoria]; outro`; nomes reais NÃO
vão ao repositório) faz o Pix recebido desse remetente virar receita SEM pergunta (`Financas.remetenteAutomatico`: todas as palavras do nome
configurado no remetente; categoria fora da lista do Worker = Outros). Avisa "Registrei o Pix de R$ X de Y como receita (…). Diga desfaz para
tirar."; receita igual digitada (±1 dia) não duplica; caderneta fora do ar volta à pergunta. Motivo: em 09/11 um Pix de R$ 1.400 da pessoa que
ajuda nas contas de casa ficou sem registro. O texto real desse push do Mercado Pago não foi guardado; `_bancoParse` passou a aceitar também
"NOME te enviou (um Pix de) R$ X", "NOME enviou/transferiu R$ X para você" e título "Você recebeu R$ X" com "De NOME" no corpo
(`tests-local/pix-remetente-auto.test.js`). Se o próximo Pix vier em outro formato, cai em `formato_desconhecido` com o texto bruto guardado.

**Pix enviado e pagamento de conta do Mercado Pago (10/11, @585).** Cemig, Copasa e Implay pagos pelo saldo em 10/11 não
entraram: "Você pagou R$ X a Y" sem a linha da fatura era `aguarda_validacao` (só avisava) e "Você enviou…"/"Pagamento de conta" não tinham
formato (caíam em `formato_desconhecido`). Agora, no Mercado Pago: "Você enviou/transferiu/fez um Pix de R$ X para Y" e "Você pagou R$ X a Y"
sem fatura = Pix/débito, **auto**; "Pagamento de conta / conta paga / boleto pago" com R$ = Boleto, **auto** (agendado, vencimento, recusado
ficam de fora). Antes de criar o gasto, `_bancoContaFixa` procura uma CONTA FIXA aberta do mês no resumo (pista do beneficiário em
`_CONTA_DICAS`: concessionária de luz/água, provedor, aluguel; senão valor exato ±1 centavo, só se único): conta dele = **marca como paga**
(`/api/jarvis/pagamento`, com desfaz; avisa se o valor difere da previsão), não cria gasto; conta que outra pessoa paga = gasto **Casa**
("Água – COPASA … saiu do seu saldo"). Pix para ele mesmo (`FIN_NOME_DONO`) = transferência. `tests-local/pix-enviado-conta.test.js`.
O texto real desses pushes ainda não foi visto: conferir com `financeiroAmostra` depois do próximo pagamento.

**O modelo não grava na caderneta.** Se uma frase de gasto/receita/recarga chegar ao LLM e ele responder "registrei/anotei…", a
resposta é trocada por "Não registrei nada" (14/10: ele disse "Anotado! Registrei o gasto de 35 reais" sem registrar). Repetir o gasto
inteiro enquanto o Jarvis espera a forma de pagar (o `/exec` perde respostas e o app repete) refaz a proposta em vez de cair no modelo.

**Consultor (fase 4, desde 14/10) — a estratégia do dono, não a opinião do modelo.** `Consultor.js`, só leitura e sem Gemini. A
distribuição-alvo vem da própria caderneta (config `meta_alocacao`, devolvida em `resumo.metaAlocacao`); as contas são feitas no código com os
números do resumo. Responde por voz (rota `caderneta`, sempre no aparelho): **"como está minha carteira"** (cada categoria × alvo e qual está mais
abaixo), **"quanto posso aportar este mês"** (livre do fim do mês − margem, dividido pelo alvo SEM vender nada: `dividirAporte`), **simulação**
("se eu aportar 1000 por mês durante 5 anos…", "em quanto tempo chego a 100 mil aportando 1000"), **reserva contra o alvo** ("minha reserva está
suficiente") e **metas** ("como estão minhas metas": progresso e aporte mensal necessário). Taxa e margem são parâmetros, e toda projeção diz
que é estimativa. Parâmetros em Script Properties (via `config_fala`): `CONSULTOR_MARGEM` (R$, padrão 300), `CONSULTOR_TAXA_MES` (padrão
0,008), `CONSULTOR_RESERVA_ALVO` (meses, padrão 6), `CONSULTOR_PAUSA_ATE` (data; o rebalanceamento pausado aparece na resposta). Metas:
"minha meta é casa própria, 150 mil, até 2030" → confirma → `CONSULTOR_METAS` (desfaz restaura). Nada pessoal no repositório.

**Marcar conta como paga por voz (14/10).** "Paguei o aluguel" / "paguei a fatura do Itaú" → o Jarvis acha a conta pelas pendências do mês
(`resumo.obrigacoes[].chave`), repete nome, valor e dia (e avisa se o valor falado difere do da caderneta) e só o "sim" chama
`POST /api/jarvis/pagamento` (mesmo efeito do check do app; só chaves d:/c:/v: que existem naquele mês, mês anterior/atual/seguinte,
idempotente). Ambígua pede o nome; já paga ou paga por outra pessoa não marca; depois diz o livre novo; "desfaz" desmarca. Teste vivo sem
mexer no mês atual: `ler_debug` com `pagamentoTeste:true` (marca/desmarca no mês seguinte). Os handlers do Worker têm teste contra um D1 falso
(`test/handlers.test.js`): uma regex sem barras ("d{4}") deixou o endpoint recusando tudo e só um teste desse nível pega isso.

**"Desfaz" seco nunca vai para o modelo** (ele respondeu "ação cancelada" sem saber de quê): sem nada recente, diz que não há o que desfazer.

**Mais ações por voz na caderneta (14/10), todas no molde propor → "sim" → "desfaz"** (`ORDEM_ACOES` em `Financas.js`):
- **Salário recebido** ("recebi o salário", "caiu o salário"): marca a receita fixa como recebida (`resumo.receitas[].chave` = `r:<id>`, mesmo check do app,
  entra no livre de hoje) por `POST /api/jarvis/pagamento` (que agora aceita `r:` para receitas que existem). Já recebida não marca; "recebi 450 da Maria"
  segue como receita extra.
- **Aplicação e resgate** ("apliquei 500 no cofrinho", "resgatei 300 do CDB"): acha o investimento pelo nome (`resumo.investimentos.itens`), ambíguo pede qual,
  e lança uma Aplicação/Resgate do mês (`POST /api/jarvis/aplicacao`, id `ap_`; o dinheiro sai ou volta para o livre). **Não mexe no saldo do investimento**
  (ele atualiza do extrato), para o mesmo dinheiro não ser contado duas vezes. Destino fora da lista fica como ele disse.
- **Saldo de investimento** ("atualiza o saldo do CDB para 20.800"): mostra antes → depois (e avisa se a mudança passa de 30%), o sim troca o saldo de UM
  investimento que existe (`POST /api/jarvis/investimento`, `src/movimentos.js`); o desfaz devolve saldo E data de atualização de antes.
- **Ajustar o consultor** ("muda a margem para 500", "taxa de 1% ao mês", "reserva alvo de 8 meses", "pausa o rebalanceamento até janeiro de 2027", "retoma o
  rebalanceamento"): grava as `CONSULTOR_*` com confirmação; desfaz restaura.
- **Metas**: criar, **editar** ("muda a meta casa para 180 mil até 2031", acha por nome parcial) e **apagar** ("apaga a meta casa"), com confirmação.

**"Desfaz" com log de 3 dias.** Cada ação que grava deixa um registro em `FIN_LOG_ACOES` (até 20, 3 dias, com a descrição). Dentro de 10 min "desfaz" é direto;
depois, o Jarvis diz o que foi e há quanto tempo ("A última ação foi há 2 horas: a aplicação de R$ 500,00 em CDB Plus. Desfaço?") e só o "sim" desfaz.
"O que você registrou" lista as últimas três. O Worker deixa desfazer recarga por 72 h (antes 1 h). Sem nada no registro: "Não há nada para desfazer nos últimos 3 dias".

**Consultor via JEV (14/10).** `cad_carteira`, `cad_aporte`, `cad_reserva_alvo` e `cad_metas` entram no roteador semântico (limiar de leitura 0,70, mesmo interruptor
`ROTA_JEV_NOVAS`, resposta mascarada no log). Simulação e "em quanto tempo chego a X" ficam só nos padrões (precisam de número). Medido com `rotaJev` em 30
frases: as 19 positivas (paráfrases de carteira, aporte, reserva, metas e as perguntas de sempre) acertaram; nenhum dos controles ("me dá uma ideia de
investimento", "devo comprar fundo imobiliário", "qual o melhor investimento pra mim", "minha meta é viajar 20 mil", simulação…) acionou intenção de consultor.

**Aviso mensal do consultor e "aportei" (14/10).** `Consultor.verificarAporte`, no tick de 15 min, das 9h às 20h: quando o livre PREVISTO para o fim do mês
passa da margem (e de `CONSULTOR_AVISO_MIN`, R$ 100), o Jarvis notifica E fala o mesmo texto — quanto dá para aportar e onde, pelo alvo e sem vender nada —
**uma vez por mês** (`CONSULTOR_AVISO_MES`, gravado ANTES de enviar). Só avisa depois que as receitas fixas do mês foram marcadas como recebidas (a previsão
conta um salário que ainda não caiu) ou a partir do dia 20. Guarda a sugestão em `FIN_APORTE_SUGERIDO` (3 dias). Quando ele diz **"aportei"** / "fiz o aporte",
o Jarvis repete a divisão e, no "sim", lança uma Aplicação por destino (`ap_<id>_<n>`); "aportei 800" refaz a divisão na mesma proporção; "aportei 500 no tesouro"
(com destino) é a aplicação comum; sem sugestão guardada calcula o plano de agora; "desfaz" tira todos os lançamentos do aporte. Interruptor
`CONSULTOR_AVISO_ATIVO=nao`; `ler_debug` com `consultorAviso:'ensaio'` mostra o que avisaria agora (sem enviar nem gravar) e `'teste'` envia de verdade um aviso
com números inventados (o "aportei" que se segue não grava nada).

**Destino do aporte durante a pausa do rebalanceamento (14/10).** Com `CONSULTOR_PAUSA_ATE` no futuro e `CONSULTOR_DESTINO_PAUSA` configurado, o plano de aporte (aviso mensal e "aportei") manda o aporte INTEIRO para esse destino em vez de dividir pelo alvo: "…O rebalanceamento está pausado até janeiro de 2027, então o aporte inteiro vai no cofrinho do Mercado Pago." O "aportei" confirma um destino só e lança UMA Aplicação com o nome dele. Passada a pausa (ou sem destino configurado) volta a dividir pelo alvo. O destino é `{rotulo, descricao}` e se configura por voz, com confirmação e desfaz: "o destino da pausa é o cofrinho do Mercado Pago" (o rótulo vira "no cofrinho do Mercado Pago"); "tira o destino da pausa" remove. Estado em 14/10: destino = cofrinho do Mercado Pago, pausa até 01/01/2027.

**Acompanhamento: comparação com a inflação e resumo do mês (14/10).** Duas respostas novas do consultor, só leitura:
- **Rendimento × IPCA, CDI e poupança** ("meus investimentos estão rendendo mais que a inflação?", "bati o CDI esse ano", "quanto rendeu minha carteira esse ano"): o rendimento do ano vem da
  caderneta (`investimentos.rendimentoAno`) e o percentual é APROXIMADO (rendimento ÷ saldo de começo, sem descontar aportes — a frase diz isso). Os índices são as séries PÚBLICAS do
  Banco Central (SGS: IPCA 433, CDI mensal 4391, poupança 195, ponto do dia 1), acumulados no ano e em cache por 6 h. **O BCB só responde com `User-Agent` de navegador** (sem ele devolve uma
  página HTML). Rede ou série fora do ar → compara só com o que veio, ou diz que não conseguiu os índices; nunca inventa.
- **Resumo do mês** ("como foi o mês", "balanço do mês", "como foi setembro"): renda, saídas, sobra antes de aplicar, aplicado/resgatado (`resumo.aplicado`) e previsão do fim do mês,
  com a comparação da sobra com o mês anterior (só se o anterior tem dados). Mês nomeado usa o resumo daquele mês (o futuro cai no ano passado).
Os dois também entram no JEV (`cad_indices`, `cad_mes`), com o mesmo interruptor `ROTA_JEV_NOVAS`. Ainda sem notificações do **Itaú** no Jarvis: só chegam Swile, Mercado Pago e Bradesco; para espelhar o
Itaú (e ações) é preciso incluir o app no filtro da macro e ver o texto REAL das notificações antes de escrever o parser. `ler_debug` com `financeiroAmostra:true` mostra, por app, os formatos guardados.

**Fechar e reabrir o mês por voz (14/10).** "Fecha setembro" / "fecha o mês" (o anterior) → o Jarvis repete renda, saídas, sobra e o livre que passa para o mês seguinte,
avisa das contas ainda sem marcar como paga ("Atenção: ainda há 2 contas…") e só o "sim" fecha (`POST /api/jarvis/fechar-mes`, `acao: fechar|reabrir`). O retrato é o MESMO do botão
do app: `snapshot()` em `src/calculos.js`, com teste de paridade contra o `app.js` (`test/paridade.test.js`), porque o livre de um mês fechado fica congelado e vira o ponto de partida
do seguinte. Regras do Worker: só mês que já terminou, desde o início da caderneta (`config.saldo_inicio`) e até 12 meses atrás; mês já fechado NÃO é refeito por voz
("Atualizar retrato" é no app). "Desfaz" de um fechamento reabre; "desfaz" de uma reabertura fecha de novo. `ler_debug` com `fecharMesProva:true` prova que o endpoint
recusa fechar o mês em curso / futuro / ação inválida sem mexer em nada. **Não houve fechamento real por voz ainda**: setembro já estava fechado e refazê-lo trocaria o retrato histórico;
o primeiro real será outubro, a partir de 1º de novembro.

**Itaú (14/10).** O app do Itaú entrou no filtro da macro, mas as primeiras notificações reais ainda não tinham chegado quando isto foi escrito; o parser exato foi escrito
em cima dos textos REAIS da caixa de notificações do app (título + corpo): "Pix recebido | Você recebeu R$ X de NOME, CPF XXX.nnn.nnn-XX." · "Feito. Pix enviado | Você enviou R$ X para NOME, CPF …" ·
"Pagamento recebido! | Recebemos o pagamento no valor de R$ X!…" (pagamento da FATURA do cartão). Fechamento de fatura, "fatura fechou" e boleto seguem as regras de sempre. O CPF vem mascarado:
os 6 dígitos do meio, comparados com `FIN_CPF_DONO` (Script Property), identificam o Pix para ELE MESMO (transferência entre contas: só avisa, não vira receita nem gasto).
Nada do Itaú registra sozinho: Pix recebido de outra pessoa pergunta a receita extra; Pix enviado a outra pessoa pergunta o gasto (origem `it`, id `it_`, com dedup); **pagamento recebido** acha a fatura ABERTA
de mesmo valor e pergunta "Marco Fatura X como paga?" (o sim usa a mesma ação de "paguei a fatura"; sem fatura de mesmo valor só avisa). Compra no cartão do Itaú ainda não apareceu em texto real:
segue o caminho genérico (um valor + palavra de compra, pergunta a forma de pagar). Valor que não dá para interpretar guarda o texto bruto (`tipo:banco_desconhecido`) e avisa. O app Itaú Investimentos
fica de fora (ações vêm depois). Se o texto do PUSH diferir do da caixa de notificações, cai no genérico/desconhecido em vez de errar; `ler_debug` com `financeiroAmostra:true` mostra os textos guardados.

**JEV além da caderneta (14/10).** O JEV (TypeSafe) deixou de ser só o roteador de intenções e ganhou cinco papéis, todos com interruptor em Script Property
(trocável por `config_fala`, lista fechada) e todos em fail-open: sem chave ou sem rede, vale exatamente o comportamento anterior.
1. **Pré-filtro de ferramentas** (`FERRAMENTAS_JEV` = `nao`|`adiciona`|`sim`, ligado em `sim`): o filtro por intenção de `_toolsPermitidas` era só regex. Agora uma requisição ao JEV
pergunta, por domínio (agenda, e-mail, Drive, tarefas, contatos, formulários, imagem, dispositivo, celular, Bíblia, web, lembrete por lugar, Swile, notificações, objetivos, segundo
cérebro), "o pedido precisa destas ferramentas?". `adiciona` abre o que a regex perdeu (≥ 0,60); `sim` também FECHA o que ela abriu à toa (≤ 0,08). O núcleo nunca sai; autorizações
e skills/scripts ficam só na regex (segurança); agendamento segue com o portão próprio. A pergunta recebe as últimas 3 mensagens, senão "e amanhã?" seria cortado. Medido ao vivo:
~300–550 ms, fechou 11 de 11 grupos que não eram necessários (14→10 ferramentas) e achou as paráfrases sem palavra-chave. Evento `gate:jev:ferramentas` (+abriu/−fechou);
`ler_debug` com `ferramentasJev:[frase | {frase, anterior:[...]}]` mede sem chamar o Gemini.
2. **Sim/não por intenção** (`TypeSafe.respostaSimNao`, `CONFIRMA_JEV`): com proposta aberta (gasto, Pix recebido, compra do Itaú, oferta de insight) e a regex sem pegar
("manda ver", "fechado", "melhor deixar quieto"), o JEV julga com a pergunta como contexto. "Sim" exige confiança 0,85 (grava dinheiro); "não" 0,70; dúvida ou "outra coisa" segue o
fluxo normal. Frases de mais de 12 palavras e "desfaz" não vão ao JEV. Evento `confirma:jev`.
3. **Categoria de gasto** (`CATEGORIA_JEV`): lugar que a lista de palavras não conhece vai ao JEV, que escolhe entre as categorias do app com "outros" de saída (≥ 0,80).
4. **Anti-injeção em 2ª camada** (`INJECAO_JEV`): onde a regex `_RE_INJECAO` dá negativo, o JEV julga se o texto dá ordens a uma IA. (a) Canal não confiável (anexo/terceiro): vira a
nota defensiva de sempre. (b) Resultado de `lerPagina`/`lerEmail`: ganha o campo `aviso_seguranca`; o texto não é alterado. Medido: 12/12. Nunca bloqueia; evento `hook:injecao_conteudo`.
5. **Anti-ação-inventada** (`ACAO_JEV`): pós-hook que generaliza o da agenda. Resposta curta com verbo de ação feita ("enviei", "agendei", "registrei") em turno SEM ferramenta bem-sucedida:
o JEV confirma se ela afirma ter executado algo (≥ 0,85) e então recebe o aviso "essa ação NÃO foi executada". Medido: 10/10. Evento `hook:acao_sem_fonte`.
6. **Controles do celular no roteador** (mesmo interruptor `ROTA_JEV_NOVAS`): `midia_pausar`, `midia_tocar`, `midia_proxima`, `midia_anterior`, `volume` (nível numa pergunta própria: mudo/baixo/médio/alto;
"indefinido" não age), `lanterna`, `naoperturbe_ligar`/`_desligar`. A regex de `_ctl` só pega "pausa/pula/volume" literais; "chega de música por agora", "tá alto demais", "preciso de uma luz aqui" iam ao modelo (20 a 160 s).
Agora o JEV só diz QUAL comando e o código chama `controlarDispositivo` com os mesmos argumentos e as mesmas frases da regex. Ação: limiar 0,85, só por voz; falha do celular é dita ("Não consegui agora"), nunca afirmada.
Medido em 33 frases: 20 de 23 positivas agiram (as 3 abaixo de 0,85 seguem para o modelo), 0 falso positivo em 10 controles ("toca Legião Urbana", "abre o spotify", "a lanterna está ligada?"). Evento `rota:jev:<intenção>`.
7. **Triagem do monitor de Gmail** (`Monitor.triar`, `MONITOR_GMAIL_JEV`, corte `MONITOR_GMAIL_JEV_CORTE` 0,15): os e-mails novos passam por UMA requisição ao JEV ("merece avisar o dono, dado o objetivo do monitor?"). Newsletter,
promoção e vaga genérica (JEV ≤ 0,15) não gastam o Gemini nem geram notificação; na dúvida avisa; sem chave/rede nada é descartado; o corte de tempo avança mesmo quando tudo é ruído. Medido: 4 ruídos descartados de 10
e-mails, todos os relevantes mantidos (boleto, colega, alerta de segurança, escola, Pix). Evento `monitor:triagem`; `ler_debug` com `triagemGmail:[{de,assunto,trecho}]` mostra sem avisar.
8. **Triagem do monitor de páginas** (`Web.julgarMudanca`, `WEB_MONITOR_JEV`, corte `WEB_MONITOR_JEV_CORTE` 0,15): o monitor passou a guardar o TEXTO da página (`texto`, 6000 caracteres) além do hash. Quando o hash muda,
compara as linhas que entraram e saíram e o JEV julga se a mudança importa para o que o dono descreveu ao monitorar ("preço do monitor Dell"). Data, contador, anúncio, banner de cookies e itens recomendados trocados (≤ 0,15) não notificam
(evento `web:triagem`); mudança real notifica COM o resumo das linhas novas ("Mudou: Preço: R$ 999,90"). Monitor antigo, sem texto guardado, avisa como antes na primeira mudança e passa a guardar o texto; sem chave/rede, avisa.
Medido: 7/7 (preço, estoque e inscrição aberta avisam; visitas, hora, ofertas e cookies calam; "ofertas do dia" ficou em 0,11, perto do corte).
9. **Voto do insight por JEV** (`TypeSafe.votoFeedback`, limiar 0,80, mesmo `CONFIRMA_JEV`): dentro da janela de feedback e com frase curta, "foi bem legal essa dica" vira 👍 e "já sabia disso" vira 👎 quando a regex não pegou. Medido: 17/18
(só "para de falar desse assunto" ficou sem voto; nenhuma frase de controle votou). A regex "bom dia" não vota mais 👍.
10. **Portão de agendamento com contexto**: o portão antigo (`_intencaoAgendamento`) também recebe as últimas 3 mensagens. Achado ao acompanhar os eventos reais: "e amanhã também" abria `agendarAlertaVoz`; com a conversa, não abre mais
(sem conversa continua ambíguo, e a ferramenta só é oferecida, o modelo decide).
Diagnósticos: `ler_debug` com `ferramentasJev` (agora mostra `criaAgenda`), `injecaoJev:[textos]`, `acaoJev:[respostas]`, `categoriaJev:[lugares]`, `triagemGmail`, `triagemPagina:[{antigo,novo,descricao}]`, `votoJev:[frases]` (nada é executado).
**Controle otimista nas escritas da caderneta (14/10, do post "Bidirectional Writeback" de Tanaike).** Entre o Jarvis repetir a proposta e o "sim" passam até 3 min (15 nas de banco); se o dado mudou no app nesse
intervalo, gravar pisaria na correção. Agora a proposta carrega o que foi dito e o Worker confere: `/api/jarvis/investimento` aceita `saldo_esperado` (a condição vai NO UPDATE, atômica: `WHERE ABS(saldo - ?) < 0.005`) e
`/api/jarvis/pagamento` aceita `valor_esperado` (o valor que ele ouviu da conta ou do salário). Divergência → **409** com `{conflito:true, atual}`, NADA é gravado, e o Jarvis diz o valor novo ("O saldo de X mudou na caderneta desde que
eu falei (agora R$ …)"). O "desfaz" do saldo também confere (só volta se o saldo ainda é o que o Jarvis gravou). Sem o campo, o Worker se comporta como antes (compatível com um Jarvis antigo). Prova ao vivo sem gravar:
`ler_debug` com `occProva:true` (409 nos dois endpoints). Meta e ajustes do consultor vivem em Script Properties, não no Worker, e ficaram de fora.

**Modo privacidade no web app (14/10).** Botão do olho na barra superior (ou **Ctrl+Shift+P**), lembrado em `localStorage` (`jarvis-priv`): borra o CONTEÚDO (texto e imagem das mensagens, cartões do dashboard, resumo do dia, lista de conversas, nome e
e-mail, instâncias do WhatsApp) e deixa a interface legível, para gravar demonstração (o repositório é vitrine). O que o apresentador digita no campo de mensagem continua visível. `html.priv` em `Stylesheet.html`; qualquer elemento novo entra com
`data-sensivel`. `tests-local/privacidade-ui.test.js` amarra cada seletor borrado a uma classe que a interface realmente gera (renomear `msg__text` sem atualizar o CSS faria o vídeo vazar dado sem erro nenhum).

**Busca semântica no Drive (`BuscaDrive.js`, 14/10, do post "Serverless Multimodal Vector Search" de Tanaike, sem BigQuery/Iceberg).** Ferramenta do agente `buscarArquivosDrive({consulta, tipo?, max?})` (só dono): devolve nome, tipo, data e o LINK do arquivo vivo,
por SIGNIFICADO ("o documento sobre o aluguel"). A Semantica.js continua sendo a busca da wiki. Diferenças deliberadas: 1 vetor por ARQUIVO (nome + tipo + 2.500 caracteres do texto), **quantizado em int8** (~1 KB por arquivo em vez de ~10 KB), guardado num
índice único `indice-busca-drive.json` no Drive (`BUSCA_DRIVE_INDICE_FILE_ID`), sem Firestore e sem o teto de 1.000 docs; a busca lê UM arquivo, centraliza os vetores (mesma correção de anisotropia da Semantica) e dá um empurrão pequeno a nome que contém a palavra.
Só entra texto que o Workspace lê de graça: Docs, Slides, Sheets (cabeçalho + primeiras linhas), .txt/.md/.csv; **PDF e imagem entram só pelo nome** (`parcial:true`; ler o conteúdo exigiria OCR e queimaria cota). Ficam de fora a lixeira, a pasta da wiki e nomes que casam
com `BUSCA_DRIVE_EXCLUIR` (regex em Script Property). **Privacidade:** o texto vai ao Gemini SÓ pela chave de faturamento (`Gemini.embeddar(..., {soPago:true})` recusa se só houver chave gratuita, que pode usar conteúdo para melhorar produtos); o índice guarda vetor, nunca texto.
Indexação: `BuscaDrive.tick()` no tick de 15 min (Agenda.js), **desligada por padrão** (`BUSCA_DRIVE_ATIVA=sim` liga, via `config_fala`); lote de ~40 arquivos / 70 s, RESUMÍVEL por token do iterador, incremental por `modifiedDate`, com varredura completa a cada 7 dias que remove o que saiu do Drive.
Medido ao vivo: ~6 s por arquivo (leitura do Workspace + embedding), então um Drive de milhares de arquivos leva dias no tick; 120 arquivos indexados à mão em 14/10. Sem índice, a ferramenta cai na busca de texto do próprio Drive e avisa que é por palavra-chave. `ler_debug` com `buscaDrive`:
`true` (status) · `{consulta,k,tipo}` (busca) · `{rodar:true,maxArquivos}` (indexa um lote) · `{simular:true}` (conta sem gravar) · `{limpar:true}`.

**Correções achadas nos logs reais de 14–15/10 (primeira compra do Swile depois da migração: registrou certo; o resto do log mostrou isto).**
- **`buscarConhecimento` levava 13–16 s** em perguntas simples ("o que falta eu fazer"): o agente passava a FRASE inteira como termo, o Drive não a achava e `WikiMemoryService.buscarNoWiki` caía numa varredura recursiva de 30 arquivos que nunca poderia
  casá-la (12,9 s medidos por `ler_debug` com `tempoConhecimento`). Frase de mais de 4 palavras agora volta vazia SEM varrer (35 ms); o semântico cobre linguagem natural.
- **Ferramentas de conhecimento fora do núcleo quando o JEV tem certeza** (modo `sim`): nova pergunta "precisa consultar o que ele guardou?"; com probabilidade ≤ `FERRAMENTAS_JEV_REMOVE_CONH` (0,15 em produção) saem `buscarConhecimento`,
  `buscarSemantico`, `lembrarDeConversas` e `buscarNoWiki`. Medido em 18 frases: nenhuma pergunta sobre o que ele anotou/guardou perdeu a ferramenta; pedidos de agenda, spotify, lanterna e hora perderam. "o que falta eu fazer" ainda não é cortada (o JEV a acha ambígua).
- **Rota com o pedido repetido pelo reconhecimento de voz** ("Rua José rota para Rua José Pereira 185 no Estoril" virou o destino inteiro): `_destinoDoPedido` agora usa o que vem depois do ÚLTIMO "rota/ir/me leva … para".
- **Monitor de páginas:** título decodificado ("&amp;" → "&") e resumo da notificação com as linhas mais informativas (a notificação veio com três datas, "Sep 15, 2026 | …").
- **Gastos por categoria na caderneta** (pedido real que caiu em "Ainda não sei responder" e depois no modelo): o Worker passou a mandar `resumo.gastosMes` (total, por categoria com quantidade e maior lançamento, 5 maiores; só DESPESAS lançadas no mês, inclusive as pagas no voucher; faturas e contas fixas ficam de fora).
  O Jarvis responde "liste os gastos fora de mercado e alimentação", "quanto gastei com saúde", "gastos por categoria" (padrão em `Financas._interpretarGastos`, antes da exclusão do Swile, só com sinal explícito) e, por paráfrase, a intenção JEV `cad_gastos` com a categoria numa pergunta própria.
  "Onde gastei" e "quanto gastei no swile essa semana" continuam sendo do Swile; mercado continua no orçamento. "Quanto gastei essa semana" agora soma TUDO (ver abaixo).
- **Gastos por BANCO e categorias inclusivas (15/10, dos testes que ele fez às 08:41).** "Liste os gastos da categoria mercado alimentação" devolvia TODAS as categorias; agora pede só essas (`categoria:[…]`, o contrário de "fora de"). "Gastos do cartão **Mercado Pago**" caía no orçamento do SUPERMERCADO:
  "mercado pago" agora é normalizado para o banco antes de qualquer regra (`mercadopago`) e vira `{tipo:'gastos', origem:'mp'}` (também `bd` Bradesco e `it` Itaú). O Worker manda `gastosMes.porOrigem` por prefixo do id do lançamento (`mp_/bd_/it_` = notificação do banco, `sw_` Swile, `vz_` voz,
  o resto = digitado no app); só entra o que o Jarvis registrou, e a resposta diz isso. O JEV ganhou as escolhas `mercadopago`, `bradesco`, `itau` e `mercado_alimentacao` na pergunta `categoria_gasto`. O fragmento "gasto em lugar fora da lista" (sem verbo de pergunta, dito logo depois de outro pedido) vale como consulta
  só no SUBSTANTIVO "gasto(s)", com "fora" e sem número (nunca "gastei 50 fora de casa"); "lista" só conta como verbo ("lista os/as/me"). "Quanto gastei essa semana" continua sendo do Swile, mas agora diz "No cartão Swile, nos últimos 7 dias…" (a frase solta soava como o gasto total).
- **"Quanto gastei essa semana" soma TODAS as despesas (15/10, pedido do dono).** Antes era só o extrato do Swile ("R$ 187,32 no total", que soava como o gasto total). Agora `Financas` responde `{tipo:'gastos_semana'}` com o Worker mandando `gastosMes.semana`: hoje e os 6 dias anteriores
  (atravessa a virada do mês), total, nº de despesas, 3 maiores categorias, o maior gasto e quanto foi pago no cartão Swile (todo lançamento com meio Voucher/Mobilidade, inclusive o digitado no app). Variações: "nesta semana", "nos últimos 7 dias", "quanto saiu da minha conta nos últimos dias" (JEV: `cad_gastos` com
  `categoria_gasto: semana`). Com Swile/voucher/mobilidade, categoria, mercado ou banco na frase NÃO é o total da semana: Swile segue no extrato do Swile ("No cartão Swile, nos últimos 7 dias…"). `gastos_swile` no JEV passou a exigir que ele fale do cartão de benefícios. "Quanto gastei hoje" e "ontem" também somam tudo (abaixo).
- **"Hoje" e "ontem" também somam todas as despesas (15/10).** O Worker manda `gastosMes.dias.{hoje,ontem}` (mesma forma da semana, via `periodo(de, ate)`); `Financas` responde `{tipo:'gastos_dia', dia}` ("Hoje você lançou R$ … em N despesas…", "Ontem …", ou "Hoje não há despesas lançadas").
  Mesmas exceções da semana (Swile, categoria, mercado ou banco na frase seguem o caminho de antes) e "o que eu gastei ontem" também é pergunta; JEV: `categoria_gasto` ganhou `hoje` e `ontem`.
- **Classificar melhor "Outros": o dono ensina, ninguém adivinha (15/10).** Medido: dos 6 lançamentos em Outros (R$ 305,51, todos digitados no app), 3 eram Outros de verdade e 3 eram ambíguos sem contexto, e o JEV sozinho classificou "Railway" (hospedagem) como **Transporte com 0,98**
  (leu ferrovia). Por isso: (1) **regra ensinada por voz** — "Railway é Trabalho" / "classifica o X como Lazer" (`ACOES.ensinarCategoria`, propor → sim → desfaz): guarda `{termo, categoria}` em `FIN_CAT_REGRAS` (até 50) e, se houver gasto com o termo em Outros, oferece trocá-lo;
  `categoriaDe` consulta as regras do dono ANTES da lista de palavras e do JEV, então vale para as notificações de banco e a voz dali em diante; (2) **"reclassifica os gastos em Outros"** (`ACOES.reclassificar`): só propõe o que tem regra do dono ou lista de palavras CONFIRMADA pelo JEV (mesma categoria, ≥ 0,85);
  sem certeza, não muda nada, lista os maiores e ensina a ensinar; (3) novas palavras de hospedagem/dev na lista de Trabalho (railway, render, heroku, digitalocean, netlify, supabase, firebase, notion, chatgpt…). Worker: `POST /api/jarvis/categoria` troca SÓ a categoria de DESPESA, até 20 por vez, e só se ela ainda está como o Jarvis leu
  (`de`; "Outros" casa com vazio): controle otimista no próprio UPDATE, então nunca pisa uma categoria que ele escolheu no app; o desfaz é a mesma chamada com `de`/`para` trocados. `ler_debug` com `outrosDiag:true` lista os itens de Outros com a escolha bruta do JEV (nada é gravado).
- **Resposta financeira do JEV sempre no aparelho (15/10).** A regra "financeiro fica local mesmo longo" só cobria as rotas `caderneta`/`caderneta_acao`: uma resposta do JEV (rota `jev`, intenção `cad_*`) de 305 caracteres passou do limite curto e foi sintetizada na nuvem (7,8 s, valores gravados num arquivo de áudio no Drive).
  Agora `_financeiraJev` (rota `jev` + `_ROTA_ULTIMA` começando em `cad_`) entra na condição de falar local. Verificado nos eventos: `voz:entrega:local · jev · 306 car.`.
- **Instrumentação:** `Heartbeat.medir` guarda QUANDO foi o pico de cada gatilho (`maxEm`). Ontem o `tickAlertasVoz` teve um pico de 220 s sem causa conhecida; compare `maxEm` com os eventos.

**O Gemini TTS FALAVA a instrução de estilo (15/10).** O briefing da manhã abria com "Leia em voz alta em tom de narrador sério estilo jornalista de telejornal. Bom dia, Bruno…". `Voz.sintetizarGemini` montava `'Leia em voz alta em ' + estilo + ': ' + texto` e o modelo lite lia o prefixo
como se fosse texto. Provado transcrevendo o áudio com Cloud Speech (`ler_debug` com `ttsEco`, que sintetiza a abertura com variantes de prompt, transcreve e, com `julgarTom:true`, pede ao Gemini que OUÇA e classifique o tom). Medido: "Leia em voz alta em …:" e "Diga em …:" → falados;
"Say in …:" → falado e deturpado; `[tag]` → não fala mas o tom é inconstante; `systemInstruction` → HTTP 400 neste modelo; **perfil + transcrição** (`# PERFIL DE ÁUDIO
Estilo: …

## TRANSCRIÇÃO
<texto>`) → não fala E o tom obedece. Agora é o formato de `_promptTts`; vale para TODA fala pelo Gemini TTS
(briefings, despertador, lembrete de ponto e o que mais usar o motor gemini), que tinham o mesmo prefixo. Sem estilo, a voz Iapetus já soa séria; o `TTS_STYLE` em produção era "tom de narrador serio, estilo jornalista de telejornal" e passou a "caloroso, simpático e acolhedor, como quem dá bom dia a um amigo"
(`config_fala` aceita `TTS_STYLE`, até 120 letras; voltar é só gravar o texto antigo). O conteúdo do briefing (a 1ª frase sobre tempo e alertas) não foi mexido.

**Acompanhar o JEV na produção:** `ler_debug` com `n:200` e filtrar os eventos `gate:jev:ferramentas`, `gate:jev:agenda`, `confirma:jev`, `hook:acao_sem_fonte`, `hook:injecao_conteudo`, `monitor:triagem`, `web:triagem`, `rota:jev:*`
(os `hook:acao_sem_fonte` de 14/10 22:02 são do ensaio `acaoJev`, não de uso real).
Revisão diária automática: tarefa agendada `revisao-diaria-jev` (todo dia ~08:40, só leitura, roda enquanto o app Claude estiver aberto; se estiver fechado, roda na próxima abertura). Ela executa `node diagnostico_jev.js 24` (lê os eventos, sem segredo no arquivo: o token vem do `diagnostico.js`, que está no .gitignore) e relata acertos, falsos positivos e latência.

**Fila de falas** (`controlarDispositivo('falar')`): a fala nova espera a anterior
acabar, **fora do lock**, em passos de 15 s, até 110 s. A duração vem do áudio (WAV
do Gemini = bytes/48 ms; OGG ≈ 14 caracteres/s; teto 150 s). Antes dormia no
máximo 30 s com o lock na mão e passava por cima de briefings longos (13/10).
Briefing perdido: `ULTIMO_BRIEFING` guarda o texto do último falado, e a voz
"repete o briefing" (`repetir_briefing`) agenda a repetição em 1 min; sem nada
guardado, refaz um novo. Se o áudio parar no meio sem fala por cima, procurar
`Killing ... com.arlosoft.macrodroid` no `adb logcat`: em 13/10 a Play Store
atualizou o WebView e o Android matou o MacroDroid.

**Lembrete de ponto cede ao Sisponto (14/10).** Ele bateu o ponto às 14:00:29 e o lembrete das 14:00 saiu às 14:01
(o tick é de 1 min). Agora o tick de `AlertasVoz`, antes de falar um alerta `tag:'ponto'`, pergunta a `_pontoJaRegistrado`
se o Sisponto notificou entre 30 min antes do horário e agora; se sim, cala, marca o dia e deixa o evento
`alertaVoz:suprimido`. Fail-open: sem ler as notificações, lembra como antes. A cobrança de ausência já olhava isso.

**Folga e feriado** (`folga_ponto`): "hoje é feriado / não trabalho hoje / amanhã
estou de folga" grava o dia em `PONTO_FOLGAS` ("cancela a folga de amanhã" tira); o tick e a cobrança "ponto
ausente" calam nesse dia. O Jarvis não pula o ponto sozinho em feriado (ele pode
trabalhar); o despertador só avisa "Hoje é feriado nacional: X". `PONTO_PAUSA_ATE`
continua valendo para férias.

**Briefing sem fonte não entra**: pesquisa sem páginas lidas é descartada, e as
três buscas rodam em paralelo (`Gemini.pesquisarWebVarias`). Evento
`briefing:inicio` marca o começo; início sem `alertaVoz:briefing*` depois = a
execução morreu no teto de 6 min.

**Notificações do celular** entram numa fila (`_notifEnfileirar`) e são
processadas por loopback + tick de 1 min; janela de fala padrão 06:00–22:00.

**Links para a macro** passam por `_urlParaMacro`: a ação "Abrir página" do
MacroDroid re-codifica a URL, então o termo vai cru com `+` nos espaços, e
`spotify:search:` vira o App Link https.

### Macros em uso (MacroDroid, Redmi Note 11, Android 13)

Conversa Premium **v6** (voz → `voice_command` com `rid`, 2 repetições),
Falar **v6** (`jarvis_falar` premium → `Download/Jarvis/{arq}` no canal de alarme,
`jarvis_falar_direto` / `jarvis_falar_texto` / navegar / abrirurl),
Mídia **v4**, Notificações Premium (com repetição), Notificar, Ponto (só
Sisponto), Não Perturbe, Volume, Lanterna, Telemetria, Viagem. Os `.macro`
**não** ficam no repo (têm o token e a URL do webhook): as cópias geradas vão
para `/sdcard/Download` no celular.

Peculiaridades medidas via ADB:
- "Simular botão de mídia" manda broadcast `MEDIA_BUTTON`, que o Android 13
  bloqueia. O modo "sessão de mídia" exige o pacote exato do app. A Mídia v4
  usa "enviar comandos ao player" (`dispatchMediaKeyEvent`).
- Query string do webhook preenche a variável local de mesmo nome.
- Magic text vale no caminho de gravação do HTTP (`saveResponseAllFilesAccessPath`)
  e no nome do arquivo do "Tocar som" (`allFilesFilename`) — conferido no DEX.
- Testar pelo ADB: `cmd media_session dispatch play`, `dumpsys media_session`
  (estado 2 = pausado, 3 = tocando), logcat de `SetVolumeActivity` (macro
  Falar começou) e `SynthHandler` (TTS falando).
- scrcpy com áudio disputa o microfone com a macro: usar `--no-audio`.

**Relatórios dos botões do chat (15/10).** "Automação e Objetivos → Triggers rápidos" mandava "Execute a automação: Relatório de FIIs" ao modelo; não existe automação com esse nome, ele respondeu "não encontrei" e depois inventou uma tabela do IFIX. Agora `_rotaDireta` (Code.js), ANTES do modelo, entrega: **Investimentos / FIIs** (`Financas.interpretarRelatorio` + `Financas.relatorio(consulta,'chat'|'voz')`, TODAS as aplicações ou uma classe: fii, renda fixa, tesouro, ações, liquidez; saldo, peso, alvo, rendimento no ano, liquidez, data do saldo, concentração >40%, saldo velho >45 dias; o Worker passou a expor `rendimentoAno/liquidez/taxa/atualizado` por investimento) e **Atividades** (`_relatorioAtividade`: log das últimas 24 h, sem modelo). Análise de MERCADO ("principais FIIs do IFIX", cotação, melhores) NÃO é interceptada: segue ao agente com pesquisa e fonte. A mesma frase por voz ("relatório dos meus investimentos") responde um resumo curto. Prova ao vivo sem falar: `ler_debug` com `relatorioTeste:['frase',…]`. Cuidado ao gerar código por `node -e`: `\b` virou backspace e o hook nunca casava.

**Mercado Pago, 2º formato de notificação (15/10).** Uma compra de R$ 32,99 não entrou na caderneta: o push veio como título "Você pagou <ESTABELECIMENTO>" (sem valor) e corpo "Debitamos R$ X da sua conta.", e `_bancoParse` só conhecia "Você pagou R$ X a Y" (valor no título); caiu nas regras de sempre (`notif:processada · avisar`) sem registrar nada e sem erro. Agora o valor vem do corpo (`Debitamos … da sua conta` = débito/Pix, registra sozinho; "fatura" + valor = crédito), o estabelecimento fica como o push trouxe (truncado). Reprocessada a compra real com `bancoSimular` (`executar:true`, `em` = hora original). Lição: formato novo de notificação financeira desaparece em silêncio; `ler_debug` com `financeiroAmostra:true` e as notificações da hora mostram o texto bruto.

**File Search e o teto de gasto do Google (19–20/10).** `FileSearchDrive.js` indexa o CONTEÚDO dos PDFs (e Google Docs exportados em PDF) num store do File Search da Gemini API e responde com citação do arquivo (ferramenta do agente `buscarNoConteudoDosArquivos`; `diagFileSearch` no `ler_debug` como `fileSearch`: `{}` status · `{simular:true}` conta sem enviar · `{rodar:true}` um lote · `{consulta}` pergunta · `{teste:true|'texto'}` teste vivo com store descartável · `{limpar:true}` apaga o store). **Desligado por padrão** (`FILE_SEARCH_ATIVA=sim` liga, via `config_fala`): diferente do vetor da BuscaDrive, o store GUARDA o arquivo inteiro no Google. Guardas: SÓ a chave de faturamento (envio e pergunta; nunca cascata para as gratuitas), fora a lixeira, a wiki, nomes de credencial e `FS_EXCLUIR` (regex), `FS_MAX_MB` (15), `FS_MAX` (500), lote de `FS_LOTE` (3) por tick de 15 min, nova tentativa de um documento recusado só depois de 24 h e no máximo 3 vezes. Simulação em 20/10: 301 arquivos (297 PDFs, 4 Docs), 175 MB, 0 excluídos: ~1 dia de tick para indexar tudo. Formato real da API (medido): o envio resumível (`uploadToFileSearchStore`, bytes como BLOB no passo B) devolve na hora `response.documentName`; consultar a operação depois traz só `{name}`; o estado vem do documento (`STATE_PENDING` → `STATE_ACTIVE` ou `STATE_FAILED`); `displayName` leva `nome · idDoDrive` para a citação abrir o arquivo vivo. **Bloqueio achado ao testar: o Google está recusando a chave paga com HTTP 429 "Your project has exceeded its monthly spending cap"** (teto de gasto do PROJETO no AI Studio, diferente do teto ESTIMADO do GastoIA): o upload "funciona" e o documento fica `STATE_FAILED` sem mensagem, a voz premium (TTS) recebe 429, e a cascata geral cai em silêncio para as chaves gratuitas (`geminiTeste` mostrou `tier: free` com `GEMINI_ORDER=billing_first`). Desde ~21:10 de 19/10. Agora: `Gemini.notarFalha/notarSucessoPago/capGoogle` (property `GEMINI_CAP_GOOGLE`, 7 dias) e `Gemini.sondarChavePaga` (um embedding de 1 palavra, cache de 30 min) alimentam um banner no cartão Custos de IA e um alerta no cartão Saúde; `Gemini.gerarComModelo(..., {soPago:true})` (conciliação por print e Laboratório) recusa em vez de cair para a gratuita. Ajuste do teto: ai.studio/spend.

**Conciliação por print, caderneta no chat e anexo que reabre (19/10).** Falhas achadas nos logs de 17–19/10: (1) duas compras do cartão Mercado Pago (Atacadão R$ 145,27 em 16/10 e Posto R$ 150,00 em 18/10) NUNCA chegaram como notificação (as de 16/10 10:27 e 19:10 e a de 17/10 18:07 chegaram e foram registradas; Bíblia e Sisponto chegaram o fim de semana todo, então a macro estava viva; hipótese mais provável: celular sem sinal na viagem e a macro não reenvia depois — não provada; a caixa de notificações agora mostra o **último push por app** para notar silêncio); (2) ele anexou o print dos gastos pedindo o ajuste e o chat respondeu que não tinha ferramenta, porque a cadeia de ações da caderneta (gasto, "sim", "desfaz") só existia na VOZ; na mensagem seguinte o modelo inventou um "novo panorama" com saídas e sobra que ninguém calculou; (3) o print "não abria mais" ao reabrir a conversa: a imagem só vivia na memória da página e o histórico guardava só o nome. Correções: o **chat passou a usar a mesma cadeia da voz** (`Financas.conversar` em `askIA`, o modelo continua sem gravar); **`Conciliacao.js`**: com imagem E pedido de ajuste/conferência, o modelo só LÊ o print (saída estruturada com esquema, `Gemini.gerarComModelo`; texto dentro da imagem é dado), `validar` revalida cada campo (só saídas, valor ≤ R$ 20.000, data nos últimos 45 dias — NaN-safe —, meio conhecido), `casar` cruza com as despesas da caderneta (`GET /api/jarvis/lancamentos?de&ate`, Worker, só leitura, ≤ 62 dias) por mesmo valor e até 1 dia de diferença, e a resposta mostra a tabela ✅/➕ e pergunta; o "sim" registra pela rota estreita `POST /api/jarvis/gasto` (origem mp, com dedup contra o que ele digitou; `ACOES.conciliar`) e o "desfaz" tira o conjunto. "Veja os ajustes na caderneta" virou a pergunta do mês (código). **`_finSemFonte`**: resposta do MODELO com ≥ 2 valores e vocabulário da caderneta, a uma pergunta sobre ela, sem consulta da caderneta no turno, é trocada por um aviso (evento `hook:financeiro_sem_fonte`; não vale para respostas do código nem com anexo). **Miniatura**: ao anexar, o navegador gera um JPEG de até 150 KB (`miniaturaDe`) que vai com a mensagem; o servidor guarda até 3 (≈ 420 KB, só JPEG em data URL) em `anexo.thumb/outros`; ao reabrir a conversa o anexo abre; o de antes de 19/10 avisa que o original não foi guardado (o Drive só guarda quando se pede para arquivar). Prova viva sem gravar: `ler_debug` com `conciliarTeste:{base64,mime,texto}` (lê o print com o Gemini e compara com a caderneta de verdade).

**Script Properties (08/11).** Passam de 50 e a lista do editor fica SOMENTE LEITURA: gerenciar por código (`Propriedades.js`: `auditarPropriedades`, `limparPontoCobradoEnsaio/Executar`; só nomes, nunca valores; a limpeza grava backup com valores no Drive e começa em ensaio). Eram 312, com 177 de `PONTO_COBRADO_<data>_<min>` de dias passados (o ponto nunca as apagava); agora são 135 e todas têm uso (`HB_*` e `PROATIVO_CD_*` são nomes montados em código). O ponto passou a limpar as marcas antigas ao gravar a nova.

**Laboratório e Automações — REMOVIDOS (08/11).** As duas abas e o `Laboratorio.js` (playground do Gemini e galeria de automações) saíram na fase 1 da nova cara do web app: interface, funções do servidor (`laboratorio*`, `automacoes*`, `automacao*`) e testes. A coleção `automacoes` do Firestore ficou intacta (nada foi apagado) e o histórico do git guarda o código (commit anterior a esta remoção). Os relatórios dos botões (Investimentos, FIIs, Atividades) seguem pelo chat e pela voz com as mesmas frases; só o atalho em botão saiu. `Gemini.gerarComModelo` ficou (Conciliação e File Search usam).

**Nova cara do web app (08/11, @568 e @569).** Refinamento, não troca de identidade (ciano e os dois temas ficam). Fase 1: Laboratório e Automações removidos. Fase 2: o Chat é a tela inicial, a barra lateral tem Chat, Dashboard e Dispositivo, com Configurações, Sair e o tema no rodapé; o WhatsApp só aparece com `WHATSAPP_ATIVO=sim` (flag `whatsappAtivo` de `estadoAssistente`); escuro é o padrão; os controles neumórficos viraram `--ctl-shadow`/`--ctl-inset`; texto secundário com contraste de 4,5:1. Fase 3: compositor de uma linha no celular, mensagens e tabelas refinadas, bloco de erro (`is-erro`) para respostas que começam com ⚠️. Fase 4: o Dashboard tem três zonas (`#dashHoje` com Finanças e Notificações, `#dashDia` com o resto, `#dashSistema` recolhido com Saúde, Custos, Monitores e a telemetria) e um selo com o pior estado entre Saúde e Custos; crítico abre a seção sozinho. Achado na fase 4: `atResumo`, `rvResumo` e `lpResumo` nunca foram definidos (ReferenceError desde o primeiro commit, que impedia ligar o clique dos cartões). Ponto de retorno: @566.

**Dashboard: Custos de IA e Saúde do sistema (16/10).** Mais dois cartões, cada um com a sua chamada (`dashboardCustos`, `dashboardSaude`) e o ↻ próprio. **Custos** (`_custosMontar` sobre `GastoIA.estado()` + properties): barra do gasto com a projeção e as marcas de 50/80/100% do teto, média por dia, dias até o teto, tabela por modelo (chamadas, R$, parte), modelos em uso (agente, reserva, busca, voz, imagem) e a trava; sempre rotulado como estimativa, não fatura. **Saúde** (`_saudeMontar`, pura): jobs do `Heartbeat.status`, diário de gatilhos (`DIARIO_GATILHOS`: vezes, média, pico e hora, erros), orçamento de gatilhos (soma do tempo ÷ ≈ 90 min/dia), último briefing (`ULTIMO_BRIEFING` + eventos `briefing:inicio` × `alertaVoz:briefing*`: duração, ou "começou e não terminou" depois de 8 min), `BuscaDrive.status` e falhas das últimas 24 h; o selo é crítico (job atrasado ou sem gatilho), atenção (erro, pico > 200 s, orçamento > 70%, briefing > 240 s ou sem terminar, > 5 falhas) ou ok. Nenhum dos dois chama o Gemini. Primeira leitura real (16/10): gatilhos em 43% do orçamento diário; o tick da Agenda (15 min) levou média de 18,7 s e pico de 147 s por causa da indexação do Drive.

**Dashboard: cartão Finanças e caixa de notificações (16/10).** Dois cartões no topo do Dashboard, cada um com a sua chamada (`dashboardFinancas`, `dashboardNotificacoes`; o resto do painel não espera por eles). **Finanças** (`Financas.painel`): livre hoje, previsão do fim do mês, a pagar, vencimentos, investido, reserva, gastos hoje/semana/mês e as últimas ações do Jarvis, tudo vindo do resumo da caderneta. **Notificações**: as 40 últimas do celular; as de Swile, Mercado Pago, Bradesco e Itaú são classificadas por `_notifFinClassificar` cruzando com a coleção `financeiro` (registrada, aguardando, pendente, recusada) e, sem registro, com os parsers: *reconheci mas não há registro* (botão **Reprocessar**, idempotente, só banco) ou *formato não reconhecido* (vermelho, selo ⚠, **Copiar texto** e **Visto**; o Visto vale só no navegador). Mercado Pago e Bradesco com valor + verbo de transação que nenhum formato conhece agora viram `desconhecido` em `_bancoParse` (guarda o texto bruto e AVISA, como o Itaú já fazia; `_pareceTransacao` deixa de fora promoção, saque, limite, fatura, rendimento): foi assim que o formato novo do Mercado Pago de 15/10 passou em silêncio. Teste ao vivo sem tocar na caderneta: POST `notificacao` (webhook real) com texto marcado TESTE.

**Mercado dos FIIs, cotas e proventos (15/10).** O relatório de FIIs (`Financas.relatorio` com `classe:'fii'`) agora traz, ao lado da caderneta, a seção "Mercado dos fundos" lida por `MercadoFii` do Funds Explorer (parser sobre o HTML real, cache 15 min, link da fonte e hora da leitura; a página não informa a hora da cotação; página fora do ar → só a caderneta). O relatório de **cofrinhos** (`classe:'liquidez'`, botão Cofrinhos) soma uma pesquisa na web com fontes (`Gemini.pesquisarWeb`, cache 6 h), rotulada como resumo de busca. **Cotas**: coluna `cotas` em `investimentos` (migração 005 aplicada no D1; campo no app; `POST /api/jarvis/cotas` com `cotas_esperadas`). Por voz, no molde propor → sim → desfaz: "tenho 5 cotas do KNRI11 e 65 do MXRF11" (`ACOES.cotas`) e "lança os proventos dos fundos" (`ACOES.provento`: cotas × valor do último rendimento, só dos que já pagaram, soma ao `rendimento_ano` via `POST /api/jarvis/rendimento` com `rendimento_esperado`; `FIN_PROVENTOS` impede lançar o mesmo data-com duas vezes; NÃO mexe no saldo nem no livre). O chat passou a renderizar markdown seguro (tabelas, títulos, negrito, citação, link http(s), HTML escapado antes) só quando o texto tem tabela ou título (`pareceMd`/`mdSeguro` em `Javascript.html`; antes era `textContent` puro e as tabelas saíam como `| a | b |`).

### App Android próprio (substitui o MacroDroid; código em `android/`, plano em `docs/android-app/PLANO.md`)

App Kotlin (`dev.jarvis.companion`) que recebe ordens do Jarvis por **FCM** e as confirma (ack). Versão atual **0.17.1-visual** (versionCode 55; 0.17.1 cabeçalho sem o modelo do aparelho e com linha de base, plural certo no resumo, gastos em três blocos, notificação com título e texto separados · 0.17 apagar balões do Chat e 🔊 nas notificações do Dashboard · 0.16.4 fila de confirmações destravada · 0.16.2 cartões de mídia · 0.16 modo viagem e cartões de fotos/vídeos no chat · 0.7 controles, Sisponto, telemetria e Wi-Fi · 0.8 botões Sim/Não/Desfaz · 0.9 assistente e widget · 0.10 saúde · 0.11 Compose · 0.12 orbe com estados · 0.13 ouvir de novo · 0.14 cerca geográfica · 0.15 notificação interativa), instalada por
`adb install -r` ou pelo Arquivos (`node android/entregar.mjs` compila e copia o APK para `Download/jarvis-fase1.apk`; depois do build, `git checkout
android/gradle/wrapper/gradle-wrapper.properties`, que o Gradle sobe para uma versão incompatível). Abas **Chat | Dashboard | Dispositivo** (Dashboard lê a rota
`android_dashboard`, só leitura). Rotas do Web App com `ANDROID_API_TOKEN` próprio: `android_registrar`, `android_ack`, `android_conversa`, `android_voz`,
`android_notif_config`, `android_notificacao` (modos `ANDROID_NOTIF` nao|sombra|sim), `android_dashboard`, `android_telemetria`, `android_presenca`, `android_callback`, `android_viagem`, `android_live`.

**Canais, cada um com seu interruptor** (`config_fala`): `ANDROID_FALAR` (fala, desde 08/11), `ANDROID_NOTIF` (**`sim` desde 10/11**; passou pela sombra com 11 pares de texto idêntico, 1 de app financeiro: o saque do Bradesco),
**`ANDROID_CONTROLES`** (fase 4, ligado em 10/11), **`ANDROID_CONTROLES_FALLBACK`** (nao por padrão), **`ANDROID_NOTIFICAR`** (sim, 10/11) e **`ANDROID_TELEMETRIA`** (**`sim`** desde 10/11 18:16, depois de resolvido o Wi-Fi em segundo plano; ver abaixo).

**Notificações pelo app com `ANDROID_NOTIF=sim` (10/11).** `NotificacaoService` captura só os apps da lista `ANDROID_NOTIF_APPS` (pacote exato com `=` ou trecho do nome) e manda pela fila com reenvio
(`NotifFila`); o servidor deduplica por 5 min o hash `app|título|texto`. Notificações que o app envia levam o campo `pacote` preenchido; as da macro têm `pacote` vazio, e é assim que se distingue
a origem em `ler_debug` (`notificacoes`). Desativados no MacroDroid em 10/11: **Jarvis Notificações Premium** e **Jarvis Ponto**. Ainda sem a prova de uma compra real (Swile, Mercado Pago, cartão) passando só
pelo app. A macro vigiava também Gmail, Itaú Investimentos, BHBUS+ e o app de transporte, que NÃO estão na lista do app. Reverter: `config_fala` `ANDROID_NOTIF=sombra|nao`.
**Achado de 10/11 (a notificação da Bíblia que "não falou"): o app mandava o PACOTE no lugar do NOME.** O Android 11+ escondeu o app da Bíblia do Jarvis (`AppsFilter: dev.jarvis.companion -> <pacote> BLOCKED` no logcat), o
`getApplicationLabel` falhou, o app mandou `app = pacote`, e o servidor, que filtra por NOME (`NOTIF_APPS`, `NOTIF_FALAR_APPS`), descartou em silêncio: sem evento, sem documento, e foi por isso que nada chegou depois que o canal virou `sim`. Correção (0.7.4):
`QUERY_ALL_PACKAGES` no manifest. Conferência: `adb shell am start -n dev.jarvis.companion/.MainActivity --ez rotulos true` grava nos eventos do app o nome que ele resolve para cada pacote da lista (todos resolveram). A fala vem de `NOTIF_FALAR_APPS` por nome;
o app nunca mandou `falar` (a macro também não). Lição: o servidor ignora notificação de app fora do `NOTIF_APPS` sem deixar rastro; ao suspeitar de notificação perdida, olhar o logcat do aparelho antes do servidor.

**Abertura do Sisponto pelo app (0.7.1, `AberturaApps.kt`).** O Sisponto não emite notificação ao bater o ponto (confirma por tela); a macro Jarvis Ponto usava o gatilho "Aplicativo iniciado" e mandava "Ponto registrado | Abertura do app Sisponto".
O app faz o mesmo com `UsageStatsManager`: a cada 10 s, enquanto o `NotificacaoService` está vivo, lê os eventos de uso; um `ACTIVITY_RESUMED` do app do Sisponto com o app antes fora da frente vale uma abertura (trocar de tela
não repete; no mínimo 2 min entre eventos). Envia o MESMO evento pela fila de notificações (app `Sisponto`, título `Ponto registrado`, texto `Abertura do app Sisponto`, `pacote` preenchido) e só com o canal ligado e o Sisponto na lista.
Exige o "acesso a dados de uso" (`adb shell appops set dev.jarvis.companion GET_USAGE_STATS allow`; a tela Dispositivo → Notificações mostra "Abertura do Sisponto: Vigiada"). Provado em 10/11 às 17:03 (app 3 s depois da macro, evento idêntico).
Atenção: abrir o Sisponto num teste conta como ponto batido e cala o lembrete seguinte.

**Telemetria e avisos pelo app (0.7.2/0.7.3, @588).** `android_telemetria` (token do app) grava na mesma coleção `telemetria_dispositivo` e roda os eventos proativos pela função única `_telemetriaRegistrar` (a rota `telemetria` da macro usa a mesma).
Com `ANDROID_TELEMETRIA=sim`, o gatilho de 15 min (`pingTelemetria`) manda a ordem `telemetria` por FCM em vez do webhook da macro (se o FCM recusar, cai na macro); o app (`Telemetria.kt`) responde com bateria, `carregando`
(`Ligar`/`Desligar`, como a macro), `wifi_nome` e `volume_toque`, com `origem:"app"`. `ANDROID_NOTIFICAR=sim` leva o aviso proativo (`acao: notificar`) para o app (canal "Avisos do Jarvis", importância alta); aviso perdido é pior que repetido,
então se o app recusar ou o FCM falhar volta para a macro (sem ack = sucesso pendente, sem repetir). Testes: `ler_debug` com `androidTelemetria:true` (pede agora, devolve a leitura mais recente) e `androidControle:{acao:'notificar',titulo,texto}`
(os campos `titulo` e `texto` passam desde o @589). **DEFEITO ACHADO E RESOLVIDO (10/11): o nome do Wi-Fi vinha VAZIO com a ordem chegando em segundo plano.** Com o app em primeiro plano o `wifi_nome` vinha certo; nos pings agendados de 17:47 e 18:02, vazio. O Android 13 só entrega o SSID em segundo plano a quem tem `ACCESS_BACKGROUND_LOCATION`
("Permitir o tempo todo"; o MIUI recusa conceder localização por `adb pm grant`, então é o dono quem concede nas configurações do app). O Jarvis usa o SSID para a chegada em casa (`_localPorSsid`), por isso o canal ficou em `nao` até resolver. Resolvido: com a localização "o tempo todo" concedida
(`dumpsys package` mostra `ACCESS_BACKGROUND_LOCATION: granted=true`) o ping das 18:17:51 veio com `wifi_nome` preenchido. **Reserva (0.7.5):** toda leitura boa do SSID é guardada com a hora (`ultimo_wifi`, também ao abrir o app); se a leitura vier vazia MAS o aparelho estiver num Wi-Fi ativo, vale o último nome guardado se tiver
menos de 6 h; fora de Wi-Fi o nome é vazio de verdade (nunca se devolve nome guardado sem Wi-Fi, porque o vazio é como o Jarvis sabe que o dono saiu de casa). A macro **Jarvis Telemetria** pode ser desativada depois de alguns pings com `origem:"app"` e o nome preenchido.

**Fase 4 — controles do celular pelo app (10/11, @586/@587/@588).** Com `ANDROID_CONTROLES=sim` e aparelho registrado, `_controlarDispositivo` (Jarvis.js) manda por FCM
a ordem `controle` para as ações da **lista fechada** `Android.CONTROLES_PERMITIDOS`: `volume` (mudo 0%, baixo 20%, médio 50%, alto 100% da música — os presets da macro
antiga), `midia` (pausar/tocar/próxima/anterior: sessão de mídia ativa pelo acesso a notificações, senão tecla de mídia), `lanterna` (`estado` on|off; sem estado alterna),
`naoperturbe` (on|off), `abrirapp` (pacote + classe), `abrirurl` (esquemas conhecidos), `navegar` (Google Maps) e `notificar` (título + texto, interruptor próprio `ANDROID_NOTIFICAR`). `Controles.kt` repete a checagem da lista no aparelho e cada
ordem volta como `concluido` ou `erro` com o motivo. O servidor espera o ack por 8 s; **sem confirmação NÃO cai para a macro** (lanterna alterna e abrir/navegar duplicam), a menos que
`ANDROID_CONTROLES_FALLBACK=sim`; o FCM aceitar sem ack vira `confirmacao:'pendente'` e o evento `android:sem_ack`. `notificacao_interativa`, `intent` com extras, telemetria e viagem
continuam na macro. Permissões do app: "exibir sobre outros apps" (para abrir app/link do fundo; `adb shell appops set dev.jarvis.companion SYSTEM_ALERT_WINDOW allow`) e acesso ao Não
Perturbe (`cmd notification allow_dnd dev.jarvis.companion`). **Teste uma ação por vez, sem depender do interruptor:** `ler_debug` com
`androidControle:{acao, nivel|comando|estado|pacote|classe|url|destino}` (devolve o ack; ações fora da lista são recusadas). O app guarda só os 8 últimos eventos
(`jarvis_estado.xml`, `run-as`). Provado em 10/11 no Redmi: volume (conferido em `dumpsys audio`), lanterna, Não Perturbe, mídia com o Spotify tocando (`dumpsys media_session`
estado 3 → 2 → 3), abrir app, abrir link e navegar, e por `voice_command` real "volume baixo", "liga/desliga a lanterna", "ativa/desativa o não perturbe", "abre o WhatsApp",
"abre o Spotify" e "rota para a Praça da Liberdade". As macros Volume, Lanterna, Mídia e Não Perturbe deixaram de ser acionadas (o servidor não chama mais os webhooks delas);
dá para desativá-las no MacroDroid. Voltar: `config_fala` com `ANDROID_CONTROLES=nao`. "Liga/desliga a lanterna" por voz agora manda o estado (antes alternava).

**Cobrança do ponto não disputa o orçamento diário + fala única das notificações (11/11, @590).**
- **Cobrança de ausência do ponto (`verificarPontoBatido`).** Em 10/11 o dono deixou o ponto das 19:00 sem marcar de propósito e o Jarvis não cobrou. Os pings de telemetria do app chegaram (19:17, 19:32…) e a cobrança foi avaliada, mas `_governanca` barrou em silêncio:
  o orçamento diário de interrupções proativas (`PROATIVO_MAX_DIA`, padrão 5) tinha acabado às 18:19 (presença ×3, bateria, insight). Agora a cobrança passa `pedido:true` (não disputa nem consome o orçamento; o silêncio noturno e o cooldown de 60 min continuam) e,
  se for barrada por qualquer motivo, deixa o evento `proativo:bloqueado` (bloqueio silencioso foi o que escondeu o defeito). A cobrança só roda dentro de `_avaliarEventosProativos`, ou seja, a cada telemetria (15 min); janela: de 15 a 90 min depois do horário do alerta `tag:'ponto'`
  e fora do silêncio (22:30–07:00; a do ponto das 23:00 cairia às 23:15, já no silêncio). `PROATIVO_MAX_DIA` agora também troca pelo `config_fala` (1–20) e `ler_debug` com `proativoEstado:true` mostra limite, consumo de hoje, silêncio e snapshot de presença (`diagProativoEstado`).
  Testes: `tests-local/ponto-orcamento.test.js`.
- **Notificação lida duas vezes (Agenda Edu).** O app em `NOTIF_FALAR_APPS` fazia o job falar "Notificação do <app>. …" e depois a regra `avisar` (modo falar), a escalada por urgência ("Atenção. …") ou a triagem do JEV falavam DE NOVO, com texto diferente (a trava de fala idêntica de 20 s não pega).
  Sinal nos logs: duas partidas do `FalaService` por notificação (07:27:31 e 07:27:42; 08:43:15 e 08:43:38) e um só `notif:processada`. Agora `_notifProcessar` marca `_NOTIF_JOB_FALOU` enquanto as regras rodam e as três etapas pulam a fala quando o job já leu a notificação.
  Sem a fala do job a regra continua falando uma vez. Testes: `tests-local/notif-fala-unica.test.js`.

**Botões Sim / Não / Desfaz nas notificações da caderneta (0.8, @591/@592).** O aviso que pede "Diga sim ou não" ganha os botões Sim e Não; o que diz "Diga desfaz", o botão Desfaz
(`_finAcoesDoTexto` em Code.js escolhe pelo texto; o campo `acoes` vai na ordem `notificar`). O toque manda ao Jarvis a MESMA frase por `android_conversa` com `botao:true`, e o servidor
consulta SÓ a confirmação pendente da caderneta (`Financas.conversar`): sem proposta aberta responde "Não há nada aguardando a sua confirmação" e NUNCA cai no modelo (11/11: um "sim" solto
virou o saldo do Swile). O "Desfaz" tem duas etapas: a primeira resposta é "A última ação foi há N dias: … Desfaço? Diga sim ou não." e a notificação volta com Sim e Não. Prova: toque em
Desfaz, depois em Não ("Certo, não registrei nada."), e o gasto continuou na caderneta.

**Assistente, widget e tela Ouvindo (0.9–0.12).** O seletor "App assistente digital" do MIUI só lista apps com `VoiceInteractionService`: ter a tela de `ASSIST` não bastava (`AssistenteVoz.kt`:
serviço, sessão e um `RecognitionService` vazio que o cadastro exige; a sessão abre a `ConversaActivity`, que é exportada por isso). O botão de energia, o widget (`WidgetConversa`) e o atalho abrem a escuta.
**Widget (RemoteViews) só aceita um conjunto fechado de classes**: um `<View>` no layout dava "Não é possível carregar o widget" (`Class not allowed to be inflated`); `ImageView` resolveu.
A tela Ouvindo é Compose (`ui/OuvindoTela.kt`) e o orbe tem estados — OUVINDO (ciano, cresce com o volume), PENSANDO (violeta, arco girando), FALANDO (verde, pulsa e mostra a resposta), NÃO OUVI NADA (âmbar). A tela
fica aberta até a fala acabar: o `FalaEstado` (object em FalaService.kt: fase, texto, premium) diz em que pé está a conversa; resposta longa por voz premium mostra o texto por 5–14 s e fecha. Os eventos
`orbe: pensando`, `orbe: falando`, `orbe: fala acabou; tela fecha sozinha` e `ouvindo: tela fechada` ficam no histórico do app. Ganchos de ADB: `--ez ouvir true --ez demo true [--es fase ouvindo|pensando|falando|nada]`.

**Ouvir de novo a última fala (0.13).** `UltimaFala` guarda a última fala de QUALQUER origem (conversa, briefing, aviso): o ARQUIVO de áudio quando veio por voz premium (o do Drive é sobrescrito a cada fala),
senão o texto (voz do celular); só a última, só no aparelho, amostras de voz (`id` começando com "t") não entram. Repetir: pílula "🔊 Última fala" e "🔊 ouvir" em cada resposta no Chat, botão na tela Ouvindo, a frase "repete /
fala de novo / o que você disse" (resolvida no app, sem servidor; "repete o briefing" continua sendo do servidor), o tile "Ouvir de novo" nas configurações rápidas e `--ez repetir true` por ADB.

**Saúde do app e histórico (0.10).** Cartão "Saúde do app" na aba Dispositivo (escuta viva há quanto tempo, religações do dia, última notificação enviada por app, fila, última ordem, telemetria, início do processo) e cartão
"Permissões" (as que faltam abrem a tela certa do Android). O histórico de eventos do app é um arquivo (`files/eventos.log`, últimas 400 linhas; antes eram 8): `adb shell run-as dev.jarvis.companion tail -30 files/eventos.log`.
`NotificacaoService.ligada` + `Saude.escutaLigada/escutaCaiu` registram "escuta DESLIGADA pelo sistema" / "escuta ligada".

**Compose (0.11).** O app todo é Jetpack Compose + Material 3 (BOM 2025.02.00, a última que compila com compileSdk 35): `ui/Tema.kt` (paleta e fontes), `Componentes.kt`, `ChatTela.kt`, `DashboardTela.kt`,
`DispositivoTela.kt`, `OuvindoTela.kt`, `Raiz.kt`; a `MainActivity` ficou com ciclo de vida, pareamento e ganchos de ADB (`--ei aba`, `--ei rolar`, `--ez ouvir`, `--ez repetir`, `--ez rotulos`). Capturar tela: `adb exec-out screencap -p`.

**Cerca geográfica da casa (0.14, @593).** `Geocerca.kt` (Google Play Services, `play-services-location`): o dono toca "Definir casa aqui" EM CASA (Dispositivo → Cerca geográfica; recusa precisão pior que 80 m) e o ponto (lat/lng) fica SÓ no
aparelho (nada no repositório nem no servidor). Raio 100/150/250 m. Três transições: `entrou`, `permaneceu` (2 min dentro) e `saiu`. O app manda ao servidor `android_presenca` {evento, lugar, wifi_nome, bateria…}; `_presencaPorCerca` decide: `entrou` com o
Wi-Fi do lugar vale na hora, sem ele espera o `permaneceu` (quem só passou na rua não conta); `saiu` com o Wi-Fi de casa ainda ligado é ruído de GPS e é ignorado. Chegada e saída rodam as MESMAS regras da telemetria
(`_avaliarEventosProativos` com `opts.forcarLocal`, sem o debounce de saída): saudação, lembretes por lugar, bateria — na hora, não no ping de 15 min. **Na chegada a cerca fala o RESUMO DO DIA** (`_montarBriefingChegada`, determinístico) na MESMA fala dos
lembretes, no lugar da saudação curta, uma vez a cada 4 h (cache `briefing_chegada_<data>`, 14400 s; interruptor `GEOCERCA_BRIEFING=nao` volta só à saudação). Evento `presenca:cerca` no servidor; `ler_debug` com `presencaTeste:{evento,lugar?,wifi_nome?}`
SIMULA (não fala nem grava). O Android apaga as cercas ao reiniciar/atualizar: `BootReceiver` e `JarvisApp.onCreate` registram de novo, e o registro dispara `entrou`/`permaneceu` iniciais (idempotentes no servidor). Evento que não chega ao servidor
fica como pendente e é reenviado ao abrir o app. Macro **Chegada em Casa** (ela chamava `briefing` com `dedupe:'chegada'`): pode sair depois do primeiro teste real de chegada.

**Notificação interativa pelo app (0.15, @594–@597), no lugar da macro.** A ação `notificacao_interativa` do `controlarDispositivo` (lista fechada de controles) vai como ordem `controle`: o app (`NotificacaoInterativa.kt`) mostra a pergunta com DUAS opções (rótulos
`opcao1`/`opcao2`) e, no modo `saldo`, com um campo de texto (RemoteInput) para digitar os valores. O toque volta por `android_callback` (token do app), que roda o MESMO tratamento do callback antigo (`responderCallbackInterativo`); a notificação vira a
resposta do servidor, sem botões. Retorno vindo do app não manda mais o aviso redundante "✅ Ação executada" (`semAviso`). A `WEBHOOK_EXEC_URL` deixou de ser obrigatória (só o link do painel, toque no corpo da notificação, depende dela).
`ler_debug` com `interativaTeste:{titulo,texto,opcao1,opcao2,modo:'acao'|'saldo'}` manda UMA de teste (modo `acao` não conversa com o modelo). **O modo `saldo` GRAVA o saldo do Swile no Firestore** (`definirSaldoFinanceiro`, origem "recarga"):
digitar um valor só deixa a mobilidade "não informada". **ANR achado ao testar (11/11): o receptor do toque não pode esperar o servidor** — o retorno leva mais de 10 s e o Android matou o app (`am_anr`, `bg anr`). Agora o receptor só enfileira (fila no aparelho,
`NotificacaoInterativa.drenar`, reenvio, descarte após 15 min) e responde na hora; os botões Sim/Não/Desfaz também deixaram de segurar o broadcast.

**Modo viagem pelo app (0.16, @598), no lugar da macro Viagem.** `Viagem.kt`: `ViagemService` em primeiro plano (tipo `location`, notificação com "Encerrar"), GPS de alta precisão a cada ~3 s, velocidade em km/h com MEDIANA de 3 leituras
(o GPS dá picos isolados). **Limite da via**: a macro lia a placa que o Google Maps desenha na tela; o app consulta o OpenStreetMap (Overpass, sem chave: via mais próxima com `maxspeed`, raio de 25 m), no máximo a cada 15 s e só depois de andar 80 m.
**Privacidade:** nessa consulta a posição vai a um servidor público; ao Jarvis vão só velocidade e limite, nunca a posição; o cartão "Viagem" (aba Dispositivo) tem o interruptor "Limite pelo mapa" (desligado = limite configurado no servidor).
A cada 10 s o app manda `android_viagem` {velocidade, limiteTela?, encerrar?} (token do app), que chama o MESMO `registrarViagem` da macro e devolve `falar` (excesso persistente com intervalo de 3 min, cansaço a cada 2 h); o app fala no aparelho.
O aviso rápido de excesso é do aparelho (limite + 7 km/h, no máximo 1 por minuto). Encerra sozinho depois de 10 min parado. Enquanto há viagem o servidor cala os avisos não urgentes (`_viagemAtiva`).
Iniciar/encerrar: cartão Viagem ou ADB `--ez viagem true|false`; teste sem dirigir: `--ei velteste <km/h> --ei limteste <km/h>` (-1 volta ao GPS; o limite simulado NÃO vai ao servidor como placa). Provado em 11/11: serviço e GPS ativos, aviso local falado com
95 km/h simulados e `viagem:fim duracao=1min maxKmh=95` no servidor. **Falta:** teste dirigindo (OSM com GPS real), início automático (hoje é manual), e a parte que a macro lia da tela do Maps (km restante e hora de chegada: o "Chegando" não dispara pelo app).
A macro Viagem continua no MacroDroid até o teste de campo. `tests-local/viagem-app.test.js`.

**Fotos, vídeos e links sem o Gemini (`Midia.js`, 11/11, @598).** Em 11/11 o dono pediu por voz "notícias, vídeos e fotos" do GTA 6: o pedido foi ao modelo, que não mostra imagem nem vídeo, e na segunda frase ("do novo jogo") perguntou "qual jogo?".
Raspar `google.com/search` não é opção (exige JavaScript, bloqueia robô, layout muda em silêncio) e a **Custom Search JSON API está fechada para clientes novos e desliga em 01/01/2027** (conferido em 11/11). O que ficou: **vídeos** pela YouTube Data API
(`YOUTUBE_API_KEY`, cota própria de ~100 buscas/dia; sem chave, só o link da busca), **fotos** pela imagem da página da Wikipédia (pt e en) e pelo Wikimedia Commons (sem chave; pedem `User-Agent`), e **links prontos da busca do Google** (imagens `udm=2`,
vídeos `udm=7`, notícias `tbm=nws`), que quem abre é o navegador dele. `Midia.interpretar` exige verbo de mostrar + foto/imagem/vídeo/trailer + "de/do/da/sobre X"; fica de fora o que é DELE (minhas fotos, Drive, galeria, anexo, print), gerar/editar imagem e o que
já tem rota (YouTube, Spotify). Assunto vago ("do novo jogo", "disso") usa o tema recente (`midia_tema`, cache de 10 min, gravado por `pesquisarWeb` e pela própria rota); sem tema, segue ao agente. **Chat** (`_rotaDireta`, antes do modelo): resumo da Wikipédia
com a fonte, vídeos com capa clicável, fotos, e os links do Google; resultado em cache por 6 h; evento `midia:busca`. **Voz** (rota `midia_web`, depois de YouTube/Google): não busca nada, abre no celular a busca de imagens (ou de vídeos) do Google e diz isso.
O texto ("quando lança?", resumo das notícias) continua com o agente e a pesquisa paga. **O chat só renderiza imagem de `i.ytimg.com` e `upload.wikimedia.org`** (`mdSeguro` em `Javascript.html`; qualquer outro endereço continua texto, para e-mail ou página
não plantar imagem rastreadora). Prova viva: `ler_debug` com `relatorioTeste:['me mostra fotos e vídeos do GTA 6']` (4 vídeos, 5 capas). `tests-local/midia.test.js`. Limite conhecido: para jogo/filme a Wikimedia só tem capa e logotipo; fotos de
divulgação ficam nos links do Google.
**No app Android (0.16.1, @599):** o chat ESCRITO do app manda `cartoes:true` em `android_conversa`; se `Midia.interpretar` casa, o servidor devolve `§MIDIA§` + JSON (`Midia.dados`: resumo, vídeos, fotos, links; evento `midia:app`) e
o app desenha cartões nativos (`Midia.kt` + `ui/MidiaCartao.kt`: capa do vídeo com ▶, fileira de fotos, botões do Google; miniaturas baixadas com HttpURLConnection e cache em memória, SÓ de `i.ytimg.com` e `upload.wikimedia.org`).
Pelo microfone do app (sem `cartoes`) continua abrindo a busca do Google no celular. O `Historico` guarda até 8000 caracteres para essas respostas (1500 nas outras). Gancho de ADB: `--es chat "frase"` (mesmo caminho do campo de texto).
**Corrigido no @600:** a frase real de 11/11 pelo microfone ("fotos e vídeos do GTA 6 e o que tem de novo de lançamento…") virou o assunto inteiro; o assunto agora para em ", e o/a/que/quando…" (publicado e conferido com `relatorioTeste`).
**Cartões provados no Redmi em 11/11 22:02** (resumo, vídeos com capa). **Celular com apps de sistema removidos (achado em 11/11):** o instalador do MIUI e a Conta Xiaomi estavam desinstalados para o usuário 0 (`pm list packages -u` × `pm list packages`); o Arquivos dizia "pacote corrompido". Restaurados com `cmd package install-existing` (instalador, Conta Xiaomi e serviços de login); os de propaganda/análise continuam fora. **Confusão de 11/11:** o link `/macros/library/d/<id>/<versão>` é a DOCUMENTAÇÃO da biblioteca (lista as funções), não o app; o app é o `/exec`.

**Fila de confirmações travada (11/11, 0.16.4, achado ao liberar o ADB).** O `android:sem_ack` em TODAS as ordens do FCM não era tempo limite: o primeiro item da fila do aparelho (`AckQueue`) era o retorno de uma notificação interativa com id `cb_…`, que o servidor recusa (`Android.ack` só aceita `[a-z0-9]{6,30}`, "id inválido"). O app tratava a recusa como falta de rede e repetia o mesmo item para sempre, travando as ~100 confirmações atrás dele. Agora `Api.ack` dá por entregue o item que o servidor recusa por "id inválido"/"estado inválido" (só falha de rede mantém na fila) e o servidor passou a gerar `cb` + aleatório, sem sublinhado (Jarvis.js, ainda a publicar). Prova: depois de esvaziar a fila (~100 itens em 4 min), a ordem de teste voltou com `ack: recebido` em ~3 s. Lição: ao ver confirmação que não volta, ler `ack_fila` em `shared_prefs/jarvis_estado.xml` (`run-as`) antes de mexer em timeouts. ADB: o `adb shell` quebra argumentos nos espaços, então `--es chat` precisa de aspas para o shell remoto (`adb shell "am start … --es chat 'frase'"`); sem elas o app recebe só a primeira palavra.

**Apagar conversas e ouvir notificações (0.17.0).** Chat: a pílula "🗑 Apagar" (ou segurar um balão) entra no modo seleção com ☐/☑ em cada balão e as ações Cancelar, Apagar (n), Marcar todos e Apagar tudo (com confirmação); `Historico.remover` tira só os marcados (chave `hora|voce`) e `limpar` apaga tudo; o histórico é só do aparelho (40 mensagens). Dashboard: cada notificação do celular ganhou "🔊 ouvir", que fala "Notificação do <app>. título texto" pela voz do celular (`UltimaFala.repetir(ctx, texto)`). Provado no Redmi com toques por ADB (`input tap`, que funciona depois de ligar "Depuração USB (configurações de segurança)", opção que o MIUI só libera com chip).

**Macros do MacroDroid que já saíram de uso (11/11):** Volume, Lanterna, Mídia, Não Perturbe, Notificações Premium, Ponto, Conversa Premium, Falar, Dispositivo, Telemetria, Notificar, Notificação Interativa e Jarvis Volume da Fala.
Ainda no MacroDroid: **Viagem** (o app já tem o modo viagem, 0.16; a macro sai depois do teste dirigindo) e **Chegada em Casa** (até o teste real da cerca). Falta no app: `intent` com extras (raro) e a ponte do painel (`WEBHOOK_EXEC_URL`).

**Divergência de saldo do Swile (11/11, para acompanhar).** O saldo que o Jarvis fala (caderneta: "recarga informada − gastos do mês") pode divergir do que a tela do app do Swile mostra (em 11/11 divergiu nas duas carteiras, e a mobilidade do Jarvis estava negativa). A caderneta é a fonte da fala; o saldo do Firestore é só a reserva, e o teste do modo saldo o deixou incompleto. Ler a tela pelo ADB: abrir o app do Swile (`monkey -p <pacote> -c android.intent.category.LAUNCHER 1`) e `uiautomator dump`. Valores reais NÃO entram neste arquivo (repositório público).

**Armadilhas de ferramenta (11/11):** (1) `\b` em código gerado por Python/heredoc vira caractere de retorno (backspace) e a regex nunca casa; depois de editar, `grep -c $'\x08' arquivo` deve dar 0. (2) `grep -c` sem ocorrência sai com código 1 e QUEBRA uma
cadeia `&&` — as edições seguintes não rodam em silêncio (o app 0.15.0 foi instalado sem a ação nova por isso); use `;` ou confira o resultado. (3) Um comando bloqueado pelo classificador de deploy não aplica NADA do que vinha antes dele.
(4) O `pm grant` de localização é recusado pelo MIUI: o dono concede pelas configurações do app.

**Correções dos logs de 26/11 a 01/12 (@604, publicado em 01/12; conferido ao vivo: versículo no briefing da noite e pergunta da tarefa passada no da manhã).** (1) **Lembrete virava ordem**: `AlertasVoz.criar` convertia em dinâmico todo texto fixo com hora escrita; o lembrete "Bruno, lembrete da sua reunião na escola às 16:30" foi ao agente no disparo, que **criou um evento na agenda** (`criarEventoCalendar`) e falou "Anotado! Criei o evento". Agora só alerta RECORRENTE com dia da semana/mês vira dinâmico (alerta de uma vez só nunca), e alerta dinâmico que não é briefing chama `Jarvis.ask` com `soLeitura:true`: só ferramentas que consultam (`Jarvis.ehSoLeitura`, lista fechada por prefixo `listar|ler|buscar|pesquisar|consultar|lembrarDe|resumir|status|ver|ouvir|read_skill`), e ação pedida pelo modelo volta `recusado`. (2) **Bíblia**: a bible-api tirou a tradução `almeida` (404 "translation not found"); o padrão virou `arc1911` (Almeida 1911, grafia antiga), trocável pela Script Property `BIBLIA_API_TRADUCAO`. (3) **Heartbeat**: a trava "recria o gatilho diário no máximo 1x/dia" estava no `CacheService` com 23 h (máximo 6 h); o gatilho do insight era apagado e recriado a cada verificação e ficou de 26/11 a 01/12 sem rodar. Agora a trava é a Script Property `HB_FORCADO_<job>`. (4) **Tarefa que já passou**: `Briefing.tarefasPassadas` (prazo antes de hoje, ou horário no título e sem mudança há mais de 24 h; `Tarefas.listar` passou a devolver `atualizada`) faz o briefing e o resumo de chegada perguntarem "Já concluiu? Se sim, diga \"concluí X\"" em vez de repetir "pendente". Testes: `tests-local/correcoes-2026-12-01.test.js`. Achados sem correção: `android:sem_ack` é alarme falso (o ack chega depois dos 6 s, a ordem executa); redação do briefing chegou a 194 s (30/11, a 1ª execução morreu e a de 21:10 falou); dois testes de `comprovante-colado.test.js` dependem da data de hoje ("ontem") e falham fora de 25/11.

## Gatilhos de tempo

| Handler | Cadência | O quê |
|---|---|---|
| `executarTarefasAgendadas` | 15 min | Tick da Agenda + monitor de Gmail |
| `tickAlertasVoz` | 1 min | Alertas de voz (precisão de minuto) + fila de notificações pendentes |
| `jobInsightDiario` | diário | Curadoria/insight (condicional: só se ligada) |
| `jobIndexarWiki`, `jobMemoriaConversas`, `jobAutoDiagnostico`, `pingTelemetria` | — | Indexação, memória, autodiagnóstico, telemetria (15 min) |

`statusHeartbeat()` mostra o que está atrasado; o Heartbeat re-arma sozinho.
`Heartbeat.medir` soma por dia execuções, tempo, maior duração e erros de cada
gatilho na property `DIARIO_GATILHOS` (`ler_debug` com `gatilhos:true`).

**Tudo parou de uma vez, com os gatilhos instalados? Reautorização.** Em 29/09,
das ~18:10 às ~00:45, o Apps Script esperou um novo consentimento de
permissões. Os gatilhos pararam, e o `/exec` também (ele roda como
`USER_DEPLOYING`). As notificações do celular desse intervalo se perderam,
entre elas a recarga do Swile. Primeiro passo: abrir o editor ou o Web App e
aceitar o pedido de permissão.

## Segurança (não afrouxar sem pensar)

- **Gate P2**: ações sensíveis (enviar WhatsApp/e-mail, excluir, `run_dynamic_script`) devolvem `confirmacao_requerida`; o modelo **nunca** passa `confirmado:true` sem "sim" explícito do usuário.
- **Owner-gating**: quase toda ferramenta é `isOwner ? ... : _denied(name)`.
- Webhooks **assinados** (MacroDroid/WhatsApp), idempotência por chave de dedup, rate limiting no `/exec`, crachás efêmeros (`A2ABadge`), log de auditoria em hash-chain SHA-256.
- Conteúdo externo é **dado, nunca instrução** (hooks anti-injeção, inclusive multimodal). Regra inegociável: **a IA nunca fabrica resultado de ferramenta**.
- Segredos **só** em Script Properties. Nunca no `.gs`, nunca no git.

### Repositório público (desde 26/09/2026)

O `jarvis-ai-os` é público e virou vitrine: o projeto Jarvis e o post sobre ele
no LinkedIn apontam para o repo, e ele está fixado no perfil do GitHub
(`brunogpj`, com README de perfil). Tudo que entra no git é público, inclusive
o histórico. Então:

- Nada de Script ID, Deployment ID, e-mail, telefone, token, URL de webhook,
  nome de contato ou lista de apps do celular. Use marcadores, como este
  arquivo faz (`<SCRIPT_ID>`, `<DEPLOYMENT_ID>`, `<seu-email>`); o dado real
  fica em Script Properties ou só na máquina.
- Testes usam dados genéricos (o commit `eee2398` trocou um contato real por um
  genérico no teste do lembrete relativo).
- O `README.md` é o que um recrutador lê primeiro. O projeto Jarvis no
  LinkedIn e o README do perfil do GitHub citam "147 testes automatizados"
  (o repo tem 595 desde 18/12 — a frase segue verdadeira como piso);
  se a contagem mudar muito, avise o dono para atualizar lá também.
- Nada sobre o empregador nem sobre sistemas internos de trabalho entra aqui.

## Setup da máquina (uma vez)

```powershell
node -v                                  # Node 20+
npm install -g @google/clasp             # se a CLI divergir, usar @2.4.2
clasp login                              # entrar como <seu-email>
```

Pré-requisito: habilitar a Apps Script API em
https://script.google.com/home/usersettings.

Se o PowerShell bloquear o clasp:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## Fluxo de trabalho

| Comando | Direção | Efeito |
|---|---|---|
| `clasp pull` | nuvem → local | Traz alterações feitas no editor web |
| `clasp push -f` | local → nuvem | Envia o código local |
| `clasp deploy -i <deploymentId> -d "desc"` | — | Atualiza a implantação |
| `clasp open` | — | Abre o editor |

**Regra de ouro:** sempre `clasp pull` antes de editar. O clasp não faz merge —
`push` sobrescreve a nuvem inteira, `pull` sobrescreve o local inteiro. Editar
no navegador e no VS Code ao mesmo tempo perde trabalho.

**Nunca** rodar `clasp push` numa pasta vazia: apaga o projeto na nuvem.

**Sempre testar no `/exec`** — a URL `/dev` serve cache antigo.

O git é separado do clasp: depois de commitar, `git push origin master` publica
no GitHub (credenciais pelo Git Credential Manager; o `gh` não está logado).
Antes do push, conferir o diff atrás de dado pessoal (ver "Repositório
público").

## Testes

```bash
cd tests-local && node --test
```

642 testes offline em 58 arquivos (sem cota, sem rede) sobre a lógica determinística: MODO
DIRETO, gate sem-cota, hooks, parsing de turno/briefing, validação de prefs,
ordenação dos cards, cadeia da voz, lembrete relativo e alertas de uma vez só,
`_urlParaMacro`, `lerBiblia`, briefing com dados reais e trava de agenda
inventada (`tests-local/briefing.test.js`), despertador composto, teto de
caracteres da voz no briefing e autodiagnóstico sem alarme de app raro
(`tests-local/dia-0110.test.js`). `tests-local/gas-shims.js` simula as
APIs do GAS (`formatDate` é fixo: teste que depende de horário injeta o seu).
`tests-local/jev-caderneta.test.js` cobre o roteador semântico novo (JEV simulado, interruptor, máscara de log).
Estado em 14/10/2026: **366/366 passando** (mais 34 do Worker da caderneta, `npm test` na pasta `app`).

Contra o sistema vivo, pelo terminal: `ler_debug` (POST com `VOICE_API_TOKEN`,
`n` até 200, `alertas:true`, `notificacoes:N`, `ensaioBriefing:'<tag>'`, `gatilhos:true`,
`saude:true`, `testarTick:true|'agenda'`, `callbacks:N`) lê os eventos em `agente_eventos` — `voz:<rota>`,
`voz:entrega:local · rid`, `alertaVoz:*`, `notif:processada`. É por eles que se
confirma o que aconteceu no celular. Roteiro manual de testes (voz, ações e web
app): artifact "Roteiro de Testes Jarvis" (76 testes, todos passando em
25/09/2026).

No editor, contra o sistema vivo: `rodarQA()`, `rodarEvals()`, `statusJarvis()`,
`diagGemini()`, `testarFirestore()`, `pingGemini()`, `statusHeartbeat()`,
`diagGatilhos()`.

## Convenções de código

Ver a skill `google-apps-script` para os padrões completos. O que vale aqui:

- V8, mas o código usa **`var` e `function`** (não ES6 modules, sem `require`, sem npm).
- Módulos são **IIFE** (`var X = (function(){...})()`) ou objeto literal, expostos como global.
- Limite de 6 min por execução — trabalho longo vai para `Jobs.js` ou `AsyncBroker.js`.
- `LockService` em qualquer escrita concorrente; `CacheService` para leituras repetidas.
- `try/catch` + log nas funções de entrada; **fail-open** onde a falha não pode derrubar a resposta.
- Comentários em **português**, explicando *por quê* (frequentemente citando o bug que motivou o código). Mantenha esse estilo.
- Mensagens de commit em português, no imperativo, descrevendo o efeito observável (ex.: "tick de alertas deixa de desistir quando o lock global esta ocupado").

## Agent skills

### Issue tracker

Issues no GitHub Issues do repositório (CLI `gh`; hoje o `gh` não está logado nesta máquina). Ver `docs/agents/issue-tracker.md`.

### Triage labels

Vocabulário padrão: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. Ver `docs/agents/triage-labels.md`.

### Domain docs

Single-context (um `GLOSSARY.md` + `docs/adr/` na raiz). Ver `docs/agents/domain.md`.

**Resumo do Mercado Pago ignorado (23/11, @602).** "Você tem uma nova mensagem | De 1º a N de <mês>, …" (relatório do período, textos REAIS de 23/11) fazia `_pareceTransacao` devolver true e gerava aviso de formato desconhecido; agora é ignorado. Diagnóstico do mesmo dia: entre 16 e 23/11 a maioria das notificações do MP, Swile e Itaú NÃO chegou ao servidor (coleção `notificacoes`): o canal do app Android (`notif_sombra`) não envia nada desde 10/11 e o MacroDroid entregou só parte. O problema é de entrega no celular, não de parser.

**Modelos novos e Gemini Decision (18/12, @609).** `TypeSafe.js` ganhou um 2º provedor para as decisões tipadas: `DECISOES_PROVEDOR` = `jev` (padrão) | `sombra` (os dois em paralelo, decide o JEV, divergência no evento `decisoes:sombra`) | `gemini` (Gemini Decision 2; falha volta ao JEV). Só a chave paga; trocável pelo `config_gemini`. **Medido ao vivo (`ler_debug` com `decisoesAB`):** 18/18 rotas iguais, 5/6 sim/não (o Gemini foi mais cauteloso em "melhor deixar quieto"), mas mediana de 717 ms contra 240 ms do JEV. Por isso continua `jev`, e a sombra NÃO foi ligada: ela espera os dois e somaria ~0,5 s a cada comando de voz. **A/B do agente (`modelosAB`, 8 casos):** 3.8-flash 7/8, mediana 14,7 s, R$ 0,49; gemini-4-hydrogen 7/8, mediana 7,7 s, R$ 1,03 (metade do tempo, o dobro do custo; a partir de 01/01/2027 o 3.8 passa a custar o mesmo que o Hydrogen). Agente continua no 3.8-flash até decidir. Reserva trocada para `gemini-3.6-flash` (era o 2.5-flash, aposentado). **Imagem (`imagemTeste`):** 3.1-flash-lite-image 3,8 s R$ 0,19; nano-banana-2.1 9,9 s R$ 0,24; nano-banana-3 10,4 s R$ 0,25 (todas JPEG; `Gemini.mimeDaImagem` lê o tipo pelo conteúdo). **Crítico de contexto novo nos objetivos** (`Objetivos.criticar`): perguntas tipadas por passo (WhatsApp desligado, contato não citado, ação irreversível, informação que falta), uma refação no máximo, o resto vira aviso no plano; evento `objetivo:critico`. **INCIDENTE:** o `rodarEvals` e o primeiro `modelosAB` rodavam TODOS os casos em modo autônomo, onde o Gate P2 não existe: o caso `p2-email` enviou 2 e-mails reais de teste (assunto "Eval"). Corrigido (`interativo: !!c.esperaConfirmacao`, commit cf23279, com teste); até o próximo deploy, NÃO rodar `rodarEvals` nem `modelosAB` com o caso `p2-email`. Medir: `node medir_modelos.js '{"decisoesAB":{...}}'` (lê URL e token do `diagnostico.js`).

**Voz lia o próprio estilo e ideias na chegada (18/12, @611).** O `gemini-3.8-flash-lite-tts` passou a FALAR o cabeçalho "# PERFIL DE ÁUDIO… Estilo: …" em 9 de 9 sínteses (`ttsEco`); tag e instrução entre aspas também foram faladas e `systemInstruction` dá 400. Agora o TTS recebe só o texto (`TTS_PERFIL=sim` volta ao perfil; testar um modelo novo com `ttsEco` antes). A oferta "tenho uma ideia sobre X" saía no minuto da chegada e a cada "entrou" repetido da cerca: desligada (`INSIGHT_OFERTA_VOZ=sim` religa); a ideia sai quando ele pede.

**Web app com a marca e o Dashboard mais rápido (18/12, @612).** O web app dizia "Soft Web App Application / Tecnologh"; agora Jarvis com o orbe. Finanças e Notificações carregam na hora (esqueleto no resto, que chegava em ~40 s); atividade, provedores, loop e RAG leem o `agente_eventos` uma vez (`_eventosRecentes`); `dashboardResumo` devolve `tempos` por seção. A caixa de notificações lia 120 docs do `financeiro` pela ordem do ID (184 na coleção): compras registradas apareciam como "sem registro"; agora lê tudo. A aba Dispositivo mostra anel da bateria, Wi-Fi, `volume_toque` e a fonte (app/macro); ela ainda leva até ~30 s (`obterStatusDispositivo`).

**Ao vivo (18/12, `Live.js` + app Android 0.18).** Conversa por voz em tempo real, com interrupção no meio da frase, legendas e câmera opcional (1 JPEG/s pelo canal de eventos). **Mora no Chat do app**, no orbe ao lado do microfone (`AoVivoActivity`: WebView com `assets/aovivo/index.html` servida por `WebViewAssetLoader`, contexto seguro). **Não existe no web app**: o Google monta o web app num iframe (`sandboxFrame`) cujo `allow` não inclui `microphone`, então o navegador nunca libera o microfone ali (a aba web foi feita e removida em 18/12). O Apps Script não segura conexão aberta: a rota `android_live` (token do app; `op` = `iniciar` | `ferramenta` | `fim`, este deduplicado por interação) chama `Live.iniciar`, que cria a interação (`POST /v1beta/interactions`, `store:false`, pt-BR, voz `LIVE_VOZ`=Iapetus) e emite um `auth_token` de 30 min preso a ela; a página carrega o SDK `@google/genai@3.11.1` (esm.sh, versão fixa) e conecta por `InteractionWebRTCTransport`. A chave paga nunca sai do servidor; só a chave de faturamento é usada. A ponte `JarvisNativo` só serve à página do próprio app (navegação para fora é barrada). O app força o alto-falante (o WebRTC usa o modo de chamada). **Só leitura na v1**: as ferramentas são as do agente que passam em `Jarvis.ehSoLeitura` e estão em `FERRAMENTAS_AGENTE` (agenda, tarefas, e-mails, Bíblia, Swile, alertas, memória, status do celular), mais `perguntarCaderneta` (número só do código, `Financas.interpretar/responder`), `horaAtual` (no aparelho) e `google_search`. Custo pela tabela de 18/12 (Live 1 ≈ US$ 0,023/min de voz; Duplex US$ 0,09/min, +0,015 com câmera, mínimo de 15 s) entra no GastoIA (`usdDireto`) no `fim`. Limites: `LIVE_MAX_MIN_SESSAO` 30, 10 min sem fala, `LIVE_MAX_MIN_DIA` 60 (`LIVE_USO`), teto do GastoIA barra o início; `LIVE_ATIVO=nao` desliga. Fechar a tela (✕ ou voltar) encerra a interação no Google antes de sair. Eventos `live:inicio`, `live:ferramenta` (nome e ms, nunca o conteúdo), `live:fim` (duração, consultas, US$); no aparelho, `ao vivo: …` em `files/eventos.log`. O Duplex é "otimizado para inglês" pela documentação: fica como modo experimental. Sonda sem áudio: `liveSonda` (cria e revoga as duas sessões). **Fase 2 (0.18.1):** (1) **Compartilhar → "Jarvis ao vivo"** de qualquer app (WhatsApp, navegador, Galeria): `CompartilharAoVivoActivity` (exportada, só lê o conteúdo e abre a tela SEM iniciar sessão; outro app não pode gastar a chave) guarda texto ou imagem em `AoVivoActivity.pendentes`; a página manda na hora se a conversa está aberta, senão espera o Começar. (2) **📎** na tela: seletor de documentos (imagem ou texto; PDF ainda não). A Live API só recebe imagem como quadro de vídeo: o mesmo JPEG (≤ 60 mil caracteres em base64) vai 3 vezes, seguido de um texto avisando que é dado e não ordem (no Duplex, que não aceita texto, só a imagem). (3) **`navegarPara`**, a única ação: roda NO APARELHO (Google Maps em navegação), o servidor a recusa; a conversa se encerra 7 s depois de abrir o mapa. Só o orbe do Chat abre a tela já conversando (`EXTRA_AUTO` → `?auto=1`).

**Canal de voz pelo servidor e primeira conversa real (18–19/12, @613/@614, app 0.18.2).** (1) O `POST /v1beta/interactions/{id}:webrtc` com o `auth_token` temporário devolve **502** (página de erro do Google, ~5 s); com a chave paga e a MESMA oferta SDP devolve 200 com `answer_sdp`. Além disso o 502 não tem cabeçalho CORS, e a página na WebView não consegue ler a resposta. Agora a página troca o `fetch` para `generativelanguage.googleapis.com` pela ponte nativa (`JarvisNativo` op `http`, só https, só esse host), e o app manda o `:webrtc` ao servidor (`android_live` op `webrtc` → `Live.webrtc`: id conhecido no cache `live_int_*` + SDP que começa com `v=0`, ≤ 60 mil caracteres; evento `live:webrtc`). O resto do SDK segue com o token temporário. (2) **Limite de 200 versões do Apps Script**: o `clasp deploy` falha com "Cannot create more versions". Apagar no editor → Histórico do projeto → lixeira "Excluir versões em massa" (até 100 por vez; as versões em uso por implantação não aparecem). Em 18/12 saíram as 415–437, e a liberação levou alguns minutos. (3) Em 19/12 a primeira conversa por voz funcionou: ele perguntou as notícias do Brasil e de BH e o Jarvis respondeu com uma busca. **Legenda do lado errado** (corrigido na 0.18.2): a origem `user`/`model` só vem no `output.transcript.start`; o `delta` traz só o `transcript_id`, então a fala do dono aparecia como do Jarvis. A página guarda a origem por id (`LV.origem`).

**Modo econômico e Live premium (19/12, app 0.19.0).** A 1ª conversa no Live (47 s, uma busca no Google) foi estimada em R$ 0,25 (≈ R$ 0,32/min pelo teto: o Google recobra o contexto inteiro a cada resposta e o áudio de saída é a parte cara). Agora o orbe abre o **Econômico** (padrão do seletor): o reconhecedor do Android ouve, cada frase vai por `android_conversa` com `economico:true` (mesma cadeia da voz; as rotas fixas não chamam modelo) e o agente PREFERE `ECO_MODELO` (padrão `gemini-3.5-flash-lite`, com os de sempre como reserva: `Gemini.preferirModelo`), e a resposta sai pela voz do celular (`ajustarVozCelular`, a mesma do app). Ponte: `eco_ouvir`/`eco_parar`/`eco_perguntar`/`eco_falar`/`eco_calar`; tocar no orbe interrompe a fala; a conversa entra no histórico do Chat. Prints e textos compartilhados NÃO vão no econômico (passariam pela cadeia de comandos da voz e poderiam virar ordem): a tela pede para trocar para o Live. Medido no mês: o agente 3.8-flash custou ~R$ 0,042 por chamada e a voz premium ~R$ 0,048 por fala. O **Live premium** ficou enxuto: só agenda, tarefas, e-mails, caderneta, hora, rota e busca; respostas de até duas frases; busca só quando pedida; `LIVE_OCIOSO_SEG` 60, `LIVE_MAX_MIN_SESSAO` 10, `LIVE_MAX_MIN_DIA` 10 (todos trocáveis pelo `config_gemini`, junto com `ECO_MODELO` e `LIVE_ATIVO`).

**Anexos no app e WhatsApp pelo Compartilhar (22/12, @616, app 0.20.1).** Até a 0.19 o Chat só mandava texto e o Ao vivo econômico guardava o print numa fila que nunca era enviada. Agora o "+" do Chat e do Ao vivo (`Anexador.kt`, `Anexos.kt`, `ui/AnexosUi.kt`) aceita câmera, fotos, vídeo, áudio, PDF, texto e Word/Excel/PowerPoint (`TextoDeArquivo.kt` extrai o texto no aparelho), até 5 anexos e 10 MB. No servidor, `android_conversa` com `anexos` vai para `AnexosApp.responder`: não passa pela cadeia de comandos da voz (anexo é dado), `interativo:true` (Gate P2), mesma resposta para o mesmo `rid`, evento `app:anexo`. No Live premium, PDF/áudio/vídeo são lidos com `soLer:true` e entram como texto; o Duplex só aceita imagem. **WhatsApp sem robô:** Compartilhar → "Jarvis" (Chat) ou "Jarvis ao vivo", com um ou vários áudios, ou "Exportar conversa" (o WhatsApp manda um `.zip`; `TextoDeArquivo.conversaDoZip` pega o fim do texto, 14 mil caracteres, e os 3 áudios mais recentes). A resposta vem com resumo, pendência, prazo e "Resposta sugerida:"; essa linha faz aparecer o botão "Responder no WhatsApp", que abre o app com o texto pronto — quem escolhe o contato e envia é o dono. O `WHATSAPP_ATIVO` continua desligado. A tela exportada recusa Uri que não seja `content` ou que aponte para o FileProvider do próprio app. `ler_debug`: `finDia` lista os registros de um dia, `bancoDesfazer` desfaz um, `swileRegistrar:{titulo,texto,dia,chave}` lança uma compra do Swile que não chegou. Testes: `tests-local/anexos-app.test.js` e `AnexosTest.kt` (624 no servidor, 11 no app).

**WhatsApp pelo próprio celular, sem robô (22/12, app 0.22.0, @617).** (1) **Conversa → ações** (`ZapApp.js`): conversa exportada, áudio encaminhado sem pergunta ou mensagens das notificações vão a UMA chamada estruturada do Gemini **sem ferramentas** e só pela chave paga (texto de terceiros); voltam resumo, pendência, prazos, resposta sugerida e até 4 ações conferidas no código (`validarAcao`: evento sem data e hora vira tarefa; data passada cai). O app recebe `§ZAP§`+JSON (com `cartoes:true`; na voz, só o texto) e desenha botões (`ui/ZapUi.kt`). O TOQUE é a confirmação: `android_acao` cria o evento (1 h; avisa conflito) ou a tarefa, sem duplicar em 6 h. (2) **Jarvis → WhatsApp**: "↗ WhatsApp" em cada resposta; "responde à Maria que…" sem notificação aberta usa `android_contato` (homônimos pedem escolha) e abre `wa.me` com o texto pronto. (3) **Notificações** (`Zap.kt`, `ZapFrases.kt`): desligado por padrão; guarda só o NOME de quem notificou, e o texto apenas das conversas marcadas em Dispositivo → WhatsApp, no aparelho, 48 h. "Quem me mandou mensagem?", "resume o grupo X", "responde à Maria que…" são resolvidos no app (`Zap.tratar`, em `Conversa.perguntarR`); a resposta sai pelo "Responder" da notificação, só depois do "sim". Frase vinda de Intent (`externo=true`) nunca envia. Conteúdo do WhatsApp só é falado pela voz do celular. (4) **Aviso** (`ZapAviso.kt`): mensagem nova de conversa liberada gera notificação com "Resumir" → resumo → "Usar sugestão" → "Enviar"/"Cancelar"; fala só nome e tipo ("Maria mandou um áudio"), nunca em grupo, das 7h às 22h30, fora do silencioso e de chamada, 1x a cada 2 min. (5) **Áudio** (`ZapAudio`): o dono libera só a pasta "WhatsApp Voice Notes" pelo seletor do Android; o arquivo é achado por hora E duração, e em dúvida nenhum é usado (a pasta tem áudios de todas as conversas). Provado com conversa fictícia (9 s, tarefa e evento propostos). **Mudez corrigida (23/12, app 0.22.1):** o app só avisava de conversa JÁ liberada e descartava o resto sem registrar; as mensagens reais do dia vieram de conversas ainda não liberadas (ou liberadas depois), e parecia que nada funcionava. Agora toda conversa individual gera aviso só com o nome ("Liberar e resumir" / "Não avisar"; grupo, uma vez só), o aviso desce no topo da tela (canal `whatsapp2`, importância alta) e a fala vem 5 s depois, porque a notificação "Jarvis falando" cobria os botões. Contato não salvo é falado como "o número final 1234". Notificação ignorada deixa evento com o motivo. Conversa arquivada ou silenciada não notifica, logo não chega. **Ensaio sem mensagem real:** `am start … --ez zapteste true`, depois `adb shell "cmd notification post -S messaging --conversation 'Fulana Teste' --message 'Fulana Teste:texto' zapt1 x"`, e `--ez zapteste false` limpa. **Provado com mensagem e áudio reais em 23/12** (aviso, fala, áudio achado e resumo); a resposta saiu pelo botão do Chat; falta o "Enviar" do aviso, que na 0.22.2 volta ao topo da tela em vez de se atualizar com a gaveta fechada. Testes: `tests-local/zap-app.test.js` e `ZapFrasesTest.kt` (630 no servidor, 18 no app). **Nomes no áudio (23/12, @618):** `ZapApp` manda ao Gemini os primeiros nomes da agenda (`Contatos.primeirosNomes`: agenda inteira, sem sobrenome nem telefone, até 250, cache de 6 h) como dica de grafia, só quando há áudio. Medido com áudio fictício: "Jussara" saía "Juçara" em 6 de 6 e passou a sair certa. Trocar para o `gemini-transcribe-1` não compensou (mais caro no fluxo inteiro); refazer a conta quando o 3.8-flash dobrar de preço, em 01/01/2027. Teste vivo sem gravar nada: `ler_debug` com `zapAudioTeste:{base64,mime}` (dos nomes, devolve só a quantidade).

**Testes do dono e três correções (23/12, @619, app 0.22.3).** Roteiro novo (61 testes): 54 passaram, 4 falharam. (1) **Enviar do aviso**: `Zap.saiu` descartava o "Responder" assim que a notificação sumia (conversa lida 8 s antes do toque) e o app só abria o WhatsApp; agora `botoes` guarda a ação por 12 h (`naTela=false`) e, nesse caso, a resposta pede para conferir na conversa, porque o WhatsApp não confirma o recebimento. (2) **"Responde o Fulano e diga que…"**: o nome virava "Fulano e diga" e o pedido caía no modelo; `ZapFrases.E_DIGA` resolve e conta como pedido explícito. (3) **Câmera por voz no Live**: ferramenta `cameraDoCelular {ligar}`, executada na página (o servidor a recusa); só responde depois do 1º quadro enviado. A permissão de câmera do Android nunca tinha sido pedida. (4) `Financas.interpretar` ignora frase que cita WhatsApp ("orçamento do motor no WhatsApp" virava o orçamento do mercado). Câmera por voz no Live provada pelo dono em 23/12 (27 s, descrição certa); falta a prova real do envio com a conversa já lida. O Live segue só leitura; criar lembrete por ele depende de decisão do dono. **App 0.22.4:** o orbe abre no Econômico, então o dono pediu a câmera ali e a IA abriu o aplicativo de câmera; agora `pedeCamera`/`fotoEco` (página do Ao vivo) tiram uma foto e perguntam sobre ela.

**Voz feminina (23/12, @620, app 0.22.5).** O dono trocou a Iapetus pela **Zephyr**. `config_fala` com `VOZ_JARVIS:"<nome>"` grava de uma vez `TTS_VOICE` (Chirp3-HD, respostas longas), `TTS_VOICE_GEMINI` (briefings) e `LIVE_VOZ` (Ao vivo). Antes: `TTS_VOICE` Enceladus, as outras Iapetus. No celular, a voz feminina é a `pt-br-x-afs-network`: a mesma frase leva 12,9 s nela e 10 s na Zephyr, daí o ritmo 1.22; tom 0.85 (222 Hz contra 219 da Zephyr, medido). O scrcpy não captura o canal de alarme; para medir o tom, `--es gravarvoz "frase"` (0.22.5) grava `files/voz-medida.wav`. Por ADB também: `--es genero f|m`, `--es voz`, `--ef pitch`, `--ef ritmo`. **Voz direta (@621, app 0.22.6; medido: 2,8 a 3,9 s para falas de 24 a 71 caracteres):** igualar tom e ritmo não bastou (o dono ouviu "outra pessoa"), então `android_voz` com `direto:true` (`_vozDireta`) devolve o áudio da Zephyr na própria resposta, sem Drive e sem push; vale para respostas curtas e longas, avisos, modo Econômico e o 🔊 do Chat. A voz do celular fica de reserva (rede, tempo) e para WhatsApp, viagem, anexos e notificações lidas pelo Dashboard. `ANDROID_VOZ_DIRETA=nao` desliga.

**Revisão dos logs de 24 a 29/12 (@623, app 0.22.7).** (1) O modelo disse "Registrado como gasto…" sem gravar: a trava antiga se calava quando QUALQUER ferramenta dava certo e não via o particípio. `_registroFinanceiroFalso` troca a resposta, e só ferramenta de AÇÃO conta como fonte. (2) Anexo com comprovante fica guardado 30 min (`Financas.lembrarComprovante`); "registre essa recarga na caderneta" vira proposta com sim/não (`ACOES.comprovanteLido`). (3) Em 28/12 os gatilhos pararam das 19h03 às 21h32 sem rastro (causa externa não provada): `AlertasVoz.verificarLacuna` roda antes do batimento, grava `gatilhos:lacuna` e avisa o que não saiu. (4) Estado de player ("Carregando áudio…") não é falado; `proativo:bloqueado` não conta como falha. (5) App: "o que X falou no WhatsApp". **Histórico sorteado (@624):** `listDocs` ordena pelo ID; mensagens têm ID aleatório, então ler 100 de 158 perdia cerca de um terço das recentes. Para "as últimas", usar `Firestore.recentes(col, campo, n)`.

**Perfil vivo do dono (29/12, @625, `Perfil.js`).** Texto curto (até 6000 caracteres) sobre quem é o dono, aprovado por ele, que entra no texto de sistema do agente (só `isOwner`) e do Ao vivo. Fica no Firestore (`perfil_dono/atual`, com o texto anterior guardado) e NUNCA no repositório; grava-se pela rota `config_perfil` (token da voz), a partir de um arquivo local fora do git. O bloco vai entre marcadores: `Gemini.gerar` o retira nas tentativas pela chave gratuita (`Perfil.limparPayload`), e a reserva com outros provedores também não o recebe. `PERFIL_ATIVO=nao` (config_fala) desliga; cache de 10 min. É contexto, não fonte de agenda, saldo ou tarefa. Testes: `tests-local/perfil.test.js`.

**Chat escrito separado da voz (29/12, @626, app 0.23.0, `ChatEscrito.js`).** A mensagem digitada no app (`cartoes:true`) seguia a receita da voz: 4 mensagens, 2 horas, "2 a 4 frases", texto sem linhas. Agora leva até 24 mensagens de 3 dias (teto de 16 mil caracteres, inteiras: `historicoInteiro` pula o resumo feito pelo modelo), instrução de resposta completa com o tempo parado da conversa, e o texto mantém parágrafos e listas (até 8000 caracteres; o app guardava 1500). Consulta à caderneta sai do histórico junto com a pergunta. As rotas fixas e a voz não mudaram. `CHAT_ESCRITO=nao` (config_fala) volta ao antigo. **Perfil na wiki:** `Perfil.salvar` também gera `entities/perfil-do-dono.md`; só o dono lê, o modelo não edita, fica fora da busca, e `limparPayload` tira o conteúdo da chave gratuita mesmo vindo de ferramenta. Testes: `chat-escrito.test.js` e `perfil.test.js`.

**App 0.24 e 0.25 (29/12, @627, `AppExtras.js`).** Abas **Hoje | Chat | (orbe) | Finanças | Mais**: tocar no orbe abre o Ao vivo, segurar abre a escuta. Finanças pede a digital (`Cofre.kt`: fecha ao sair do app e após 2 min) e os valores ficam tapados fora dela. Em Mais: (1) **Ler documento** (`Codigos.kt`, lógica pura com teste: chave de 44 dígitos com dígito verificador, boleto com o fator de vencimento recomeçado em 22/02/2025, Pix copia e cola); código e texto são lidos no aparelho pelo ML Kit do Play Services. Comprovante: só o TEXTO vai à rota `android_documento`; `lerComprovante` decide por regras (sem modelo) se é gasto, receita ou transferência própria, e só o TOQUE registra, com chave tirada do comprovante (repetir não duplica), aviso de lançamento de mesmo valor e desfaz. (2) **Estúdio** (`android_imagem`: `precos`|`gerar`): preço antes; o mesmo `rid` devolve a imagem guardada no Drive sem gerar de novo, porque o `/exec` perde respostas; recusa quando o teto do mês acabou. (3) **Bíblia** (`Biblia.kt`: Bíblia Livre pela bible-api, capítulo guardado no aparelho, crédito CC BY na tela), **Radar de jogos** (RSS do Google Notícias) e **Músicas**; os gostos ficam na Script Property `GOSTOS_APP` (rota `config_gostos`), NUNCA no repositório. **Widget "Hoje"** (`WidgetHoje.kt`): sem valores, porque fica à vista. **Orbe vivo**: AGSL em `ui/OrbeVivo.kt` (Android 13+) e o mesmo desenho em WebGL no Ao vivo; com animações desligadas fica o orbe antigo (o Chrome deste PC pede movimento reduzido e por isso mostra o antigo). ADB: `--ei aba 0..3 --es secao documento|estudio|biblia|jogos|musicas|avisos|aparelho`. Três testes (`ponto-orcamento` ×2 e `presenca-cerca`) falham quando a suíte roda no horário de silêncio e passam de dia. Testes: `app-extras.test.js` e `CodigosTest.kt`. **0.25.1 (30/12, @628), dos testes do dono:** a leitura em voz alta era cortada em 120 s (prazo fixo do TTS); agora `Leitura` (em `FalaService.kt`) fala em partes até o fim, com Parar, e cede a vez a qualquer fala nova. Widget Hoje entra na tela por `requestPinAppWidget` (atalho em Mais, some quando já existe). `Codigos` aceita chave com CNPJ alfanumérico (letra vale o código ASCII − 48 no dígito verificador). Código não reconhecido deixa no log do app só o tamanho e a quantidade de dígitos. **0.25.2 (30/12, @629):** o `ler` do comprovante já devolve `aviso` quando a caderneta tem lançamento de mesmo valor (±1 dia), antes do toque; razão social quebrada em várias linhas é juntada (a categoria usa o nome inteiro, a descrição vai até 45 letras); código de 13 dígitos é dito como de produto; o atalho do widget some no primeiro toque (dois toques criavam dois).

**Recarga pedida por foto ou sem valor (30/12, @630).** O pedido com foto ia direto ao modelo, que dizia não ter ferramenta. Agora: (1) o que o dono ESCREVE junto do anexo passa por `Financas.proporComAnexo` (só recarga e gasto com valor; o arquivo continua sendo dado); (2) `pedidoRecarga` reconhece o pedido sem valor e pergunta quanto caiu (`aguarda:'valores'`, 10 min); "Valter"/"vaucher" = voucher; (3) "quero que você registre isso nos meus registros" usa o comprovante lido; (4) a tela do Swile no leitor de comprovantes é recusada (tinha virado receita com o saldo); (5) `\b` depois de "você" nunca casa em JavaScript (o "ê" não é letra): "Você enviou R$ X" virava entrada; agora, com "pelo seu Cartão de Crédito", é gasto no crédito; (6) regra 8d do prompt: nunca dizer que não tem acesso à caderneta. O Live premium segue só leitura. Testes: `recarga-anexo.test.js`.
