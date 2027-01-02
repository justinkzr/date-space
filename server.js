import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { mountCycle } from './cycle.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------- config ----------
const PORT = process.env.PORT || 3000;
const PASSCODE = process.env.PASSCODE;
const SECRET = process.env.SESSION_SECRET;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const NAMES = (process.env.NAMES || 'Justin,Partner').split(',').map(s => s.trim()).filter(Boolean);
const TRACKER = NAMES.includes(process.env.TRACKER_NAME) ? process.env.TRACKER_NAME : NAMES[1] || NAMES[0]; // whose period tracker it is
const TITLE = process.env.SITE_TITLE || 'Our Little Space';

if (!PASSCODE || !SECRET) {
  console.error('Set PASSCODE and SESSION_SECRET environment variables.');
  process.exit(1);
}

const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------- database ----------
const db = new DatabaseSync(path.join(DATA_DIR, 'space.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS ideas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    notes TEXT DEFAULT '',
    category TEXT DEFAULT 'Other',
    cost INTEGER DEFAULT 1,
    link TEXT DEFAULT '',
    photo TEXT,
    status TEXT DEFAULT 'idea',
    fav INTEGER DEFAULT 0,
    added_by TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    idea_id INTEGER,
    added_by TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    photo TEXT NOT NULL,
    caption TEXT DEFAULT '',
    date TEXT,
    idea_id INTEGER,
    added_by TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS albums (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    date TEXT,
    notes TEXT DEFAULT '',
    idea_id INTEGER,
    cover INTEGER,
    added_by TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

// Migration: photos uploaded before albums existed get grouped into albums by caption + date.
if (!db.prepare('PRAGMA table_info(memories)').all().some(c => c.name === 'album_id')) {
  db.exec('ALTER TABLE memories ADD COLUMN album_id INTEGER');
}
{
  const loose = db.prepare('SELECT * FROM memories WHERE album_id IS NULL ORDER BY created_at').all();
  const groups = new Map();
  for (const m of loose) {
    const key = `${m.caption}|${m.date}|${m.idea_id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  const insA = db.prepare('INSERT INTO albums (title, date, idea_id, added_by) VALUES (?,?,?,?)');
  const setA = db.prepare('UPDATE memories SET album_id = ? WHERE id = ?');
  for (const ms of groups.values()) {
    const m = ms[0];
    const id = insA.run(m.caption || 'Memories', m.date, m.idea_id, m.added_by).lastInsertRowid;
    for (const x of ms) setA.run(id, x.id);
  }
}

// ---------- auth ----------
const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
const makeToken = name => `${Buffer.from(name).toString('base64url')}.${sign('user:' + name)}`;
function readToken(tok) {
  if (!tok || !tok.includes('.')) return null;
  const [b, sig] = tok.split('.');
  const name = Buffer.from(b, 'base64url').toString();
  const expected = sign('user:' + name);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  return NAMES.includes(name) ? name : null;
}
function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const ICS_TOKEN = sign('ics-feed').slice(0, 24);

const attempts = new Map(); // ip -> {n, until}
function rateLimited(ip) {
  const a = attempts.get(ip);
  return a && a.n >= 8 && Date.now() < a.until;
}
function noteFail(ip) {
  const a = attempts.get(ip) || { n: 0, until: 0 };
  a.n += 1;
  a.until = Date.now() + 15 * 60 * 1000;
  attempts.set(ip, a);
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/config', (req, res) => res.json({ names: NAMES, title: TITLE }));

app.post('/api/login', (req, res) => {
  const ip = req.ip;
  if (rateLimited(ip)) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes.' });
  const { passcode, name } = req.body || {};
  const a = Buffer.from(String(passcode || ''));
  const b = Buffer.from(PASSCODE);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!ok || !NAMES.includes(name)) {
    noteFail(ip);
    return res.status(401).json({ error: 'Wrong passcode' });
  }
  attempts.delete(ip);
  res.setHeader('Set-Cookie',
    `ds=${encodeURIComponent(makeToken(name))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 365}` +
    (req.secure ? '; Secure' : ''));
  res.json({ name });
});

app.post('/api/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'ds=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

// Calendar feed for phone calendars (secret URL, read-only)
app.get('/cal/:token.ics', (req, res) => {
  if (req.params.token !== ICS_TOKEN) return res.status(404).end();
  const rows = db.prepare('SELECT * FROM events ORDER BY date').all();
  const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//date-space//EN', `X-WR-CALNAME:${esc(TITLE)}`, 'CALSCALE:GREGORIAN'];
  for (const e of rows) {
    const d = e.date.replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:event-${e.id}@date-space`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`);
    if (e.time) {
      const t = e.time.replace(':', '') + '00';
      const [h, m] = e.time.split(':').map(Number);
      const end = `${String(Math.min(h + 2, 23)).padStart(2, '0')}${String(m).padStart(2, '0')}00`;
      lines.push(`DTSTART:${d}T${t}`, `DTEND:${d}T${end}`);
    } else {
      const next = new Date(e.date + 'T00:00:00Z');
      next.setUTCDate(next.getUTCDate() + 1);
      lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, '')}`);
    }
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  res.type('text/calendar').send(lines.join('\r\n'));
});

// Everything below needs a login
function auth(req, res, next) {
  const name = readToken(cookies(req).ds);
  if (!name) return res.status(401).json({ error: 'Not logged in' });
  req.user = name;
  next();
}

app.get('/api/me', auth, (req, res) => {
  res.json({ name: req.user, icsPath: `/cal/${ICS_TOKEN}.ics` });
});

// Shared settings (e.g. the date you got together), visible to both of you.
db.exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)');
const SETTING_KEYS = ['together_since', 'bday_0', 'bday_1'];
app.get('/api/settings', auth, (req, res) => {
  const out = {};
  for (const r of db.prepare('SELECT key, value FROM settings').all()) out[r.key] = r.value;
  res.json(out);
});
app.patch('/api/settings', auth, (req, res) => {
  const b = req.body || {};
  const up = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const k of SETTING_KEYS) {
    if (b[k] === undefined) continue;
    if (b[k] !== '' && !isDate(b[k])) return res.status(400).json({ error: 'Bad date' });
    up.run(k, String(b[k]));
  }
  res.json({ ok: true });
});

// ---------- love notes: little letters for each other ----------
db.exec(`CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_name TEXT NOT NULL,
  to_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  read_at TEXT
)`);
const otherName = me => NAMES.find(n => n !== me) || me;
app.get('/api/notes', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM notes WHERE from_name = ? OR to_name = ? ORDER BY id DESC LIMIT 200').all(req.user, req.user));
});
app.post('/api/notes', auth, (req, res) => {
  const body = String(req.body?.body ?? '').trim().slice(0, 1000);
  if (!body) return res.status(400).json({ error: 'Write something first 💌' });
  const id = db.prepare('INSERT INTO notes (from_name, to_name, body) VALUES (?, ?, ?)').run(req.user, otherName(req.user), body).lastInsertRowid;
  res.json(db.prepare('SELECT * FROM notes WHERE id = ?').get(id));
});
app.post('/api/notes/read', auth, (req, res) => {
  db.prepare("UPDATE notes SET read_at = datetime('now') WHERE to_name = ? AND read_at IS NULL").run(req.user);
  res.json({ ok: true });
});
app.delete('/api/notes/:id', auth, (req, res) => {
  const r = db.prepare('DELETE FROM notes WHERE id = ? AND from_name = ?').run(Number(req.params.id), req.user);
  if (!r.changes) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

// ---------- daily check: one small habit each, starts fresh every day ----------
// First of NAMES: sunblock. Second: 2L of water. Each ticks their own; the other can see it and send a reminder.
db.exec(`CREATE TABLE IF NOT EXISTS daily (
  name TEXT NOT NULL, date TEXT NOT NULL, done_at TEXT, nudged_at TEXT, PRIMARY KEY (name, date)
)`);
const NUDGE_GAP = 30 * 60 * 1000;
function localDay(req) { // the phone's own date, as long as it is within a day of ours
  const t = req.query.today, now = Date.now();
  return isDate(t) && Math.abs(Date.parse(t + 'T12:00:00Z') - now) < 36 * 36e5 ? t : new Date(now).toISOString().slice(0, 10);
}
const dailyOf = (name, day) => {
  const r = db.prepare('SELECT done_at, nudged_at FROM daily WHERE name = ? AND date = ?').get(name, day);
  return { name, habit: NAMES.indexOf(name), done: !!r?.done_at, nudged: r?.nudged_at || null, canNudge: !r?.done_at && !(r?.nudged_at && Date.now() - Date.parse(r.nudged_at) < NUDGE_GAP) };
};
const dailyReply = (req, res) => {
  const day = localDay(req), other = NAMES[1 - NAMES.indexOf(req.user)];
  res.json({ date: day, mine: dailyOf(req.user, day), partner: other ? dailyOf(other, day) : null });
};
app.get('/api/daily', auth, dailyReply);
app.put('/api/daily', auth, (req, res) => {
  db.prepare('INSERT INTO daily (name, date, done_at) VALUES (?,?,?) ON CONFLICT(name, date) DO UPDATE SET done_at = excluded.done_at')
    .run(req.user, localDay(req), req.body?.done ? new Date().toISOString() : null);
  dailyReply(req, res);
});
app.post('/api/daily/nudge', auth, (req, res) => {
  const day = localDay(req), other = NAMES[1 - NAMES.indexOf(req.user)];
  if (!other) return res.status(400).json({ error: 'Nobody to remind' });
  if (dailyOf(other, day).canNudge) db.prepare('INSERT INTO daily (name, date, nudged_at) VALUES (?,?,?) ON CONFLICT(name, date) DO UPDATE SET nudged_at = excluded.nudged_at').run(other, day, new Date().toISOString());
  dailyReply(req, res);
});

// ---------- period tracker ----------
mountCycle(app, db, auth, TRACKER);

// ---------- uploads ----------
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => {
      const ext = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/heic': '.heic' })[file.mimetype] || '.jpg';
      cb(null, crypto.randomBytes(12).toString('hex') + ext);
    }
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype))
});

app.get('/uploads/:file', auth, (req, res) => {
  const f = path.basename(req.params.file);
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.sendFile(path.join(UPLOAD_DIR, f), err => { if (err && !res.headersSent) res.status(404).end(); });
});

const removeFile = f => { if (f) fs.rm(path.join(UPLOAD_DIR, path.basename(f)), () => {}); };
const str = (v, max = 2000) => String(v ?? '').slice(0, max);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const isTime = v => v === '' || /^\d{2}:\d{2}$/.test(v || '');

// ---------- ideas ----------
app.get('/api/ideas', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM ideas ORDER BY fav DESC, created_at DESC').all());
});

app.post('/api/ideas', auth, upload.single('photo'), (req, res) => {
  const b = req.body;
  if (!str(b.title).trim()) return res.status(400).json({ error: 'Title needed' });
  const r = db.prepare(`INSERT INTO ideas (title, notes, category, cost, link, photo, added_by) VALUES (?,?,?,?,?,?,?)`)
    .run(str(b.title, 200).trim(), str(b.notes), str(b.category, 40) || 'Other', Math.min(Math.max(+b.cost || 1, 1), 3),
      str(b.link, 500), req.file?.filename ?? null, req.user);
  res.json(db.prepare('SELECT * FROM ideas WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/ideas/:id', auth, upload.single('photo'), (req, res) => {
  const cur = db.prepare('SELECT * FROM ideas WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Not found' });
  const b = req.body;
  const next = {
    title: b.title !== undefined ? str(b.title, 200).trim() || cur.title : cur.title,
    notes: b.notes !== undefined ? str(b.notes) : cur.notes,
    category: b.category !== undefined ? str(b.category, 40) : cur.category,
    cost: b.cost !== undefined ? Math.min(Math.max(+b.cost || 1, 1), 3) : cur.cost,
    link: b.link !== undefined ? str(b.link, 500) : cur.link,
    status: ['idea', 'planned', 'done'].includes(b.status) ? b.status : cur.status,
    fav: b.fav !== undefined ? (String(b.fav) === '1' || b.fav === true ? 1 : 0) : cur.fav,
    photo: cur.photo
  };
  if (req.file) { removeFile(cur.photo); next.photo = req.file.filename; }
  else if (b.removePhoto === '1') { removeFile(cur.photo); next.photo = null; }
  db.prepare(`UPDATE ideas SET title=?, notes=?, category=?, cost=?, link=?, status=?, fav=?, photo=? WHERE id=?`)
    .run(next.title, next.notes, next.category, next.cost, next.link, next.status, next.fav, next.photo, cur.id);
  res.json(db.prepare('SELECT * FROM ideas WHERE id = ?').get(cur.id));
});

app.delete('/api/ideas/:id', auth, (req, res) => {
  const cur = db.prepare('SELECT * FROM ideas WHERE id = ?').get(req.params.id);
  if (cur) {
    removeFile(cur.photo);
    db.prepare('DELETE FROM ideas WHERE id = ?').run(cur.id);
    db.prepare('UPDATE events SET idea_id = NULL WHERE idea_id = ?').run(cur.id);
    db.prepare('UPDATE memories SET idea_id = NULL WHERE idea_id = ?').run(cur.id);
    db.prepare('UPDATE albums SET idea_id = NULL WHERE idea_id = ?').run(cur.id);
  }
  res.json({ ok: true });
});

// ---------- events ----------
app.get('/api/events', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM events ORDER BY date, time').all());
});

app.post('/api/events', auth, (req, res) => {
  const b = req.body || {};
  if (!str(b.title).trim() || !isDate(b.date) || !isTime(b.time || '')) return res.status(400).json({ error: 'Title and date needed' });
  const ideaId = b.idea_id ? +b.idea_id : null;
  const r = db.prepare('INSERT INTO events (title, date, time, notes, idea_id, added_by) VALUES (?,?,?,?,?,?)')
    .run(str(b.title, 200).trim(), b.date, b.time || '', str(b.notes), ideaId, req.user);
  if (ideaId) db.prepare(`UPDATE ideas SET status = 'planned' WHERE id = ? AND status = 'idea'`).run(ideaId);
  res.json(db.prepare('SELECT * FROM events WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/events/:id', auth, (req, res) => {
  const cur = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const date = b.date !== undefined ? b.date : cur.date;
  const time = b.time !== undefined ? b.time : cur.time;
  if (!isDate(date) || !isTime(time)) return res.status(400).json({ error: 'Bad date' });
  db.prepare('UPDATE events SET title=?, date=?, time=?, notes=? WHERE id=?')
    .run(b.title !== undefined ? str(b.title, 200).trim() || cur.title : cur.title, date, time,
      b.notes !== undefined ? str(b.notes) : cur.notes, cur.id);
  res.json(db.prepare('SELECT * FROM events WHERE id = ?').get(cur.id));
});

app.delete('/api/events/:id', auth, (req, res) => {
  db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- albums & photos ----------
app.get('/api/albums', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM albums ORDER BY date DESC, created_at DESC').all());
});

app.get('/api/memories', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM memories ORDER BY created_at, id').all());
});

// Upload photos into an album. Send album_id to add to an existing one,
// or title + date (+ idea_id) to create a new album in the same request.
app.post('/api/memories', auth, upload.array('photos', 30), (req, res) => {
  if (!req.files?.length) return res.status(400).json({ error: 'Add a photo' });
  const b = req.body;
  let album = b.album_id ? db.prepare('SELECT * FROM albums WHERE id = ?').get(+b.album_id) : null;
  if (!album) {
    const title = str(b.title, 200).trim() || 'Memories';
    const date = isDate(b.date) ? b.date : new Date().toISOString().slice(0, 10);
    const ideaId = b.idea_id ? +b.idea_id : null;
    const id = db.prepare('INSERT INTO albums (title, date, idea_id, added_by) VALUES (?,?,?,?)')
      .run(title, date, ideaId, req.user).lastInsertRowid;
    album = db.prepare('SELECT * FROM albums WHERE id = ?').get(id);
  }
  const ins = db.prepare('INSERT INTO memories (photo, caption, date, idea_id, album_id, added_by) VALUES (?,?,?,?,?,?)');
  for (const f of req.files) ins.run(f.filename, '', album.date, album.idea_id, album.id, req.user);
  if (album.idea_id) db.prepare(`UPDATE ideas SET status = 'done' WHERE id = ?`).run(album.idea_id);
  res.json({ album_id: album.id });
});

// albums can be tagged with a place (for the travel globe)
{
  const cols = db.prepare('PRAGMA table_info(albums)').all().map(c => c.name);
  if (!cols.includes('place')) db.exec("ALTER TABLE albums ADD COLUMN place TEXT DEFAULT ''");
  if (!cols.includes('lat')) db.exec('ALTER TABLE albums ADD COLUMN lat REAL');
  if (!cols.includes('lng')) db.exec('ALTER TABLE albums ADD COLUMN lng REAL');
}
const coord = (v, max) => (v === null || v === '' || v === undefined || !Number.isFinite(+v) || Math.abs(+v) > max ? null : +v);
app.patch('/api/albums/:id', auth, (req, res) => {
  const cur = db.prepare('SELECT * FROM albums WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const cover = b.cover !== undefined
    ? (db.prepare('SELECT id FROM memories WHERE id = ? AND album_id = ?').get(+b.cover, cur.id) ? +b.cover : cur.cover)
    : cur.cover;
  const date = isDate(b.date) ? b.date : cur.date;
  db.prepare('UPDATE albums SET title=?, date=?, notes=?, cover=? WHERE id=?')
    .run(b.title !== undefined ? str(b.title, 200).trim() || cur.title : cur.title, date,
      b.notes !== undefined ? str(b.notes) : cur.notes, cover, cur.id);
  db.prepare('UPDATE memories SET date = ? WHERE album_id = ?').run(date, cur.id);
  if (b.place !== undefined) {
    const lat = coord(b.lat, 90), lng = coord(b.lng, 180), place = str(b.place, 120).trim();
    db.prepare('UPDATE albums SET place=?, lat=?, lng=? WHERE id=?').run(place, place && lat !== null && lng !== null ? lat : null, place && lat !== null && lng !== null ? lng : null, cur.id);
  }
  res.json(db.prepare('SELECT * FROM albums WHERE id = ?').get(cur.id));
});

app.delete('/api/albums/:id', auth, (req, res) => {
  const id = +req.params.id;
  for (const m of db.prepare('SELECT photo FROM memories WHERE album_id = ?').all(id)) removeFile(m.photo);
  db.prepare('DELETE FROM memories WHERE album_id = ?').run(id);
  db.prepare('DELETE FROM albums WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.patch('/api/memories/:id', auth, (req, res) => {
  const b = req.body || {};
  const cur = db.prepare('SELECT * FROM memories WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE memories SET caption=? WHERE id=?')
    .run(b.caption !== undefined ? str(b.caption, 500) : cur.caption, cur.id);
  res.json({ ok: true });
});

app.delete('/api/memories/:id', auth, (req, res) => {
  const cur = db.prepare('SELECT * FROM memories WHERE id = ?').get(req.params.id);
  if (cur) {
    removeFile(cur.photo);
    db.prepare('DELETE FROM memories WHERE id = ?').run(cur.id);
    db.prepare('UPDATE albums SET cover = NULL WHERE cover = ?').run(cur.id);
  }
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 500).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Photo too big (15 MB max)' : 'Something went wrong' });
});

// ---------- frontend ----------
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html' }));

app.listen(PORT, () => console.log(`Date space running on http://localhost:${PORT}`));
