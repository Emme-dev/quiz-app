import { openDb } from '../src/db.js';

const email = (process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Give the email of an account, for example: npm run make-admin -- you@example.com');
  process.exit(1);
}

const { changes } = openDb().prepare('UPDATE users SET is_admin = 1 WHERE email = ?').run(email);
if (changes) {
  console.log(`${email} is now an admin. Reload the page to see the Admin link.`);
} else {
  console.error(`No account uses ${email}. Sign up in the app first, then run this again.`);
  process.exitCode = 1;
}
