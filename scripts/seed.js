import { openDb } from '../src/db.js';
import { seed } from '../src/seed-data.js';

const added = seed(openDb());
console.log(added ? `Added ${added} questions.` : 'The quiz already has questions, so nothing was added.');
