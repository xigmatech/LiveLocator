const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// JWT_SECRET wins. In production without it, a random secret is created once and kept in data/.
function storedSecret() {
  const file = path.join(__dirname, '..', 'data', 'jwt.secret');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { flag: 'wx' });
  return fs.readFileSync(file, 'utf8').trim();
}
const SECRET = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? storedSecret() : 'dev-secret-change-me');

const app = express();
// behind a local reverse proxy / Cloudflare Tunnel: use the real client IP for rate limiting
app.set('trust proxy', 'loopback');
app.use(cors());
app.use(express.json({ limit: '50kb' }));

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, sharingEnabled: !!u.sharing_enabled });
const sign = (u) => jwt.sign({ uid: u.id }, SECRET, { expiresIn: '30d' });

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  try {
    const { uid } = jwt.verify(h.replace(/^Bearer /, ''), SECRET);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid);
    if (!user) throw new Error('no user');
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

// naive in-memory rate limit for auth endpoints
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    const key = (req.headers['cf-connecting-ip'] || req.ip) + req.path; // real visitor IP behind Cloudflare
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: 'Too many attempts, try later' });
    arr.push(now);
    hits.set(key, arr);
    next();
  };
}

app.get('/health', (_req, res) => res.json({ ok: true }));

app.post('/auth/register', limit(20, 60_000), (req, res) => {
  const { email, password, name } = req.body || {};
  if (!/^\S+@\S+\.\S+$/.test(email || '')) return res.status(400).json({ error: 'Valid email required' });
  if (!password || password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (!name || !name.trim()) return res.status(400).json({ error: 'Name required' });
  const e = email.trim().toLowerCase();
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(e)) return res.status(409).json({ error: 'Email already registered' });
  const r = db.prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)').run(e, name.trim(), bcrypt.hashSync(password, 10));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
  res.status(201).json({ token: sign(user), user: publicUser(user) });
});

app.post('/auth/login', limit(20, 60_000), (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').trim().toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) return res.status(401).json({ error: 'Invalid email or password' });
  res.json({ token: sign(user), user: publicUser(user) });
});

app.get('/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

app.patch('/me', auth, (req, res) => {
  const { sharingEnabled, name } = req.body || {};
  if (typeof sharingEnabled === 'boolean') db.prepare('UPDATE users SET sharing_enabled = ? WHERE id = ?').run(sharingEnabled ? 1 : 0, req.user.id);
  if (typeof name === 'string' && name.trim()) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim(), req.user.id);
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) });
});

app.delete('/me', auth, (req, res) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
  res.json({ ok: true });
});

// Ask to see someone's location (they must approve)
app.post('/connections', auth, (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE email = ?').get(((req.body || {}).email || '').trim().toLowerCase());
  if (!target) return res.status(404).json({ error: 'No user with that email' });
  if (target.id === req.user.id) return res.status(400).json({ error: "You can't add yourself" });
  const existing = db.prepare('SELECT * FROM connections WHERE requester_id = ? AND target_id = ?').get(req.user.id, target.id);
  if (existing) return res.status(409).json({ error: existing.status === 'accepted' ? 'Already connected' : 'Request already sent' });
  const r = db.prepare('INSERT INTO connections (requester_id, target_id) VALUES (?, ?)').run(req.user.id, target.id);
  res.status(201).json({ id: Number(r.lastInsertRowid), status: 'pending' });
});

app.get('/connections', auth, (req, res) => {
  const id = req.user.id;
  const rows = (sql) => db.prepare(sql).all(id);
  res.json({
    // people who asked to see ME and are waiting for my answer
    incoming: rows(`SELECT c.id, u.id AS userId, u.name, u.email FROM connections c JOIN users u ON u.id = c.requester_id WHERE c.target_id = ? AND c.status = 'pending'`),
    // people who can currently see me
    watchers: rows(`SELECT c.id, u.id AS userId, u.name, u.email FROM connections c JOIN users u ON u.id = c.requester_id WHERE c.target_id = ? AND c.status = 'accepted'`),
    // requests I sent that are waiting
    outgoing: rows(`SELECT c.id, u.id AS userId, u.name, u.email FROM connections c JOIN users u ON u.id = c.target_id WHERE c.requester_id = ? AND c.status = 'pending'`),
    // people whose location I can see
    following: rows(`SELECT c.id, u.id AS userId, u.name, u.email FROM connections c JOIN users u ON u.id = c.target_id WHERE c.requester_id = ? AND c.status = 'accepted'`),
  });
});

app.post('/connections/:id/respond', auth, (req, res) => {
  const c = db.prepare('SELECT * FROM connections WHERE id = ? AND target_id = ?').get(req.params.id, req.user.id);
  if (!c) return res.status(404).json({ error: 'Request not found' });
  if (req.body && req.body.accept === false) {
    db.prepare('DELETE FROM connections WHERE id = ?').run(c.id);
    return res.json({ status: 'declined' });
  }
  db.prepare("UPDATE connections SET status = 'accepted' WHERE id = ?").run(c.id);
  res.json({ status: 'accepted' });
});

// Either side can remove: stops sharing / cancels request
app.delete('/connections/:id', auth, (req, res) => {
  const r = db.prepare('DELETE FROM connections WHERE id = ? AND (requester_id = ? OR target_id = ?)').run(req.params.id, req.user.id, req.user.id);
  if (!r.changes) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

app.post('/location', auth, (req, res) => {
  const { lat, lng, accuracy = null, speed = null, battery = null } = req.body || {};
  if (typeof lat !== 'number' || typeof lng !== 'number' || Math.abs(lat) > 90 || Math.abs(lng) > 180) return res.status(400).json({ error: 'Invalid coordinates' });
  if (!req.user.sharing_enabled) return res.json({ ok: true, stored: false });
  db.prepare(`INSERT INTO locations (user_id, lat, lng, accuracy, speed, battery, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET lat=excluded.lat, lng=excluded.lng, accuracy=excluded.accuracy, speed=excluded.speed, battery=excluded.battery, updated_at=excluded.updated_at`)
    .run(req.user.id, lat, lng, accuracy, speed, battery, Date.now());
  res.json({ ok: true, stored: true });
});

// Locations of everyone who approved me. Only accepted + sharing enabled.
app.get('/locations', auth, (req, res) => {
  const rows = db.prepare(`
    SELECT u.id AS userId, u.name, u.email, u.sharing_enabled AS sharing, l.lat, l.lng, l.accuracy, l.speed, l.battery, l.updated_at AS updatedAt
    FROM connections c JOIN users u ON u.id = c.target_id LEFT JOIN locations l ON l.user_id = u.id
    WHERE c.requester_id = ? AND c.status = 'accepted'`).all(req.user.id);
  res.json({ people: rows.map((r) => ({ ...r, sharing: !!r.sharing, lat: r.sharing ? r.lat : null, lng: r.sharing ? r.lng : null })) });
});

module.exports = app;
