import { createApp } from './app.js';
import { openDb } from './db.js';

const port = process.env.PORT || 3000;

createApp(openDb()).listen(port, (err) => {
  if (err) {
    console.error(
      err.code === 'EADDRINUSE'
        ? `Port ${port} is already used by another program. Close it, or set PORT to another number (see the README).`
        : `The quiz could not start: ${err.message}`
    );
    process.exit(1);
  }
  console.log(`Quiz running on http://localhost:${port}`);
});
