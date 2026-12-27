const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

module.exports = async (app, db) => {
  const { JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!JWT_SECRET) throw new Error('JWT_SECRET is missing');
  await db.query(`create table if not exists users(id serial primary key, email text unique not null,
    name text not null, password_hash text not null, role text not null default 'fan');
    alter table users enable row level security;`);

  // the admin is created from server settings, never from signup
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    await db.query(`insert into users(email,name,password_hash,role) values($1,'Admin',$2,'admin')
      on conflict(email) do update set password_hash=$2, role='admin'`,
      [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)]);
  }

  const reply = (res, u) => {
    const user = { id: u.id, email: u.email, name: u.name, role: u.role };
    res.json({ token: jwt.sign(user, JWT_SECRET, { expiresIn: '7d' }), user });
  };

  app.post('/api/auth/signup', async (req, res) => {
    const { email, password, name } = req.body || {};
    if (![email, password, name].every(v => typeof v === 'string' && v.trim()) || password.length < 8)
      return res.status(400).json({ error: 'Name, email and 8+ character password required' });
    const r = await db.query(`insert into users(email,name,password_hash) values($1,$2,$3)
      on conflict(email) do nothing returning *`,
      [email.trim().toLowerCase(), name.trim(), await bcrypt.hash(password, 10)]);
    if (!r.rows[0]) return res.status(409).json({ error: 'Email already registered' });
    reply(res, r.rows[0]);
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string')
      return res.status(400).json({ error: 'Email and password required' });
    const u = (await db.query('select * from users where email=$1', [email.trim().toLowerCase()])).rows[0];
    if (!u || !await bcrypt.compare(password, u.password_hash))
      return res.status(401).json({ error: 'Wrong email or password' });
    reply(res, u);
  });

  // used by protected routes
  return role => (req, res, next) => {
    try {
      req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), JWT_SECRET);
    } catch { return res.status(401).json({ error: 'Login required' }); }
    if (role && req.user.role !== role) return res.status(403).json({ error: 'Not allowed' });
    next();
  };
};