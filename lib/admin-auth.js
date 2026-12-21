const crypto = require('node:crypto');

const cookieName = 'defi_admin';
const sessionDuration = 8 * 60 * 60;

function sessionSecret() {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD;
}

function signature(timestamp) {
  return crypto.createHmac('sha256', sessionSecret()).update(timestamp).digest('base64url');
}

function safeEqual(first, second) {
  const firstHash = crypto.createHash('sha256').update(first).digest();
  const secondHash = crypto.createHash('sha256').update(second).digest();
  return crypto.timingSafeEqual(firstHash, secondHash);
}

function getCookie(request) {
  const cookieHeader = request.headers.cookie || '';
  const cookie = cookieHeader.split(';').map(part => part.trim())
    .find(part => part.startsWith(`${cookieName}=`));
  return cookie ? cookie.slice(cookieName.length + 1) : '';
}

function isAuthenticated(request) {
  const password = process.env.ADMIN_PASSWORD;
  const secret = sessionSecret();
  if (!password || !secret) return false;
  const [timestamp, suppliedSignature] = getCookie(request).split('.');
  if (!timestamp || !suppliedSignature) return false;
  const issuedAt = Number(timestamp);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(issuedAt) || issuedAt > now || now - issuedAt > sessionDuration) return false;
  return safeEqual(suppliedSignature, signature(timestamp));
}

function setSession(response, request) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const secure = request.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  response.setHeader(
    'Set-Cookie',
    `${cookieName}=${timestamp}.${signature(timestamp)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionDuration}${secure}`
  );
}

function clearSession(response, request) {
  const secure = request.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  response.setHeader(
    'Set-Cookie',
    `${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`
  );
}

module.exports = { isAuthenticated, setSession, clearSession, safeEqual };
