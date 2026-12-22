import { Router } from 'express';
import { QUIZ_LENGTH } from '../helpers.js';

export function homeRoutes(db) {
  const router = Router();
  const categories = db.prepare(`
    SELECT c.id, c.slug, c.name, c.description, c.seconds, COUNT(q.id) AS questions
    FROM categories c LEFT JOIN questions q ON q.category_id = c.id AND q.archived = 0
    GROUP BY c.id ORDER BY c.name`);

  router.get('/', (req, res) => {
    res.render('home', { title: 'Pick a quiz', categories: categories.all(), quizLength: QUIZ_LENGTH });
  });
  return router;
}
