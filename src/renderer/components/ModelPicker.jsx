import React, { useCallback, useEffect, useState } from "react";
import { Cpu, RefreshCw } from "lucide-react";

/** Seletor de modelo: lista os modelos da API e troca o modelo ativo na hora. */
export default function ModelPicker({ settings, apply, disabled }) {
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    if (!settings?.hasApiKey) return;
    setLoading(true);
    setErr("");
    const r = await window.mananda.settings.listModels();
    setLoading(false);
    if (r.ok) setModels(r.data);
    else setErr(r.error);
  }, [settings?.hasApiKey, settings?.baseUrl]);

  useEffect(() => {
    load();
  }, [load]);

  if (!settings) return null;
  const current = settings.model;
  const options = models.includes(current) ? models : [current, ...models];

  return (
    <div className="model-picker" title={err || "Trocar o modelo de IA"}>
      <Cpu size={14} />
      <select
        aria-label="Modelo de IA"
        value={current}
        disabled={disabled}
        onChange={(e) => apply(window.mananda.settings.update({ model: e.target.value }))}
      >
        {options.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
      <button className="icon-btn" onClick={load} disabled={loading} aria-label="Atualizar lista de modelos" title={err || "Atualizar lista"}>
        <RefreshCw size={13} className={loading ? "spin" : ""} />
      </button>
    </div>
  );
}
