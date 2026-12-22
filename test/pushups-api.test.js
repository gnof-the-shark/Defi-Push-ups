const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../lib/store');
const auth = require('../lib/admin-auth');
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

test('challenges that have not started yet reject new submissions', async () => {
  const originalFindChallenge = store.findChallenge;
  const originalAddEntry = store.addEntry;
  let additions = 0;
  store.findChallenge = async () => ({
    id: 'upcoming',
    active: true,
    startsAt: new Date(Date.now() + 60_000).toISOString(),
    endsAt: null
  });
  store.addEntry = async () => { additions += 1; };

  try {
    const response = responseStub();
    await handler({
      method: 'POST',
      body: { challengeId: 'upcoming', name: 'Sam', count: 1 },
      headers: {}
    }, response);
    assert.equal(response.statusCode, 425);
    assert.equal(additions, 0);
  } finally {
    store.findChallenge = originalFindChallenge;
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

test('admins can eliminate a person once and remove the elimination', async () => {
  const originalIsAuthenticated = auth.isAuthenticated;
  const originalFindChallenge = store.findChallenge;
  const originalSetPersonEliminated = store.setPersonEliminated;
  let eliminated = false;
  auth.isAuthenticated = () => true;
  store.findChallenge = async () => ({ id: 'active', active: true, endsAt: null });
  store.setPersonEliminated = async (_challengeId, name, value) => {
    if (value && eliminated) return { name, eliminated: true, alreadyEliminated: true };
    eliminated = value;
    return { name, eliminated, alreadyEliminated: false };
  };

  try {
    const eliminateResponse = responseStub();
    await handler({
      method: 'PATCH',
      headers: {},
      body: { challengeId: 'active', name: 'Sam', eliminated: true }
    }, eliminateResponse);
    assert.equal(eliminateResponse.statusCode, 200);
    assert.equal(eliminateResponse.body.eliminated, true);

    const duplicateResponse = responseStub();
    await handler({
      method: 'PATCH',
      headers: {},
      body: { challengeId: 'active', name: 'Sam', eliminated: true }
    }, duplicateResponse);
    assert.equal(duplicateResponse.statusCode, 409);

    const restoreResponse = responseStub();
    await handler({
      method: 'PATCH',
      headers: {},
      body: { challengeId: 'active', name: 'Sam', eliminated: false }
    }, restoreResponse);
    assert.equal(restoreResponse.statusCode, 200);
    assert.equal(restoreResponse.body.eliminated, false);
  } finally {
    auth.isAuthenticated = originalIsAuthenticated;
    store.findChallenge = originalFindChallenge;
    store.setPersonEliminated = originalSetPersonEliminated;
  }
});
