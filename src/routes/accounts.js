import { Router } from 'express';
import { checkPassword, hashPassword, loginLimiter } from '../auth.js';
import { field } from '../helpers.js';

// After login, only go to a page on this site. "//evil.com" would leave it, so it is refused.
const safeNext = (value) => (typeof value === 'string' && /^\/(?![/\\])/.test(value) ? value : '/');
const passwordFrom = (body) => (typeof body.password === 'string' ? body.password : '');

export function accountRoutes(db) {
  const router = Router();
  const limiter = loginLimiter();
  const findByEmail = db.prepare('SELECT id, password_hash FROM users WHERE email = ?');
  const addUser = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)');

  const form = (res, view, title, { status = 200, errors = [], values = {}, next = '/' } = {}) =>
    res.status(status).render(view, { title, errors, values, next });

  router.get('/register', (req, res) => {
    if (req.user) return res.redirect('/');
    form(res, 'register', 'Create an account', { next: safeNext(req.query.next) });
  });

  router.post('/register', async (req, res) => {
    const name = field(req.body.name, 60);
    const email = field(req.body.email, 120).toLowerCase();
    const password = passwordFrom(req.body);
    const next = safeNext(req.body.next);

    const errors = [];
    if (!name) errors.push('Enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Enter a valid email address.');
    if (password.length < 8) errors.push('Use a password with at least 8 characters.');
    if (password.length > 200) errors.push('Use a password with at most 200 characters.');
    if (!errors.length && findByEmail.get(email)) errors.push('There is already an account with this email. Log in instead.');
    if (errors.length) return form(res, 'register', 'Create an account', { status: 400, errors, values: { name, email }, next });

    const hash = await hashPassword(password);
    let userId;
    try {
      userId = addUser.run(name, email, hash).lastInsertRowid;
    } catch (err) {
      // Two sign-ups with the same email at once: the UNIQUE rule lets only one through.
      if (!/UNIQUE/.test(err.message)) throw err;
      const errors = ['There is already an account with this email. Log in instead.'];
      return form(res, 'register', 'Create an account', { status: 400, errors, values: { name, email }, next });
    }
    req.logIn(userId);
    req.flash(`Welcome, ${name}! Pick a quiz to start.`);
    res.redirect(next);
  });

  router.get('/login', (req, res) => {
    if (req.user) return res.redirect('/');
    form(res, 'login', 'Log in', { next: safeNext(req.query.next) });
  });

  router.post('/login', async (req, res) => {
    const email = field(req.body.email, 120).toLowerCase();
    const password = passwordFrom(req.body);
    const next = safeNext(req.body.next);
    const key = `${req.ip}|${email}`;
    const fail = (status, message) => form(res, 'login', 'Log in', { status, errors: [message], values: { email }, next });

    if (limiter.blocked(key)) return fail(429, 'Too many wrong tries. Wait 15 minutes, then try again.');
    const user = findByEmail.get(email);
    // Hash anyway when the email is unknown, so the reply takes as long either way.
    const ok = user ? await checkPassword(password, user.password_hash) : (await hashPassword(password), false);
    if (!ok) {
      limiter.fail(key);
      return fail(400, 'That email and password do not match.');
    }
    limiter.clear(key);
    req.logIn(user.id);
    res.redirect(next);
  });

  router.post('/logout', (req, res) => {
    req.logOut();
    res.redirect('/');
  });

  return router;
}
