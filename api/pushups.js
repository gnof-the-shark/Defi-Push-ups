const store = require('../lib/store');
const auth = require('../lib/admin-auth');
const rules = require('../lib/challenge-rules');

function sendJson(response, status, value) {
  response.status(status).setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.json(value);
}

module.exports = async function handler(request, response) {
  const adminOnly = request.query?.admin === '1' || request.method === 'PATCH';
  if (adminOnly && !auth.isAuthenticated(request)) {
    sendJson(response, 401, { error: 'Connexion administrateur requise.' });
    return;
  }

  const challengeId = request.method === 'POST' || request.method === 'PATCH'
    ? request.body?.challengeId ?? store.defaultChallenge.id
    : request.query?.challengeId || store.defaultChallenge.id;
  try {
    const challenge = await store.findChallenge(challengeId);
    if (!challenge || (!challenge.active && !adminOnly)) {
      sendJson(response, 404, { error: 'Ce défi n’est pas disponible.' });
      return;
    }
    if (request.method === 'GET') {
      if (adminOnly && request.query?.entries === '1') {
        sendJson(response, 200, await store.getEntries(challengeId));
        return;
      }
      sendJson(response, 200, await store.getPeople(challengeId));
      return;
    }

    if (request.method === 'PATCH') {
      const { name, count, eliminated } = request.body || {};
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
        sendJson(response, 400, { error: 'Indiquez un nom valide.' });
        return;
      }

      if (eliminated !== undefined) {
        if (typeof eliminated !== 'boolean') {
          sendJson(response, 400, { error: 'Le statut d’élimination est invalide.' });
          return;
        }
        const updated = await store.setPersonEliminated(challengeId, name.trim(), eliminated);
        if (!updated) {
          sendJson(response, 404, { error: 'Cette personne est introuvable dans le défi.' });
          return;
        }
        if (updated.alreadyEliminated) {
          sendJson(response, 409, { error: 'Cette personne est déjà éliminée.' });
          return;
        }
        sendJson(response, 200, updated);
        return;
      }

      if (!Number.isSafeInteger(count) || count < 0) {
        sendJson(response, 400, { error: 'Indiquez un nom et un total valide.' });
        return;
      }

      const updated = await store.updatePersonTotal(challengeId, name.trim(), count);
      if (!updated) {
        sendJson(response, 404, { error: 'Cette personne est introuvable dans le défi.' });
        return;
      }
      sendJson(response, 200, updated);
      return;
    }

    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST, PATCH');
      sendJson(response, 405, { error: 'Méthode non autorisée.' });
      return;
    }

    if (!rules.hasStarted(challenge.startsAt)) {
      sendJson(response, 425, { error: 'Ce défi n’a pas encore commencé.' });
      return;
    }

    if (rules.isExpired(challenge.endsAt)) {
      sendJson(response, 410, { error: 'Ce défi est terminé : les inscriptions sont fermées.' });
      return;
    }

    const submission = request.body;
    if (!submission || typeof submission !== 'object' || Array.isArray(submission)) {
      sendJson(response, 400, { error: 'La demande est invalide.' });
      return;
    }

    const name = typeof submission.name === 'string' ? submission.name.trim() : '';
    const count = submission.count;
    if (!name || name.length > 80 || !Number.isSafeInteger(count) || count < 1) {
      sendJson(response, 400, { error: 'Indiquez un nom et une quantité valide.' });
      return;
    }

    const people = await store.getPeople(challengeId);
    const person = store.resolvePersonName(name, people);
    if (person.choices) {
      sendJson(response, 409, {
        error: 'Plusieurs personnes portent ce prénom. Choisissez la bonne personne.',
        choices: person.choices
      });
      return;
    }

    await store.addEntry(challengeId, {
      name: person.name,
      count,
      createdAt: new Date().toISOString()
    });
    sendJson(response, 201, { name: person.name, count });
  } catch (error) {
    sendJson(response, error.status || 500, {
      error: error.status ? error.message : 'Impossible de traiter les inscriptions.'
    });
  }
};
