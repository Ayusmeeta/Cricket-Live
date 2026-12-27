const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const { Pool } = require('pg');

const db = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
db.on('error', console.error);
const app = express();
app.use(express.json());
app.use(express.static('public'));
app.get('/api/latest', (req, res) => res.json({ seq: recent.at(-1)?.seq || 0 }));
const clients = new Set();
let recent = []; // newest balls, oldest first

async function init() {
  await db.query(`create table if not exists matches(id text primary key, name text);
    create table if not exists balls(seq int primary key, data jsonb not null);
    alter table matches enable row level security;
    alter table balls enable row level security;
    insert into matches values('demo','Demo Match') on conflict do nothing;`);
  await load();
  app.locals.requireUser = await require('./auth')(app, db);
  require('./ask')(app, () => recent, app.locals.requireUser());
  app.locals.onBall = await require('./predictions')(app, db, () => recent, app.locals.requireUser());
  await require('./extras')(app, db, clients, () => recent, app.locals.requireUser);
}
}
async function load() {
  const r = await db.query('select data from balls order by seq desc limit 5000');
  recent = r.rows.map(x => x.data).reverse();
}

function nextBall() {
  const p = recent.at(-1);
  const fresh = !p || p.inningsOver;
  const innings = !p ? 1 : p.innings + (fresh ? 1 : 0);
  const s = fresh
    ? { runs: 0, wickets: 0, legal: 0, striker: 1, other: 2, target: p && innings % 2 === 0 ? p.score.runs + 1 : null }
    : { ...p.score };
  const roll = Math.random();
  const extraType = roll < 0.04 ? 'wide' : roll < 0.06 ? 'noball' : null;
  const wicket = !extraType && Math.random() < 0.05;
  const bat = wicket || extraType === 'wide' ? 0 : [0,0,0,1,1,1,1,2,4,6][Math.floor(Math.random()*10)];
  const extras = extraType ? 1 : 0;
  const ball = {
    type: 'ball', seq: p ? p.seq + 1 : 1, matchId: 'demo', innings,
    over: Math.floor(s.legal / 6) + 1, ball: s.legal % 6 + 1,
    batter: `Batter ${s.striker}`, bowler: `Bowler ${Math.floor(s.legal / 6) % 5 + 1}`,
    runs: bat, extras, extraType, wicket
  };
  s.runs += bat + extras;
  if (!extraType) s.legal++;
  if (bat % 2) [s.striker, s.other] = [s.other, s.striker];
  if (wicket) { s.wickets++; s.striker = s.wickets + 2; }
  if (!extraType && s.legal % 6 === 0) [s.striker, s.other] = [s.other, s.striker];
  ball.score = s;
  ball.overs = `${Math.floor(s.legal / 6)}.${s.legal % 6}`;
  ball.runRate = s.legal ? +(s.runs * 6 / s.legal).toFixed(2) : 0;
  ball.inningsOver = s.legal === 120 || s.wickets === 10 || (s.target !== null && s.runs >= s.target);
  return ball;
}

async function tick() {
  try {
    const ball = nextBall();
    await db.query('insert into balls values($1,$2)', [ball.seq, ball]); // save first
    recent.push(ball);
    app.locals.onBall?.(ball).catch(console.error);
    if (ball.seq % 1000 === 0) db.query('delete from balls where seq < $1', [ball.seq - 100000]).catch(console.error);
    if (recent.length > 5000) recent.shift();
    const msg = JSON.stringify(ball);
    for (const ws of clients) if (ws.readyState === 1) ws.send(msg);
  } catch (e) {
    console.error(e);
    await load().catch(console.error);
  }
  setTimeout(tick, 2500);
}

async function ballsSince(since) {
  let older = [];
  if (recent.length && since < recent[0].seq - 1) {
    const r = await db.query('select data from balls where seq > $1 and seq < $2 order by seq', [since, recent[0].seq]);
    older = r.rows.map(x => x.data);
  }
  const last = older.length ? older.at(-1).seq : since;
  return older.concat(recent.filter(b => b.seq > last));
}
const toSeq = v => { const n = Number(v); return Number.isInteger(n) && n > 0 && n < 2e9 ? n : 0; };

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api/matches', async (req, res) => res.json((await db.query('select * from matches')).rows));
app.get('/api/matches/:id/balls', async (req, res) => {
  if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
  res.json({ balls: await ballsSince(toSeq(req.query.since)) });
});

const server = http.createServer(app);
new WebSocketServer({ server, path: '/ws' }).on('connection', async (ws, req) => {
  ws.on('error', console.error);
  ws.on('close', () => clients.delete(ws));
  const q = new URL(req.url, 'http://x').searchParams;
  if (q.get('matchId') !== 'demo') return ws.close(1008, 'Unknown match');
  try {
    // replay, then join with no pause in between, so nothing is skipped
    for (const b of await ballsSince(toSeq(q.get('since')))) ws.send(JSON.stringify(b));
    if (ws.readyState === 1) clients.add(ws);
  } catch (e) { console.error(e); ws.close(1011); }
});

init().then(() => {
  server.listen(process.env.PORT || 3000, () => console.log('Running'));
  tick();
}).catch(e => { console.error(e); process.exit(1); });