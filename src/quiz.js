import { randomInt } from 'node:crypto';
import { transaction } from './db.js';
import { httpError, QUIZ_LENGTH } from './helpers.js';

// An answer that arrives this soon after the timer ends still counts, to allow for a slow network.
export const GRACE_MS = 3000;

// Fisher-Yates shuffle: every order is equally likely.
export function shuffle(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function quizzes(db) {
  const pick = db.prepare(`
    SELECT id, text, choices, answer, explanation FROM questions
    WHERE category_id = ? AND archived = 0 ORDER BY random() LIMIT ?`);
  const addAttempt = db.prepare(
    'INSERT INTO attempts (user_id, category_id, seconds, total, started_at) VALUES (?, ?, ?, ?, ?)'
  );
  const addQuestion = db.prepare(`
    INSERT INTO attempt_questions (attempt_id, position, question_id, text, choices, answer, explanation)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const find = db.prepare(`
    SELECT a.*, c.name AS category, c.slug FROM attempts a
    JOIN categories c ON c.id = a.category_id WHERE a.id = ?`);
  const next = db.prepare(`
    SELECT * FROM attempt_questions WHERE attempt_id = ? AND answered_at IS NULL
    ORDER BY position LIMIT 1`);
  const markShown = db.prepare('UPDATE attempt_questions SET shown_at = ? WHERE attempt_id = ? AND position = ?');
  const record = db.prepare(`
    UPDATE attempt_questions SET answered_at = ?, chosen = ?
    WHERE attempt_id = ? AND position = ? AND answered_at IS NULL`);
  const tally = db.prepare(`
    SELECT COUNT(*) FILTER (WHERE answered_at IS NULL) AS left,
           COUNT(*) FILTER (WHERE chosen = answer) AS score,
           SUM(answered_at - shown_at) AS time_ms
    FROM attempt_questions WHERE attempt_id = ?`);
  const finish = db.prepare(
    'UPDATE attempts SET score = ?, time_ms = ?, finished_at = ? WHERE id = ? AND finished_at IS NULL'
  );
  const all = db.prepare('SELECT * FROM attempt_questions WHERE attempt_id = ? ORDER BY position');

  function finishIfDone(attempt) {
    const { left, score, time_ms } = tally.get(attempt.id);
    if (left > 0) return false;
    finish.run(score, time_ms, Date.now(), attempt.id);
    return true;
  }

  // The first unanswered question. Its clock starts the first time it is shown, and reloading
  // the page does not restart it. Questions whose time ran out while the player was away
  // are counted as missed.
  function current(attempt) {
    const now = Date.now();
    for (;;) {
      const q = next.get(attempt.id);
      if (!q) {
        finishIfDone(attempt);
        return null;
      }
      if (q.shown_at === null) {
        markShown.run(now, attempt.id, q.position);
        q.shown_at = now;
      }
      const deadline = q.shown_at + attempt.seconds * 1000;
      if (now <= deadline + GRACE_MS) {
        return { ...q, choices: JSON.parse(q.choices), remainingMs: Math.max(0, deadline - now) };
      }
      record.run(deadline, null, attempt.id, q.position);
    }
  }

  return {
    start(userId, category) {
      return transaction(db, () => {
        const picked = pick.all(category.id, QUIZ_LENGTH);
        if (!picked.length) throw httpError(404, 'This quiz has no questions yet.');
        const attemptId = addAttempt.run(userId, category.id, category.seconds, picked.length, Date.now()).lastInsertRowid;
        picked.forEach((q, i) => {
          const original = JSON.parse(q.choices);
          const order = shuffle([0, 1, 2, 3]);
          const choices = order.map((k) => original[k]);
          addQuestion.run(attemptId, i + 1, q.id, q.text, JSON.stringify(choices), order.indexOf(q.answer), q.explanation);
        });
        return attemptId;
      });
    },

    // Players can only open their own attempts. Anyone else gets "not found".
    load(attemptId, userId) {
      const attempt = find.get(attemptId);
      if (!attempt || attempt.user_id !== userId) throw httpError(404, 'We could not find that quiz.');
      return attempt;
    },

    current: (attempt) => transaction(db, () => current(attempt)),

    // Saves an answer for the question on screen. A form for any other question, from a
    // double click or the back button, is ignored, so an answer can never be changed.
    answer(attempt, position, choice) {
      return transaction(db, () => {
        const q = current(attempt);
        if (!q || q.position !== position) return false;
        const chosen = Number.isInteger(choice) && choice >= 0 && choice < q.choices.length ? choice : null;
        record.run(Date.now(), chosen, attempt.id, position);
        finishIfDone(attempt);
        return true;
      });
    },

    review(attempt) {
      return all.all(attempt.id).map((q) => ({ ...q, choices: JSON.parse(q.choices) }));
    }
  };
}
