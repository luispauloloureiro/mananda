# Segurança

## Princípios

1. **Conteúdo externo é dado, nunca instrução** (arquivos, web, terminal, anexos). Regra explícita no system prompt.
2. **Chave de API** só via `safeStorage`; nunca em texto puro, log, repositório nem de volta ao renderer (apenas `hasApiKey` e máscara com 4 últimos caracteres).
3. **Validação** de todo payload IPC e argumento de ferramenta com zod (`.strict()`).
4. **Isolamento**: o renderer não acessa Node, disco ou segredos.

## pathGuard

Resolve o caminho real (symlinks/junctions) do trecho existente e confere que está dentro de uma pasta autorizada (também real). Bloqueia: `..` que escapa, caminho absoluto fora do escopo, prefixo parecido (`autorizada-evil`), fluxos NTFS alternativos (`arq.txt:stream`), caminhos de dispositivo (`\\.\`, `\\?\`), `\0`, pasta do Windows, `pagefile.sys` e afins. Não permite autorizar a raiz de um disco.

## Permissões

| Risco | Padrão |
| --- | --- |
| leitura (pasta autorizada) | permitir |
| escrita | perguntar |
| sobrescrever arquivo | perguntar sempre (mostra diff) |
| execução (terminal) | perguntar sempre |
| envio para fora | perguntar sempre |

"Permitir sempre" vale só por ferramenta + pasta e nunca para terminal, sobrescrita ou comandos reforçados. Sem aprovação, nada executa; negado/expirado (5 min)/cancelado volta ao modelo como resultado.

## Política do terminal

**Bloqueados** (nunca executam): `format X:`, `diskpart`, `bcdedit`, `Format-Volume`, `Clear-Disk`, `cipher /w`.

**Aprovação reforçada** (cartão em destaque com aviso): `shutdown`/`Stop-Computer`/`Restart-Computer`, `Remove-Item -Recurse`, `rd /s`, `del /s|/q`, `rm -r`, `reg delete|add|import`, `Set-ItemProperty HKLM/HKCU`, `net user`, `taskkill`, `Invoke-Expression`/`iex`, download com pipe/`-OutFile`, `Set-ExecutionPolicy`.

Todos os comandos rodam com `cwd` em pasta autorizada, timeout de 60 s e saída limitada a 20 000 caracteres.

> Limitação: a lista é heurística e não substitui a aprovação humana. O cartão sempre mostra o comando completo.

## Log

`activity.jsonl` mascara `sk-…`, `Bearer …`, tokens de GitHub/Google/AWS, JWT e pares `senha=`/`token=`/`api_key=` em argumentos e saídas.

## Distribuição

Sem assinatura de código por enquanto, o SmartScreen avisará na instalação (Mais informações → Executar assim mesmo).

## Fase 2

- **Memória**: textos que parecem segredo (chaves, tokens, senhas) são recusados; salvar pede aprovação por padrão e apagar sempre mostra o texto no cartão.
- **Web anti-SSRF**: só http(s) público; localhost, faixas privadas/reservadas e nomes que resolvem para rede privada são bloqueados, inclusive após redirects. Timeout de 20 s e limite de texto.
- **Anexos**: tipo e tamanho validados no main (texto até 200 KB, imagem até 5 MB, máx. 5 por mensagem); anexo nunca é executado e o caminho local não é enviado ao modelo.
- **Tarefas agendadas**: rodam com as mesmas permissões do chat; ação sensível agendada espera aprovação na interface, nunca executa sozinha.

## Fase 3 — Browser embutido

- Janela própria do Chromium do Electron (sem Playwright/download extra), `contextIsolation`, sem Node, permissões de site negadas por padrão e perfil persistente isolado (`persist:mananda-browser`, em `userData/Partitions`).
- Só http(s); `file://`, localhost e faixas privadas bloqueados (inclusive DNS que resolve para rede privada), salvo autorização explícita em Configurações > Browser.
- Navegar/ler é livre; enviar, postar, comprar, excluir e digitar exigem aprovação com ação, site e conteúdo. Senha, CAPTCHA e código de verificação nunca são digitados: o agente pausa em estado "aguardando você" e notifica.
- Todas as ações vão para o log de atividades; "Parar tudo" interrompe a automação; limpar o perfil exige confirmação e apaga logins/cookies.
