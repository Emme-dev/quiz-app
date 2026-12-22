import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { httpError } from './helpers.js';

const scryptAsync = promisify(scrypt);
const WEEK = 7 * 24 * 60 * 60 * 1000;
const newToken = () => randomBytes(32).toString('hex');
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// scrypt is slow on purpose, so guessing passwords from a stolen database takes a long time.
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function checkPassword(password, stored) {
  const [salt, key] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  return timingSafeEqual(key, await scryptAsync(password, salt, 64));
}

function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const [key, value] = part.trim().split('=');
    if (key === name) return value;
  }
}

// Every visitor gets a session row. It holds the form token, a one-time message and, after login, the user.
export function sessions(db) {
  const find = db.prepare(`
    SELECT s.id, s.csrf, s.flash, s.user_id, u.name, u.email, u.is_admin
    FROM sessions s LEFT JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?`);
  const create = db.prepare('INSERT INTO sessions (token_hash, csrf, expires_at) VALUES (?, ?, ?)');
  const clearOld = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  const signIn = db.prepare('UPDATE sessions SET token_hash = ?, csrf = ?, user_id = ?, expires_at = ? WHERE id = ?');
  const remove = db.prepare('DELETE FROM sessions WHERE id = ?');
  const setFlash = db.prepare('UPDATE sessions SET flash = ? WHERE id = ?');

  const setCookie = (res, token) =>
    res.cookie('sid', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: WEEK
    });

  return (req, res, next) => {
    const token = readCookie(req, 'sid');
    let session = token && find.get(hashToken(token), Date.now());
    if (!session) {
      const fresh = newToken();
      clearOld.run(Date.now());
      create.run(hashToken(fresh), newToken(), Date.now() + WEEK);
      session = find.get(hashToken(fresh), Date.now());
      setCookie(res, fresh);
    }

    req.session = session;
    req.user = session.user_id
      ? { id: session.user_id, name: session.name, email: session.email, isAdmin: session.is_admin === 1 }
      : null;

    // Logging in swaps the cookie for a new one, so a token someone saw before login is useless.
    req.logIn = (userId) => {
      const fresh = newToken();
      signIn.run(hashToken(fresh), newToken(), userId, Date.now() + WEEK, session.id);
      setCookie(res, fresh);
    };
    req.logOut = () => {
      remove.run(session.id);
      res.clearCookie('sid');
    };
    req.flash = (message) => setFlash.run(message, session.id);

    // A flash message is shown on the next page and then cleared.
    if (req.method === 'GET' && session.flash) {
      res.locals.flash = session.flash;
      setFlash.run(null, session.id);
    }
    res.locals.user = req.user;
    res.locals.csrf = session.csrf;
    next();
  };
}

// Every form sends the session's token. A page on another site cannot read it, so it cannot fake a form.
export function checkCsrf(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  if (req.body?.csrf !== req.session.csrf) {
    throw httpError(403, 'This page went out of date. Go back, refresh it and try again.');
  }
  next();
}

export function requireLogin(req, res, next) {
  if (req.user) return next();
  res.redirect('/login?next=' + encodeURIComponent(req.method === 'GET' ? req.originalUrl : '/'));
}

// Players get "not found" rather than "forbidden", so the admin pages stay hidden.
export function requireAdmin(req, res, next) {
  if (!req.user) return requireLogin(req, res, next);
  if (!req.user.isAdmin) throw httpError(404, 'We could not find that page.');
  next();
}

// Slows down password guessing: a few wrong tries per address and email, then a wait.
export function loginLimiter(limit = 8, windowMs = 15 * 60 * 1000) {
  const tries = new Map();
  const dropOld = () => {
    for (const [key, entry] of tries) if (entry.until <= Date.now()) tries.delete(key);
  };
  return {
    blocked(key) {
      dropOld();
      return (tries.get(key)?.count || 0) >= limit;
    },
    fail(key) {
      dropOld();
      const entry = tries.get(key) || { count: 0, until: Date.now() + windowMs };
      entry.count++;
      tries.set(key, entry);
    },
    clear: (key) => tries.delete(key)
  };
}
