// Only send account credentials to an HTTPS Kauneonga tenant. Local sample
// requests use a separate client with no authorization header.
export class KauneongaClient {
  #origin;
  #token;

  constructor({ subdomain, token, sandboxUrl } = {}) {
    if (sandboxUrl) {
      const url = new URL(sandboxUrl);
      if (token || subdomain || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' ||
          url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        throw new Error('Use a loopback sandbox URL without an account or token.');
      }
      this.#origin = url.origin;
    } else {
      if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(subdomain ?? '') || !token) {
        throw new Error('Provide your Kauneonga subdomain and an Application Key.');
      }
      this.#origin = 'https://' + subdomain + '.kauneonga.com';
      this.#token = token;
    }
  }

  async #request(path, { query, method = 'GET', body, idempotencyKey, respondAsync } = {}) {
    const url = new URL('/api/v2/' + path, this.#origin);
    for (const [name, value] of Object.entries(query ?? {})) {
      if (value != null) url.searchParams.set(name, String(value));
    }
    const headers = { Accept: 'application/json' };
    if (this.#token) headers.Authorization = 'Bearer ' + this.#token;
    if (idempotencyKey !== undefined) headers['Idempotency-Key'] = idempotencyKey;
    if (respondAsync) headers.Prefer = 'respond-async';
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(url, {
      method, headers, body: JSON.stringify(body), redirect: 'error',
    });
    if (!response.ok) throw new Error('Kauneonga returned HTTP ' + response.status);
    return response.json();
  }

  listMessages(query) { return this.#request('messages', { query }); }
  listToDos(query) { return this.#request('to-dos', { query }); }
  listCallRecordings(query) { return this.#request('call-recordings', { query }); }
  createMessage(message, { idempotencyKey } = {}) {
    return this.#request('messages', { method: 'POST', body: { message }, idempotencyKey });
  }
  createToDo(input, { idempotencyKey, respondAsync } = {}) {
    return this.#request('to-dos', { method: 'POST', body: input, idempotencyKey, respondAsync });
  }
  getToDoDispatch(jobId) {
    if (!/^\d+$/.test(String(jobId))) throw new Error('Use the job_id returned by createToDo.');
    return this.#request('to-dos/dispatches/' + jobId);
  }
}
