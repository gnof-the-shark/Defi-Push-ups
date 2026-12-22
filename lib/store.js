const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const rules = require('./challenge-rules');

const dataDirectory = path.join(__dirname, '..', 'data');
const challengesFile = path.join(dataDirectory, 'challenges.json');
const legacyEntriesFile = path.join(dataDirectory, 'pushups.json');
const defaultUnit = 'push-ups';
const defaultMilestones = [1000, 5000, 10000, 25000, 50000, 75000, 100000, 250000, 500000, 1000000];
const defaultChallenge = {
  id: 'defi-initial',
  name: 'Défi collectif',
  active: true,
  competitionMode: 'collective',
  goalType: 'maximum',
  targetValue: null,
  dailyOperation: null,
  dailyOperand: null,
  startsAt: null,
  endsAt: null,
  unit: defaultUnit,
  milestones: defaultMilestones,
  description: '',
  photoUrl: '',
  createdAt: '2026-01-01T00:00:00.000Z'
};
const challengesKey = 'defi-pushups:challenges';
const challengesInitializedKey = 'defi-pushups:challenges-initialized';
const redisUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const useRedis = Boolean(redisUrl && redisToken);

function normalizeChallenge(challenge) {
  const settings = rules.normalizeSettings({
    competitionMode: challenge.competitionMode,
    goalType: challenge.goalType,
    targetValue: challenge.targetValue,
    dailyOperation: challenge.dailyOperation,
    dailyOperand: challenge.dailyOperand,
    startsAt: challenge.startsAt,
    endsAt: challenge.endsAt
  }) || rules.normalizeSettings();
  return {
    ...challenge,
    ...settings,
    unit: typeof challenge.unit === 'string' && challenge.unit.trim() ? challenge.unit : defaultUnit,
    milestones: Array.isArray(challenge.milestones) && challenge.milestones.length
      ? challenge.milestones
      : defaultMilestones,
    eliminatedPeople: Array.isArray(challenge.eliminatedPeople)
      ? challenge.eliminatedPeople.filter(name => typeof name === 'string')
      : [],
    description: typeof challenge.description === 'string' ? challenge.description : '',
    photoUrl: typeof challenge.photoUrl === 'string' ? challenge.photoUrl : ''
  };
}

function assertStorageConfigured() {
  if (process.env.VERCEL && !useRedis) {
    const error = new Error('Le stockage Upstash Redis n’est pas configuré.');
    error.status = 503;
    throw error;
  }
}

function writeJson(file, value) {
  fs.mkdirSync(dataDirectory, { recursive: true });
  const temporaryFile = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryFile, JSON.stringify(value));
  fs.renameSync(temporaryFile, file);
}

function readLocalChallenges() {
  try {
    const challenges = JSON.parse(fs.readFileSync(challengesFile, 'utf8'));
    if (!Array.isArray(challenges)) throw new Error('Invalid challenge data');
    return challenges.map(normalizeChallenge);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    writeJson(challengesFile, [defaultChallenge]);
    return [normalizeChallenge(defaultChallenge)];
  }
}

function readLocalEntries(challengeId) {
  const file = challengeId === defaultChallenge.id
    ? legacyEntriesFile
    : path.join(dataDirectory, `pushups-${challengeId}.json`);
  try {
    const entries = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(entries)) throw new Error('Invalid push-up data');
    return entries;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function redisCommand(command) {
  const response = await fetch(redisUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${redisToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command)
  });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error('Erreur du stockage Upstash Redis.');
  return result.result;
}

async function getChallenges() {
  assertStorageConfigured();
  if (!useRedis) return readLocalChallenges();
  const values = await redisCommand(['LRANGE', challengesKey, '0', '-1']);
  if (values.length) return values.map(value => normalizeChallenge(JSON.parse(value)));
  if (await redisCommand(['GET', challengesInitializedKey])) return [];
  await redisCommand(['LPUSH', challengesKey, JSON.stringify(defaultChallenge)]);
  await redisCommand(['SET', challengesInitializedKey, '1']);
  return [defaultChallenge];
}

async function findChallenge(id) {
  const challenges = await getChallenges();
  return challenges.find(challenge => challenge.id === id) || null;
}

async function createChallenge(name, { unit, milestones, description, photoUrl, ...settings }) {
  assertStorageConfigured();
  const challenge = {
    id: randomUUID(),
    name,
    active: true,
    unit,
    milestones,
    description,
    photoUrl,
    eliminatedPeople: [],
    ...rules.normalizeSettings(settings),
    createdAt: new Date().toISOString()
  };
  if (useRedis) {
    await getChallenges();
    await redisCommand(['LPUSH', challengesKey, JSON.stringify(challenge)]);
  } else {
    const challenges = readLocalChallenges();
    writeJson(challengesFile, [challenge, ...challenges]);
  }
  return challenge;
}

async function updateChallenge(id, changes) {
  assertStorageConfigured();
  const challenges = await getChallenges();
  const index = challenges.findIndex(challenge => challenge.id === id);
  if (index < 0) return null;
  const updated = { ...challenges[index], ...changes };
  if (useRedis) {
    await redisCommand(['LSET', challengesKey, String(index), JSON.stringify(updated)]);
  } else {
    challenges[index] = updated;
    writeJson(challengesFile, challenges);
  }
  return updated;
}

async function deleteChallenge(id) {
  assertStorageConfigured();
  const challenges = await getChallenges();
  const index = challenges.findIndex(challenge => challenge.id === id);
  if (index < 0) return null;
  const challenge = challenges[index];
  if (useRedis) {
    const entriesKey = id === defaultChallenge.id
      ? 'defi-pushups:entries'
      : `defi-pushups:entries:${id}`;
    const deleteScript = `
      local values = redis.call('LRANGE', KEYS[1], 0, -1)
      local kept = {}
      local removed = 0
      for _, value in ipairs(values) do
        local challenge = cjson.decode(value)
        if challenge.id == ARGV[1] then
          removed = removed + 1
        else
          table.insert(kept, value)
        end
      end
      redis.call('DEL', KEYS[1], KEYS[2])
      for _, value in ipairs(kept) do redis.call('RPUSH', KEYS[1], value) end
      redis.call('SET', KEYS[3], '1')
      return removed
    `;
    await redisCommand([
      'EVAL', deleteScript, '3', challengesKey, entriesKey, challengesInitializedKey, id
    ]);
  } else {
    challenges.splice(index, 1);
    writeJson(challengesFile, challenges);
    const entriesFile = id === defaultChallenge.id
      ? legacyEntriesFile
      : path.join(dataDirectory, `pushups-${id}.json`);
    try {
      fs.unlinkSync(entriesFile);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return challenge;
}

async function getEntries(challengeId) {
  assertStorageConfigured();
  if (!useRedis) return readLocalEntries(challengeId);
  const key = challengeId === defaultChallenge.id
    ? 'defi-pushups:entries'
    : `defi-pushups:entries:${challengeId}`;
  const values = await redisCommand(['LRANGE', key, '0', '-1']);
  return values.map(value => JSON.parse(value));
}

async function addEntry(challengeId, entry) {
  assertStorageConfigured();
  if (!useRedis) {
    const file = challengeId === defaultChallenge.id
      ? legacyEntriesFile
      : path.join(dataDirectory, `pushups-${challengeId}.json`);
    writeJson(file, [...readLocalEntries(challengeId), entry]);
    return;
  }
  const key = challengeId === defaultChallenge.id
    ? 'defi-pushups:entries'
    : `defi-pushups:entries:${challengeId}`;
  await redisCommand(['LPUSH', key, JSON.stringify(entry)]);
}

function normalizedName(name) {
  return name.normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr-FR');
}

function groupPeople(entries) {
  const people = new Map();
  entries.forEach(({ name, count }) => {
    const key = normalizedName(name);
    const person = people.get(key);
    if (person) person.count += count;
    else people.set(key, { name: name.trim(), count });
  });

  for (const [key, person] of people) {
    if (key.includes(' ')) continue;
    const matches = [...people.entries()].filter(([candidate]) => candidate.startsWith(`${key} `));
    if (matches.length === 1) {
      matches[0][1].count += person.count;
      people.delete(key);
    }
  }
  return [...people.values()];
}

async function getPeople(challengeId) {
  const [entries, challenge] = await Promise.all([
    getEntries(challengeId),
    findChallenge(challengeId)
  ]);
  const eliminated = new Set((challenge?.eliminatedPeople || []).map(normalizedName));
  return groupPeople(entries).map(person => ({
    ...person,
    eliminated: eliminated.has(normalizedName(person.name))
  }));
}

function resolvePersonName(name, people) {
  const key = normalizedName(name);
  if (!key.includes(' ')) {
    const matches = people.filter(person => normalizedName(person.name).startsWith(`${key} `));
    if (matches.length > 1) return { choices: matches.map(person => person.name) };
    if (matches.length === 1) return { name: matches[0].name };
  }

  const exactMatch = people.find(person => normalizedName(person.name) === key);
  if (exactMatch) return { name: exactMatch.name };
  return { name: name.trim() };
}

function matchingEntries(entries, name) {
  const key = normalizedName(name);
  const aliases = new Set([key]);
  if (key.includes(' ')) {
    const firstName = key.split(' ')[0];
    const matchingFullNames = new Set(
      entries.map(entry => normalizedName(entry.name))
        .filter(entryName => entryName.startsWith(`${firstName} `))
    );
    if (matchingFullNames.size === 1) aliases.add(firstName);
  }
  return entries.filter(entry => aliases.has(normalizedName(entry.name)));
}

async function updatePersonTotal(challengeId, name, count) {
  const entries = await getEntries(challengeId);
  const key = normalizedName(name);
  const personEntries = matchingEntries(entries, name);
  if (!personEntries.length) return null;

  const personName = personEntries.find(entry => normalizedName(entry.name) === key).name.trim();
  const matchingNames = new Set(personEntries.map(entry => entry.name));
  const updatedEntries = entries.filter(entry => !matchingNames.has(entry.name));
  if (count > 0) updatedEntries.push({ name: personName, count });

  if (!useRedis) {
    const file = challengeId === defaultChallenge.id
      ? legacyEntriesFile
      : path.join(dataDirectory, `pushups-${challengeId}.json`);
    writeJson(file, updatedEntries);
  } else {
    const keyName = challengeId === defaultChallenge.id
      ? 'defi-pushups:entries'
      : `defi-pushups:entries:${challengeId}`;
    const redisNames = [...matchingNames];
    const replaceScript = `
      local entries = redis.call('LRANGE', KEYS[1], 0, -1)
      local nameCount = tonumber(ARGV[1])
      local names = {}
      for i = 1, nameCount do names[ARGV[i + 1]] = true end
      redis.call('DEL', KEYS[1])
      for _, value in ipairs(entries) do
        local entry = cjson.decode(value)
        if not names[entry.name] then redis.call('RPUSH', KEYS[1], value) end
      end
      local count = tonumber(ARGV[nameCount + 2])
      if count > 0 then
        redis.call('RPUSH', KEYS[1], cjson.encode({ name = ARGV[nameCount + 3], count = count }))
      end
      return 1
    `;
    await redisCommand([
      'EVAL', replaceScript, '1', keyName, String(redisNames.length),
      ...redisNames, String(count), personName
    ]);
  }
  return { name: personName, count };
}

async function setPersonEliminated(challengeId, name, eliminated) {
  const challenge = await findChallenge(challengeId);
  if (!challenge) return null;
  const person = groupPeople(await getEntries(challengeId))
    .find(item => normalizedName(item.name) === normalizedName(name));
  if (!person) return null;

  const existing = challenge.eliminatedPeople || [];
  const isEliminated = existing.some(item => normalizedName(item) === normalizedName(person.name));
  if (eliminated && isEliminated) return { ...person, eliminated: true, alreadyEliminated: true };

  const eliminatedPeople = eliminated
    ? [...existing, person.name]
    : existing.filter(item => normalizedName(item) !== normalizedName(person.name));
  await updateChallenge(challengeId, { eliminatedPeople });
  return { ...person, eliminated, alreadyEliminated: false };
}

module.exports = {
  defaultChallenge,
  normalizeChallenge,
  getChallenges,
  findChallenge,
  createChallenge,
  updateChallenge,
  deleteChallenge,
  getEntries,
  getPeople,
  resolvePersonName,
  groupPeople,
  addEntry,
  updatePersonTotal,
  setPersonEliminated
};
