import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { seed } from '../src/seed-data.js';

// Starts the app on a free port with a fresh database in memory.
export async function startApp(t) {
  const db = openDb(':memory:');
  seed(db);
  const server = createApp(db).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://localhost:${server.address().port}`;
  return { db, visitor: () => new Visitor(base) };
}

// Acts like a browser and keeps its cookie between requests.
class Visitor {
  cookie = '';
  constructor(base) { this.base = base; }

  async request(path, options = {}) {
    const res = await fetch(this.base + path, {
      redirect: 'manual', ...options, headers: { ...options.headers, cookie: this.cookie }
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    return { status: res.status, location: res.headers.get('location'), body: await res.text() };
  }
  get(path) { return this.request(path); }

  // Reads the form token from a page first, the way a real form would include it.
  async post(path, data = {}) {
    const page = await this.get('/login').then((r) => (r.status === 200 ? r : this.get('/')));
    const csrf = page.body.match(/name="csrf" value="(\w+)"/)[1];
    return this.request(path, { method: 'POST', body: new URLSearchParams({ csrf, ...data }) });
  }

  register(email = 'ada@example.com', name = 'Ada') {
    return this.post('/register', { name, email, password: 'correct horse' });
  }
}
