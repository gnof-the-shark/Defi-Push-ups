const auth = require('../lib/admin-auth');
const store = require('../lib/store');
const rules = require('../lib/challenge-rules');

function sendJson(response, status, value) {
  response.status(status).setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.json(value);
}

function isValidName(name) {
  return typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 80;
}

function isValidUnit(unit) {
  return typeof unit === 'string' && unit.trim().length > 0 && unit.trim().length <= 40;
}

function isValidDescription(description) {
  return typeof description === 'string' && description.length <= 1000;
}

function isValidPhotoUrl(photoUrl) {
  if (typeof photoUrl !== 'string') return false;
  if (photoUrl === '') return true;
  if (/^\/uploads\/[a-f0-9-]+\.(?:png|jpg|webp)$/.test(photoUrl)) return true;
  try {
    const url = new URL(photoUrl);
    return url.protocol === 'https:' && url.hostname.endsWith('.public.blob.vercel-storage.com');
  } catch {
    return false;
  }
}

function normalizeMilestones(milestones) {
  if (!Array.isArray(milestones) || milestones.length < 1 || milestones.length > 20 ||
    milestones.some(value => !Number.isSafeInteger(value) || value < 1) ||
    new Set(milestones).size !== milestones.length) {
    return null;
  }
  return [...milestones].sort((a, b) => a - b);
}

async function withTotals(challenges) {
  return Promise.all(challenges.map(async challenge => {
    const entries = await store.getEntries(challenge.id);
    return {
      ...challenge,
      total: entries.reduce((sum, entry) => sum + entry.count, 0),
      dailyMinimumStatus: rules.dailyMinimumStatus(challenge, entries),
      dailyRuleStatus: rules.dailyRuleStatus(challenge, entries)
    };
  }));
}

module.exports = async function handler(request, response) {
  const adminOnly = request.query?.admin === '1';
  if (adminOnly && !auth.isAuthenticated(request)) {
    sendJson(response, 401, { error: 'Connexion administrateur requise.' });
    return;
  }

  try {
    if (request.method === 'GET') {
      const challenges = await store.getChallenges();
      const visibleChallenges = adminOnly
        ? challenges
        : challenges.filter(challenge => challenge.active);
      sendJson(response, 200, await withTotals(visibleChallenges));
      return;
    }

    if (!auth.isAuthenticated(request)) {
      sendJson(response, 401, { error: 'Connexion administrateur requise.' });
      return;
    }

    if (request.method === 'POST') {
      const body = request.body || {};
      const settings = rules.normalizeSettings({
        competitionMode: body.competitionMode,
        goalType: body.goalType,
        targetValue: body.targetValue,
        dailyOperation: body.dailyOperation,
        dailyOperand: body.dailyOperand,
        startsAt: body.startsAt === '' ? null : body.startsAt,
        endsAt: body.endsAt === '' ? null : body.endsAt
      });
      const unit = body.unit === undefined ? 'push-ups' : body.unit;
      const milestones = body.milestones === undefined
        ? store.defaultChallenge.milestones
        : normalizeMilestones(body.milestones);
      const description = body.description === undefined ? '' : body.description;
      const photoUrl = body.photoUrl === undefined ? '' : body.photoUrl;
      if (!isValidName(body.name) || !isValidUnit(unit) || !milestones || !settings ||
        !isValidDescription(description) || !isValidPhotoUrl(photoUrl)) {
        sendJson(response, 400, { error: 'Vérifie le nom, la description, l’unité, la photo, les objectifs et les règles du défi.' });
        return;
      }
      const challenge = await store.createChallenge(body.name.trim(), {
        unit: unit.trim(),
        milestones,
        description: description.trim(),
        photoUrl,
        ...settings
      });
      sendJson(response, 201, challenge);
      return;
    }

    if (request.method === 'DELETE') {
      const id = request.body?.id;
      if (typeof id !== 'string' || !id) {
        sendJson(response, 400, { error: 'Le défi à supprimer est invalide.' });
        return;
      }
      const challenge = await store.deleteChallenge(id);
      if (!challenge) {
        sendJson(response, 404, { error: 'Défi introuvable.' });
        return;
      }
      sendJson(response, 200, { id: challenge.id });
      return;
    }

    if (request.method === 'PATCH') {
      const { id, name, active, unit, milestones, description, photoUrl } = request.body || {};
      const body = request.body || {};
      const existing = typeof id === 'string' ? await store.findChallenge(id) : null;
      const settings = existing && (
        body.competitionMode !== undefined || body.goalType !== undefined ||
        body.targetValue !== undefined || body.dailyOperation !== undefined ||
        body.dailyOperand !== undefined || body.startsAt !== undefined || body.endsAt !== undefined
      ) ? rules.normalizeSettings({
        competitionMode: body.competitionMode ?? existing.competitionMode,
        goalType: body.goalType ?? existing.goalType,
        dailyOperation: body.dailyOperation === undefined
          ? ((body.goalType ?? existing.goalType) === existing.goalType ? existing.dailyOperation : null)
          : body.dailyOperation,
        dailyOperand: body.dailyOperand === undefined
          ? ((body.goalType ?? existing.goalType) === existing.goalType ? existing.dailyOperand : null)
          : body.dailyOperand,
        targetValue: body.targetValue === undefined
          ? ((body.goalType ?? existing.goalType) === 'maximum' ? null : existing.targetValue)
          : body.targetValue,
        startsAt: body.startsAt === undefined ? existing.startsAt : body.startsAt === '' ? null : body.startsAt,
        endsAt: body.endsAt === undefined ? existing.endsAt : body.endsAt === '' ? null : body.endsAt
      }) : null;
      if (typeof id !== 'string' || (name !== undefined && !isValidName(name)) ||
        (active !== undefined && typeof active !== 'boolean') ||
        (unit !== undefined && !isValidUnit(unit)) ||
        (milestones !== undefined && !normalizeMilestones(milestones)) ||
        (description !== undefined && !isValidDescription(description)) ||
        ((body.competitionMode !== undefined || body.goalType !== undefined ||
          body.targetValue !== undefined || body.dailyOperation !== undefined ||
        body.dailyOperand !== undefined || body.startsAt !== undefined ||
        body.endsAt !== undefined) && !settings) ||
        (photoUrl !== undefined && !isValidPhotoUrl(photoUrl))) {
        sendJson(response, 400, { error: 'Les modifications du défi sont invalides.' });
        return;
      }
      const changes = {};
      if (name !== undefined) changes.name = name.trim();
      if (active !== undefined) changes.active = active;
      if (unit !== undefined) changes.unit = unit.trim();
      if (milestones !== undefined) changes.milestones = normalizeMilestones(milestones);
      if (description !== undefined) changes.description = description.trim();
      if (photoUrl !== undefined) changes.photoUrl = photoUrl;
      if (settings) Object.assign(changes, settings);
      const challenge = await store.updateChallenge(id, changes);
      if (!challenge) {
        sendJson(response, 404, { error: 'Défi introuvable.' });
        return;
      }
      sendJson(response, 200, challenge);
      return;
    }

    response.setHeader('Allow', 'GET, POST, PATCH, DELETE');
    sendJson(response, 405, { error: 'Méthode non autorisée.' });
  } catch (error) {
    sendJson(response, error.status || 500, {
      error: error.status ? error.message : 'Impossible de charger ou modifier les défis.'
    });
  }
};
