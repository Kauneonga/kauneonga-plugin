#!/usr/bin/env node
import { KauneongaClient } from './client.js';

const usage = 'kauneonga sandbox | mcp | messages | to-dos | recordings\nFor REST commands set KAUNEONGA_SUBDOMAIN and KAUNEONGA_TOKEN, or KAUNEONGA_SANDBOX_URL.';
async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === '--help') { console.log(usage); return; }
  if (rest.length) throw new Error(usage);
  if (command === 'mcp') return (await import('./docs.js')).serveDocs();
  if (command === 'sandbox') {
    const server = await (await import('./sandbox.js')).startSandbox();
    console.log('KAUNEONGA_SANDBOX_URL=' + server.url);
    return;
  }
  const commands = { messages: 'listMessages', 'to-dos': 'listToDos', recordings: 'listCallRecordings' };
  if (!Object.hasOwn(commands, command)) throw new Error(usage);
  const client = new KauneongaClient({ subdomain: process.env.KAUNEONGA_SUBDOMAIN,
    token: process.env.KAUNEONGA_TOKEN, sandboxUrl: process.env.KAUNEONGA_SANDBOX_URL });
  console.log(JSON.stringify(await client[commands[command]](), null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
