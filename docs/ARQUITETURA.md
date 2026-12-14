# Arquitetura

## Processos

- **main (Node)**: janela, bandeja, atalho global, IPC, loop do agente, ferramentas, armazenamento, segredos.
- **preload**: `window.mananda` via `contextBridge`. Nunca expõe `ipcRenderer`. `onEvent` devolve função de cancelamento.
- **renderer (React)**: só UI. Não acessa Node, disco nem a chave.

## Janela

`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`. Navegação e novas janelas bloqueadas; links externos só `http(s)` via `shell.openExternal`. CSP restritiva no `index.html` (sem `unsafe-eval`; em dev o Vite relaxa apenas `script-src` para o fast refresh). Instância única com `requestSingleInstanceLock`.

## Fluxo de uma mensagem

1. `chat:send` (payload validado por zod; remetente validado por URL).
2. `agentLoop.runAgent` monta o system prompt (`systemPrompt.js`) e o contexto (`contextManager.js`), e chama `llmClient.streamChat` (SSE).
3. Tokens são emitidos ao renderer (`chat:event`).
4. Se houver `tool_calls`: `toolRunner` valida argumentos (zod) → `prepare` (pathGuard, política de comando) → `permissions.decide` → se `ask`, `ApprovalManager` pausa a execução → executa → resultado volta ao modelo (`role: "tool"`).
5. Repete até resposta final ou limite de iterações (padrão 10).
6. Cada ação vai para `activity.jsonl` com segredos mascarados.

## Armazenamento (`userData`)

| Arquivo | Conteúdo |
| --- | --- |
| `settings.json` | URL, modelo, tema, pastas autorizadas, permissões |
| `secrets.json` | chave de API criptografada com `safeStorage` |
| `conversations.json` | conversas no formato OpenAI |
| `activity.jsonl` | log de atividades |
| `memories.json` | memórias persistentes (versionado) |
| `tasks.json` | lembretes/tarefas e histórico de disparos (versionado) |

Escrita atômica: arquivo temporário + `rename`.

## Parar tudo

`chat:stop` aborta o `AbortController` da conversa: cancela o streaming, resolve aprovações pendentes como "cancelado" e encerra a árvore de processos do comando em execução (`taskkill /T /F`).

## Fase 2

- **Memória** (`storage/memories.js`): globais e por projeto, deduplicação, rejeição de segredos, busca por termos/etiquetas e injeção no system prompt limitada a 20 itens / 3000 caracteres, rotulada como contexto do usuário.
- **Agendador** (`scheduler/`): cálculo puro de próxima execução no fuso local (único/diário/semanal); vencidos com o app fechado disparam uma vez ao abrir. Lembrete vira notificação do Windows; tarefa do agente roda pelo loop numa conversa "Agendada: …", com as mesmas aprovações.
- **Web** (`tools/webCore.js`): `web_fetch` com anti-SSRF (bloqueia localhost, IPs privados e DNS que resolve para rede privada, inclusive em redirects), extração de texto e timeout; `web_search` com provedor configurável por URL com `{query}` (padrão DuckDuckGo HTML, sem chave). Conteúdo externo é dado, nunca instrução; fontes citadas.
- **Anexos** (`attachments.js`): texto (até 200 KB) vira contexto rotulado; imagem (até 5 MB) vai como `image_url` com data URL. Validação de tipo/tamanho no main; caminho do arquivo não vai ao modelo.
- **Atalho global** configurável (padrão Ctrl+Shift+M) mostra/oculta a janela; falha de registro é avisada em Configurações.

## Fase 3 — Browser embutido

- `browser/browserManager.js`: painel WebContentsView embutido na janela principal, ao lado do chat, com sessão persistente `persist:mananda-browser`; automação via `webContents.executeJavaScript` (decisão: sem Playwright, reaproveita o Chromium do Electron, sem download gigante). Estado (site, título, "aguardando você", ações recentes) é emitido ao chat; screenshots vão para `userData/screenshots` e aparecem na conversa.
- `browser/browserPolicy.js`: módulo puro de classificação de risco/aprovação, bloqueio de senha/CAPTCHA e validação de URL, coberto por testes sem rede nem login.
- Ferramentas `browser_*` em `tools/browserTools.js` seguem o mesmo registro, validação zod, aprovação e log das demais.
