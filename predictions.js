module.exports = async (app, db, getBalls, auth) => {
  await db.query(`create table if not exists predictions(
    user_id int references users(id), match_id text, innings int, over_no int,
    bucket text not null, points int,
    primary key(user_id, match_id, innings, over_no));
    alter table predictions enable row level security;`);
  const buckets = ['0-5', '6-10', '11+'];

  app.post('/api/matches/:id/predictions', auth, async (req, res) => {
    const { innings, over, bucket } = req.body || {};
    const last = getBalls().at(-1);
    if (req.params.id !== 'demo' || !last) return res.status(404).json({ error: 'Match not found' });
    // only the next over is open; a started over is locked
    const nextInnings = last.inningsOver ? last.innings + 1 : last.innings;
    const nextOver = last.inningsOver ? 1 : last.over + 1;
    if (!buckets.includes(bucket)) return res.status(400).json({ error: 'Invalid bucket' });
    if (innings !== nextInnings || over !== nextOver || over > 20)
      return res.status(409).json({ error: 'Predictions are open only for the next over' });
    const r = await db.query(`insert into predictions values($1,'demo',$2,$3,$4) on conflict do nothing`,
      [req.user.id, innings, over, bucket]);
    if (!r.rowCount) return res.status(409).json({ error: 'Already predicted this over' });
    res.status(201).json({ innings, over, bucket });
  });

  app.get('/api/matches/:id/leaderboard', async (req, res) => {
    const r = await db.query(`select u.name, coalesce(sum(p.points),0)::int as points
      from predictions p join users u on u.id = p.user_id
      where p.match_id = $1 group by u.id order by points desc limit 20`, [req.params.id]);
    res.json({ leaderboard: r.rows });
  });

  // called for every ball; scores the over once it has finished
  return async ball => {
    const overDone = !ball.extraType && ball.score.legal % 6 === 0;
    if (!overDone && !ball.inningsOver) return;
    const runs = getBalls().filter(b => b.innings === ball.innings && b.over === ball.over)
      .reduce((sum, b) => sum + b.runs + b.extras, 0);
    const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
    await db.query(`update predictions set points = case
        abs(array_position(array['0-5','6-10','11+'], bucket) - 1 - $3::int)
        when 0 then 10 when 1 then 3 else 0 end
      where match_id='demo' and innings=$1 and over_no=$2 and points is null`,
      [ball.innings, ball.over, actual]);
  };
};