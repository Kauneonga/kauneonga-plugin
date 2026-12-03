# Kauneonga developer tools

Use Node.js 22 or later. From this directory, run `npm ci`. The SDK returns the JSON from the Kauneonga customer API, including its pagination metadata when available.

## Try the sandbox

Run `node cli.js sandbox` to start an isolated API on your computer. Copy the printed loopback URL into the command below. Sample records stay in memory until you stop the process. Message and To Do writes in the sandbox never dispatch calls, emails, or texts.

```sh
KAUNEONGA_SANDBOX_URL=http://127.0.0.1:PORT node cli.js messages
```

List messages, To Dos, or call recordings in the sandbox. Create sample messages and To Dos through the SDK. The sandbox implements basic field validation and page-based lists. Production filters, scheduling, delivery, and permissions require a Kauneonga account.

```js
import { KauneongaClient } from './client.js';

const client = new KauneongaClient({ sandboxUrl: process.env.KAUNEONGA_SANDBOX_URL });
await client.createMessage({ origin: 'CALL', account_number: 'DEMO', content: 'Sample callback' });
const { data, meta } = await client.listMessages({ page: 1, page_size: 10 });
console.log(data, meta);
```

## Connect to your account

Create an Application Key in your Kauneonga user profile. Select only the scopes required for the task. Set `KAUNEONGA_SUBDOMAIN` to your tenant name and supply `KAUNEONGA_TOKEN` through your environment. Unset `KAUNEONGA_SANDBOX_URL` when using your account. Run `node cli.js messages`, `node cli.js to-dos`, or `node cli.js recordings`. For programmatic use, construct the client with `{ subdomain, token }`. Writes to your tenant use its ordinary delivery rules.

## Documentation MCP server

Set the MCP client's command to `node` with the absolute path to `cli.js` and `mcp` as its arguments. Search with `searchDocumentation` and pass a result URL to `getPage`. These tools use public documentation and need no account credentials.

See the [API reference](https://www.kauneonga.com/docs/api-reference) and [authentication guide](https://www.kauneonga.com/auth.md).

For retryable writes, pass `{ idempotencyKey: crypto.randomUUID() }` as the second argument to `createMessage` or `createToDo`. Generate it once for the intended write and retain it across retries. For an immediate To Do, pass `respondAsync: true` in the same options object and use `getToDoDispatch(job_id)` to poll. A dispatched job has handed off the request. Delivery receipts depend on the channel.
