const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PORT) || 3000;
const page = path.join(__dirname, 'public', 'index.html');
const apiHandlers = {
  '/api/admin': require('./api/admin'),
  '/api/challenges': require('./api/challenges'),
  '/api/pushups': require('./api/pushups')
};

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(value));
}

async function handleApi(request, response, url, handler) {
  try {
    if (request.method === 'POST' || request.method === 'PATCH') {
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 16_384) {
          sendJson(response, 413, { error: 'La demande est trop volumineuse.' });
          return;
        }
      }
      try {
        request.body = body ? JSON.parse(body) : {};
      } catch {
        sendJson(response, 400, { error: 'La demande est invalide.' });
        return;
      }
    }

    request.query = Object.fromEntries(url.searchParams);
    response.status = status => {
      response.statusCode = status;
      return response;
    };
    response.json = value => {
      if (!response.hasHeader('Content-Type')) {
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      response.end(JSON.stringify(value));
    };
    await handler(request, response);
  } catch {
    if (!response.writableEnded) sendJson(response, 500, { error: 'Une erreur est survenue.' });
  }
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (apiHandlers[url.pathname]) {
    handleApi(request, response, url, apiHandlers[url.pathname]);
    return;
  }

  if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(page).pipe(response);
    return;
  }

  sendJson(response, 404, { error: 'Page introuvable.' });
});

server.listen(port, process.env.HOST || '0.0.0.0', () => {
  console.log(`Défi Push-ups disponible sur le port ${port}`);
});
