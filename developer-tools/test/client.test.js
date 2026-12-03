import test from 'node:test';
import assert from 'node:assert/strict';
import { KauneongaClient } from '../client.js';
import { startSandbox } from '../sandbox.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';

test('production credentials stay on Kauneonga tenant hosts', () => {
  for (const subdomain of ['evil.test', 'account/other', 'someone@host', undefined]) {
    assert.throws(() => new KauneongaClient({ token: 'fixture', subdomain }));
  }
  assert.throws(() => new KauneongaClient({ token: 'fixture', sandboxUrl: 'http://127.0.0.1:4000' }));
});

test('sandbox isolates writes, supports keyed retries, paging and polling', async t => {
  const sandbox = await startSandbox();
  t.after(sandbox.close);
  const api = new KauneongaClient({ sandboxUrl: sandbox.url });
  const attempts = await Promise.all(Array.from({ length: 4 }, () =>
    api.createMessage({ origin: 'CALL' }, { idempotencyKey: 'one' })));
  assert.equal(new Set(attempts.map(v => v.data.id)).size, 1);
  await assert.rejects(api.createMessage({ origin: 'SMS' }, { idempotencyKey: 'one' }), /409/);
  const page = await api.listMessages({ page: 2, page_size: 1 });
  assert.equal(page.data.length, 1);
  assert.equal(page.meta.total_count, 2);
  const receipt = await api.createToDo({ account_number: 'DEMO', delivery_type: 'call', instructions: 'Sample',
    schedule: { rule: 'immediately' } }, { respondAsync: true });
  const job = await api.getToDoDispatch(receipt.job_id);
  assert.equal(job.to_do_id, receipt.data.id);
  assert.equal(job.status, 'dispatched');
});

test('the published CLI starts an MCP server speaking stdio', async t => {
  const client = new Client({ name: 'package-test', version: '1' });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({ command: process.execPath,
    args: [fileURLToPath(new URL('../cli.js', import.meta.url)), 'mcp'] }));
  assert.match(client.getInstructions(), /searchDocumentation/);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['getPage', 'searchDocumentation']);
  const invalid = await client.callTool({ name: 'getPage', arguments: { url: 'https://elsewhere.example' } });
  assert.equal(invalid.isError, true);
});
