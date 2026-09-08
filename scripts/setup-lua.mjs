import { createHash } from 'node:crypto';
import { mkdir, writeFile, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../.runtimes/', import.meta.url));
const version = '5.5.1';
const checksum = '1c4b4068d67061f2a2231ad2b5422e77acea1487ea9890f6320af614f4373dce';
const run = (command, args) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { stdio: 'inherit' });
  child.on('error', reject);
  child.on('exit', code => code === 0 ? resolve() : reject(Error(`${command}: saída ${code}`)));
});
await mkdir(root, { recursive: true });
const archive = join(root, `lua-${version}.tar.gz`);
let bytes;
try { const { readFile } = await import('node:fs/promises'); bytes = await readFile(archive); } catch {
  const response = await fetch(`https://www.lua.org/ftp/lua-${version}.tar.gz`);
  if (!response.ok) throw Error(`Download de Lua: HTTP ${response.status}`);
  bytes = Buffer.from(await response.arrayBuffer());
}
if (createHash('sha256').update(bytes).digest('hex') !== checksum) throw Error('Checksum de Lua não confere.');
await writeFile(archive, bytes);
await run('tar', ['-xzf', archive, '-C', root]);
await run('make', ['-C', join(root, `lua-${version}`), 'generic']);
await access(join(root, `lua-${version}`, 'src', 'lua'));
console.log('Lua instalado dentro do projeto.');
