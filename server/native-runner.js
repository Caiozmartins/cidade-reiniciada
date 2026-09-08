import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectRoot } from './runtime-config.js';

const bridgeRoot = fileURLToPath(new URL('./bridges/', import.meta.url));
const specs = {
  lua: ['programa.lua', 'robot.lua'], java: ['Programa.java', 'Robot.java'],
  go: ['programa.go', 'robot.go'], swift: ['main.swift', 'Robot.swift']
};
const methods = new Set(['move', 'collect', 'inspect', 'battery', 'inventory', 'position', 'recharge', 'deposit', 'repair']);

export class NativeRun {
  constructor({ language, code, runId, runtime, onEvent, executionTimeout = 18000, compileTimeout = 120000 }) {
    Object.assign(this, { language, code, runId, runtime, onEvent, executionTimeout, compileTimeout });
    this.nonce = 'CIDADE_' + randomBytes(18).toString('hex');
    this.child = null; this.stopped = false; this.finished = false; this.pending = null; this.phase = 'preparing';
    this.actions = 0; this.lastActionId = 0; this.prints = 0; this.bytes = 0; this.lastLine = 0; this.timer = null;
    this.done = this.start();
  }
  emit(type, data = {}) { if (!this.stopped) this.onEvent({ type, runId: this.runId, ...data }); }
  arm(milliseconds = this.executionTimeout) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.phase === 'compiling'
      ? this.fail('A preparação desta linguagem demorou demais. Tente executar novamente.', { origin: 'infrastructure', errorCode: 'compile_timeout', line: 0 })
      : this.fail('O programa demorou demais. Confira os laços e tente novamente.', { errorCode: 'execution_timeout' }), milliseconds);
    this.timer.unref?.();
  }
  killChild() {
    const child = this.child;
    if (!child?.pid) return;
    try {
      if (process.platform === 'win32') {
        const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        killer.on('error', () => child.kill());
      } else process.kill(-child.pid, 'SIGKILL');
    } catch { try { child.kill('SIGKILL'); } catch {} }
  }
  cancel() { if (this.finished || this.stopped) return; this.stopped = true; clearTimeout(this.timer); this.killChild(); }
  fail(message, details = {}) { if (this.stopped || this.finished) return; this.emit('error', { message, line: this.lastLine, phase: this.phase, ...details }); this.cancel(); }
  reply({ id, result, error }) {
    if (this.stopped || this.finished || !this.pending || this.pending.id !== id || !this.child?.stdin.writable) return false;
    this.pending = null;
    const value = error ? 'ERR\t' + String(error).replace(/[\r\n\t]/g, ' ').slice(0, 2000)
      : 'OK\t' + (Array.isArray(result) ? result.join(',') : result == null ? '' : String(result));
    this.child.stdin.write(value + '\n');
    this.arm();
    return true;
  }
  consume(line, channel, executing) {
    if (this.stopped) return;
    const prefix = this.nonce + '|';
    if (executing && channel === 'stderr' && line.startsWith(prefix)) {
      const [idText, lineText, method, direction, extra] = line.slice(prefix.length).split('|');
      const id = Number(idText), sourceLine = Number(lineText);
      if (this.pending || !Number.isSafeInteger(id) || id <= this.lastActionId || !Number.isInteger(sourceLine) || sourceLine < 1 || sourceLine > this.code.split('\n').length || !methods.has(method) || extra !== undefined || (method === 'move' ? !['east','west','north','south'].includes(direction) : direction !== '')) {
        this.fail('A execução enviou uma ação inválida.'); return;
      }
      if (++this.actions > 1500) { this.fail('Limite de 1.500 chamadas. Confira a condição de parada do laço.'); return; }
      this.lastActionId = id; this.lastLine = sourceLine; this.pending = { id }; clearTimeout(this.timer);
      this.emit('action', { id, line: sourceLine, method, args: method === 'move' ? [direction] : [], variables: {} });
    } else if (executing && line && this.prints++ < 80) {
      this.emit('print', { text: line.slice(0, 1000) });
    }
  }
  async process(command, args, { executing = false, env } = {}) {
    if (this.stopped) return { code: -1, diagnostic: '' };
    return new Promise(resolve => {
      let diagnostic = '', settled = false;
      const finish = code => { if (!settled) { settled = true; clearTimeout(this.timer); this.child = null; resolve({ code, diagnostic }); } };
      const child = spawn(command, args, { cwd: this.directory, env, windowsHide: true, detached: process.platform !== 'win32', stdio: ['pipe','pipe','pipe'] });
      this.child = child;
      child.stdin.on('error', () => {});
      this.arm(executing ? this.executionTimeout : this.compileTimeout);
      for (const channel of ['stdout', 'stderr']) {
        let buffer = '';
        child[channel].setEncoding('utf8');
        child[channel].on('data', chunk => {
          this.bytes += Buffer.byteLength(chunk);
          if (this.bytes > 1_000_000) { this.fail('O programa produziu saída demais. Reduza as mensagens dentro dos laços.'); return; }
          buffer += chunk;
          let newline;
          while ((newline = buffer.indexOf('\n')) !== -1 && !this.stopped) {
            const line = buffer.slice(0, newline).replace(/\r$/, ''); buffer = buffer.slice(newline + 1);
            if (!line.startsWith(this.nonce) && line && diagnostic.length < 16000) diagnostic += line + '\n';
            this.consume(line, channel, executing);
          }
        });
        child[channel].on('end', () => { if (buffer && !this.stopped) { diagnostic += buffer.slice(0, 2000); this.consume(buffer, channel, executing); } });
      }
      // Kill the process group on exit, before waiting for inherited pipes to close.
      // Otherwise a background child can keep both the run and its pipes alive.
      child.on('exit', () => this.killChild());
      child.on('error', error => {
        diagnostic = error.message;
        this.fail('Não foi possível iniciar as ferramentas desta linguagem. Tente executar novamente.\n' + error.message,
          { origin: 'infrastructure', errorCode: 'runtime_start_failed', line: 0 });
        finish(-1);
      });
      child.on('close', code => finish(code));
    });
  }
  reportFailure(diagnostic, compiling) {
    const names = { java: 'Programa\\.java', go: 'programa\\.go', swift: 'main\\.swift', lua: 'programa\\.lua' };
    const location = diagnostic.match(new RegExp(names[this.language] + '[:(](\\d+)(?::(\\d+))?')) || diagnostic.match(/Linha (\d+):/);
    const line = location ? Number(location[1]) : this.lastLine;
    const clean = diagnostic.replaceAll(this.directory, '').replaceAll(this.nonce, '').trim();
    let column = Number(location?.[2]) || 0;
    if (!column && this.language === 'java' && compiling) {
      const lines = diagnostic.split('\n'), start = lines.findIndex(text => /Programa\.java:\d+:/.test(text));
      if (start >= 0 && /^\s*\^/.test(lines[start + 2] || '')) column = lines[start + 2].indexOf('^') + 1;
    }
    this.emit('error', { message: clean.slice(0, 7000), line, column, phase: compiling ? 'compiling' : 'executing' });
  }
  async start() {
    try {
      if (!specs[this.language] || !this.runtime?.available) {
        this.fail('Esta linguagem não está disponível neste servidor.', { origin: 'infrastructure', errorCode: 'runtime_unavailable', line: 0 }); return;
      }
      if (typeof this.code !== 'string' || this.code.length > 20000) {
        this.fail('O código deve ter até 20.000 caracteres.', { errorCode: 'invalid_program' }); return;
      }
      this.directory = await mkdtemp(join(tmpdir(), 'cidade-programa-'));
      const [source, bridge] = specs[this.language];
      await writeFile(join(this.directory, source), this.code);
      await copyFile(join(bridgeRoot, bridge), join(this.directory, bridge));
      const cache = process.env.CIDADE_CACHE_DIR || join(projectRoot, '.runtime-cache');
      await mkdir(join(cache, 'go'), { recursive: true });
      await mkdir(join(cache, 'swift'), { recursive: true });
      // Only the runtime's required environment is inherited; account tokens are excluded.
      const env = Object.fromEntries(['PATH','SystemRoot','WINDIR','COMSPEC','LANG','LC_ALL','TMPDIR','TEMP','TMP','SDKROOT','DEVELOPER_DIR'].filter(key => process.env[key]).map(key => [key, process.env[key]]));
      Object.assign(env, { CIDADE_RPC: this.nonce, GOTOOLCHAIN: 'local', GO111MODULE: 'off', GOPROXY: 'off', GOSUMDB: 'off', GOCACHE: join(cache, 'go'), GOTELEMETRY: 'off', CLANG_MODULE_CACHE_PATH: join(cache, 'swift'), SWIFT_BACKTRACE: 'enable=no' });
      let command = this.runtime.runner, args;
      const executable = join(this.directory, process.platform === 'win32' ? 'programa.exe' : 'programa');
      let compileArgs;
      if (this.language === 'java') compileArgs = ['-proc:none', '-encoding', 'UTF-8', '-d', '.', bridge, source];
      if (this.language === 'go') compileArgs = ['build', '-o', executable, source, bridge];
      if (this.language === 'swift') compileArgs = ['-module-cache-path', join(cache, 'swift'), '-o', executable, source, bridge];
      if (compileArgs) {
        this.phase = 'compiling'; this.emit('phase', { phase: this.phase });
        const compiled = await this.process(this.runtime.command, compileArgs, { env });
        if (this.stopped) return;
        if (compiled.code !== 0) { this.reportFailure(compiled.diagnostic, true); return; }
      }
      if (this.stopped) return;
      if (this.language === 'lua') args = [bridge, source, this.nonce];
      else if (this.language === 'java') args = ['-Xmx128m', '-XX:-UsePerfData', '-cp', '.', 'Programa'];
      else { command = executable; args = []; }
      this.phase = 'executing'; this.emit('phase', { phase: this.phase });
      const result = await this.process(command, args, { executing: true, env });
      if (!this.stopped) {
        if (result.code === 0 && !this.pending) this.emit('done');
        else this.reportFailure(result.diagnostic || 'O programa foi interrompido.', false);
      }
    } catch (error) { this.emit('error', { message: error.message, line: 0, phase: this.phase, origin: 'infrastructure', errorCode: 'runtime_setup_failed' }); }
    finally {
      // A background child must not survive the program that created it.
      this.killChild(); this.finished = true; clearTimeout(this.timer); this.pending = null;
      if (this.directory) await rm(this.directory, { recursive: true, force: true });
    }
  }
}
