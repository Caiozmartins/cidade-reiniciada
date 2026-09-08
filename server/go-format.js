import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';

export function formatGo(code, runtime, signal) {
  return new Promise(resolve => {
    const command = join(dirname(runtime.command), process.platform === 'win32' ? 'gofmt.exe' : 'gofmt');
    const child = spawn(command, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    let output = '', diagnostic = '', finished = false;
    const finish = result => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      resolve(result);
    };
    const cancel = () => { child.kill('SIGKILL'); finish({ ok: false, message: 'Organização interrompida.' }); };
    const timer = setTimeout(cancel, 5000);
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
    child.stdin.on('error', () => {});
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { output += chunk; if (output.length > 100000) cancel(); });
    child.stderr.on('data', chunk => { diagnostic += chunk; if (diagnostic.length > 16000) cancel(); });
    child.on('error', () => finish({ ok: false, message: 'O organizador de Go não está disponível neste pacote.' }));
    child.on('close', exitCode => finish(exitCode === 0 ? { ok: true, code: output } : {
      ok: false, message: 'Confira a sintaxe antes de organizar.\n' + diagnostic.trim(),
      line: Number(diagnostic.match(/:(\d+):/)?.[1]) || 0
    }));
    child.stdin.end(code);
  });
}
