import assert from 'node:assert/strict';
import test from 'node:test';
import { startApp } from './helpers.js';

// Adds a finished attempt straight into the database, so tests can set exact scores and times.
function finished(db, email, slug, score, timeMs, finishedAt = Date.now()) {
  const userId = db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
  const category = db.prepare('SELECT id, seconds FROM categories WHERE slug = ?').get(slug);
  return db.prepare(`
    INSERT INTO attempts (user_id, category_id, seconds, total, score, time_ms, started_at, finished_at)
    VALUES (?, ?, ?, 10, ?, ?, ?, ?)`)
    .run(userId, category.id, category.seconds, score, timeMs, finishedAt - timeMs, finishedAt).lastInsertRowid;
}

test('my scores needs a login', async (t) => {
  const { visitor } = await startApp(t);
  const res = await visitor().get('/history');
  assert.equal(res.status, 302);
  assert.equal(res.location, '/login?next=%2Fhistory');
});

test('my scores lists only my finished quizzes, newest first, with best and average', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register('ada@example.com');
  await visitor().register('bola@example.com', 'Bola');

  finished(db, 'ada@example.com', 'science', 6, 90000, Date.now() - 60000);
  const newest = finished(db, 'ada@example.com', 'science', 8, 80000);
  finished(db, 'bola@example.com', 'science', 10, 50000);
  await ada.post('/quiz/javascript'); // started but not finished

  const page = await ada.get('/history');
  assert.equal(page.status, 200);
  assert.match(page.body, /80%<\/p>/);
  assert.match(page.body, /average 70% · played 2 times/);
  const rows = page.body.match(/\/attempts\/(\d+)\/result/g);
  assert.equal(rows.length, 2);
  assert.equal(rows[0], `/attempts/${newest}/result`);
  assert.doesNotMatch(page.body, /JavaScript/);
});

test('the leaderboard shows each player once, best score first, faster time breaking ties', async (t) => {
  const { db, visitor } = await startApp(t);
  for (const [email, name] of [['ada@example.com', 'Ada'], ['bola@example.com', 'Bola'], ['chidi@example.com', 'Chidi']]) {
    await visitor().register(email, name);
  }
  finished(db, 'ada@example.com', 'science', 7, 60000);
  finished(db, 'ada@example.com', 'science', 9, 70000);
  finished(db, 'bola@example.com', 'science', 9, 50000);
  finished(db, 'chidi@example.com', 'science', 10, 120000);
  finished(db, 'chidi@example.com', 'web', 3, 40000);

  const page = await visitor().get('/leaderboard?category=science');
  assert.equal(page.status, 200);
  const names = [...page.body.matchAll(/<td>(\d+)<\/td>\s*<td>(\w+)/g)].map((m) => m[2]);
  assert.deepEqual(names, ['Chidi', 'Bola', 'Ada']);
  assert.match(page.body, /<td>Ada<\/td>\s*<td>9\/10<\/td>/);
});

test('the leaderboard marks your own row', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  finished(db, 'ada@example.com', 'web', 5, 60000);
  const page = await ada.get('/leaderboard?category=web');
  assert.match(page.body, /class="me"/);
  assert.match(page.body, /Ada \(you\)/);
});

test('an empty or unknown category still shows a page', async (t) => {
  const { visitor } = await startApp(t);
  const empty = await visitor().get('/leaderboard?category=web');
  assert.match(empty.body, /Nobody has finished this quiz yet/);
  const unknown = await visitor().get('/leaderboard?category=cooking');
  assert.equal(unknown.status, 200);
});
