# Ferramentas (Fase 1)

Cada ferramenta tem: nome, descrição para o modelo, schema JSON, risco, validação zod e executor no main.

| Ferramenta | Risco | Descrição | Aprovação |
| --- | --- | --- | --- |
| `fs_list` | leitura | Lista uma pasta autorizada (até 300 itens) | não |
| `fs_read` | leitura | Lê arquivo de texto (padrão 100 KB, máx. 200 KB); recusa binários | não |
| `fs_write` | escrita | Cria arquivo; sobrescrever exige `overwrite=true` | sim (diff ao sobrescrever) |
| `terminal_run` | execução | PowerShell, `cwd` autorizado, timeout 60 s | sempre |

## Argumentos

- `fs_list { path }`
- `fs_read { path, maxBytes? }`
- `fs_write { path, content, overwrite? }`
- `terminal_run { command, cwd? }`

Caminhos relativos partem da primeira pasta autorizada.

## Tool calling

Formato OpenAI (`tools`, `tool_calls`, `role: "tool"`). **Fallback**: se o gateway recusar `tools`, o agente repete em modo JSON, instruindo o modelo a responder com ```` ```json {"tool_calls":[{"name":"...","arguments":{...}}]} ``` ````.

## Próximas fases

`memory_*`, `task_*`, `notify`, `web_fetch`, `web_search`, `browser_*` (Fases 2 e 3).
