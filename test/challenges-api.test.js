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
        dailyOperand: 5
      }
    }, response);
    assert.equal(response.statusCode, 201);
    assert.equal(created.name, 'Progression');
    assert.equal(created.settings.goalType, 'daily-rule');
    assert.equal(created.settings.targetValue, 10);
    assert.equal(created.settings.dailyOperation, 'add');
    assert.equal(created.settings.dailyOperand, 5);
  } finally {
    auth.isAuthenticated = originalIsAuthenticated;
    store.createChallenge = originalCreateChallenge;
  }
});
