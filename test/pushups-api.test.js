const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../lib/store');
const handler = require('../api/pushups');

function responseStub() {
  return {
    headers: {},
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
      return this;
    },
    json(value) {
      this.body = value;
    }
  };
}

test('expired challenges remain readable but reject new submissions', async () => {
  const originalFindChallenge = store.findChallenge;
  const originalGetEntries = store.getEntries;
  const originalAddEntry = store.addEntry;
  let additions = 0;
  store.findChallenge = async () => ({
    id: 'expired',
    active: true,
    endsAt: new Date(Date.now() - 1000).toISOString()
  });
  store.getEntries = async () => [{ name: 'Sam', count: 10 }];
  store.addEntry = async () => { additions += 1; };

  try {
    const getResponse = responseStub();
    await handler({ method: 'GET', query: { challengeId: 'expired' }, headers: {} }, getResponse);
    assert.equal(getResponse.statusCode, 200);
    assert.equal(getResponse.body[0].count, 10);

    const postResponse = responseStub();
    await handler({
      method: 'POST',
      body: { challengeId: 'expired', name: 'Sam', count: 1 },
      headers: {}
    }, postResponse);
    assert.equal(postResponse.statusCode, 410);
    assert.equal(additions, 0);
  } finally {
    store.findChallenge = originalFindChallenge;
    store.getEntries = originalGetEntries;
    store.addEntry = originalAddEntry;
  }
});
