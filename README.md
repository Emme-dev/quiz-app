# Quiz Time

A timed quiz app. Pick a category, answer up to 10 multiple-choice questions before each timer runs out, then review every answer with the right one and a short explanation. Scores are saved, and the best ones go on a leaderboard. Admins can add and edit questions and categories.

![The quiz home page](docs/home.png)

## Run it

You need Node.js 22.13 or newer. The database is a SQLite file, so there is nothing else to install.

```bash
npm install
npm run seed
npm start
```

Open http://localhost:3000. `npm run seed` adds 48 questions in four categories.

If port 3000 is already in use, pick another one:

```bash
# Windows PowerShell
$env:PORT=5000; npm start

# Mac, Linux or Git Bash
PORT=5000 npm start
```

To use the admin page, create an account in the app, then run:

```bash
npm run make-admin -- you@example.com
```

Run the tests with `npm test`.

## How it works

- **Express** handles the pages and **EJS** builds the HTML on the server. The only browser script is the countdown.
- **SQLite** stores everything, through the module built into Node.
- **The server keeps the time.** It records when each question is first shown, and an answer that arrives too late counts as missed. The countdown in the browser is only a display, so changing the page's script or the computer's clock does not give extra time. Reloading the page does not restart the timer either.
- **Choices are shuffled for each attempt** with a Fisher-Yates shuffle, so the right answer is not always in the same place.
- **Each attempt keeps its own copy of its questions**, so editing a question later never changes old results. For the same reason, questions are hidden rather than deleted.
- **One answer per question.** The form says which question it answers, and anything that is not the question on screen is ignored. Double clicks and the back button cannot change an answer.
- **The leaderboard** takes each player's best attempt in a category and ranks those. On equal scores, the faster player wins.
- Passwords are hashed with scrypt, session tokens are hashed in the database, every form has a CSRF token, and repeated wrong passwords are slowed down.

## Pages

| Page | What it does |
|---|---|
| `/` | Categories, with the number of questions and the time per question |
| `/attempts/:id` | The current question and its countdown |
| `/attempts/:id/result` | Score, time taken, and a review of every answer |
| `/history` | Your best and average score per category, and your recent quizzes |
| `/leaderboard` | The top 10 players in each category |
| `/admin` | Add, edit, hide and show questions, and add categories |

## Settings

| Variable | Default | Use |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `DB_FILE` | `data/quiz.db` | Where the database lives |
| `NODE_ENV` | | Set to `production` behind HTTPS so cookies are marked secure |

## Limits

There are no password resets or emails. Categories can be added but not renamed or removed from the admin page. Every question has exactly four choices.
