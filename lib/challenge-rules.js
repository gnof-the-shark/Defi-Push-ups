const dayMilliseconds = 24 * 60 * 60 * 1000;

const competitionModes = ['collective', 'free-for-all'];
const goalTypes = ['maximum', 'daily-minimum', 'fixed-total'];

function isValidEndAt(value) {
  return value === null || (typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value);
}

function normalizeSettings({ competitionMode, goalType, targetValue, endsAt } = {}) {
  const mode = competitionMode === undefined ? 'collective' : competitionMode;
  const goal = goalType === undefined ? 'maximum' : goalType;
  const end = endsAt === undefined ? null : endsAt;
  if (!competitionModes.includes(mode) || !goalTypes.includes(goal) || !isValidEndAt(end)) return null;

  if (goal === 'maximum') {
    if (targetValue !== undefined && targetValue !== null) return null;
    return { competitionMode: mode, goalType: goal, targetValue: null, endsAt: end };
  }
  if (!Number.isSafeInteger(targetValue) || targetValue < 1) return null;
  return { competitionMode: mode, goalType: goal, targetValue, endsAt: end };
}

function dailyMinimumStatus(challenge, entries, now = new Date()) {
  if (challenge.goalType !== 'daily-minimum' ||
    !Number.isSafeInteger(challenge.targetValue) || challenge.targetValue < 1) return null;
  const start = Date.parse(challenge.createdAt);
  const current = now.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(current)) return null;
  const startDay = Math.floor(start / dayMilliseconds);
  const endOfToday = Math.floor(current / dayMilliseconds);
  const deadline = challenge.endsAt ? Date.parse(challenge.endsAt) : Number.POSITIVE_INFINITY;
  if (!Number.isFinite(deadline) && deadline !== Number.POSITIVE_INFINITY) return null;
  const finalDay = Math.min(endOfToday, Math.floor(deadline / dayMilliseconds));
  const ended = deadline <= current;
  const completedDays = Math.max(0, finalDay - startDay + (ended && finalDay >= startDay ? 1 : 0));
  const required = completedDays * challenge.targetValue;
  const total = entries.reduce((sum, entry) => {
    const time = Date.parse(entry.createdAt || challenge.createdAt);
    return Number.isFinite(time) && time <= current ? sum + entry.count : sum;
  }, 0);
  const surplus = Math.max(0, total - required);
  return {
    completedDays,
    required,
    total,
    remaining: Math.max(0, required - total),
    surplus,
    carriedDays: Math.floor(surplus / challenge.targetValue),
    carriedPushups: surplus % challenge.targetValue
  };
}

function isExpired(endsAt, now = Date.now()) {
  const end = Date.parse(endsAt);
  return Number.isFinite(end) && end <= now;
}

module.exports = {
  competitionModes,
  goalTypes,
  normalizeSettings,
  dailyMinimumStatus,
  isValidEndAt,
  isExpired
};
