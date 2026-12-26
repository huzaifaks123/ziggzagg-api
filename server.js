import {createApp} from './app.js';
import { readFileSync } from 'node:fs';

async function mysqlStore() {
  const {DB_PASSWORD:password} = process.env;
  if (!password) throw Error('Set DB_PASSWORD or use npm run demo');
  const {createPool} = await import('mysql2/promise');
const keyPath = process.env.DB_PUBLIC_KEY_PATH;
const serverPublicKey = keyPath
  ? readFileSync(keyPath, 'utf8')
  : undefined;
  const pool = createPool({
  host: '127.0.0.1',
  user: 'zz_api',
  password,
  database: 'zz_lab',
  serverPublicKey,
  connectionLimit: 1,
  maxIdle: 0,
  idleTimeout: 30000,
  queueLimit: 5,
  connectTimeout: 3000,
  charset: 'utf8mb4'
});
  return {
    mode:'mysql',
    ready: () => pool.query('SELECT id FROM tickets LIMIT 1'),
    save: ({id,email,subject,message}) => pool.execute(
      'INSERT INTO tickets (id,email,subject,message) VALUES (?,?,?,?)',
      [id,email,subject,message]),
    close: () => pool.end()
  };
}

const tickets = [];
const store = process.argv.includes('--demo') ? {
  mode:'demo', ready() {}, save(ticket) {
    if (tickets.length === 50) tickets.shift();
    tickets.push(ticket);
  }
} : await mysqlStore();
const server = createApp(store);
server.listen(3000,'127.0.0.1', () => console.log(store.mode, 'http://127.0.0.1:3000'));
for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => {
  server.close(() => store.close?.());
});
