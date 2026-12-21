const auth = require('../lib/admin-auth');

function sendJson(response, status, value) {
  response.status(status).setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.json(value);
}

module.exports = async function handler(request, response) {
  if (request.method === 'GET') {
    sendJson(response, 200, { authenticated: auth.isAuthenticated(request) });
    return;
  }

  if (request.method === 'DELETE') {
    auth.clearSession(response, request);
    sendJson(response, 200, { authenticated: false });
    return;
  }

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'GET, POST, DELETE');
    sendJson(response, 405, { error: 'Méthode non autorisée.' });
    return;
  }

  const expectedPassword = process.env.ADMIN_PASSWORD;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET || expectedPassword;
  if (!expectedPassword || !sessionSecret) {
    sendJson(response, 503, { error: 'La connexion administrateur n’est pas configurée.' });
    return;
  }

  const password = typeof request.body?.password === 'string' ? request.body.password : '';
  if (!auth.safeEqual(password, expectedPassword)) {
    sendJson(response, 401, { error: 'Mot de passe incorrect.' });
    return;
  }

  auth.setSession(response, request);
  sendJson(response, 200, { authenticated: true });
};
