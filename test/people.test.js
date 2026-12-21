const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../lib/store');

test('a first-name-only entry merges with the sole matching full name', async () => {
  const people = store.groupPeople([
    { name: 'Christophe White', count: 150 },
    { name: 'christophe', count: 40 },
    { name: 'Christophe White', count: 10 }
  ]);
  assert.deepEqual(people, [{ name: 'Christophe White', count: 200 }]);
  assert.deepEqual(store.resolvePersonName('CHRISTOPHE', people), {
    name: 'Christophe White'
  });
});

test('a first name with multiple matching surnames returns distinct choices', async () => {
  const people = store.groupPeople([
    { name: 'Christophe White', count: 150 },
    { name: 'Christophe Brown', count: 40 },
    { name: 'christophe', count: 5 }
  ]);
  assert.deepEqual(store.resolvePersonName('christophe', people), {
    choices: ['Christophe White', 'Christophe Brown']
  });
  assert.deepEqual(store.resolvePersonName('CHRISTOPHE WHITE', people), {
    name: 'Christophe White'
  });
});
