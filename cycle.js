// Period tracker for one person (TRACKER_NAME, or the second of NAMES). Only they can edit it, and it
// stays private until they choose what the other person may see ('none' | 'basics' | 'full').
const DAY = 864e5;
const toN = s => Date.parse(s + 'T00:00:00Z') / DAY;
const toS = n => new Date(n * DAY).toISOString().slice(0, 10);
const validDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && toS(toN(v)) === v;
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const clampInt = (v, lo, hi, dflt) => (Number.isFinite(+v) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, Math.round(+v))) : dflt);

export const FEELINGS = ['cramps', 'headache', 'tired', 'bloated', 'tender', 'backache', 'spots', 'cravings', 'moody', 'sad', 'calm', 'happy', 'energetic'];
const SHARES = ['none', 'basics', 'full'];
const MAX_PERIOD = 15; // longest period we accept, in days
const OPEN_FOR = 10; // an unfinished period counts as "still going" for this many days

// Pure forecast: periods = [{ start, end|null }], oldest first.
export function forecast(periods, { cycle_len = 28, period_len = 5, today }) {
  const now = toN(today), ps = periods.map(p => ({ s: toN(p.start), e: p.end ? toN(p.end) : null }));
  const gaps = ps.slice(1).map((p, i) => p.s - ps[i].s).filter(g => g >= 15 && g <= 60).slice(-6); // longer gaps mean a period wasn't logged
  const lens = ps.filter(p => p.e !== null).map(p => p.e - p.s + 1).slice(-6);
  const cycle = gaps.length ? Math.round(mean(gaps)) : cycle_len, period = lens.length ? Math.round(mean(lens)) : period_len;
  const sd = gaps.length > 1 ? Math.sqrt(mean(gaps.map(g => (g - mean(gaps)) ** 2))) : 0;
  const margin = gaps.length >= 3 ? Math.min(7, Math.max(1, Math.round(sd))) : Math.max(3, Math.min(7, Math.round(sd)));
  const out = { cycle, period, margin, learned: gaps.length, shortest: gaps.length ? Math.min(...gaps) : null, longest: gaps.length ? Math.max(...gaps) : null };
  const last = ps.at(-1);
  if (!last) return { ...out, phase: 'empty', upcoming: [], fertile: [] };

  const day = now - last.s + 1, ongoing = last.e === null && day <= OPEN_FOR;
  const lastEnd = last.e ?? (ongoing ? Math.max(now, last.s + period - 1) : last.s + period - 1);
  const due = last.s + cycle, until = due - now, stale = day > cycle + 45;
  const upcoming = [], fertile = [];
  if (!stale) for (let k = 0, s = Math.max(due, now); k < 4; k++, s += cycle) {
    upcoming.push({ start: toS(s), end: toS(s + period - 1) });
  }
  // ovulation is usually about 14 days before the next period
  if (!stale) for (let k = 0; k < 4; k++) { const o = due + k * cycle - 14; if (o - 5 > last.s) fertile.push({ start: toS(o - 5), end: toS(o + 1), peak: toS(o) }); }
  const inFertile = fertile.some(f => now >= toN(f.start) && now <= toN(f.end));
  const phase = ongoing || (last.e !== null && now <= last.e) ? 'period' : stale ? 'stale' : until < 0 ? 'late' : until <= 5 ? 'soon' : inFertile ? 'fertile' : 'quiet';
  return { ...out, day, phase, ongoing, unfinished: last.e === null, lastStart: toS(last.s), lastEnd: toS(lastEnd), due: toS(due), until, from: toS(due - margin), to: toS(due + margin), upcoming, fertile };
}

export function mountCycle(app, db, auth, tracker) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cycle_profile (
      name TEXT PRIMARY KEY, share TEXT NOT NULL DEFAULT 'none',
      cycle_len INTEGER NOT NULL DEFAULT 28, period_len INTEGER NOT NULL DEFAULT 5, show_fertile INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS cycle_periods (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, start TEXT NOT NULL, end TEXT, UNIQUE(name, start)
    );
    CREATE TABLE IF NOT EXISTS cycle_days (
      name TEXT NOT NULL, date TEXT NOT NULL, flow INTEGER NOT NULL DEFAULT 0, feelings TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (name, date)
    );
  `);
  const profileOf = name => db.prepare('SELECT * FROM cycle_profile WHERE name = ?').get(name);
  const periodsOf = name => db.prepare('SELECT id, start, end FROM cycle_periods WHERE name = ? ORDER BY start').all(name);
  const daysOf = name => db.prepare('SELECT date, flow, feelings, note FROM cycle_days WHERE name = ? ORDER BY date').all(name).map(d => ({ ...d, feelings: JSON.parse(d.feelings) }));
  // Trust the phone's idea of "today" (time zones), but only within a day of ours.
  const todayFor = req => { const t = req.query.today, now = Math.floor(Date.now() / DAY); return validDay(t) && Math.abs(toN(t) - now) <= 1 ? t : toS(now); };

  function mine(name, today) {
    const p = profileOf(name); if (!p) return null;
    const periods = periodsOf(name), f = forecast(periods, { ...p, today });
    if (!p.show_fertile) { f.fertile = []; if (f.phase === 'fertile') f.phase = 'quiet'; }
    return { name, share: p.share, cycle_len: p.cycle_len, period_len: p.period_len, show_fertile: !!p.show_fertile, periods, days: daysOf(name), forecast: f };
  }
  // What the other person is allowed to see. Nothing at all unless it has been shared,
  // and written notes are never included.
  function shared(name, today) {
    const m = mine(name, today); if (!m || m.share === 'none') return null;
    if (m.share === 'full') return { name, share: 'full', periods: m.periods.map(({ start, end }) => ({ start, end })), days: m.days.map(({ note, ...d }) => d).filter(d => d.flow || d.feelings.length), forecast: m.forecast };
    const { phase, due, until, from, to, upcoming, lastStart, lastEnd, day } = m.forecast, on = phase === 'period';
    return { name, share: 'basics', forecast: { phase: phase === 'fertile' ? 'quiet' : phase, due, until, from, to, upcoming, ...(on ? { lastStart, lastEnd, day } : {}) } };
  }

  app.use('/api/cycle', auth, (req, res, next) => { res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' && req.user !== tracker) return res.status(403).json({ error: `Only ${tracker} can change this` });
    next();
  });
  const reply = (req, res) => {
    const today = todayFor(req), own = req.user === tracker;
    res.json({ tracker, mine: own ? mine(tracker, today) : null, partner: own ? null : shared(tracker, today) });
  };
  const bad = (res, error, code = 400) => res.status(code).json({ error });
  const owner = (req, res, next) => (profileOf(req.user) ? next() : bad(res, 'Set up your tracker first', 409));

  app.get('/api/cycle', reply);

  app.put('/api/cycle/profile', (req, res) => {
    const b = req.body || {}, cur = profileOf(req.user) || { share: 'none', cycle_len: 28, period_len: 5, show_fertile: 1 };
    if (b.share !== undefined && !SHARES.includes(b.share)) return bad(res, 'Pick who can see it');
    db.prepare(`INSERT INTO cycle_profile (name, share, cycle_len, period_len, show_fertile) VALUES (?,?,?,?,?)
      ON CONFLICT(name) DO UPDATE SET share = excluded.share, cycle_len = excluded.cycle_len, period_len = excluded.period_len, show_fertile = excluded.show_fertile`)
      .run(req.user, b.share ?? cur.share, clampInt(b.cycle_len, 15, 60, cur.cycle_len), clampInt(b.period_len, 1, MAX_PERIOD, cur.period_len), b.show_fertile === undefined ? cur.show_fertile : b.show_fertile ? 1 : 0);
    reply(req, res);
  });

  // Add a period, or change one (id in the path).
  const savePeriod = (req, res) => {
    const id = req.params.id ? Number(req.params.id) : null, today = todayFor(req), all = periodsOf(req.user);
    const cur = id ? all.find(p => p.id === id) : null; if (id && !cur) return bad(res, 'Not found', 404);
    const start = req.body?.start ?? cur?.start, end = (req.body?.end !== undefined ? req.body.end : cur?.end) || null;
    if (!validDay(start)) return bad(res, 'Pick the first day');
    if (start > today || (end && end > today)) return bad(res, "That date hasn't happened yet");
    if (end && (!validDay(end) || end < start)) return bad(res, 'The last day is before the first day');
    if (end && toN(end) - toN(start) >= MAX_PERIOD) return bad(res, `That's more than ${MAX_PERIOD} days. Check the dates?`);
    const others = all.filter(p => p.id !== id), prev = others.filter(p => p.start <= start).at(-1), next = others.find(p => p.start > start);
    const len = forecast(all, { ...profileOf(req.user), today }).period;
    if (prev && prev.start === start) return bad(res, 'That one is already saved');
    if (prev?.end && prev.end >= start) return bad(res, 'That overlaps another period');
    if (prev && !prev.end && toN(start) - toN(prev.start) < 10) return bad(res, "That's very close to the last one. Finish or edit that one first");
    if (next && (end ?? start) >= next.start) return bad(res, 'That overlaps another period');
    // only the latest period can be left open; older ones get their usual length
    const close = (s, limit) => toS(Math.min(toN(s) + len - 1, toN(limit) - 1));
    if (prev && !prev.end) db.prepare('UPDATE cycle_periods SET end = ? WHERE id = ?').run(close(prev.start, start), prev.id);
    const fin = end ?? (next ? close(start, next.start) : null);
    if (id) db.prepare('UPDATE cycle_periods SET start = ?, end = ? WHERE id = ? AND name = ?').run(start, fin, id, req.user);
    else db.prepare('INSERT INTO cycle_periods (name, start, end) VALUES (?,?,?)').run(req.user, start, fin);
    reply(req, res);
  };
  app.post('/api/cycle/periods', owner, savePeriod);
  app.patch('/api/cycle/periods/:id', owner, savePeriod);
  app.delete('/api/cycle/periods/:id', owner, (req, res) => {
    db.prepare('DELETE FROM cycle_periods WHERE id = ? AND name = ?').run(Number(req.params.id), req.user); reply(req, res);
  });

  app.put('/api/cycle/days/:date', owner, (req, res) => {
    const { date } = req.params, b = req.body || {};
    if (!validDay(date) || date > todayFor(req)) return bad(res, 'Pick today or an earlier day');
    const flow = clampInt(b.flow, 0, 3, 0), feelings = Array.isArray(b.feelings) ? FEELINGS.filter(f => b.feelings.includes(f)) : [], note = String(b.note ?? '').trim().slice(0, 1000);
    if (!flow && !feelings.length && !note) db.prepare('DELETE FROM cycle_days WHERE name = ? AND date = ?').run(req.user, date);
    else db.prepare('INSERT INTO cycle_days (name, date, flow, feelings, note) VALUES (?,?,?,?,?) ON CONFLICT(name, date) DO UPDATE SET flow = excluded.flow, feelings = excluded.feelings, note = excluded.note')
      .run(req.user, date, flow, JSON.stringify(feelings), note);
    reply(req, res);
  });

  // Erase everything you've logged.
  app.delete('/api/cycle', (req, res) => {
    for (const t of ['cycle_periods', 'cycle_days', 'cycle_profile']) db.prepare(`DELETE FROM ${t} WHERE name = ?`).run(req.user);
    reply(req, res);
  });
}
