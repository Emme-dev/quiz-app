import { Router } from 'express';
import { requireAdmin } from '../auth.js';
import { field, httpError, toId } from '../helpers.js';

const slugify = (name) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function readQuestion(body, categories) {
  const values = {
    category_id: Number(body.category_id),
    text: field(body.text, 300),
    choices: [0, 1, 2, 3].map((i) => field(body[`choice${i}`], 120)),
    answer: Number(body.answer),
    explanation: field(body.explanation, 300)
  };
  const errors = [];
  if (!categories.some((c) => c.id === values.category_id)) errors.push('Pick a category.');
  if (values.text.length < 5) errors.push('Write the question (at least 5 characters).');
  if (values.choices.some((c) => !c)) errors.push('Fill in all four choices.');
  else if (new Set(values.choices.map((c) => c.toLowerCase())).size < 4) errors.push('Each choice must be different.');
  if (![0, 1, 2, 3].includes(values.answer)) errors.push('Mark which choice is right.');
  return { values, errors };
}

export function adminRoutes(db) {
  const router = Router();
  router.use(requireAdmin);

  const categories = db.prepare(`
    SELECT c.*, COUNT(q.id) FILTER (WHERE q.archived = 0) AS live, COUNT(q.id) FILTER (WHERE q.archived = 1) AS hidden
    FROM categories c LEFT JOIN questions q ON q.category_id = c.id
    GROUP BY c.id ORDER BY c.name`);
  const questions = db.prepare(`
    SELECT q.id, q.text, q.archived, c.name AS category FROM questions q
    JOIN categories c ON c.id = q.category_id
    WHERE ?1 IS NULL OR c.slug = ?1
    ORDER BY q.archived, c.name, q.id DESC`);
  const findQuestion = db.prepare('SELECT * FROM questions WHERE id = ?');
  const addQuestion = db.prepare(
    'INSERT INTO questions (category_id, text, choices, answer, explanation) VALUES (?, ?, ?, ?, ?)'
  );
  const saveQuestion = db.prepare(
    'UPDATE questions SET category_id = ?, text = ?, choices = ?, answer = ?, explanation = ? WHERE id = ?'
  );
  const toggleQuestion = db.prepare('UPDATE questions SET archived = 1 - archived WHERE id = ?');
  const addCategory = db.prepare('INSERT INTO categories (slug, name, description, seconds) VALUES (?, ?, ?, ?)');
  const slugTaken = db.prepare('SELECT 1 FROM categories WHERE slug = ?');

  const questionForm = (res, { status = 200, question = null, values, errors = [] }) =>
    res.status(status).render('admin/question-form', {
      title: question ? 'Edit question' : 'New question',
      question,
      values,
      errors,
      categories: categories.all()
    });

  router.get('/', (req, res) => res.redirect('/admin/questions'));

  router.get('/questions', (req, res) => {
    const filter = typeof req.query.category === 'string' && req.query.category ? req.query.category : null;
    res.render('admin/questions', {
      title: 'Questions',
      filter,
      categories: categories.all(),
      questions: questions.all(filter)
    });
  });

  router.get('/questions/new', (req, res) => {
    questionForm(res, { values: { category_id: 0, text: '', choices: ['', '', '', ''], answer: 0, explanation: '' } });
  });

  router.post('/questions', (req, res) => {
    const { values, errors } = readQuestion(req.body, categories.all());
    if (errors.length) return questionForm(res, { status: 400, values, errors });
    addQuestion.run(values.category_id, values.text, JSON.stringify(values.choices), values.answer, values.explanation);
    req.flash('Question added.');
    res.redirect('/admin/questions');
  });

  router.get('/questions/:id/edit', (req, res) => {
    const question = findQuestion.get(toId(req.params.id));
    if (!question) throw httpError(404, 'We could not find that question.');
    questionForm(res, { question, values: { ...question, choices: JSON.parse(question.choices) } });
  });

  // Past attempts keep their own copy of each question, so editing here never changes old results.
  router.post('/questions/:id', (req, res) => {
    const question = findQuestion.get(toId(req.params.id));
    if (!question) throw httpError(404, 'We could not find that question.');
    const { values, errors } = readQuestion(req.body, categories.all());
    if (errors.length) return questionForm(res, { status: 400, question, values, errors });
    saveQuestion.run(values.category_id, values.text, JSON.stringify(values.choices), values.answer, values.explanation, question.id);
    req.flash('Question saved.');
    res.redirect('/admin/questions');
  });

  // Questions are hidden rather than deleted, because past attempts still point to them.
  router.post('/questions/:id/archive', (req, res) => {
    const { changes } = toggleQuestion.run(toId(req.params.id));
    if (!changes) throw httpError(404, 'We could not find that question.');
    // Go back to the same filtered list. Only a plain slug is accepted, so this can't redirect off the site.
    const category = typeof req.body.category === 'string' && /^[a-z0-9-]+$/.test(req.body.category) ? req.body.category : '';
    res.redirect(category ? `/admin/questions?category=${category}` : '/admin/questions');
  });

  router.get('/categories', (req, res) => {
    res.render('admin/categories', { title: 'Categories', categories: categories.all(), values: { seconds: 30 }, errors: [] });
  });

  router.post('/categories', (req, res) => {
    const values = {
      name: field(req.body.name, 40),
      description: field(req.body.description, 120),
      seconds: Number(req.body.seconds)
    };
    const slug = slugify(values.name);
    const errors = [];
    if (!slug) errors.push('Give the category a name.');
    else if (slugTaken.get(slug)) errors.push('There is already a category with this name.');
    if (!Number.isInteger(values.seconds) || values.seconds < 5 || values.seconds > 120) {
      errors.push('Seconds per question must be a whole number from 5 to 120.');
    }
    if (errors.length) {
      return res.status(400).render('admin/categories', { title: 'Categories', categories: categories.all(), values, errors });
    }
    addCategory.run(slug, values.name, values.description, values.seconds);
    req.flash(`Category "${values.name}" added. Now add some questions to it.`);
    res.redirect('/admin/categories');
  });

  return router;
}
