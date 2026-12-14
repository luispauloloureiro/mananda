# Mananda

Agente pessoal de IA para desktop (Windows 10/11). Conversa em português, usa ferramentas no seu computador **com a sua permissão**, mantém conversas salvas e registra tudo em um log auditável.

> Estado atual: **Fase 3** (Fase 2 + browser embutido com logins persistentes). Veja o roteiro de fases abaixo.

## Como rodar em desenvolvimento

```powershell
npm.cmd install
npm.cmd run dev      # Vite + Electron
```

> No PowerShell com política restrita, use `npm.cmd` em vez de `npm`.
> Se o binário do Electron não for baixado (o npm novo bloqueia scripts de instalação), rode `node node_modules\electron\install.js`.

| Script | O que faz |
| --- | --- |
| `npm run dev` | Sobe o Vite e abre o Electron em modo desenvolvimento |
| `npm run build` | Gera o renderer em `dist/renderer` |
| `npm start` | Abre o Electron usando o build de `dist/renderer` (rode `build` antes) |
| `npm run dist` | Build + instalador NSIS em `release/` (Fase 4) |
| `npm test` | Testes unitários (vitest) |

## Configurar a API

1. Abra **Configurações**.
2. Base URL padrão: `https://api-ia.luispauloloureirodev.com.br` — modelo padrão: `claude-opus-5-5`.
3. Cole a **chave de API** e clique em **Salvar chave**. Ela é criptografada com `safeStorage` (DPAPI do Windows), nunca volta para a interface (só `••••1234`) e nunca vai para o log.
4. Clique em **Testar conexão** (`GET /v1/models`).

## Autorizar pastas

Em **Configurações → Projetos → Novo projeto…** você escolhe (ou cria) a pasta do projeto e ela já fica autorizada. Para outras pastas avulsas, use **Outras pastas autorizadas → Autorizar pasta…** quantas vezes quiser. Remover um projeto só tira a autorização; os arquivos não são apagados. Fora delas, nenhuma ferramenta de arquivo ou terminal funciona. Raiz de disco e pastas do sistema são recusadas.

## Teste manual guiado (Fase 1)

1. Configure a chave e teste a conexão (esperado: "Conexão OK").
2. Autorize uma pasta com alguns arquivos.
3. No Chat: *"Liste os arquivos da pasta X e crie um resumo.txt"*.
4. Esperado: cartão de ferramenta `Listar pasta` (automático) e depois cartão de **aprovação** para `Escrever arquivo`. **Negar** → nada é criado e o modelo é informado. **Aprovar** → `resumo.txt` é criado.
5. *"Mostre a versão do Node com o terminal"* → sempre pede aprovação, mostrando pasta e comando.
6. Abra **Atividade**: todas as ações aparecem com permissão, status e resultado. Teste filtros e exportar CSV/JSON.
7. Feche a janela: o app continua na bandeja. `Ctrl+Shift+M` reabre.

## Teste manual guiado (Fase 2)

1. No Chat: *"Lembra que meu cliente principal é a Marcenaria X"* → aprove o cartão. Feche e reabra o app e pergunte *"Quem é meu cliente principal?"* — ele responde certo. Confira/apague na tela **Memória**.
2. *"Me lembra daqui a 2 minutos de testar o Mananda"* → minimize para a bandeja; a notificação do Windows chega no horário. Veja o disparo em **Tarefas** e em **Atividade**.
3. *"Resuma esta página: <URL pública>"* → ele lê com `web_fetch` e cita a fonte. Pedir `http://localhost` é bloqueado com explicação.
4. Anexe um `.txt` (botão de clipe ou arrastando) e peça um resumo. Anexo grande demais é recusado com mensagem clara.
5. `Ctrl+Shift+M` mostra/oculta a janela (configurável em Configurações).

## Arquitetura resumida

- `src/main` — processo principal: LLM, ferramentas, disco, terminal, segredos. Nada sensível sai daqui.
- `src/preload` — expõe `window.mananda` via `contextBridge` (API mínima por canal).
- `src/renderer` — React + Vite (sem acesso a Node/disco/chave).
- `src/shared` — canais IPC e schemas zod.

Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md), [docs/SEGURANCA.md](docs/SEGURANCA.md) e [docs/FERRAMENTAS.md](docs/FERRAMENTAS.md).

## Decisões técnicas

- **Persistência em JSON** com escrita atômica (arquivo temporário + rename) em `userData`; sem SQLite nativo, evitando build nativo no Windows.
- **Fallback de tool calling**: se o gateway recusar `tools`, o agente repete a chamada em modo JSON no texto (`{"tool_calls":[...]}`).
- **Sandbox do preload**: como o preload em sandbox não faz `require` de arquivos locais, os nomes dos canais são replicados nele; um teste garante que continuam idênticos aos de `src/shared/channels.js`.

## Roteiro

- [x] **Fase 1** — MVP: chat com streaming, loop do agente, fs_list/fs_read/fs_write/terminal_run com aprovação, pathGuard, log, conversas.
- [x] **Fase 2** — memória persistente com tela própria, lembretes/tarefas agendadas com notificação, web_fetch/web_search com fontes, anexos no chat, atalho global configurável.
- [ ] **Fase 3** — Playwright, voz, conectores OAuth.
- [ ] **Fase 4** — instalador NSIS, atualização automática.

## Aviso do SmartScreen

Enquanto o instalador não for assinado, o Windows SmartScreen mostrará "Windows protegeu o computador". Clique em **Mais informações → Executar assim mesmo**.

## Browser embutido (Fase 3)

Peça no chat, por exemplo: *"Abra meu e-mail no browser e resuma as mensagens de hoje"*. O Mananda abre o site num painel embutido dentro da própria janela do Mananda, ao lado do chat (Chromium do Electron, sem download extra), com perfil persistente: você faz login manualmente uma vez nos sites e ele passa a ler e interagir com a sua aprovação. Navegar e ler é livre; clicar para enviar, postar, comprar ou excluir e digitar em formulários pedem aprovação mostrando ação, site e conteúdo. Ele **nunca** digita senha, CAPTCHA ou código de verificação — nesses casos pausa, avisa "aguardando você" e você assume no painel, ao lado do chat. Sites locais/privados são bloqueados, salvo autorização em Configurações > Browser, onde também dá para limpar o perfil (apaga logins e cookies, com confirmação).

### Teste manual da Fase 3
1. "Abra https://example.com no browser e leia a página" → janela abre, ele resume citando a URL; o indicador do browser aparece no chat.
2. "Abra o site do seu e-mail/banco" → faça login você mesmo na janela; depois "leia minha caixa de entrada" → ele lê já logado. Reabra o app outro dia: o login continua.
3. Peça para ele clicar num botão "Enviar"/"Publicar" ou digitar num formulário → cartão de aprovação aparece antes.
4. "Abra http://localhost" → bloqueado com explicação (salvo se você autorizar em Configurações).
5. "Tire um print da página" → captura aparece no chat.
