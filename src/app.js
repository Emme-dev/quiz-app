import express from 'express';
import { fileURLToPath } from 'node:url';
import { checkCsrf, sessions } from './auth.js';
import { showDate, showTime } from './helpers.js';
import { accountRoutes } from './routes/accounts.js';
import { adminRoutes } from './routes/admin.js';
import { homeRoutes } from './routes/home.js';
import { quizRoutes } from './routes/quiz.js';
import { scoreRoutes } from './routes/scores.js';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.set('view engine', 'ejs');
  app.set('views', path('../views'));
  Object.assign(app.locals, { showDate, showTime });

  app.use(express.static(path('../public')));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));
  app.use(sessions(db), checkCsrf);

  app.use(homeRoutes(db));
  app.use(accountRoutes(db));
  app.use(quizRoutes(db));
  app.use(scoreRoutes(db));
  app.use('/admin', adminRoutes(db));

  app.use((req, res) => {
    res.status(404).render('error', { title: 'Not found', message: 'We could not find that page.' });
  });
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    const message = status < 500 && err.expose ? err.message : 'Something broke on our side. Please try again.';
    res.status(status).render('error', { title: 'Sorry', message });
  });
  return app;
}
