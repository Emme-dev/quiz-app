import { Router } from 'express';
import { requireLogin } from '../auth.js';
import { httpError, toId } from '../helpers.js';
import { quizzes } from '../quiz.js';

export function quizRoutes(db) {
  const router = Router();
  const quiz = quizzes(db);
  const findCategory = db.prepare('SELECT id, seconds FROM categories WHERE slug = ?');

  router.post('/quiz/:slug', requireLogin, (req, res) => {
    const category = findCategory.get(req.params.slug);
    if (!category) throw httpError(404, 'We could not find that quiz.');
    const attemptId = quiz.start(req.user.id, category);
    res.redirect(`/attempts/${attemptId}`);
  });

  router.get('/attempts/:id', requireLogin, (req, res) => {
    const attempt = quiz.load(toId(req.params.id), req.user.id);
    const q = attempt.finished_at ? null : quiz.current(attempt);
    if (!q) return res.redirect(`/attempts/${attempt.id}/result`);
    res.render('question', { title: `Question ${q.position}`, attempt, q });
  });

  router.post('/attempts/:id/answer', requireLogin, (req, res) => {
    const attempt = quiz.load(toId(req.params.id), req.user.id);
    if (!attempt.finished_at) {
      const choice = req.body.choice === undefined ? null : Number(req.body.choice);
      quiz.answer(attempt, Number(req.body.position), choice);
    }
    res.redirect(`/attempts/${attempt.id}`);
  });

  router.get('/attempts/:id/result', requireLogin, (req, res) => {
    const attempt = quiz.load(toId(req.params.id), req.user.id);
    if (!attempt.finished_at) return res.redirect(`/attempts/${attempt.id}`);
    res.render('result', { title: 'Your result', attempt, questions: quiz.review(attempt) });
  });

  return router;
}
