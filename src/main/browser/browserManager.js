// Browser embutido: painel WebContentsView DENTRO da janela principal, ao
// lado do chat, com perfil persistente para o usuário fazer login uma vez.
// Sem Playwright: reaproveita o Chromium do Electron; automação via
// webContents.executeJavaScript. O renderer informa os bounds do espaço do
// painel via IPC e o main posiciona a view.
const fs = require("node:fs");
const path = require("node:path");
const { validateBrowserUrl, formatBrowserRead, clampBounds } = require("./browserPolicy");
const { assertPublicUrl } = require("../tools/webCore");

const PARTITION = "persist:mananda-browser";
const NAV_TIMEOUT = 30000;

class BrowserManager {
  constructor({ userData, settings, emit, notify, electron, getHostWindow }) {
    this.userData = userData;
    this.settings = settings;
    this.emit = emit || (() => {});
    this.notify = notify || (() => {});
    this.electron = electron || require("electron");
    this.getHostWindow = getHostWindow || (() => null);
    this.view = null;
    this.visible = false;
    this.bounds = null;
    this.waiting = false;
    this.actions = [];
    this.stopped = false;
  }

  wc() {
    return this.view && !this.view.webContents.isDestroyed() ? this.view.webContents : null;
  }

  state() {
    const wc = this.wc();
    return {
      active: !!wc,
      visible: !!wc && this.visible,
      url: wc ? wc.getURL() : "",
      title: wc ? wc.getTitle() : "",
      waiting: this.waiting,
      canGoBack: wc ? wc.navigationHistory.canGoBack() : false,
      canGoForward: wc ? wc.navigationHistory.canGoForward() : false,
      loading: wc ? wc.isLoading() : false,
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
    if (!this.allowLocal()) await assertPublicUrl(u.toString());
    return u;
  }

  hostWindow() {
    const win = this.getHostWindow();
    return win && !win.isDestroyed() ? win : null;
  }

  ensureView() {
    if (this.view && !this.view.webContents.isDestroyed()) return this.view;
    const { WebContentsView, session } = this.electron;
    const ses = session.fromPartition(PARTITION);
    ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    this.view = new WebContentsView({
      webPreferences: { partition: PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    const wc = this.view.webContents;
    wc.on("will-navigate", (e, url) => {
      try { validateBrowserUrl(url, { allowLocal: this.allowLocal() }); }
      catch { e.preventDefault(); }
    });
    wc.setWindowOpenHandler(({ url }) => {
      try { validateBrowserUrl(url, { allowLocal: this.allowLocal() }); wc.loadURL(url); } catch { /* bloqueia */ }
      return { action: "deny" };
    });
    wc.on("did-navigate", () => this.publish());
    wc.on("did-navigate-in-page", () => this.publish());
    wc.on("page-title-updated", () => this.publish());
    wc.on("did-start-loading", () => this.publish());
    wc.on("did-stop-loading", () => this.publish());
    const host = this.hostWindow();
    if (host) host.contentView.addChildView(this.view);
    this.applyBounds();
    return this.view;
  }

  attachToHost() {
    if (!this.view || this.view.webContents.isDestroyed()) return;
    const host = this.hostWindow();
    if (host) {
      try { host.contentView.addChildView(this.view); } catch { /* já anexada */ }
      this.applyBounds();
    }
  }

  applyBounds() {
    if (!this.view || this.view.webContents.isDestroyed()) return;
    const host = this.hostWindow();
    if (!host) return;
    const size = host.getContentBounds();
    const fallback = {
      x: Math.round(size.width * 0.45), y: 0,
      width: Math.round(size.width * 0.55), height: size.height,
    };
    const b = clampBounds(this.bounds || fallback, size) || clampBounds(fallback, size);
    if (b) this.view.setBounds(b);
    this.view.setVisible(!!this.visible && !host.isMinimized());
  }

  setBounds(bounds) {
    this.bounds = bounds;
    this.applyBounds();
    return this.state();
  }

  setVisible(visible) {
    this.visible = !!visible;
    this.applyBounds();
    this.publish();
    return this.state();
  }

  focus() {
    const host = this.hostWindow();
    if (host) {
      if (host.isMinimized()) host.restore();
      host.show(); host.focus();
    }
    if (this.view) {
      this.visible = true;
      this.applyBounds();
      this.wc()?.focus();
      this.publish();
    }
    return this.state();
  }

  navigate(action) {
    const wc = this.wc();
    if (!wc) return this.state();
    if (action === "back" && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    if (action === "forward" && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
    if (action === "reload") wc.reload();
    this.publish();
    return this.state();
  }

  async open(rawUrl) {
    const u = await this.guardUrl(rawUrl);
    this.stopped = false;
    const view = this.ensureView();
    this.visible = true;
    const host = this.hostWindow();
    if (host) { if (host.isMinimized()) host.restore(); host.show(); host.focus(); }
    this.applyBounds();
    this.publish();
    await Promise.race([
      view.webContents.loadURL(u.toString()),
      new Promise((_, rej) => setTimeout(() => rej(new Error("A página demorou demais para carregar (30s).")), NAV_TIMEOUT)),
    ]).catch((e) => { if (!/ERR_ABORTED/.test(e.message)) throw e; });
    await this.detectWaiting();
    this.publish(`Abriu ${u.hostname}`);
    return { url: view.webContents.getURL(), title: view.webContents.getTitle(), waiting: this.waiting,
      note: this.waiting ? "A página pede login/senha ou CAPTCHA: aguardando você no painel do browser, ao lado do chat." : undefined };
  }

  async js(code) {
    const wc = this.wc();
    if (!wc) throw new Error("O browser não está aberto. Use browser_open primeiro.");
    if (this.stopped) throw new Error("Automação do browser interrompida pelo usuário.");
    return wc.executeJavaScript(code, true);
  }

  async detectWaiting() {
    try {
      this.waiting = !!(await this.js(`!!document.querySelector('input[type="password"], iframe[src*="captcha"], .g-recaptcha, [data-sitekey]')`));
    } catch { this.waiting = false; }
    if (this.waiting) this.notify("Mananda — aguardando você", "O site pede senha ou CAPTCHA. Complete no painel do browser, ao lado do chat; eu nunca digito isso.");
    return this.waiting;
  }

  resume() { this.waiting = false; this.publish(); return this.state(); }
  stop() { this.stopped = true; this.publish("Automação interrompida"); return this.state(); }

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
    this.publish("Leu a página");
    return { ...formatBrowserRead(data), waiting: this.waiting };
  }

  async click({ selector, text }) {
    const result = await this.js(`(() => {
      const sel = ${JSON.stringify(selector || "")}, txt = ${JSON.stringify((text || "").toLowerCase())};
      let el = sel ? document.querySelector(sel) : null;
      if (!el && txt) el = [...document.querySelectorAll('a,button,[role="button"],input[type="submit"],input[type="button"]')]
        .find(e => ((e.innerText || e.value || e.getAttribute('aria-label') || '').trim().toLowerCase()).includes(txt));
      if (!el) return { ok: false, error: 'Elemento não encontrado na página.' };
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
      if (!el) return { ok: false, error: 'Campo não encontrado na página.' };
      if (el.type === 'password') return { ok: false, blocked: true, error: 'Campo de senha: o Mananda nunca digita senha. Preencha você mesmo.' };
      el.focus();
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
      if (setter) setter.call(el, ${JSON.stringify(text)}); else el.value = ${JSON.stringify(text)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true };
    })()`);
    if (!result.ok) { if (result.blocked) { this.waiting = true; this.publish(); } throw new Error(result.error); }
    this.publish("Digitou em formulário (aprovado)");
    return { typed: true, selector, chars: String(text).length, url: this.state().url };
  }

  async screenshot() {
    const wc = this.wc();
    if (!wc) throw new Error("O browser não está aberto. Use browser_open primeiro.");
    const image = await wc.capturePage();
    const dir = path.join(this.userData, "screenshots");
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `browser-${Date.now()}.png`);
    fs.writeFileSync(file, image.toPNG());
    this.emit({ type: "browser_screenshot", path: file, dataUrl: image.resize({ width: 640 }).toDataURL() });
    this.publish("Capturou a tela");
    return { path: file, url: this.state().url, title: this.state().title };
  }

  close() {
    const host = this.hostWindow();
    if (this.view && !this.view.webContents.isDestroyed()) {
      if (host) { try { host.contentView.removeChildView(this.view); } catch { /* ok */ } }
      this.view.webContents.close();
    }
    this.view = null; this.visible = false; this.waiting = false;
    this.publish("Fechou o painel do browser");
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
