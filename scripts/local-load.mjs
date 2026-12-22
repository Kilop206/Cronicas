import assert from 'node:assert/strict';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5099');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname), 'This measurement only accepts a disposable local API.');
const concurrency = Number(process.env.CRONICAS_LOAD_CONCURRENCY ?? 8);
const count = Number(process.env.CRONICAS_LOAD_REQUESTS ?? 120);
assert.ok(Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= 16 && Number.isInteger(count) && count >= concurrency && count <= 500);

const registration = await fetch(new URL('/api/auth/register', base), { method: 'POST',
  headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000), body: JSON.stringify({
    displayName: 'Medição local', email: `load-${crypto.randomUUID()}@example.test`, password: 'local-measurement-password-123'
  }) });
assert.equal(registration.status, 201, await registration.text());
const cookie = registration.headers.get('set-cookie').split(';')[0];
const endpoints = ['/api/dashboard', '/api/characters', '/api/campaigns?page=1', '/api/homebrews'];
const responseTimes = [];
const statuses = {};
let next = 0;
const started = performance.now();
await Promise.all(Array.from({ length: concurrency }, async () => {
  for (;;) {
    const index = next++;
    if (index >= count) return;
    const before = performance.now();
    try {
      const result = await fetch(new URL(endpoints[index % endpoints.length], base), { headers: { Cookie: cookie }, signal: AbortSignal.timeout(10000) });
      await result.arrayBuffer();
      statuses[result.status] = (statuses[result.status] || 0) + 1;
    } catch { statuses.network = (statuses.network || 0) + 1; }
    responseTimes.push(performance.now() - before);
  }
}));
const seconds = (performance.now() - started) / 1000;
responseTimes.sort((a, b) => a - b);
const percentile = fraction => Math.round(responseTimes[Math.ceil(count * fraction) - 1]);
console.log(JSON.stringify({ count, concurrency, statuses, perSecond: Math.round(count / seconds), p50ms: percentile(.5), p95ms: percentile(.95), maxMs: percentile(1) }));
assert.equal(statuses[200], count);
