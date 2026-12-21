const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PORT) || 3000;
const dataDirectory = path.join(__dirname, 'data');
const dataFile = path.join(dataDirectory, 'pushups.json');
const page = path.join(__dirname, 'public', 'index.html');

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(value));
}

function readEntries() {
  try {
    const entries = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    if (!Array.isArray(entries)) throw new Error('Invalid push-up data');
    return entries;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function saveEntries(entries) {
  fs.mkdirSync(dataDirectory, { recursive: true });
  const temporaryFile = `${dataFile}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryFile, JSON.stringify(entries));
  fs.renameSync(temporaryFile, dataFile);
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');

  if (url.pathname === '/api/pushups' && request.method === 'GET') {
    try {
      sendJson(response, 200, readEntries());
    } catch {
      sendJson(response, 500, { error: 'Impossible de lire les inscriptions.' });
    }
    return;
  }

  if (url.pathname === '/api/pushups' && request.method === 'POST') {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', chunk => {
      body += chunk;
      if (body.length > 16_384) {
        sendJson(response, 413, { error: 'La demande est trop volumineuse.' });
        request.destroy();
      }
    });
    request.on('end', () => {
      if (response.writableEnded) return;
      let submission;
      try {
        submission = JSON.parse(body);
      } catch {
        sendJson(response, 400, { error: 'La demande est invalide.' });
        return;
      }

      if (!submission || typeof submission !== 'object' || Array.isArray(submission)) {
        sendJson(response, 400, { error: 'La demande est invalide.' });
        return;
      }

      const name = typeof submission.name === 'string' ? submission.name.trim() : '';
      const count = submission.count;
      if (!name || name.length > 80 || !Number.isSafeInteger(count) || count < 1) {
        sendJson(response, 400, { error: 'Indiquez un nom et un nombre valide de push-ups.' });
        return;
      }

      try {
        const entries = readEntries();
        entries.push({ name, count });
        saveEntries(entries);
        sendJson(response, 201, { name, count });
      } catch {
        sendJson(response, 500, { error: 'Impossible d’enregistrer cette inscription.' });
      }
    });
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
