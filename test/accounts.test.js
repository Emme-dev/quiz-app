import assert from 'node:assert/strict';
import test from 'node:test';
import { startApp } from './helpers.js';

test('signing up logs you in and stores only a hash of the password', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  const res = await ada.register();
  assert.equal(res.status, 302);
  const home = await ada.get('/');
  assert.match(home.body, /Hi, Ada/);
  assert.match(home.body, /Welcome, Ada!/);

  const row = db.prepare('SELECT password_hash FROM users WHERE email = ?').get('ada@example.com');
  assert.doesNotMatch(row.password_hash, /correct horse/);
});

test('the same email cannot sign up twice, whatever its case', async (t) => {
  const { visitor } = await startApp(t);
  await visitor().register('ada@example.com');
  const again = await visitor().register('ADA@example.com');
  assert.equal(again.status, 400);
  assert.match(again.body, /already an account/);
});

test('log in, log out and wrong passwords', async (t) => {
  const { visitor } = await startApp(t);
  await visitor().register();

  const wrong = await visitor().post('/login', { email: 'ada@example.com', password: 'not it at all' });
  assert.equal(wrong.status, 400);
  assert.match(wrong.body, /do not match/);

  const ada = visitor();
  const ok = await ada.post('/login', { email: 'ada@example.com', password: 'correct horse' });
  assert.equal(ok.status, 302);
  assert.match((await ada.get('/')).body, /Hi, Ada/);

  await ada.post('/logout');
  assert.doesNotMatch((await ada.get('/')).body, /Hi, Ada/);
});

test('repeated wrong passwords are blocked', async (t) => {
  const { visitor } = await startApp(t);
  await visitor().register();
  const guesser = visitor();
  for (let i = 0; i < 8; i++) await guesser.post('/login', { email: 'ada@example.com', password: `guess ${i}` });
  const blocked = await guesser.post('/login', { email: 'ada@example.com', password: 'correct horse' });
  assert.equal(blocked.status, 429);
});

test('login only redirects to pages inside the site', async (t) => {
  const { visitor } = await startApp(t);
  await visitor().register();
  const inside = await visitor().post('/login', { email: 'ada@example.com', password: 'correct horse', next: '/somewhere' });
  assert.equal(inside.location, '/somewhere');
  const outside = await visitor().post('/login', { email: 'ada@example.com', password: 'correct horse', next: '//evil.example' });
  assert.equal(outside.location, '/');
});

test('forms without the token are refused', async (t) => {
  const { visitor } = await startApp(t);
  const res = await visitor().request('/register', {
    method: 'POST',
    body: new URLSearchParams({ name: 'Ada', email: 'ada@example.com', password: 'correct horse' })
  });
  assert.equal(res.status, 403);
});

test('names are shown as text, not run as HTML', async (t) => {
  const { visitor } = await startApp(t);
  const sneaky = visitor();
  await sneaky.register('x@example.com', '<script>alert(1)</script>');
  const home = await sneaky.get('/');
  assert.doesNotMatch(home.body, /<script>alert/);
  assert.match(home.body, /&lt;script&gt;/);
});
