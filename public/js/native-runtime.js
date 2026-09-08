export async function loadNativeCapabilities(fetcher = globalThis.fetch) {
  try {
    const response = await fetcher.call(globalThis, '/api/runtimes', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    if (!response.ok) return { runtimes: {} };
    const data = await response.json();
    return typeof data.token === 'string' && data.runtimes ? data : { runtimes: {} };
  } catch { return { runtimes: {} }; }
}

// Worker-compatible transport: the player's code runs in the supervised process,
// while only streamed messages and action results pass through the browser.
export class NativeWorker {
  constructor(language, { fetcher = globalThis.fetch, makeId = () => crypto.randomUUID() } = {}) {
    // Browser fetch requires Window as its receiver, including when injected.
    this.language = language; this.fetcher = fetcher.bind(globalThis); this.makeId = makeId;
    this.terminated = false; this.active = null; this.onmessage = null; this.onerror = null;
    this.initialized = this.initialize();
  }
  emit(data) { if (!this.terminated) this.onmessage?.({ data }); }
  async initialize() {
    this.session = await loadNativeCapabilities(this.fetcher);
    if (!this.session.runtimes[this.language]?.available) {
      this.emit({ type: 'init-error', origin: 'transport', phase: 'connecting', message: 'Esta linguagem não está disponível nesta instalação. Abra a versão local do jogo ou escolha outra linguagem.' });
      return false;
    }
    this.emit({ type: 'ready' }); return true;
  }
  async request(path, options = {}) {
    const response = await this.fetcher(path, {
      ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.session.token}` }
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw Error(data?.message || 'A conexão com a execução local foi interrompida.');
    }
    return response;
  }
  postMessage(message) {
    if (this.terminated) return;
    if (message.type === 'run') void this.run(message);
    else if (message.type === 'result') void this.reply(message);
    else if (message.type === 'format') void this.format(message);
  }
  async run({ code, runId }) {
    if (!await this.initialized || this.terminated) return;
    this.cancelActive();
    const active = { runId, controller: new AbortController(), terminal: false };
    this.active = active;
    let phase = 'connecting';
    try {
      active.path = '/api/runs/' + this.makeId();
      const response = await this.request(active.path, { method: 'POST', body: JSON.stringify({ code, runId, language: this.language }), signal: active.controller.signal });
      phase = 'streaming';
      const reader = response.body.getReader(), decoder = new TextDecoder();
      let buffer = '';
      while (this.active === active && !this.terminated) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        let newline;
        while ((newline = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
          if (!line) continue;
          const event = JSON.parse(line);
          if (this.active !== active || event.runId !== runId || active.terminal) continue;
          if (event.type === 'done' || event.type === 'error') active.terminal = true;
          this.emit(event);
        }
        if (done || active.terminal) break;
      }
      if (!active.terminal && this.active === active && !this.terminated) throw Error('A conexão com a execução local foi interrompida. Tente executar novamente.');
    } catch (error) {
      if (!active.controller.signal.aborted && this.active === active && !active.terminal) {
        active.terminal = true; this.emit({ type: 'error', runId, origin: 'transport', phase, message: error.message || String(error) });
      }
    } finally {
      active.controller.abort();
      if (this.active === active) this.active = null;
    }
  }
  async reply(message) {
    const active = this.active;
    if (!active || active.terminal || (message.runId !== undefined && message.runId !== active.runId)) return;
    try {
      await this.request(active.path + '/result', { method: 'POST', body: JSON.stringify(message), signal: active.controller.signal });
    } catch (error) {
      if (this.active === active && !active.terminal && !active.controller.signal.aborted) {
        active.terminal = true; this.emit({ type: 'error', runId: active.runId, origin: 'transport', phase: 'replying', message: error.message || String(error) }); this.cancelActive();
      }
    }
  }
  async format({ id, code }) {
    if (!await this.initialized || this.terminated) return;
    const controller = new AbortController(); this.formatController = controller;
    try {
      const response = await this.request('/api/format', { method: 'POST', body: JSON.stringify({ language: this.language, code }), signal: controller.signal });
      this.emit({ type: 'formatted', id, ...await response.json() });
    } catch (error) { if (!controller.signal.aborted) this.emit({ type: 'formatted', id, ok: false, origin: 'transport', phase: 'formatting', message: error.message || String(error) }); }
    finally { if (this.formatController === controller) this.formatController = null; }
  }
  cancelActive() {
    const active = this.active; this.active = null;
    if (!active) return;
    active.controller.abort();
    // The disconnected stream also cancels on the server. DELETE accelerates it.
    if (active.path) void this.request(active.path, { method: 'DELETE', keepalive: true }).catch(() => {});
  }
  terminate() { this.terminated = true; this.cancelActive(); this.formatController?.abort(); }
}
