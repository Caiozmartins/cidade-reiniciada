import { discoverRuntimes } from '../server/runtime-config.js';
const runtimes = await discoverRuntimes();
for (const [language, runtime] of Object.entries(runtimes)) {
  console.log(`${language}: ${runtime.available ? runtime.version : runtime.message}${runtime.bundled ? ' (incluído no pacote)' : ''}`);
}
if (process.argv.includes('--require-all') && Object.values(runtimes).some(runtime => !runtime.available)) process.exitCode = 1;
