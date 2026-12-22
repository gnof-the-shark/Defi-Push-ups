const dayMilliseconds = 24 * 60 * 60 * 1000;

const competitionModes = ['collective', 'free-for-all'];
const goalTypes = ['maximum', 'daily-minimum', 'daily-rule', 'fixed-total'];

function isValidEndAt(value) {
  return value === null || (typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value);
}

function normalizeSettings({
  competitionMode,
  goalType,
  targetValue,
  dailyOperation,
  dailyOperand,
  startsAt,
  endsAt
} = {}) {
  const mode = competitionMode === undefined ? 'collective' : competitionMode;
  const goal = goalType === undefined ? 'maximum' : goalType;
  const start = startsAt === undefined ? null : startsAt;
  const end = endsAt === undefined ? null : endsAt;
  if (!competitionModes.includes(mode) || !goalTypes.includes(goal) ||
    !isValidEndAt(start) || !isValidEndAt(end) ||
    (start && end && Date.parse(start) >= Date.parse(end))) return null;

  if (goal === 'maximum') {
    if ((targetValue !== undefined && targetValue !== null) ||
      (dailyOperation !== undefined && dailyOperation !== null) ||
      (dailyOperand !== undefined && dailyOperand !== null)) return null;
    return {
      competitionMode: mode,
      goalType: goal,
      targetValue: null,
      dailyOperation: null,
      dailyOperand: null,
      startsAt: start,
      endsAt: end
    };
  }
  if (!Number.isSafeInteger(targetValue) || targetValue < 1) return null;
  if (goal === 'daily-rule') {
    if (!['add', 'subtract', 'multiply', 'divide'].includes(dailyOperation) ||
      !Number.isSafeInteger(dailyOperand) || dailyOperand < 1) return null;
  } else if ((dailyOperation !== undefined && dailyOperation !== null) ||
    (dailyOperand !== undefined && dailyOperand !== null)) {
    return null;
  }
  return {
    competitionMode: mode,
    goalType: goal,
    targetValue,
    dailyOperation: goal === 'daily-rule' ? dailyOperation : null,
    dailyOperand: goal === 'daily-rule' ? dailyOperand : null,
    startsAt: start,
    endsAt: end
  };
}

function completedDays(challenge, now, includeCurrentDay = false) {
  const start = Date.parse(challenge.startsAt || challenge.createdAt);
  const current = now.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(current)) return null;
  if (current < start) return 0;
  const startDay = Math.floor(start / dayMilliseconds);
  const endOfToday = Math.floor(current / dayMilliseconds);
  const deadline = challenge.endsAt ? Date.parse(challenge.endsAt) : Number.POSITIVE_INFINITY;
  if (!Number.isFinite(deadline) && deadline !== Number.POSITIVE_INFINITY) return null;
  const finalDay = Math.min(endOfToday, Math.floor(deadline / dayMilliseconds));
  const ended = deadline <= current;
  return Math.max(0, finalDay - startDay +
    ((includeCurrentDay || ended) && finalDay >= startDay ? 1 : 0));
}

function entryTotal(entries, current, fallbackTimestamp) {
  return entries.reduce((sum, entry) => {
    const time = Date.parse(entry.createdAt || fallbackTimestamp);
    return Number.isFinite(time) && time <= current ? sum + entry.count : sum;
  }, 0);
}

function dailyMinimumStatus(challenge, entries, now = new Date()) {
  if (challenge.goalType !== 'daily-minimum' ||
    !Number.isSafeInteger(challenge.targetValue) || challenge.targetValue < 1) return null;
  const days = completedDays(challenge, now);
  if (days === null) return null;
  const current = now.getTime();
  const required = days * challenge.targetValue;
  const total = entryTotal(entries, current, challenge.startsAt || challenge.createdAt);
  const surplus = Math.max(0, total - required);
  return {
    completedDays: days,
    required,
    total,
    remaining: Math.max(0, required - total),
    surplus,
    carriedDays: Math.floor(surplus / challenge.targetValue),
    carriedPushups: surplus % challenge.targetValue
  };
}

function dailyRuleProgress(challenge, days) {
  if (!Number.isSafeInteger(challenge.targetValue) || challenge.targetValue < 1 ||
    !['add', 'subtract', 'multiply', 'divide'].includes(challenge.dailyOperation) ||
    !Number.isSafeInteger(challenge.dailyOperand) || challenge.dailyOperand < 1) return null;
  let target = challenge.targetValue;
  let required = 0;
  for (let day = 1; day <= days; day += 1) {
    if (day > 1) {
      const next = {
        add: target + challenge.dailyOperand,
        subtract: target - challenge.dailyOperand,
        multiply: target * challenge.dailyOperand,
        divide: target / challenge.dailyOperand
      }[challenge.dailyOperation];
      target = Math.max(1, Math.round(next));
    }
    if (!Number.isSafeInteger(target)) return null;
    required += target;
    if (!Number.isSafeInteger(required)) return null;
  }
  return { todayTarget: days > 0 ? target : challenge.targetValue, required };
}

function dailyRuleStatus(challenge, entries, now = new Date()) {
  if (challenge.goalType !== 'daily-rule' ||
    !Number.isSafeInteger(challenge.targetValue) || challenge.targetValue < 1 ||
    !['add', 'subtract', 'multiply', 'divide'].includes(challenge.dailyOperation) ||
    !Number.isSafeInteger(challenge.dailyOperand) || challenge.dailyOperand < 1) return null;
  const days = completedDays(challenge, now, true);
  if (days === null) return null;
  const progress = dailyRuleProgress(challenge, days);
  if (!progress) return null;
  const current = now.getTime();
  const total = entryTotal(entries, current, challenge.startsAt || challenge.createdAt);
  const surplus = Math.max(0, total - progress.required);
  return {
    completedDays: days,
    todayTarget: progress.todayTarget,
    required: progress.required,
    total,
    remaining: Math.max(0, progress.required - total),
    surplus
  };
}

function isExpired(endsAt, now = Date.now()) {
  const end = Date.parse(endsAt);
  return Number.isFinite(end) && end <= now;
}

function hasStarted(startsAt, now = Date.now()) {
  const start = Date.parse(startsAt);
  return !Number.isFinite(start) || start <= now;
}

module.exports = {
  competitionModes,
  goalTypes,
  normalizeSettings,
  dailyMinimumStatus,
  dailyRuleProgress,
  dailyRuleStatus,
  isValidEndAt,
  isExpired,
  hasStarted
};
