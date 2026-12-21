const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { put } = require('@vercel/blob');
const auth = require('../lib/admin-auth');

const maximumImageSize = 2 * 1024 * 1024;
const allowedTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp']
]);

function sendJson(response, status, value) {
  response.status(status).setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.json(value);
}

function imageType(buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

module.exports = async function handler(request, response) {
  if (!auth.isAuthenticated(request)) {
    sendJson(response, 401, { error: 'Connexion administrateur requise.' });
    return;
  }
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    sendJson(response, 405, { error: 'Méthode non autorisée.' });
    return;
  }

  const { contentType, data } = request.body || {};
  const extension = allowedTypes.get(contentType);
  if (!extension || typeof data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    sendJson(response, 400, { error: 'Choisis une image JPG, PNG ou WebP valide.' });
    return;
  }
  if (data.length > Math.ceil(maximumImageSize / 3) * 4) {
    sendJson(response, 413, { error: 'La photo doit faire 2 Mo ou moins.' });
    return;
  }

  const buffer = Buffer.from(data, 'base64');
  if (buffer.length === 0 || buffer.length > maximumImageSize || buffer.toString('base64') !== data) {
    sendJson(response, 400, { error: 'Le fichier image est invalide ou trop volumineux.' });
    return;
  }
  if (imageType(buffer) !== contentType) {
    sendJson(response, 400, { error: 'Le format du fichier ne correspond pas à son type d’image.' });
    return;
  }

  const filename = `${randomUUID()}.${extension}`;
  try {
    if (process.env.VERCEL) {
      if (!process.env.BLOB_READ_WRITE_TOKEN) {
        sendJson(response, 503, { error: 'Le stockage Vercel Blob n’est pas configuré.' });
        return;
      }
      const blob = await put(filename, buffer, {
        access: 'public',
        addRandomSuffix: true,
        contentType
      });
      sendJson(response, 201, { url: blob.url });
      return;
    }

    const directory = path.join(__dirname, '..', 'data', 'challenge-images');
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, filename), buffer);
    sendJson(response, 201, { url: `/uploads/${filename}` });
  } catch {
    sendJson(response, 500, { error: 'Impossible d’enregistrer la photo.' });
  }
};
