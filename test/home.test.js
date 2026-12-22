import assert from 'node:assert/strict';
import test from 'node:test';
import { openDb } from '../src/db.js';
import { seed } from '../src/seed-data.js';
import { startApp } from './helpers.js';

test('the home page lists every category with its question count and timer', async (t) => {
  const { visitor } = await startApp(t);
  const page = await visitor().get('/');
  assert.equal(page.status, 200);
  for (const name of ['JavaScript', 'Web basics', 'Science', 'Nigeria and Africa']) {
    assert.match(page.body, new RegExp(`<h2>${name}</h2>`));
  }
  assert.match(page.body, /10 questions · 30 seconds each/);
});

test('archived questions are not counted', async (t) => {
  const { db, visitor } = await startApp(t);
  db.prepare(`UPDATE questions SET archived = 1
    WHERE category_id = (SELECT id FROM categories WHERE slug = 'science')`).run();
  const page = await visitor().get('/');
  assert.match(page.body, /Science<\/h2>[\s\S]*?No questions yet/);
});

test('seeding twice adds nothing the second time', () => {
  const db = openDb(':memory:');
  assert.equal(seed(db), 48);
  assert.equal(seed(db), 0);
});

test('unknown pages give a 404', async (t) => {
  const { visitor } = await startApp(t);
  const page = await visitor().get('/nothing-here');
  assert.equal(page.status, 404);
  assert.match(page.body, /could not find that page/);
});
