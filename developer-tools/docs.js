import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { z } from 'zod';

const endpoint = new URL('https://www.kauneonga.com/docs/~gitbook/mcp');
export async function serveDocs() {
  const server = new McpServer({ name: 'kauneonga-docs', version: '1.0.0' }, {
    instructions: 'Start with searchDocumentation. Pass a result URL to getPage to read the source.',
  });
  const tools = [
    ['searchDocumentation', 'Search the Liberty Platform documentation', { query: z.string().trim().min(1).describe('Feature or setting to find.') }],
    ['getPage', 'Read a Liberty Platform documentation page', { url: z.url().refine(value => {
      const url = new URL(value);
      return !url.username && !url.password && url.origin === endpoint.origin && url.pathname.startsWith('/docs/');
    }, 'Choose a www.kauneonga.com/docs/ URL from searchDocumentation.').describe('Full documentation URL, optionally with a section anchor.') }],
  ];
  for (const [name, description, inputSchema] of tools) {
    server.registerTool(name, { description, inputSchema, annotations: { readOnlyHint: true } }, async args => {
      const client = new Client({ name: 'kauneonga-docs', version: '1.0.0' });
      try {
        await client.connect(new StreamableHTTPClientTransport(endpoint));
        return await client.callTool({ name, arguments: args });
      } catch {
        return { isError: true, content: [{ type: 'text', text: 'The documentation service is unavailable. Retry or open https://www.kauneonga.com/docs/.' }] };
      } finally {
        await client.close();
      }
    });
  }
  await server.connect(new StdioServerTransport());
}
