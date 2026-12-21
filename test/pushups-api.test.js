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
  const originalGetPeople = store.getPeople;
  const originalAddEntry = store.addEntry;
  let additions = 0;
  store.findChallenge = async () => ({
    id: 'expired',
    active: true,
    endsAt: new Date(Date.now() - 1000).toISOString()
  });
  store.getPeople = async () => [{ name: 'Sam', count: 10 }];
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
    store.getPeople = originalGetPeople;
    store.addEntry = originalAddEntry;
  }
});

test('ambiguous first names require a choice before adding push-ups', async () => {
  const originalFindChallenge = store.findChallenge;
  const originalGetPeople = store.getPeople;
  const originalAddEntry = store.addEntry;
  const additions = [];
  store.findChallenge = async () => ({ id: 'active', active: true, endsAt: null });
  store.getPeople = async () => [
    { name: 'Christophe White', count: 150 },
    { name: 'Christophe Brown', count: 20 }
  ];
  store.addEntry = async (_challengeId, entry) => additions.push(entry);

  try {
    const response = responseStub();
    await handler({
      method: 'POST',
      body: { challengeId: 'active', name: 'Christophe', count: 5 },
      headers: {}
    }, response);

    assert.equal(response.statusCode, 409);
    assert.deepEqual(response.body.choices, ['Christophe White', 'Christophe Brown']);
    assert.equal(additions.length, 0);
  } finally {
    store.findChallenge = originalFindChallenge;
    store.getPeople = originalGetPeople;
    store.addEntry = originalAddEntry;
  }
});
