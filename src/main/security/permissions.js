const DEFAULT_POLICY = {
  leitura: "allow",
  escrita: "ask",
  execucao: "ask",
  envio: "ask",
};

/**
 * Decide o que fazer com uma chamada de ferramenta.
 * @param {object} p
 * @param {string} p.toolName
 * @param {'leitura'|'escrita'|'execucao'|'envio'} p.risk
 * @param {object} p.settings   configurações (toolPermissions, alwaysAllow)
 * @param {string} [p.scopeKey] escopo para "permitir sempre" (ex.: pasta raiz)
 * @param {boolean} [p.forceAsk] ação sempre sensível (ex.: sobrescrever, apagar)
 * @returns {'allow'|'ask'|'deny'}
 */
function decide({ toolName, risk, settings, scopeKey, forceAsk }) {
  const override = settings?.toolPermissions?.[toolName];
  if (override === "deny") return "deny";
  if (forceAsk) return "ask";
  // terminal e envio para fora: perguntar sempre, sem exceção
  if (risk === "execucao" || risk === "envio") return "ask";
  if (override === "allow" || override === "ask") return override;
  if (scopeKey && settings?.alwaysAllow?.includes(`${toolName}:${scopeKey}`)) return "allow";
  return DEFAULT_POLICY[risk] ?? "ask";
}

/** "Permitir sempre" só faz sentido para escrita/leitura com escopo definido. */
function canAlwaysAllow({ risk, forceAsk, scopeKey }) {
  return !forceAsk && !!scopeKey && (risk === "escrita" || risk === "leitura");
}

module.exports = { decide, canAlwaysAllow, DEFAULT_POLICY };
