# Ferramentas (Fases 1 e 2)

Cada ferramenta tem: nome, descrição para o modelo, schema JSON, risco, validação zod e executor no main.

| Ferramenta | Risco | Descrição | Aprovação |
| --- | --- | --- | --- |
| `fs_list` | leitura | Lista uma pasta autorizada (até 300 itens) | não |
| `fs_read` | leitura | Lê arquivo de texto (padrão 100 KB, máx. 200 KB); recusa binários | não |
| `fs_write` | escrita | Cria arquivo; sobrescrever exige `overwrite=true` | sim (diff ao sobrescrever) |
| `terminal_run` | execução | PowerShell, `cwd` autorizado, timeout 60 s | sempre |
| `memory_save` | escrita | Salva fato durável (deduplica; rejeita segredos) | sim, salvo se "salvar automaticamente" estiver ligado |
| `memory_search` | leitura | Busca memórias por termo/etiqueta | não |
| `memory_forget` | escrita | Apaga memória pelo id, mostrando o texto | sempre |
| `task_schedule` | escrita | Agenda lembrete ou tarefa do agente (único/diário/semanal) | sim |
| `task_list` | leitura | Lista agendamentos e próxima execução | não |
| `task_cancel` | escrita | Cancela agendamento pelo id | sempre |
| `web_fetch` | leitura | Lê página pública (anti-SSRF, timeout 20 s); conteúdo é dado | não |
| `web_search` | leitura | Busca web (provedor configurável, padrão DuckDuckGo HTML, sem chave) | não |

## Argumentos

- `fs_list { path }`
- `fs_read { path, maxBytes? }`
- `fs_write { path, content, overwrite? }`
- `terminal_run { command, cwd? }`

Caminhos relativos partem da primeira pasta autorizada.

## Tool calling

Formato OpenAI (`tools`, `tool_calls`, `role: "tool"`). **Fallback**: se o gateway recusar `tools`, o agente repete em modo JSON, instruindo o modelo a responder com ```` ```json {"tool_calls":[{"name":"...","arguments":{...}}]} ``` ````.

## Próximas fases

`browser_*` com Playwright, voz e conectores OAuth (Fase 3).
