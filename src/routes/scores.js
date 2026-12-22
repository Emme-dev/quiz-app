import { Router } from 'express';
import { requireLogin } from '../auth.js';

export function scoreRoutes(db) {
  const router = Router();

  const summary = db.prepare(`
    SELECT c.name AS category, COUNT(*) AS played,
           MAX(a.score * 100 / a.total) AS best,
           ROUND(AVG(a.score * 100.0 / a.total)) AS average
    FROM attempts a JOIN categories c ON c.id = a.category_id
    WHERE a.user_id = ? AND a.finished_at IS NOT NULL
    GROUP BY c.id ORDER BY c.name`);
  const history = db.prepare(`
    SELECT a.id, a.score, a.total, a.time_ms, a.finished_at, c.name AS category
    FROM attempts a JOIN categories c ON c.id = a.category_id
    WHERE a.user_id = ? AND a.finished_at IS NOT NULL
    ORDER BY a.finished_at DESC LIMIT 50`);

  const categories = db.prepare('SELECT id, slug, name FROM categories ORDER BY name');
  // First pick each player's best attempt in the category, then rank those.
  // Ties go to the faster player, then to whoever got there first.
  const board = db.prepare(`
    SELECT user_id, name, score, total, time_ms, finished_at FROM (
      SELECT a.user_id, u.name, a.score, a.total, a.time_ms, a.finished_at,
             ROW_NUMBER() OVER (
               PARTITION BY a.user_id
               ORDER BY a.score * 1.0 / a.total DESC, a.time_ms, a.finished_at
             ) AS pick
      FROM attempts a JOIN users u ON u.id = a.user_id
      WHERE a.category_id = ? AND a.finished_at IS NOT NULL
    )
    WHERE pick = 1
    ORDER BY score * 1.0 / total DESC, time_ms, finished_at
    LIMIT 10`);

  router.get('/history', requireLogin, (req, res) => {
    res.render('history', {
      title: 'My scores',
      summary: summary.all(req.user.id),
      attempts: history.all(req.user.id)
    });
  });

  router.get('/leaderboard', (req, res) => {
    const all = categories.all();
    const current = all.find((c) => c.slug === req.query.category) || all[0];
    res.render('leaderboard', {
      title: 'Leaderboard',
      categories: all,
      current,
      rows: current ? board.all(current.id) : []
    });
  });

  return router;
}
