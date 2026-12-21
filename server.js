const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PORT) || 3000;
const page = path.join(__dirname, 'public', 'index.html');
const apiHandlers = {
  '/api/admin': require('./api/admin'),
  '/api/challenges': require('./api/challenges'),
  '/api/challenge-photo': require('./api/challenge-photo'),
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
      const bodyLimit = url.pathname === '/api/challenge-photo' ? 3 * 1024 * 1024 : 16_384;
      for await (const chunk of request) {
        body += chunk;
        if (body.length > bodyLimit) {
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

  const publicFiles = {
    '/manifest.webmanifest': ['application/manifest+json', 'public/manifest.webmanifest'],
    '/sw.js': ['text/javascript; charset=utf-8', 'public/sw.js'],
    '/icon.svg': ['image/svg+xml', 'public/icon.svg']
  };
  if (request.method === 'GET' && publicFiles[url.pathname]) {
    const [contentType, relativePath] = publicFiles[url.pathname];
    response.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': url.pathname === '/sw.js' ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(path.join(__dirname, relativePath)).pipe(response);
    return;
  }

  const uploadedImage = url.pathname.match(/^\/uploads\/([a-f0-9-]{36}\.(?:jpg|png|webp))$/);
  if (request.method === 'GET' && uploadedImage) {
    const file = path.join(__dirname, 'data', 'challenge-images', uploadedImage[1]);
    const contentType = uploadedImage[1].endsWith('.png')
      ? 'image/png'
      : uploadedImage[1].endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    fs.readFile(file, (error, image) => {
      if (error) {
        sendJson(response, 404, { error: 'Photo introuvable.' });
        return;
      }
      response.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff'
      });
      response.end(image);
    });
    return;
  }

  sendJson(response, 404, { error: 'Page introuvable.' });
});

server.listen(port, process.env.HOST || '0.0.0.0', () => {
  console.log(`Défi Push-ups disponible sur le port ${port}`);
});
