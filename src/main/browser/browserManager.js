// Browser embutido (Fase 3): janela prÃ³pria do Electron (Chromium) com
// perfil persistente, para o usuÃ¡rio fazer login uma vez e acompanhar tudo.
// DecisÃ£o: sem Playwright â€” reaproveita o Chromium do Electron, sem download
// extra, e a automaÃ§Ã£o Ã© via webContents.executeJavaScript.
const fs = require("node:fs");
const path = require("node:path");
const { validateBrowserUrl, formatBrowserRead } = require("./browserPolicy");
const { assertPublicUrl } = require("../tools/webCore");

const PARTITION = "persist:mananda-browser";
const NAV_TIMEOUT = 30000;

class BrowserManager {
  constructor({ userData, settings, emit, notify, electron }) {
    this.userData = userData;
    this.settings = settings;
    this.emit = emit || (() => {});
    this.notify = notify || (() => {});
    this.electron = electron || require("electron");
    this.win = null;
    this.waiting = false;
    this.actions = [];
    this.stopped = false;
  }

  state() {
    const wc = this.win && !this.win.isDestroyed() ? this.win.webContents : null;
    return {
      active: !!wc,
      url: wc ? wc.getURL() : "",
      title: wc ? wc.getTitle() : "",
      waiting: this.waiting,
      actions: this.actions.slice(-8),
    };
  }

  publish(action) {
    if (action) {
      this.actions.push({ action, at: new Date().toISOString(), url: this.state().url });
      this.actions = this.actions.slice(-30);
    }
    this.emit({ type: "browser_state", state: this.state() });
  }

  allowLocal() { return !!this.settings?.get?.().browserAllowLocal; }

  async guardUrl(raw) {
    const u = validateBrowserUrl(raw, { allowLocal: this.allowLocal() });
    if (!this.allowLocal()) await assertPublicUrl(u.toString()); // DNS anti-SSRF
    return u;
  }

  ensureWindow() {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const { BrowserWindow, session } = this.electron;
    const ses = session.fromPartition(PARTITION);
    ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    this.win = new BrowserWindow({
      width: 1100, height: 800, title: "Mananda â€” Browser", autoHideMenuBar: true,
      webPreferences: { partition: PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    const wc = this.win.webContents;
    wc.on("will-navigate", (e, url) => {
      try { validateBrowserUrl(url, { allowLocal: this.allowLocal() }); }
      catch { e.preventDefault(); }
    });
    wc.setWindowOpenHandler(({ url }) => {
      try { validateBrowserUrl(url, { allowLocal: this.allowLocal() }); wc.loadURL(url); } catch { /* bloqueia */ }
      return { action: "deny" };
    });
    wc.on("did-navigate", () => this.publish());
    wc.on("page-title-updated", () => this.publish());
    this.win.on("closed", () => { this.win = null; this.waiting = false; this.publish(); });
    return this.win;
  }

  focus() {
    const win = this.ensureWindow();
    if (win.isMinimized()) win.restore();
    win.show(); win.focus(); return win;
    return this.state();
  }

  async open(rawUrl) {
    const u = await this.guardUrl(rawUrl);
    this.stopped = false;
    const win = this.focus();
    await Promise.race([
      win.loadURL(u.toString()),
      new Promise((_, rej) => setTimeout(() => rej(new Error("A pÃ¡gina demorou demais para carregar (30s).")), NAV_TIMEOUT)),
    ]).catch((e) => { if (!/ERR_ABORTED/.test(e.message)) throw e; });
    await this.detectWaiting();
    this.publish(`Abriu ${u.hostname}`);
    return { url: win.webContents.getURL(), title: win.webContents.getTitle(), waiting: this.waiting,
      note: this.waiting ? "A pÃ¡gina pede login/senha ou CAPTCHA: aguardando vocÃª na janela do browser." : undefined };
  }

  async js(code) {
    if (!this.win || this.win.isDestroyed()) throw new Error("O browser nÃ£o estÃ¡ aberto. Use browser_open primeiro.");
    if (this.stopped) throw new Error("AutomaÃ§Ã£o do browser interrompida pelo usuÃ¡rio.");
    return this.win.webContents.executeJavaScript(code, true);
  }

  async detectWaiting() {
    try {
      this.waiting = !!(await this.js(`!!document.querySelector('input[type="password"], iframe[src*="captcha"], .g-recaptcha, [data-sitekey]')`));
    } catch { this.waiting = false; }
    if (this.waiting) this.notify("Mananda â€” aguardando vocÃª", "O site pede senha ou CAPTCHA. Complete na janela do browser; eu nunca digito isso.");
    return this.waiting;
  }

  resume() { this.waiting = false; this.publish(); return this.state(); }
  stop() { this.stopped = true; this.publish("AutomaÃ§Ã£o interrompida"); return this.state(); }

  async read() {
    const data = await this.js(`(() => {
      const main = document.querySelector('main, article') || document.body;
      const clone = main.cloneNode(true);
      clone.querySelectorAll('script,style,noscript,svg,nav,footer').forEach(e => e.remove());
      const links = [...document.querySelectorAll('a[href]')].slice(0, 60)
        .map(a => ({ text: (a.innerText || '').trim().slice(0, 120), href: a.href }))
        .filter(l => l.text && /^https?:/.test(l.href)).slice(0, 30);
      return { url: location.href, title: document.title, text: clone.innerText || '', links };
    })()`);
    await this.detectWaiting();
    this.publish("Leu a pÃ¡gina");
    return { ...formatBrowserRead(data), waiting: this.waiting };
  }

  async click({ selector, text }) {
    const result = await this.js(`(() => {
      const sel = ${JSON.stringify(selector || "")}, txt = ${JSON.stringify((text || "").toLowerCase())};
      let el = sel ? document.querySelector(sel) : null;
      if (!el && txt) el = [...document.querySelectorAll('a,button,[role="button"],input[type="submit"],input[type="button"]')]
        .find(e => ((e.innerText || e.value || e.getAttribute('aria-label') || '').trim().toLowerCase()).includes(txt));
      if (!el) return { ok: false, error: 'Elemento nÃ£o encontrado na pÃ¡gina.' };
      const label = (el.innerText || el.value || el.getAttribute('aria-label') || sel || txt).trim().slice(0, 120);
      el.scrollIntoView({ block: 'center' }); el.click();
      return { ok: true, label };
    })()`);
    if (!result.ok) throw new Error(result.error);
    await new Promise((r) => setTimeout(r, 1200));
    await this.detectWaiting();
    this.publish(`Clicou em "${result.label}"`);
    return { clicked: result.label, url: this.state().url, title: this.state().title, waiting: this.waiting };
  }

  async type({ selector, text }) {
    const result = await this.js(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { ok: false, error: 'Campo nÃ£o encontrado na pÃ¡gina.' };
      if (el.type === 'password') return { ok: false, blocked: true, error: 'Campo de senha: o Mananda nunca digita senha. Preencha vocÃª mesmo.' };
      el.focus();
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
      if (setter) setter.call(el, ${JSON.stringify(text)}); else el.value = ${JSON.stringify(text)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true };
    })()`);
    if (!result.ok) { if (result.blocked) { this.waiting = true; this.publish(); } throw new Error(result.error); }
    this.publish("Digitou em formulÃ¡rio (aprovado)");
    return { typed: true, selector, chars: String(text).length, url: this.state().url };
  }

  async screenshot() {
    if (!this.win || this.win.isDestroyed()) throw new Error("O browser nÃ£o estÃ¡ aberto. Use browser_open primeiro.");
    const image = await this.win.webContents.capturePage();
    const dir = path.join(this.userData, "screenshots");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `browser-${Date.now()}.png`);
    fs.writeFileSync(file, image.toPNG());
    this.emit({ type: "browser_screenshot", path: file, dataUrl: image.resize({ width: 640 }).toDataURL() });
    this.publish("Capturou a tela");
    return { path: file, url: this.state().url, title: this.state().title };
  }

  close() {
    if (this.win && !this.win.isDestroyed()) this.win.close();
    this.win = null; this.waiting = false;
    this.publish("Fechou o browser");
    return { closed: true };
  }

  async clearProfile() {
    this.close();
    const { session } = this.electron;
    const ses = session.fromPartition(PARTITION);
    await ses.clearStorageData();
    await ses.clearCache();
    this.actions = [];
    this.publish("Perfil do browser limpo");
    return { cleared: true };
  }
}

module.exports = { BrowserManager, PARTITION };

