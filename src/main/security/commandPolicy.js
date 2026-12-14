// Política de comandos do terminal. Documentada em docs/SEGURANCA.md.
// - blocked: nunca executa.
// - reinforced: exige aprovação reforçada (aviso em destaque no cartão).
// - normal: aprovação padrão (terminal sempre pergunta).

const BLOCKED = [
  { re: /\bformat(\.com)?\s+[a-z]:/i, why: "formatar disco" },
  { re: /\bdiskpart\b/i, why: "diskpart (particionamento)" },
  { re: /\bbcdedit\b/i, why: "alterar configuração de boot" },
  { re: /\bFormat-Volume\b/i, why: "formatar volume" },
  { re: /\bClear-Disk\b/i, why: "apagar disco" },
  { re: /\bcipher(\.exe)?\s+\/w/i, why: "sobrescrever espaço livre do disco" },
];

const REINFORCED = [
  { re: /\b(shutdown|Stop-Computer|Restart-Computer)\b/i, why: "desligar/reiniciar a máquina" },
  { re: /\bRemove-Item\b[^\n]*(-Recurse|-r\b)/i, why: "apagar arquivos recursivamente" },
  { re: /\b(rd|rmdir)\b[^\n]*\/s/i, why: "apagar pastas recursivamente" },
  { re: /\bdel\b[^\n]*\/(s|q)\b/i, why: "apagar arquivos em lote" },
  { re: /\brm\b[^\n]*-[a-z]*r/i, why: "apagar recursivamente" },
  { re: /\breg(\.exe)?\s+(delete|add|import)\b/i, why: "alterar o registro do Windows" },
  { re: /\b(Set-ItemProperty|Remove-ItemProperty)\b[^\n]*HK(LM|CU)/i, why: "alterar o registro do Windows" },
  { re: /\bnet\s+user\b/i, why: "gerenciar contas de usuário" },
  { re: /\btaskkill\b/i, why: "encerrar processos" },
  { re: /\b(Invoke-Expression|iex)\b/i, why: "executar código dinâmico" },
  { re: /\b(curl|wget|Invoke-WebRequest|iwr|Invoke-RestMethod|irm)\b[^\n]*(\||-OutFile)/i, why: "baixar e executar/gravar conteúdo da internet" },
  { re: /\bSet-ExecutionPolicy\b/i, why: "alterar política de execução" },
];

function classifyCommand(command) {
  const text = String(command || "");
  for (const rule of BLOCKED) {
    if (rule.re.test(text)) return { level: "blocked", reason: rule.why };
  }
  const reasons = REINFORCED.filter((r) => r.re.test(text)).map((r) => r.why);
  if (reasons.length) return { level: "reinforced", reason: reasons.join("; ") };
  return { level: "normal", reason: "" };
}

module.exports = { classifyCommand, BLOCKED, REINFORCED };
