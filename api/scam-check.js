// api/scam-check.js
// POST { type: "url" | "email" | "message" | "phone", text: "...", region?: "US" | "SA" | "INTL" } -> risk report.
// No AI, no storage: the text is analyzed in memory and then discarded.
const { analyze } = require('./_lib/scam-engine');

const MAX_BYTES = 50000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const hits = new Map(); // per-instance rate limit (best effort on serverless)

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || 'unknown';
}

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(function (t) { return now - t < WINDOW_MS; });
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > MAX_PER_WINDOW;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'Use POST' }); return; }

  if (limited(clientIp(req))) {
    res.status(429).json({ ok: false, error: 'Too many checks. Please wait a few minutes and try again.' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body.text !== 'string') { res.status(400).json({ ok: false, error: 'Missing text.' }); return; }
  const type = ['url', 'email', 'message', 'phone'].indexOf(body.type) !== -1 ? body.type : 'message';
  const region = ['US', 'SA', 'INTL'].indexOf(body.region) !== -1 ? body.region : 'US';
  const text = body.text.trim();
  if (!text) { res.status(400).json({ ok: false, error: 'Paste something to check first.' }); return; }
  if (Buffer.byteLength(text) > MAX_BYTES) { res.status(413).json({ ok: false, error: 'That is too long. Paste up to 50,000 characters.' }); return; }

  try {
    const report = await analyze(type, text, { region: region });
    res.status(report.ok ? 200 : 400).json(report);
  } catch (err) {
    res.status(500).json({ ok: false, error: 'The checker hit an error. Please try again.' });
  }
};

module.exports.config = { maxDuration: 25 };
