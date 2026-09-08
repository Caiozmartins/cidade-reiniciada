import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
export const projectRoot = fileURLToPath(new URL('../', import.meta.url));
export const nativeLanguages = ['lua', 'java', 'go', 'swift'];
const exe = name => name + (process.platform === 'win32' ? '.exe' : '');

async function executable(path) {
  try { await access(path, constants.X_OK); return path; } catch { return null; }
}
async function find(name) {
  for (const directory of (process.env.PATH || '').split(delimiter)) {
    if (!directory) continue;
    const path = await executable(join(directory, exe(name)));
    if (path) return path;
  }
  return null;
}

export async function discoverRuntimes({ bundleRoot = process.env.CIDADE_RUNTIME_DIR || join(projectRoot, '.runtimes', `${process.platform}-${process.arch}`), bundledOnly = process.env.CIDADE_BUNDLED_ONLY === '1' } = {}) {
  const runtimes = {};
  const locations = {
    lua: ['lua', 'bin', exe('lua')], java: ['java', 'bin', exe('javac')],
    go: ['go', 'bin', exe('go')], swift: ['swift', 'bin', exe('swiftc')]
  };
  for (const language of nativeLanguages) {
    const bundled = await executable(join(bundleRoot, ...locations[language]));
    let command = bundled;
    if (!command && !bundledOnly) {
      const override = process.env[`CIDADE_${language.toUpperCase()}`];
      if (override) command = await executable(resolve(override));
      if (!command && language === 'lua') command = await executable(join(projectRoot, '.runtimes', 'lua-5.5.1', 'src', exe('lua')));
      if (!command) command = await find({ lua: 'lua', java: 'javac', go: 'go', swift: 'swiftc' }[language]);
    }
    let version = '', available = false;
    if (command) {
      try {
        const args = language === 'lua' ? ['-v'] : language === 'go' ? ['version'] : ['-version'];
        const out = await exec(command, args, { timeout: 15000, maxBuffer: 64000 });
        version = (out.stdout + out.stderr).split('\n').find(line => /Lua|javac|go version|Swift version/i.test(line)) || '';
        available = Boolean(version);
      } catch { /* An OS launcher can exist without the actual toolchain. */ }
    }
    let runner = command;
    if (language === 'java' && command) {
      runner = !bundled && !bundledOnly && process.env.CIDADE_JAVA_RUN
        ? await executable(resolve(process.env.CIDADE_JAVA_RUN))
        : await executable(join(dirname(command), exe('java')));
      if (runner) {
        try { await exec(runner, ['-version'], { timeout: 15000, maxBuffer: 64000 }); }
        catch { runner = null; }
      }
      available = available && Boolean(runner);
    }
    runtimes[language] = { command, runner, available, version, bundled: Boolean(bundled),
      message: available ? '' : bundledOnly ? 'Esta linguagem não está incluída neste pacote do jogo.' : 'As ferramentas desta linguagem ainda não estão disponíveis no servidor local.' };
  }
  return runtimes;
}

export function publicRuntimes(runtimes) {
  return Object.fromEntries(Object.entries(runtimes).map(([name, { available, version, bundled, message }]) => [name, { available, version, bundled, message }]));
}
