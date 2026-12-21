const cacheName = 'defi-push-ups-v1';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(['/', '/manifest.webmanifest', '/icon.svg'])
  ));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', event => {
  if (event.data?.type !== 'REMINDER_CONFIG') return;
  event.waitUntil(caches.open('defi-reminders').then(cache =>
    cache.put('/reminder-config', new Response(JSON.stringify(event.data.config), {
      headers: { 'Content-Type': 'application/json' }
    }))
  ));
});

function normalizedName(name) {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr-FR');
}

function elapsedChallengeDays(challenge, now = Date.now()) {
  const start = Date.parse(challenge.createdAt);
  if (!Number.isFinite(start)) return null;
  const today = Math.floor(now / 86400000);
  const end = challenge.endsAt ? Date.parse(challenge.endsAt) : Number.POSITIVE_INFINITY;
  if (!Number.isFinite(end) && end !== Number.POSITIVE_INFINITY) return null;
  const finalDay = Math.min(today, Math.floor(end / 86400000));
  const ended = Number.isFinite(end) && end <= now;
  return Math.max(0, finalDay - Math.floor(start / 86400000) +
    ((challenge.goalType === 'daily-rule' || ended) &&
      finalDay >= Math.floor(start / 86400000) ? 1 : 0));
}

function requiredDailyTotal(challenge) {
  const days = elapsedChallengeDays(challenge);
  if (days === null || !Number.isSafeInteger(challenge.targetValue)) return null;
  if (challenge.goalType === 'daily-rule') {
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
      required += target;
    }
    return required;
  }
  return days * challenge.targetValue;
}

async function checkDailyReminder() {
  const reminderCache = await caches.open('defi-reminders');
  const response = await reminderCache.match('/reminder-config');
  if (!response) return;
  const config = await response.json();
  const [hours, minutes] = config.time.split(':').map(Number);
  const now = new Date();
  if (now.getHours() < hours || (now.getHours() === hours && now.getMinutes() < minutes)) return;

  const challengesResponse = await fetch('/api/challenges', { cache: 'no-store' });
  if (!challengesResponse.ok) return;
  const challenges = await challengesResponse.json();
  const challenge = challenges.find(item => item.id === config.challengeId) ||
    (challenges.length === 1 ? challenges[0] : null);
  if (!challenge || !['daily-minimum', 'daily-rule'].includes(challenge.goalType)) return;

  const peopleResponse = await fetch(
    `/api/pushups?challengeId=${encodeURIComponent(challenge.id)}`,
    { cache: 'no-store' }
  );
  if (!peopleResponse.ok) return;
  const people = await peopleResponse.json();

  let reached;
  if (challenge.competitionMode === 'free-for-all') {
    const person = people.find(item => normalizedName(item.name) === normalizedName(config.name));
    reached = person && requiredDailyTotal(challenge) !== null &&
      person.count >= requiredDailyTotal(challenge);
  } else {
    const status = challenge.goalType === 'daily-rule'
      ? challenge.dailyRuleStatus
      : challenge.dailyMinimumStatus;
    reached = status?.remaining === 0;
  }
  if (reached) return;

  const required = requiredDailyTotal(challenge);
  const unit = challenge.unit || 'push-ups';
  await self.registration.showNotification('Rappel push-ups', {
    body: `${config.name}, il est ${config.time} : ton minimum quotidien n’est pas atteint${required === null ? '.' : ` (${required} ${unit} requis).`}`,
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: `daily-reminder-${challenge.id}-${now.toISOString().slice(0, 10)}`
  });
}

self.addEventListener('periodicsync', event => {
  if (event.tag === 'daily-push-ups-reminder') {
    event.waitUntil(checkDailyReminder());
  }
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/#ajouter'));
});
