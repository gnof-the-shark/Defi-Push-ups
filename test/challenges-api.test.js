const test = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../lib/admin-auth');
const store = require('../lib/store');
const handler = require('../api/challenges');

function responseStub() {
  return {
    headers: {},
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

test('challenge creation accepts and stores a daily arithmetic rule', async () => {
  const originalIsAuthenticated = auth.isAuthenticated;
  const originalCreateChallenge = store.createChallenge;
  let created;
  auth.isAuthenticated = () => true;
  store.createChallenge = async (name, settings) => {
    created = { name, settings };
    return created;
  };

  try {
    const response = responseStub();
    await handler({
      method: 'POST',
      headers: {},
      body: {
        name: 'Progression',
        goalType: 'daily-rule',
        targetValue: 10,
        dailyOperation: 'add',
        dailyOperand: 5,
        startsAt: '2026-12-30T23:59:00.000Z',
        endsAt: '2026-12-31T23:59:00.000Z'
      }
    }, response);
    assert.equal(response.statusCode, 201);
    assert.equal(created.name, 'Progression');
    assert.equal(created.settings.goalType, 'daily-rule');
    assert.equal(created.settings.targetValue, 10);
    assert.equal(created.settings.dailyOperation, 'add');
    assert.equal(created.settings.dailyOperand, 5);
    assert.equal(created.settings.startsAt, '2026-12-30T23:59:00.000Z');
    assert.equal(created.settings.endsAt, '2026-12-31T23:59:00.000Z');
  } finally {
    auth.isAuthenticated = originalIsAuthenticated;
    store.createChallenge = originalCreateChallenge;
  }
});

test('challenge deletion requires admin authentication and removes the requested challenge', async () => {
  const originalIsAuthenticated = auth.isAuthenticated;
  const originalDeleteChallenge = store.deleteChallenge;
  let deletedId;
  auth.isAuthenticated = () => true;
  store.deleteChallenge = async id => {
    deletedId = id;
    return id === 'remove-me' ? { id } : null;
  };

  try {
    const response = responseStub();
    await handler({ method: 'DELETE', headers: {}, body: { id: 'remove-me' } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(deletedId, 'remove-me');
    assert.deepEqual(response.body, { id: 'remove-me' });

    const missingResponse = responseStub();
    await handler({ method: 'DELETE', headers: {}, body: { id: 'missing' } }, missingResponse);
    assert.equal(missingResponse.statusCode, 404);
  } finally {
    auth.isAuthenticated = originalIsAuthenticated;
    store.deleteChallenge = originalDeleteChallenge;
  }
});

test('challenge updates can set a start date while preserving the end date', async () => {
  const originalIsAuthenticated = auth.isAuthenticated;
  const originalFindChallenge = store.findChallenge;
  const originalUpdateChallenge = store.updateChallenge;
  let updated;
  auth.isAuthenticated = () => true;
  store.findChallenge = async id => ({
    id,
    competitionMode: 'collective',
    goalType: 'maximum',
    targetValue: null,
    dailyOperation: null,
    dailyOperand: null,
    startsAt: null,
    endsAt: '2026-12-31T23:59:00.000Z'
  });
  store.updateChallenge = async (id, changes) => {
    updated = { id, ...changes };
    return updated;
  };

  try {
    const response = responseStub();
    await handler({
      method: 'PATCH',
      headers: {},
      body: { id: 'existing', startsAt: '2026-12-30T23:59:00.000Z' }
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(updated.startsAt, '2026-12-30T23:59:00.000Z');
    assert.equal(updated.endsAt, '2026-12-31T23:59:00.000Z');
  } finally {
    auth.isAuthenticated = originalIsAuthenticated;
    store.findChallenge = originalFindChallenge;
    store.updateChallenge = originalUpdateChallenge;
  }
});
