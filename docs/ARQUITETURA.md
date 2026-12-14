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

Escrita atômica: arquivo temporário + `rename`.

## Parar tudo

`chat:stop` aborta o `AbortController` da conversa: cancela o streaming, resolve aprovações pendentes como "cancelado" e encerra a árvore de processos do comando em execução (`taskkill /T /F`).
