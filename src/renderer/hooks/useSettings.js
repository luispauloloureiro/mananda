import { useCallback, useEffect, useState } from "react";

export function useSettings() {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    window.mananda.settings.get().then((r) => r.ok && setSettings(r.data));
  }, []);

  useEffect(() => {
    if (settings?.theme) document.documentElement.dataset.theme = settings.theme;
  }, [settings?.theme]);

  /** Aplica uma chamada que devolve as configurações públicas atualizadas. */
  const apply = useCallback(async (promise) => {
    const r = await promise;
    if (r.ok && r.data && typeof r.data === "object" && "baseUrl" in r.data) setSettings(r.data);
    return r;
  }, []);

  return { settings, apply };
}
