import { createServer } from 'node:http';

export async function startSandbox() {
  const tables = new Map([
    ['/api/v2/messages', [{ id: 1, origin: 'phone', status: 'pending' }]],
    ['/api/v2/to-dos', []],
    ['/api/v2/call-recordings', []],
  ]);
  const receipts = new Map();
  const jobs = new Map();
  const server = createServer(async (request, response) => {
    function send(status, data) {
      response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(data));
    }
    const url = new URL(request.url, 'http://127.0.0.1');
    if (request.headers.authorization || request.headers.origin || !/^127\.0\.0\.1:\d+$/.test(request.headers.host ?? '')) {
      return send(403, { error: 'Use a local client with no production credentials.' });
    }
    const job = /^\/api\/v2\/to-dos\/dispatches\/(\d+)$/.exec(url.pathname);
    if (job && request.method === 'GET') {
      const status = jobs.get(Number(job[1]));
      return status ? send(200, status) : send(404, { error: 'Unknown dispatch.' });
    }
    const rows = tables.get(url.pathname);
    if (!rows) return send(404, { error: 'Unknown sandbox endpoint.' });
    if (request.method === 'GET') {
      const page = Number(url.searchParams.get('page') ?? 1);
      const pageSize = Number(url.searchParams.get('page_size') ?? 10);
      if (![page, pageSize].every(n => Number.isSafeInteger(n) && n > 0)) {
        return send(422, { error: 'Use a positive page and page_size.' });
      }
      return send(200, { data: rows.slice((page - 1) * pageSize, page * pageSize),
        meta: { page, page_size: pageSize, total_count: rows.length } });
    }
    if (request.method !== 'POST' || url.pathname.endsWith('/call-recordings')) return send(405, { error: 'Method unavailable.' });
    try {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of request) {
        bytes += chunk.length;
        if (bytes > 65536) return send(413, { error: 'Use less than 64 KB of sample data.' });
        chunks.push(chunk);
      }
      const input = JSON.parse(Buffer.concat(chunks).toString());
      const record = url.pathname.endsWith('/messages') ? input?.message : input;
      if (!record || typeof record !== 'object' || Array.isArray(record)) return send(422, { error: 'Expected a record.' });
      if (url.pathname.endsWith('/messages') ? !record.origin : !(record.account_number && record.schedule && record.delivery_type)) {
        return send(422, { error: 'Missing required record fields.' });
      }
      const key = request.headers['idempotency-key'];
      if (key !== undefined && !/^[!-~]{1,128}$/.test(key)) return send(400, { error: 'Invalid Idempotency-Key.' });
      const canonical = (_, value) => value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value;
      const fingerprint = JSON.stringify([url.pathname, input], canonical);
      if (key && receipts.has(key)) {
        const receipt = receipts.get(key);
        return receipt.fingerprint === fingerprint ? send(receipt.status, receipt.body) : send(409, { error: 'Key used for another request.' });
      }
      const saved = { ...record, id: rows.length + 1 };
      rows.push(saved);
      const body = { data: saved };
      let status = 201;
      if (url.pathname.endsWith('/to-dos') && record.schedule?.rule === 'immediately' && request.headers.prefer === 'respond-async') {
        status = 202;
        const jobId = saved.id;
        Object.assign(body, { job_id: jobId, status: 'queued', status_url: '/api/v2/to-dos/dispatches/' + jobId });
        response.setHeader('Location', body.status_url);
        jobs.set(jobId, { job_id: jobId, to_do_id: saved.id, status: 'queued' });
        setImmediate(() => { jobs.get(jobId).status = 'dispatched'; });
      }
      if (key) receipts.set(key, { status, body, fingerprint });
      send(status, body);
    } catch {
      send(400, { error: 'Expected a JSON request.' });
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { url: 'http://127.0.0.1:' + server.address().port, close: () => new Promise(resolve => server.close(resolve)) };
}
