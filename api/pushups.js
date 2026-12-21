const store = require('../lib/store');

function sendJson(response, status, value) {
  response.status(status).setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.json(value);
}

module.exports = async function handler(request, response) {
  const challengeId = request.method === 'POST'
    ? request.body?.challengeId ?? store.defaultChallenge.id
    : request.query?.challengeId || store.defaultChallenge.id;
  try {
    const challenge = await store.findChallenge(challengeId);
    if (!challenge || !challenge.active) {
      sendJson(response, 404, { error: 'Ce défi n’est pas disponible.' });
      return;
    }

    if (request.method === 'GET') {
      sendJson(response, 200, await store.getEntries(challengeId));
      return;
    }

    if (request.method !== 'POST') {
      response.setHeader('Allow', 'GET, POST');
      sendJson(response, 405, { error: 'Méthode non autorisée.' });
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

    await store.addEntry(challengeId, { name, count });
    sendJson(response, 201, { name, count });
  } catch (error) {
    sendJson(response, error.status || 500, {
      error: error.status ? error.message : 'Impossible de traiter les inscriptions.'
    });
  }
};
