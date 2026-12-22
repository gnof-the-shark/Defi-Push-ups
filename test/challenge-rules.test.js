const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../lib/challenge-rules');

test('legacy and maximum challenges default to collective mode without a target', () => {
  assert.deepEqual(rules.normalizeSettings(), {
    competitionMode: 'collective',
    goalType: 'maximum',
    targetValue: null,
    dailyOperation: null,
    dailyOperand: null,
    startsAt: null,
    endsAt: null
  });
  assert.deepEqual(rules.normalizeSettings({ goalType: 'maximum', targetValue: null }), {
    competitionMode: 'collective',
    goalType: 'maximum',
    targetValue: null,
    dailyOperation: null,
    dailyOperand: null,
    startsAt: null,
    endsAt: null
  });
});

test('goal settings require a positive target and a valid UTC end date', () => {
  assert.equal(rules.normalizeSettings({ goalType: 'daily-minimum' }), null);
  assert.equal(rules.normalizeSettings({ goalType: 'fixed-total', targetValue: 0 }), null);
  assert.equal(rules.normalizeSettings({ endsAt: '2026-02-30T00:00:00.000Z' }), null);
  assert.deepEqual(rules.normalizeSettings({
    competitionMode: 'free-for-all',
    goalType: 'daily-minimum',
    targetValue: 20,
    startsAt: null,
    endsAt: '2026-12-31T23:59:00.000Z'
  }), {
    competitionMode: 'free-for-all',
    goalType: 'daily-minimum',
    targetValue: 20,
    dailyOperation: null,
    dailyOperand: null,
    startsAt: null,
    endsAt: '2026-12-31T23:59:00.000Z'
  });
  assert.equal(rules.normalizeSettings({
    startsAt: '2026-12-31T23:59:00.000Z',
    endsAt: '2026-12-31T23:59:00.000Z'
  }), null);
  assert.deepEqual(rules.normalizeSettings({
    startsAt: '2026-12-30T23:59:00.000Z',
    endsAt: '2026-12-31T23:59:00.000Z'
  }).startsAt, '2026-12-30T23:59:00.000Z');
});

test('daily rules validate operations and calculate cumulative targets', () => {
  assert.equal(rules.normalizeSettings({
    goalType: 'daily-rule',
    targetValue: 10
  }), null);
  assert.equal(rules.normalizeSettings({
    goalType: 'daily-rule',
    targetValue: 10,
    dailyOperation: 'add',
    dailyOperand: 0
  }), null);
  assert.deepEqual(rules.normalizeSettings({
    goalType: 'daily-rule',
    targetValue: 10,
    dailyOperation: 'add',
    dailyOperand: 5,
    startsAt: null
  }), {
    competitionMode: 'collective',
    goalType: 'daily-rule',
    targetValue: 10,
    dailyOperation: 'add',
    dailyOperand: 5,
    startsAt: null,
    endsAt: null
  });

  const challenge = {
    createdAt: '2026-01-01T10:00:00.000Z',
    goalType: 'daily-rule',
    targetValue: 10,
    dailyOperation: 'add',
    dailyOperand: 5
  };
  const status = rules.dailyRuleStatus(challenge, [{ count: 40 }], new Date('2026-01-03T12:00:00.000Z'));
  assert.deepEqual(status, {
    completedDays: 3,
    todayTarget: 20,
    required: 45,
    total: 40,
    remaining: 5,
    surplus: 0
  });
  assert.deepEqual(rules.dailyRuleStatus({
    ...challenge,
    startsAt: '2026-01-04T10:00:00.000Z'
  }, [], new Date('2026-01-03T12:00:00.000Z')), {
    completedDays: 0,
    todayTarget: 10,
    required: 0,
    total: 0,
    remaining: 0,
    surplus: 0
  });
  assert.deepEqual(rules.dailyRuleProgress({
    ...challenge,
    dailyOperation: 'divide',
    dailyOperand: 3
  }, 3), { todayTarget: 1, required: 14 });
  assert.deepEqual(rules.dailyRuleProgress({
    ...challenge,
    targetValue: 11,
    dailyOperation: 'divide',
    dailyOperand: 4
  }, 2), { todayTarget: 3, required: 14 });
  assert.deepEqual(rules.dailyRuleProgress({
    ...challenge,
    dailyOperation: 'subtract',
    dailyOperand: 5
  }, 4), { todayTarget: 1, required: 17 });
  assert.deepEqual(rules.dailyRuleProgress({
    ...challenge,
    dailyOperation: 'multiply',
    dailyOperand: 2
  }, 3), { todayTarget: 40, required: 70 });
});

test('daily minimum surplus carries forward as covered days', () => {
  const challenge = {
    createdAt: '2026-01-01T10:00:00.000Z',
    endsAt: '2026-01-05T00:00:00.000Z',
    goalType: 'daily-minimum',
    targetValue: 10
  };
  const status = rules.dailyMinimumStatus(challenge, [{ count: 35 }], new Date('2026-01-03T12:00:00.000Z'));
  assert.deepEqual(status, {
    completedDays: 2,
    required: 20,
    total: 35,
    remaining: 0,
    surplus: 15,
    carriedDays: 1,
    carriedPushups: 5
  });
});

test('daily minimum reports a deficit and treats expired deadlines safely', () => {
  const challenge = {
    createdAt: '2026-01-01T10:00:00.000Z',
    endsAt: '2026-01-03T10:00:00.000Z',
    goalType: 'daily-minimum',
    targetValue: 10
  };
  const status = rules.dailyMinimumStatus(challenge, [{ count: 27 }], new Date('2026-01-03T10:00:00.000Z'));
  assert.equal(status.required, 30);
  assert.equal(status.remaining, 3);
  assert.equal(rules.isExpired(challenge.endsAt, Date.parse('2026-01-03T10:00:00.000Z')), true);
  assert.equal(rules.isExpired('invalid'), false);
  assert.equal(rules.hasStarted('2026-01-03T10:00:00.000Z', Date.parse('2026-01-03T09:59:59.000Z')), false);
  assert.equal(rules.hasStarted(null), true);
  assert.equal(rules.dailyMinimumStatus({ ...challenge, createdAt: 'invalid' }, [], new Date()), null);
});
