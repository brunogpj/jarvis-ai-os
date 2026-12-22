# 🤖 Jarvis — Sistema Operacional de IA Pessoal

> Um assistente de IA de nível **"AI OS"** com o servidor **100% em Google Apps Script**, sem servidor próprio, e um **app Android em Kotlin**.
> Conversa no **chat** e por **voz no Android**, tem um **segundo cérebro** (RAG) e um **dashboard que age**.
>
> **Autor:** Bruno Felipe dos Santos Marques — Desenvolvedor de Automações · Belo Horizonte/MG
> **Status:** em produção / evolução contínua. Projeto de portfólio.

---

## ✨ O que é

O Jarvis não é um chatbot — é um **agente que age**. Frontend e backend rodam em **Apps Script (HtmlService)**; a memória é **Cloud Firestore** (REST + service account, JWT assinado no próprio GAS); a inteligência é o **Gemini**, orquestrado por um **loop de agente (ReAct)** construído do zero. A interface usa **neumorphism + glassmorphism**, com tema claro/escuro.

As interfaces são o **chat web** e o **app Android** próprio (chat, dashboard e voz). A integração com o WhatsApp (Evolution API) existe no código e está desligada.

## 🧩 Capacidades

| Área | O que faz |
|---|---|
| 🧠 **Agente de IA** | Loop ReAct com dezenas de ferramentas (Gmail, Agenda, Tarefas, Drive, web grounding, URL context, RAG). "MODO DIRETO" (leituras determinísticas sem LLM) + **roteador de intenção** (busca RAG antes do ReAct → menos latência/tokens/alucinação). |
| 🔊🎙️ **Voz no Android** | O app próprio (Kotlin + Jetpack Compose, em `android/`) atende pelo botão de energia ou pelo widget, ouve o pedido e fala a resposta. Recebe ordens por notificação push (FCM) e confirma cada uma: lanterna, volume, música, não perturbe, abrir apps, rotas. |
| 🔔 **Alertas de voz agendados** | *"todo dia às 8h30, me fale meus e-mails no android"* → no horário, **gera o conteúdo e fala** no celular. |
| 📩 **WhatsApp + Modo Secretária** *(desligado)* | O código recebe e responde no WhatsApp e rascunha respostas para **aprovação** do dono, mas o canal está desativado hoje. |
| 🎧 **Ao vivo** | Conversa contínua no app em dois modos: o econômico, com o reconhecimento e a voz do próprio celular, e o premium, com a Live API do Gemini em tempo real. |
| 🗂️ **Segundo cérebro (RAG)** | *"salva isso no meu cérebro: <link>"* → lê, **estrutura (saídas estruturadas)**, arquiva na wiki; recupera por **significado** (busca híbrida com RRF). |
| 🎛️ **Dashboard acionável** | Cards interativos: tarefas, autorizações, pendências (modo secretária), alertas de voz, mensagens agendadas, monitores web. |
| 👁️ **Multimodal** | OCR de imagens, leitura de PDF/CSV, transcrição de áudio, geração de imagem. |
| ⚙️ **Autonomia** | Tarefas agendadas, monitor de Gmail por evento e **autonomia por objetivo** (planeja → confirma → executa em 2º plano → sintetiza). |

## 🏗️ Arquitetura & stack

- **Google Apps Script** — frontend (HtmlService) + backend (`doGet`/`doPost`) + automações por gatilho de tempo.
- **Cloud Firestore** (REST + service account, JWT RS256 assinado no GAS; token OAuth cacheado).
- **Gemini** (plano pago) — geração + function calling, com **cascata de chaves/modelos** e um **teto de gasto mensal** controlado no código.
- **App Android** (Kotlin, Jetpack Compose, Firebase Cloud Messaging) · **voz do Gemini e Cloud Text-to-Speech** · **People API** (contatos).
- **RAG híbrido** (embeddings + palavra-chave, fundidos por Reciprocal Rank Fusion).
- **Broker assíncrono** (`AsyncBroker.js`) — "1-second timeout hack" (loopback à própria `/exec`) p/ escapar do limite de 6 min do GAS: trabalho pesado em janelas isoladas, com token-bucket, dead-letter recovery, reducer e MapReduce multi-agente. Resolve a escalabilidade **sem Cloud Run**.

## 🛡️ Segurança (Zero-Trust por design)

Postura **Zero-Trust** com cada defesa mapeada ao **OWASP Top 10 for LLMs** (mapa completo em **`SEGURANCA_OWASP_JARVIS.md`**):
- Owner-gating + confirmação humana (P2); segredos **só em Script Properties**; ponte de autorização (o contato **nunca** sabe do fluxo interno).
- **Prompt injection (LLM01)**: guardrails que tratam conteúdo externo como dado, não instrução. Regra inegociável: **a IA nunca fabrica resultado de ferramenta**.
- **Replay attack**: idempotência por chave de dedup (webhooks/falas). **SSRF**: anti-SSRF que barra IP interno + metadados de nuvem.
- **Sandbox de código dinâmico** (`run_dynamic_script`): APIs envolvidas (`_wrapped*`) + allowlist → sem exfiltração/phishing/traversal.
- **Hardening de borda**: webhooks **assinados**, token próprio para o app, **rate limiting** no `/exec`, **crachás efêmeros** (A2ABadge), **log de auditoria à prova de adulteração** (hash-chain SHA-256).
- Discrição de assunto sensível na voz: valores financeiros são falados pelo aparelho e não entram no log.

## 💸 Custo

Roda no plano pago do Gemini com um teto mensal definido pelo dono. O código estima o custo de cada chamada, avisa em 50%, 80% e 100% e, no limite, tira a chave paga da cascata até o mês virar. Perguntas comuns (hora, agenda, finanças) são respondidas direto pelo código, sem chamar modelo.

## 🧪 Testes / QA

Catálogo completo em **`TESTES_JARVIS.md`** (o que pedir × tool esperada × resultado) e a ordem de execução em **`ROTEIRO_QA_JARVIS.md`** (Fases 0–11 + §15 dos recursos recentes). Harness automatizado: `rodarQA()` (saúde funcional) e **`rodarEvals()`** (testes de *comportamento* do agente: Gate P2 não burlável, anti-injeção, anti-alucinação, vazamento de chave — via `toolTrace` real). Testes locais offline (616 em 55 arquivos, sem cota e sem rede, com as APIs do GAS simuladas): `cd tests-local && node --test`.

## 🚀 Deploy

```bash
clasp push -f
clasp deploy -i <deploymentId> -d "descrição"
# sempre testar no /exec (a URL /dev serve cache antigo)
```
Segredos e config ficam em **Script Properties** (nunca no código). Diagnósticos no editor: `statusJarvis`, `diagGemini`, `testarFirestore`, `pingGemini`, etc.

## 📂 Documentação do projeto

| Arquivo | Conteúdo |
|---|---|
| `README.md` | Este front-door. |
| `DOCUMENTACAO.md` | Documentação técnica completa (arquitetura, ferramentas, segurança, deploy). |
| `TESTES_JARVIS.md` | Guia de uso e roteiro manual: o que o Jarvis faz, como pedir e o que esperar. |
| `ROTEIRO_QA_JARVIS.md` | Ordem ideal de execução do QA. |
| `MELHORIAS_JARVIS.md` | Roadmap e melhorias (rastreabilidade ideia→implementação). |
| `SEGURANCA_OWASP_JARVIS.md` | Modelo de ameaças + mapa das defesas contra o OWASP Top 10 for LLMs. |
| `PROMPT_REUSO_DESENVOLVEDOR.md` | Como reutilizar os blocos do Jarvis em outro projeto. |
| `LINKEDIN_JARVIS.md` | Post + roteiro de narração para o vídeo de portfólio. |

---

> Construído com engenharia de agentes, RAG, integração de múltiplas APIs, idempotência, segurança Zero-Trust e engenharia de custo — tudo dentro do ecossistema Google. É o projeto que mostra o nível técnico real: **de quem escreve scripts a quem arquiteta sistemas de IA.**
