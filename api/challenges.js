const auth = require('../lib/admin-auth');
const store = require('../lib/store');

function sendJson(response, status, value) {
  response.status(status).setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.json(value);
}

function isValidName(name) {
  return typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 80;
}

async function withTotals(challenges) {
  return Promise.all(challenges.map(async challenge => {
    const entries = await store.getEntries(challenge.id);
    return {
      ...challenge,
      total: entries.reduce((sum, entry) => sum + entry.count, 0)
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
      if (!isValidName(request.body?.name)) {
        sendJson(response, 400, { error: 'Donne un nom de 1 à 80 caractères au défi.' });
        return;
      }
      const challenge = await store.createChallenge(request.body.name.trim());
      sendJson(response, 201, challenge);
      return;
    }

    if (request.method === 'PATCH') {
      const { id, name, active } = request.body || {};
      if (typeof id !== 'string' || (name !== undefined && !isValidName(name)) ||
        (active !== undefined && typeof active !== 'boolean')) {
        sendJson(response, 400, { error: 'Les modifications du défi sont invalides.' });
        return;
      }
      const changes = {};
      if (name !== undefined) changes.name = name.trim();
      if (active !== undefined) changes.active = active;
      const challenge = await store.updateChallenge(id, changes);
      if (!challenge) {
        sendJson(response, 404, { error: 'Défi introuvable.' });
        return;
      }
      sendJson(response, 200, challenge);
      return;
    }

    response.setHeader('Allow', 'GET, POST, PATCH');
    sendJson(response, 405, { error: 'Méthode non autorisée.' });
  } catch (error) {
    sendJson(response, error.status || 500, {
      error: error.status ? error.message : 'Impossible de charger ou modifier les défis.'
    });
  }
};
