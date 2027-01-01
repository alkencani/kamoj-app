import assert from 'node:assert/strict';
import test from 'node:test';
import { detectBackendAvailable, isBackendConfigured } from './api.ts';

test('backend probe retries a transient failure and caches success', async () => {
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts += 1;
    if (attempts === 1) {
      return new Response('temporarily unavailable', { status: 502 });
    }
    return new Response(JSON.stringify({ service: 'kamojek-api' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    assert.equal(await detectBackendAvailable({ force: true }), true);
    assert.equal(attempts, 2);
    assert.equal(isBackendConfigured(), true);

    assert.equal(await detectBackendAvailable(), true);
    assert.equal(attempts, 2);

    assert.equal(await detectBackendAvailable({ force: true }), true);
    assert.equal(attempts, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
