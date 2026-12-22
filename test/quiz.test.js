import assert from 'node:assert/strict';
import test from 'node:test';
import { shuffle } from '../src/quiz.js';
import { startApp } from './helpers.js';

async function startQuiz(player, slug = 'javascript') {
  const res = await player.post(`/quiz/${slug}`);
  assert.equal(res.status, 302);
  return Number(res.location.match(/^\/attempts\/(\d+)$/)[1]);
}

const shownPosition = (page) => Number(page.body.match(/name="position" value="(\d+)"/)[1]);
const rightAnswer = (db, attemptId, position) =>
  db.prepare('SELECT answer FROM attempt_questions WHERE attempt_id = ? AND position = ?').get(attemptId, position).answer;

test('visitors must log in before starting a quiz', async (t) => {
  const { visitor } = await startApp(t);
  const res = await visitor().post('/quiz/javascript');
  assert.equal(res.status, 302);
  assert.match(res.location, /^\/login/);
});

test('a full quiz: ten questions, a score and a review', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  const id = await startQuiz(ada);

  for (let n = 1; n <= 10; n++) {
    const page = await ada.get(`/attempts/${id}`);
    assert.equal(page.status, 200);
    assert.equal(shownPosition(page), n);
    assert.match(page.body, new RegExp(`Question ${n} of 10`));
    // Right on odd questions, wrong on even ones.
    const right = rightAnswer(db, id, n);
    const choice = n % 2 ? right : (right + 1) % 4;
    await ada.post(`/attempts/${id}/answer`, { position: n, choice });
  }

  const done = await ada.get(`/attempts/${id}`);
  assert.equal(done.location, `/attempts/${id}/result`);
  const result = await ada.get(done.location);
  assert.match(result.body, /You scored 5 out of 10/);
  assert.equal((result.body.match(/class="review-item right"/g) || []).length, 5);
  assert.equal((result.body.match(/class="review-item wrong"/g) || []).length, 5);
  assert.match(result.body, /Right answer:/);

  const attempt = db.prepare('SELECT score, total, finished_at FROM attempts WHERE id = ?').get(id);
  assert.equal(attempt.score, 5);
  assert.equal(attempt.total, 10);
  assert.ok(attempt.finished_at);
});

test('the result page waits until the quiz is finished', async (t) => {
  const { visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  const id = await startQuiz(ada);
  const early = await ada.get(`/attempts/${id}/result`);
  assert.equal(early.location, `/attempts/${id}`);
});

test('an answer sent after the timer ends counts as missed', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  const id = await startQuiz(ada);
  await ada.get(`/attempts/${id}`);
  // Pretend the question was shown a minute ago; JavaScript questions allow 30 seconds.
  db.prepare('UPDATE attempt_questions SET shown_at = shown_at - 60000 WHERE attempt_id = ? AND position = 1').run(id);
  await ada.post(`/attempts/${id}/answer`, { position: 1, choice: rightAnswer(db, id, 1) });

  const first = db.prepare('SELECT chosen, answered_at - shown_at AS took FROM attempt_questions WHERE attempt_id = ? AND position = 1').get(id);
  assert.equal(first.chosen, null);
  assert.equal(first.took, 30000);
  assert.equal(shownPosition(await ada.get(`/attempts/${id}`)), 2);
});

test('reloading the page does not restart the timer', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  const id = await startQuiz(ada);
  await ada.get(`/attempts/${id}`);
  const shown = () => db.prepare('SELECT shown_at FROM attempt_questions WHERE attempt_id = ? AND position = 1').get(id).shown_at;
  const before = shown();
  await new Promise((resolve) => setTimeout(resolve, 20));
  await ada.get(`/attempts/${id}`);
  assert.equal(shown(), before);
});

test('an answer cannot be changed by sending the form again', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  const id = await startQuiz(ada);
  await ada.get(`/attempts/${id}`);
  const right = rightAnswer(db, id, 1);
  await ada.post(`/attempts/${id}/answer`, { position: 1, choice: (right + 1) % 4 });
  await ada.post(`/attempts/${id}/answer`, { position: 1, choice: right });
  const row = db.prepare('SELECT chosen FROM attempt_questions WHERE attempt_id = ? AND position = 1').get(id);
  assert.equal(row.chosen, (right + 1) % 4);
  // The second form must not have been saved as the answer to question 2 either.
  const second = db.prepare('SELECT answered_at FROM attempt_questions WHERE attempt_id = ? AND position = 2').get(id);
  assert.equal(second.answered_at, null);
});

test('nobody can open or answer someone else\'s quiz', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register('ada@example.com');
  const id = await startQuiz(ada);
  const bola = visitor();
  await bola.register('bola@example.com', 'Bola');
  assert.equal((await bola.get(`/attempts/${id}`)).status, 404);
  assert.equal((await bola.get(`/attempts/${id}/result`)).status, 404);
  assert.equal((await bola.post(`/attempts/${id}/answer`, { position: 1, choice: 0 })).status, 404);
  const row = db.prepare('SELECT COUNT(*) AS n FROM attempt_questions WHERE attempt_id = ? AND answered_at IS NOT NULL').get(id);
  assert.equal(row.n, 0);
});

test('choices are shuffled, so the right answer is not always first', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  const id = await startQuiz(ada);
  const answers = db.prepare('SELECT DISTINCT answer FROM attempt_questions WHERE attempt_id = ?').all(id);
  assert.ok(answers.length > 1);
  assert.deepEqual(shuffle([1, 2, 3, 4]).sort(), [1, 2, 3, 4]);
});

test('editing a question later does not change past reviews', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  const id = await startQuiz(ada, 'web');
  const first = db.prepare('SELECT question_id, text FROM attempt_questions WHERE attempt_id = ? AND position = 1').get(id);
  db.prepare("UPDATE questions SET text = 'Changed later' WHERE id = ?").run(first.question_id);
  const page = await ada.get(`/attempts/${id}`);
  assert.doesNotMatch(page.body, /Changed later/);
});

test('choices that look like HTML are shown as text', async (t) => {
  const { db, visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  db.prepare("UPDATE questions SET archived = 1 WHERE text NOT LIKE 'Which tag links%'").run();
  const id = await startQuiz(ada, 'web');
  const page = await ada.get(`/attempts/${id}`);
  assert.match(page.body, /&lt;link&gt;/);
  assert.doesNotMatch(page.body, /<span><link>/);
});

test('an unknown category gives a 404', async (t) => {
  const { visitor } = await startApp(t);
  const ada = visitor();
  await ada.register();
  assert.equal((await ada.post('/quiz/cooking')).status, 404);
});
