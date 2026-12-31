// api/spanish.js
// Accounts and saved progress for Spanish Dominoes (spanish-dominoes.html).
//
// Needs Upstash Redis, the same two variables api/chat.js uses. In Vercel:
// Storage > Marketplace > Upstash Redis > connect it to this project, then redeploy.
// (UPSTASH_REDIS_REST_URL / _TOKEN, or KV_REST_API_URL / _TOKEN, both work.)
//
// The page is on omaralali.com and this API is on vercel.app. Browsers block cookies between
// two sites, so the page sends its session token in the Authorization header instead.
//
// Stored: a username, salted scrypt hash of the password, hash of the recovery code, and
// lesson progress. No email. Session tokens are stored only as hashes.
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const ORIGINS = ['https://omaralali.com', 'https://www.omaralali.com', 'https://omaralali966.github.io'];
const SESSION_SECONDS = 180 * 24 * 3600;
const DOCS = /^(main|cards-[0-6])$/;
const MAX_DOC = 100000;

class Fail extends Error { constructor(status, message) { super(message); this.status = status; } }

async function redis(...commands) {
  const r = await fetch(URL_ + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(8000)
  });
  const out = await r.json();
  if (!r.ok || !Array.isArray(out) || out.some(x => x.error)) throw new Error('database error');
  return out.map(x => x.result);
}

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const same = (a, b) => { const x = Buffer.from(a, 'hex'), y = Buffer.from(b, 'hex'); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const hashPassword = async (pw, salt) => (await scrypt(pw.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 5, maxmem: 64 * 1024 * 1024 })).toString('hex');
const userKey = name => 'sd:user:' + name.toLowerCase();
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function newCode() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
  return Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => abc[crypto.randomInt(abc.length)]).join('')).join('-');
}

function readName(v) {
  const name = typeof v === 'string' ? v.normalize('NFKC').trim() : '';
  if (!/^[\p{L}\p{M}\p{N}_-]{3,20}$/u.test(name)) throw new Fail(400, 'Pick a username of 3 to 20 letters or numbers, with no spaces.');
  return name;
}
function readPassword(v) {
  if (typeof v !== 'string' || v.length < 8 || v.length > 128) throw new Fail(400, 'Use a password of 8 to 128 characters.');
  return v;
}

// Every limit stops the request if it is passed, and a database error stops it too.
async function limit(key, max, seconds) {
  const k = 'sd:rate:' + key;
  const [n] = await redis(['INCR', k], ['EXPIRE', k, seconds, 'NX']);
  if (n > max) throw new Fail(429, 'Too many tries. Please wait a while and try again.');
}
const ipOf = req => sha('sd' + (String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown')).slice(0, 24);

async function openSession(user) {
  const token = crypto.randomBytes(32).toString('base64url');
  await redis(['SET', 'sd:sess:' + sha(token), JSON.stringify({ u: user.name, id: user.id, gen: user.gen }), 'EX', SESSION_SECONDS]);
  return token;
}
async function getUser(name) { const [raw] = await redis(['GET', userKey(name)]); return raw ? JSON.parse(raw) : null; }

async function session(req) {
  const m = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization || '');
  if (!m) throw new Fail(401, 'Please log in.');
  const key = 'sd:sess:' + sha(m[1]), [raw] = await redis(['GET', key]);
  const s = raw && JSON.parse(raw), user = s && await getUser(s.u);
  // gen changes when the password is reset, which ends every older session
  if (!user || user.id !== s.id || user.gen !== s.gen) throw new Fail(401, 'Please log in again.');
  return { user, key };
}

async function checkPassword(name, pw) {
  const user = await getUser(name);
  const hash = await hashPassword(pw, user ? user.salt : 'no-such-user'); // same work either way
  return user && same(hash, user.hash) ? user : null;
}

const actions = {
  async signup(req, b) {
    const name = readName(b.name), pw = readPassword(b.password), ip = ipOf(req);
    await limit('signup:' + ip, 10, 3600);
    await limit('signup-all', 300, 86400);
    const salt = crypto.randomBytes(16).toString('hex'), code = newCode();
    const user = { id: crypto.randomBytes(12).toString('hex'), name, salt, hash: await hashPassword(pw, salt), code: sha(cleanCode(code)), gen: 1, made: Date.now() };
    const [ok] = await redis(['SET', userKey(name), JSON.stringify(user), 'NX']);
    if (ok !== 'OK') throw new Fail(409, 'That username is taken. Try another one.');
    return { name, token: await openSession(user), code };
  },
  async login(req, b) {
    const name = readName(b.name), pw = readPassword(b.password), ip = ipOf(req);
    await limit('login:' + ip, 30, 900);
    await limit('login:' + sha(name.toLowerCase()), 50, 900);
    const user = await checkPassword(name, pw);
    if (!user) throw new Fail(401, 'Wrong username or password.');
    return { name: user.name, token: await openSession(user) };
  },
  async reset(req, b) {
    const name = readName(b.name), pw = readPassword(b.password), ip = ipOf(req);
    await limit('reset:' + ip, 10, 3600);
    await limit('reset:' + sha(name.toLowerCase()), 20, 3600);
    const user = await getUser(name);
    if (!user || !same(sha(cleanCode(b.code)), user.code)) throw new Fail(401, 'That username and recovery code do not match.');
    const code = newCode(); user.salt = crypto.randomBytes(16).toString('hex');
    user.hash = await hashPassword(pw, user.salt); user.code = sha(cleanCode(code)); user.gen++;
    await redis(['SET', userKey(name), JSON.stringify(user), 'XX']);
    return { name: user.name, token: await openSession(user), code };
  },
  async logout(req) { const { key } = await session(req); await redis(['DEL', key]); return {}; },
  async remove(req, b) {
    const { user, key } = await session(req);
    await limit('login:' + sha(user.name.toLowerCase()), 50, 900);
    if (!await checkPassword(user.name, readPassword(b.password))) throw new Fail(403, 'Wrong password.');
    await redis(['DEL', userKey(user.name), key, 'sd:data:' + user.id]);
    return {};
  },
  async load(req) {
    const { user } = await session(req), [flat] = await redis(['HGETALL', 'sd:data:' + user.id]);
    const docs = {}; for (let i = 0; i < (flat || []).length; i += 2) docs[flat[i]] = JSON.parse(flat[i + 1]);
    return { name: user.name, docs };
  },
  async save(req, b) {
    if (!DOCS.test(b.doc) || !b.data || typeof b.data !== 'object' || Array.isArray(b.data)) throw new Fail(400, 'Bad progress data.');
    const json = JSON.stringify(b.data);
    if (Buffer.byteLength(json) > MAX_DOC) throw new Fail(413, 'Progress data is too large.');
    const { user } = await session(req);
    await redis(['HSET', 'sd:data:' + user.id, b.doc, json]);
    return {};
  }
};

module.exports = async function handler(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (ORIGINS.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Use POST' }); return; }
  if (!URL_ || !TOKEN) { res.status(503).json({ error: 'Accounts are not switched on yet. You can still learn without one.' }); return; }
  try {
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
    if (!b || typeof b !== 'object' || !Object.hasOwn(actions, b.action)) throw new Fail(400, 'Bad request.');
    res.status(200).json(await actions[b.action](req, b));
  } catch (e) {
    if (!(e instanceof Fail)) console.error('spanish api:', e.message);
    res.status(e instanceof Fail ? e.status : 500).json({ error: e instanceof Fail ? e.message : 'Something went wrong. Please try again.' });
  }
};
