import assert from 'node:assert/strict';
import test from 'node:test';
import { startApp } from './helpers.js';

async function admin(db, visitor) {
  const boss = visitor();
  await boss.register('boss@example.com', 'Boss');
  db.prepare('UPDATE users SET is_admin = 1 WHERE email = ?').run('boss@example.com');
  return boss;
}

const newQuestion = (db, overrides = {}) => ({
  category_id: db.prepare("SELECT id FROM categories WHERE slug = 'science'").get().id,
  text: 'What is the closest star to Earth?',
  choice0: 'Alpha Centauri',
  choice1: 'The Sun',
  choice2: 'Sirius',
  choice3: 'Polaris',
  answer: 1,
  explanation: 'The Sun is a star, about 150 million km away.',
  ...overrides
});

test('visitors and players cannot reach the admin pages', async (t) => {
  const { db, visitor } = await startApp(t);
  assert.match((await visitor().get('/admin/questions')).location, /^\/login/);

  const ada = visitor();
  await ada.register();
  assert.equal((await ada.get('/admin/questions')).status, 404);
  assert.equal((await ada.post('/admin/questions', newQuestion(db))).status, 404);
  assert.equal((await ada.post('/admin/categories', { name: 'Sneaky', seconds: 20 })).status, 404);
  assert.doesNotMatch((await ada.get('/')).body, /href="\/admin"/);
});

test('an admin can add a question, and bad forms are explained', async (t) => {
  const { db, visitor } = await startApp(t);
  const boss = await admin(db, visitor);
  assert.match((await boss.get('/')).body, /href="\/admin"/);

  const bad = await boss.post('/admin/questions', newQuestion(db, { choice3: '', text: 'Hi' }));
  assert.equal(bad.status, 400);
  assert.match(bad.body, /at least 5 characters/);
  assert.match(bad.body, /Fill in all four choices/);

  const same = await boss.post('/admin/questions', newQuestion(db, { choice2: 'the sun' }));
  assert.match(same.body, /Each choice must be different/);

  const ok = await boss.post('/admin/questions', newQuestion(db));
  assert.equal(ok.location, '/admin/questions');
  const row = db.prepare("SELECT choices, answer FROM questions WHERE text LIKE 'What is the closest star%'").get();
  assert.equal(JSON.parse(row.choices)[row.answer], 'The Sun');
  assert.match((await boss.get('/admin/questions?category=science')).body, /closest star to Earth/);
});

test('an admin can edit a question without changing old results', async (t) => {
  const { db, visitor } = await startApp(t);
  const boss = await admin(db, visitor);
  const started = await boss.post('/quiz/science');
  const attemptId = started.location.split('/').pop();
  const first = db.prepare('SELECT question_id, text FROM attempt_questions WHERE attempt_id = ? AND position = 1').get(attemptId);

  const form = await boss.get(`/admin/questions/${first.question_id}/edit`);
  assert.equal(form.status, 200);
  const res = await boss.post(`/admin/questions/${first.question_id}`, newQuestion(db, { text: 'A brand new wording?' }));
  assert.equal(res.status, 302);
  assert.equal(db.prepare('SELECT text FROM questions WHERE id = ?').get(first.question_id).text, 'A brand new wording?');
  const copy = db.prepare('SELECT text FROM attempt_questions WHERE attempt_id = ? AND position = 1').get(attemptId);
  assert.equal(copy.text, first.text);
});

test('hidden questions are never asked, and can be shown again', async (t) => {
  const { db, visitor } = await startApp(t);
  const boss = await admin(db, visitor);
  const ids = db.prepare("SELECT q.id FROM questions q JOIN categories c ON c.id = q.category_id WHERE c.slug = 'web'").all().map((r) => r.id);
  for (const id of ids.slice(0, 3)) await boss.post(`/admin/questions/${id}/archive`);

  for (let i = 0; i < 3; i++) {
    const attemptId = (await boss.post('/quiz/web')).location.split('/').pop();
    const asked = db.prepare('SELECT question_id FROM attempt_questions WHERE attempt_id = ?').all(attemptId).map((r) => r.question_id);
    assert.equal(asked.length, 9);
    for (const id of ids.slice(0, 3)) assert.ok(!asked.includes(id));
  }

  const back = await boss.post(`/admin/questions/${ids[0]}/archive`, { category: 'web' });
  assert.equal(back.location, '/admin/questions?category=web');
  assert.equal(db.prepare('SELECT archived FROM questions WHERE id = ?').get(ids[0]).archived, 0);
  const sneaky = await boss.post(`/admin/questions/${ids[1]}/archive`, { category: '//evil.example' });
  assert.equal(sneaky.location, '/admin/questions');
});

test('an admin can add a category, but not the same name twice', async (t) => {
  const { db, visitor } = await startApp(t);
  const boss = await admin(db, visitor);
  const ok = await boss.post('/admin/categories', { name: 'Football', description: 'Clubs and cups.', seconds: 15 });
  assert.equal(ok.location, '/admin/categories');
  assert.equal(db.prepare("SELECT seconds FROM categories WHERE slug = 'football'").get().seconds, 15);
  assert.match((await boss.get('/')).body, /Football<\/h2>[\s\S]*?No questions yet/);

  const again = await boss.post('/admin/categories', { name: 'FOOTBALL!', seconds: 15 });
  assert.equal(again.status, 400);
  assert.match(again.body, /already a category/);

  const slow = await boss.post('/admin/categories', { name: 'Chess', seconds: 600 });
  assert.match(slow.body, /from 5 to 120/);
});
