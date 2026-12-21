// api/_lib/scam-engine.js
// Scam Checker engine: decides how risky a link, email or text message is.
// No AI is used. Every verdict comes from rules plus real threat-intel lookups:
//   - Heuristics: lookalike domains, homoglyphs, punycode, risky TLDs, scam wording
//   - RDAP: how old the domain is (most phishing domains are days old)
//   - DNS over HTTPS: does the domain resolve, does it have MX / SPF / DMARC
//   - Live page fetch (SSRF-guarded): redirects, final URL, password forms
//   - OpenPhish community feed (free, no key)
//   - Optional, if keys are set in Vercel env vars:
//       GOOGLE_SAFE_BROWSING_KEY, VIRUSTOTAL_API_KEY, URLHAUS_AUTH_KEY
// Nothing the user submits is stored or logged.

'use strict';

const phoneEngine = require('./phone-engine');

// ---------------------------------------------------------------- helpers

async function fetchWithTimeout(url, opts, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, ms || 6000);
  try {
    return await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
  } finally {
    clearTimeout(timer);
  }
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

function daysSince(iso) {
  const t = Date.parse(iso);
  if (isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86400000);
}

function humanAge(days) {
  if (days == null) return 'unknown';
  if (days < 1) return 'less than a day';
  if (days < 60) return days + ' day' + (days === 1 ? '' : 's');
  if (days < 730) return Math.round(days / 30) + ' months';
  return (days / 365).toFixed(1).replace(/\.0$/, '') + ' years';
}

// ---------------------------------------------------------------- reference data

// Official domains of brands scammers copy most. Used to spot lookalikes
// (paypa1.com) and brand names used on someone else's domain (paypal-login.xyz).
const BRANDS = {
  paypal: ['paypal.com', 'paypal.me'],
  apple: ['apple.com', 'icloud.com', 'me.com'],
  icloud: ['icloud.com', 'apple.com'],
  microsoft: ['microsoft.com', 'live.com', 'outlook.com', 'office.com', 'microsoftonline.com', 'office365.com', 'xbox.com', 'azure.com', 'windows.com'],
  outlook: ['outlook.com', 'live.com', 'microsoft.com', 'office.com'],
  office365: ['office.com', 'microsoft.com', 'office365.com'],
  google: ['google.com', 'gmail.com', 'youtube.com', 'goo.gl', 'googleusercontent.com', 'withgoogle.com'],
  gmail: ['gmail.com', 'google.com'],
  amazon: ['amazon.com', 'amazon.sa', 'amazon.ae', 'amazon.co.uk', 'amazon.de', 'amazon.ca', 'amazon.in', 'amazon.co.jp', 'amazon.fr', 'amazon.es', 'amazon.it', 'amazon.com.au', 'amzn.to', 'aws.amazon.com', 'amazonaws.com'],
  netflix: ['netflix.com'],
  facebook: ['facebook.com', 'fb.com', 'meta.com', 'fb.me'],
  instagram: ['instagram.com'],
  whatsapp: ['whatsapp.com', 'whatsapp.net', 'wa.me'],
  linkedin: ['linkedin.com', 'lnkd.in'],
  chase: ['chase.com', 'jpmorganchase.com', 'jpmorgan.com'],
  bankofamerica: ['bankofamerica.com', 'bofa.com'],
  wellsfargo: ['wellsfargo.com', 'wf.com'],
  citibank: ['citi.com', 'citibank.com'],
  capitalone: ['capitalone.com'],
  americanexpress: ['americanexpress.com', 'aexp.com'],
  usps: ['usps.com'],
  fedex: ['fedex.com'],
  dhl: ['dhl.com', 'dhl.de'],
  irs: ['irs.gov'],
  coinbase: ['coinbase.com'],
  binance: ['binance.com'],
  metamask: ['metamask.io'],
  dropbox: ['dropbox.com'],
  docusign: ['docusign.com', 'docusign.net'],
  adobe: ['adobe.com'],
  verizon: ['verizon.com', 'verizonwireless.com'],
  tmobile: ['t-mobile.com'],
  venmo: ['venmo.com'],
  cashapp: ['cash.app', 'squareup.com'],
  zelle: ['zellepay.com'],
  ebay: ['ebay.com'],
  walmart: ['walmart.com'],
  costco: ['costco.com'],
  steam: ['steampowered.com', 'steamcommunity.com'],
  roblox: ['roblox.com'],
  spotify: ['spotify.com'],
  sunpass: ['sunpass.com'],
  ezpass: ['e-zpassny.com', 'ezpassnj.com', 'e-zpassiag.com', 'ezpassva.com', 'ezpassmd.com', 'ezpassde.com', 'paturnpike.com', 'e-zpassny.com'],
  alrajhi: ['alrajhibank.com.sa'],
  alrajhibank: ['alrajhibank.com.sa'],
  absher: ['absher.sa', 'moi.gov.sa'],
  aramex: ['aramex.com'],
  stcpay: ['stcpay.com.sa', 'stc.com.sa'],
  snb: ['alahli.com', 'snb.com'],
  spl: ['splonline.com.sa']
};

// Brand names short enough that they only count as a whole word in a hostname.
const SHORT_BRANDS = new Set(['apple', 'chase', 'usps', 'dhl', 'irs', 'snb', 'spl', 'ebay', 'steam', 'adobe', 'google', 'amazon', 'gmail', 'venmo', 'zelle', 'absher']);

// Popular, long-established domains. A clean result on these is expected.
const WELL_KNOWN = new Set([].concat.apply([], Object.keys(BRANDS).map(function (k) { return BRANDS[k]; })).concat([
  'wikipedia.org', 'github.com', 'reddit.com', 'x.com', 'twitter.com', 'tiktok.com', 'yahoo.com', 'bing.com',
  'zoom.us', 'slack.com', 'notion.so', 'stackoverflow.com', 'cloudflare.com', 'nytimes.com', 'bbc.com', 'cnn.com',
  'fiu.edu', 'indeed.com', 'glassdoor.com', 'handshake.com', 'joinhandshake.com', 'openai.com', 'anthropic.com', 'claude.ai',
  'gov.sa', 'my.gov.sa', 'usa.gov', 'ups.com', 'target.com', 'bestbuy.com', 'homedepot.com', 'airbnb.com', 'uber.com'
]));

const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'cutt.ly', 'rebrand.ly', 'shorturl.at',
  'rb.gy', 't.ly', 'tiny.cc', 's.id', 'buff.ly', 'bitly.com', 'v.gd', 'qrco.de', 'shorturl.asia', 'urlz.fr', 'u.to', 'linktr.ee']);

// Free hosting / tunnels scammers use because they cost nothing and look semi-official.
const FREE_HOSTS = ['firebaseapp.com', 'web.app', 'netlify.app', 'vercel.app', 'pages.dev', 'workers.dev', 'github.io', 'glitch.me',
  'herokuapp.com', 'weebly.com', 'weeblysite.com', 'wixsite.com', 'blogspot.com', '000webhostapp.com', 'ngrok.io', 'ngrok-free.app', 'repl.co',
  'replit.dev', 'godaddysites.com', 'webflow.io', 'square.site', 'sites.google.com', 'forms.gle', 'r2.dev', 'ipfs.io',
  'surge.sh', 'framer.app', 'myshopify.com', 'onrender.com', 'azurewebsites.net', 'translate.goog', 'storage.googleapis.com', 'trycloudflare.com'];

const RISKY_TLDS = { zip: 0.35, mov: 0.35, xyz: 0.25, top: 0.3, click: 0.3, link: 0.2, icu: 0.3, buzz: 0.25, rest: 0.25, cfd: 0.3,
  sbs: 0.3, cyou: 0.3, gq: 0.35, tk: 0.35, ml: 0.35, cf: 0.35, ga: 0.35, work: 0.2, support: 0.2, monster: 0.25, quest: 0.25,
  lol: 0.2, bond: 0.3, cam: 0.25, hair: 0.25, beauty: 0.2, mom: 0.25, today: 0.15, info: 0.12, online: 0.15, site: 0.15, live: 0.12,
  shop: 0.1, vip: 0.25, win: 0.3, loan: 0.3, kim: 0.25, country: 0.25, stream: 0.2, gdn: 0.3, men: 0.25, su: 0.25, ru: 0.12 };

const MULTI_SUFFIXES = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.sa', 'net.sa', 'org.sa', 'gov.sa', 'edu.sa', 'med.sa',
  'com.au', 'net.au', 'org.au', 'co.jp', 'co.in', 'co.nz', 'com.br', 'com.mx', 'com.tr', 'com.eg', 'co.za', 'com.cn', 'com.hk',
  'co.kr', 'ae.org', 'com.ae', 'gov.ae', 'com.sg', 'com.my', 'com.pk', 'com.ng', 'co.id', 'com.ar']);

const FREE_MAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'outlook.com', 'hotmail.com', 'live.com',
  'msn.com', 'aol.com', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com', 'gmx.com', 'gmx.net', 'mail.com', 'yandex.com',
  'yandex.ru', 'zoho.com', 'tutanota.com', 'mail.ru', 'qq.com', '163.com']);

// Letters and digits that look alike. Normalizing them catches paypa1, rnicrosoft, g00gle.
function deHomoglyph(s) {
  return s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e')
    .replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b').replace(/\$/g, 's').replace(/i/g, 'l');
}

// ---------------------------------------------------------------- domains

function baseDomain(host) {
  host = String(host || '').toLowerCase().replace(/\.$/, '');
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  const last2 = parts.slice(-2).join('.');
  if (MULTI_SUFFIXES.has(last2)) return parts.slice(-3).join('.');
  // Country domains often sell names under com./net./org. (example.com.ss, shop.co.ke).
  // Treat any such pair as a public suffix so we judge the real owner's name.
  const sld = parts[parts.length - 2];
  if (parts[parts.length - 1].length === 2 && /^(com|net|org|co|gov|edu|ac|or|ne|go|mil|biz|info|gob|nic)$/.test(sld)) return parts.slice(-3).join('.');
  return last2;
}

function isIp(host) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || /^\[?[0-9a-f:]+\]?$/i.test(host) && host.indexOf(':') !== -1;
}

function isPrivateIp(ip) {
  ip = String(ip).replace(/^\[|\]$/g, '').toLowerCase();
  if (ip.indexOf(':') !== -1) {
    return ip === '::1' || ip === '::' || /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip) || /^::ffff:/.test(ip) || /^64:ff9b/.test(ip);
  }
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(function (n) { return isNaN(n) || n > 255; })) return true;
  return p[0] === 10 || p[0] === 127 || p[0] === 0 || p[0] >= 224 ||
    (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
    (p[0] === 192 && p[1] === 0 && p[2] === 0) || (p[0] === 198 && (p[1] === 18 || p[1] === 19));
}

function isOfficialFor(base, brand) {
  return (BRANDS[brand] || []).some(function (d) { return base === d || base.endsWith('.' + d); });
}

function isOfficialAny(base) {
  return Object.keys(BRANDS).some(function (b) { return BRANDS[b].indexOf(base) !== -1; });
}

function isFreeHost(host) {
  return FREE_HOSTS.some(function (h) { return host === h || host.endsWith('.' + h); });
}

// Brands named in a hostname, or a hostname that is a near-copy of a brand.
function brandSignals(host) {
  const out = [];
  const base = baseDomain(host);
  if (isOfficialAny(base) || WELL_KNOWN.has(base)) return out;
  const label = base.split('.')[0];
  const tokens = host.split(/[.\-_]/).filter(Boolean);
  const flat = host.replace(/[.\-_]/g, '');
  const normLabel = deHomoglyph(label);

  Object.keys(BRANDS).forEach(function (brand) {
    if (isOfficialFor(base, brand)) return;
    const nb = deHomoglyph(brand);
    // 1. lookalike of the main label: paypa1.com, rnicrosoft.com, arnazon.com
    if (label !== brand && (normLabel === nb || (brand.length >= 6 && levenshtein(label, brand) === 1) ||
        (brand.length >= 7 && levenshtein(normLabel, nb) <= 1))) {
      out.push({ kind: 'lookalike', brand: brand });
      return;
    }
    // 2. brand name used inside someone else's domain: paypal.com-secure.xyz, apple-id-verify.net
    const tokenHit = tokens.indexOf(brand) !== -1 || tokens.some(function (t) { return deHomoglyph(t) === nb; });
    const substrHit = !SHORT_BRANDS.has(brand) && brand.length >= 6 && flat.indexOf(brand) !== -1;
    if (tokenHit || substrHit) out.push({ kind: 'impersonation', brand: brand });
  });
  // One signal per real company (alrajhi / alrajhibank are the same bank), max 2
  const seenOfficial = new Set();
  return out.filter(function (s) { const k = BRANDS[s.brand][0]; if (seenOfficial.has(k)) return false; seenOfficial.add(k); return true; }).slice(0, 2);
}

// ---------------------------------------------------------------- URL extraction

function refang(text) {
  return String(text || '')
    .replace(/hxxp/gi, 'http').replace(/\[\.\]|\(\.\)|\{\.\}/g, '.').replace(/\[:\]/g, ':')
    .replace(/\[dot\]/gi, '.');
}

const TLD_RE = '[a-z]{2,24}';

function extractUrls(text) {
  text = refang(text);
  const found = [];
  const seen = new Set();
  function add(u) {
    u = u.replace(/[)\]}>.,;:!?'"]+$/, '');
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    let parsed;
    try { parsed = new URL(u); } catch (e) { return; }
    const host = parsed.hostname.toLowerCase();
    if (!host || host.indexOf('.') === -1) return;
    const key = parsed.href;
    if (seen.has(key)) return;
    seen.add(key);
    found.push(parsed.href);
  }
  const full = /\bhttps?:\/\/[^\s<>"'`]+/gi;
  let m;
  while ((m = full.exec(text))) add(m[0]);
  // Bare domains like "usps-redelivery.com/track" in SMS. Skip emails (x@domain).
  const stripped = text.replace(/\bhttps?:\/\/[^\s<>"'`]+/gi, ' ');
  const bare = new RegExp('(^|[\\s(<"\'])((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+' + TLD_RE + ')(\\/[^\\s<>"\'`]*)?', 'gi');
  while ((m = bare.exec(stripped))) {
    const before = stripped.slice(Math.max(0, m.index - 1), m.index + m[1].length);
    if (/@$/.test(before)) continue;
    const host = m[2].toLowerCase();
    const tld = host.split('.').pop();
    // Avoid matching words like "e.g" or file names like "report.pdf"
    if (/^(pdf|doc|docx|xls|xlsx|png|jpg|jpeg|gif|txt|csv|mp4|mp3|exe|js|html|htm|php)$/.test(tld) && !m[3]) continue;
    if (host.split('.').some(function (l) { return !l; })) continue;
    add(m[2] + (m[3] || ''));
  }
  return found.slice(0, 15);
}

// ---------------------------------------------------------------- network lookups

async function doh(name, type) {
  try {
    const r = await fetchWithTimeout('https://cloudflare-dns.com/dns-query?name=' + encodeURIComponent(name) + '&type=' + type,
      { headers: { accept: 'application/dns-json' } }, 4000);
    if (!r.ok) return null;
    const j = await r.json();
    return { status: j.Status, answers: (j.Answer || []).map(function (a) { return String(a.data || '').replace(/^"|"$/g, '').replace(/" "/g, ''); }) };
  } catch (e) { return null; }
}

const rdapCache = new Map();
let rdapBootstrap = { at: 0, map: null };

// IANA publishes which registry answers RDAP for each TLD. Ask that registry directly.
async function rdapServerFor(domain) {
  const tld = domain.split('.').pop();
  if (!rdapBootstrap.map || Date.now() - rdapBootstrap.at > 24 * 3600 * 1000) {
    const r = await fetchWithTimeout('https://data.iana.org/rdap/dns.json', {}, 5000);
    if (!r.ok) throw new Error('IANA bootstrap status ' + r.status);
    const j = await r.json();
    const map = {};
    (j.services || []).forEach(function (svc) { svc[0].forEach(function (t) { map[t.toLowerCase()] = svc[1][0]; }); });
    rdapBootstrap = { at: Date.now(), map: map };
  }
  return rdapBootstrap.map[tld] || null;
}

async function rdapAge(domain) {
  if (rdapCache.has(domain)) return rdapCache.get(domain);
  let result = { ok: false };
  try {
    const server = await rdapServerFor(domain);
    if (!server) throw new Error('no public RDAP for .' + domain.split('.').pop());
    const r = await fetchWithTimeout(server.replace(/\/?$/, '/') + 'domain/' + encodeURIComponent(domain), { headers: { accept: 'application/rdap+json, application/json' } }, 5500);
    if (r.status === 404) result = { ok: true, notFound: true };
    else if (r.ok) {
      const j = await r.json();
      const ev = (j.events || []).find(function (e) { return e.eventAction === 'registration'; });
      const reg = ev ? ev.eventDate : null;
      let registrar = null;
      (j.entities || []).forEach(function (en) {
        if ((en.roles || []).indexOf('registrar') !== -1 && en.vcardArray && en.vcardArray[1]) {
          const fn = en.vcardArray[1].find(function (v) { return v[0] === 'fn'; });
          if (fn) registrar = fn[3];
        }
      });
      result = { ok: true, registered: reg, ageDays: reg ? daysSince(reg) : null, registrar: registrar };
    } else throw new Error('registry status ' + r.status);
  } catch (e) { result = { ok: false, error: e.name === 'AbortError' ? 'registry timed out' : String(e.message || e) }; }
  if (result.ok) rdapCache.set(domain, result);
  return result;
}

let openPhish = { at: 0, urls: null, hosts: null };
async function openPhishLookup(url, host) {
  try {
    if (!openPhish.urls || Date.now() - openPhish.at > 30 * 60 * 1000) {
      const r = await fetchWithTimeout('https://raw.githubusercontent.com/openphish/public_feed/refs/heads/main/feed.txt', {}, 5000);
      if (!r.ok) throw new Error('status ' + r.status);
      const lines = (await r.text()).split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      openPhish = { at: Date.now(), urls: new Set(lines), hosts: new Set() };
      lines.forEach(function (l) { try { openPhish.hosts.add(new URL(l).hostname.toLowerCase()); } catch (e) {} });
    }
    const variants = [url, url.replace(/\/$/, ''), url.replace(/^https?:/, 'http:'), url.replace(/^https?:/, 'https:')];
    if (variants.some(function (v) { return openPhish.urls.has(v); })) return { ran: true, hit: 'url' };
    if (openPhish.hosts.has(host) && !isOfficialAny(baseDomain(host)) && !isFreeHostRoot(host)) return { ran: true, hit: 'host' };
    return { ran: true, hit: null };
  } catch (e) { return { ran: false, error: String(e.message || e) }; }
}

function isFreeHostRoot(host) { return FREE_HOSTS.indexOf(host) !== -1 || SHORTENERS.has(host); }

async function safeBrowsing(urls) {
  const key = process.env.GOOGLE_SAFE_BROWSING_KEY;
  if (!key) return { ran: false, skipped: true };
  try {
    const r = await fetchWithTimeout('https://safebrowsing.googleapis.com/v4/threatMatches:find?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client: { clientId: 'omaralali-scam-checker', clientVersion: '1.0' },
        threatInfo: {
          threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
          platformTypes: ['ANY_PLATFORM'], threatEntryTypes: ['URL'],
          threatEntries: urls.map(function (u) { return { url: u }; })
        }
      })
    }, 5000);
    if (!r.ok) throw new Error('status ' + r.status);
    const j = await r.json();
    const hits = {};
    (j.matches || []).forEach(function (m) { hits[m.threat.url] = m.threatType; });
    return { ran: true, hits: hits };
  } catch (e) { return { ran: false, error: String(e.message || e) }; }
}

// (VirusTotal body parsing is split out so each response body is read once.)
async function virusTotalLookup(url, domain) {
  const key = process.env.VIRUSTOTAL_API_KEY;
  if (!key) return { ran: false, skipped: true };
  const id = Buffer.from(url).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const headers = { 'x-apikey': key };
  async function stats(endpoint) {
    const r = await fetchWithTimeout('https://www.virustotal.com/api/v3/' + endpoint, { headers: headers }, 6000);
    if (r.status === 404) return { known: false };
    if (r.status === 429) throw new Error('VirusTotal daily quota reached');
    if (!r.ok) throw new Error('status ' + r.status);
    const j = await r.json();
    const a = (j.data && j.data.attributes) || {};
    return { known: true, stats: a.last_analysis_stats || {}, reputation: a.reputation };
  }
  try {
    const res = await Promise.all([stats('urls/' + id), stats('domains/' + encodeURIComponent(domain))]);
    return { ran: true, url: res[0], domain: res[1] };
  } catch (e) { return { ran: false, error: String(e.message || e) }; }
}

async function urlhaus(url) {
  const key = process.env.URLHAUS_AUTH_KEY;
  if (!key) return { ran: false, skipped: true };
  try {
    const r = await fetchWithTimeout('https://urlhaus-api.abuse.ch/v1/url/', {
      method: 'POST', headers: { 'Auth-Key': key, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'url=' + encodeURIComponent(url)
    }, 5000);
    if (!r.ok) throw new Error('status ' + r.status);
    const j = await r.json();
    if (j.query_status === 'ok') return { ran: true, hit: true, status: j.url_status, threat: j.threat };
    return { ran: true, hit: false };
  } catch (e) { return { ran: false, error: String(e.message || e) }; }
}

// Fetch the page the way a browser would, but safely:
// http/https only, public IPs only (checked again on every redirect), 5 redirects max,
// 400 KB max, 6 s max. This stops the checker being used to reach private networks (SSRF).
async function resolvesToPublic(host) {
  if (isIp(host)) return !isPrivateIp(host);
  const [a, aaaa] = await Promise.all([doh(host, 'A'), doh(host, 'AAAA')]);
  const ips = [].concat(a ? a.answers : [], aaaa ? aaaa.answers : []).filter(function (x) { return /^[\d.]+$|:/.test(x); });
  if (!ips.length) return false;
  return ips.every(function (ip) { return !isPrivateIp(ip); });
}

async function fetchPage(startUrl) {
  const chain = [];
  let url = startUrl;
  try {
    for (let hop = 0; hop < 6; hop++) {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, chain: chain, error: 'Blocked protocol' };
      if (u.port && ['80', '443', '8080', '8443'].indexOf(u.port) === -1) return { ok: false, chain: chain, error: 'Unusual port ' + u.port };
      if (!(await resolvesToPublic(u.hostname))) return { ok: false, chain: chain, error: 'Does not resolve to a public address' };
      const r = await fetchWithTimeout(url, {
        redirect: 'manual',
        headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 OmarAlaliScamChecker/1.0', accept: 'text/html,*/*' }
      }, 6000);
      chain.push({ url: url, status: r.status });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
        url = new URL(r.headers.get('location'), url).href;
        continue;
      }
      const type = r.headers.get('content-type') || '';
      let html = '';
      if (/text\/html|xhtml/i.test(type) && r.body) {
        const reader = r.body.getReader();
        let total = 0;
        const dec = new TextDecoder();
        while (total < 400000) {
          const chunk = await reader.read();
          if (chunk.done) break;
          total += chunk.value.length;
          html += dec.decode(chunk.value, { stream: true });
        }
        try { reader.cancel(); } catch (e) {}
      }
      return { ok: true, finalUrl: url, status: r.status, contentType: type, chain: chain, html: html };
    }
    return { ok: false, chain: chain, error: 'Too many redirects' };
  } catch (e) {
    return { ok: false, chain: chain, error: e.name === 'AbortError' ? 'Timed out' : String(e.message || e) };
  }
}

function inspectHtml(html, finalHost) {
  const out = {};
  const t = html.match(/<title[^>]*>([\s\S]{0,300}?)<\/title>/i);
  out.title = t ? t[1].replace(/\s+/g, ' ').trim() : '';
  out.hasPassword = /<input[^>]+type\s*=\s*["']?password/i.test(html);
  out.hasCardField = /(card.?number|cvv|cvc|expir)/i.test(html) && /<input/i.test(html);
  out.metaRefresh = /<meta[^>]+http-equiv\s*=\s*["']?refresh/i.test(html);
  const forms = html.match(/<form[^>]+action\s*=\s*["']([^"']+)["']/gi) || [];
  out.externalFormTargets = [];
  forms.forEach(function (f) {
    const m = f.match(/action\s*=\s*["']([^"']+)["']/i);
    if (m && /^https?:\/\//i.test(m[1])) {
      try {
        const h = new URL(m[1]).hostname.toLowerCase();
        if (baseDomain(h) !== baseDomain(finalHost)) out.externalFormTargets.push(h);
      } catch (e) {}
    }
  });
  const low = (out.title + ' ' + html.slice(0, 20000)).toLowerCase();
  out.brandsOnPage = Object.keys(BRANDS).filter(function (b) {
    const re = new RegExp('\\b' + b + '\\b', 'i');
    return re.test(out.title) || (out.hasPassword && re.test(low));
  }).slice(0, 3);
  return out;
}

// ---------------------------------------------------------------- URL analysis

async function analyzeUrl(rawUrl, deep) {
  const f = [];   // findings for this URL
  const info = { url: rawUrl };
  let u;
  try { u = new URL(rawUrl); } catch (e) { return { info: info, findings: [{ sev: 'low', w: 0.05, title: 'Could not read this link', detail: rawUrl }] }; }
  const host = u.hostname.toLowerCase();
  const base = baseDomain(host);
  info.host = host;
  info.domain = base;
  const official = isOfficialAny(base);
  const known = official || WELL_KNOWN.has(base);
  info.trusted = known && !isFreeHost(host);

  // --- static heuristics
  if (isIp(host)) f.push({ sev: 'high', w: 0.5, title: 'Link points to a raw IP address', detail: 'Real companies use names, not numbers like ' + host + '.' });
  if (host.split('.').some(function (l) { return l.indexOf('xn--') === 0; })) {
    f.push({ sev: 'high', w: 0.45, title: 'Disguised characters in the address (punycode)', detail: host + ' uses foreign look-alike letters that can make a fake site look like a real one.' });
  }
  if (/[^\x00-\x7f]/.test(rawUrl.split('/')[2] || '')) f.push({ sev: 'high', w: 0.4, title: 'Non-English letters in the domain', detail: 'Look-alike letters (like Cyrillic "а") are a classic spoofing trick.' });
  brandSignals(host).forEach(function (s) {
    const official = (BRANDS[s.brand] || [])[0];
    if (s.kind === 'lookalike') f.push({ sev: 'critical', w: 0.75, title: 'Fake look-alike of ' + cap(s.brand), detail: base + ' is spelled to look like ' + official + ', but it is a different website.' });
    else f.push({ sev: 'high', w: 0.6, title: 'Uses the name "' + cap(s.brand) + '" but is not ' + cap(s.brand), detail: 'The real site is ' + official + '. This link goes to ' + base + '.' });
  });
  const tld = host.split('.').pop();
  if (RISKY_TLDS[tld] && !known) f.push({ sev: RISKY_TLDS[tld] >= 0.25 ? 'medium' : 'low', w: RISKY_TLDS[tld], title: 'High-abuse ending: .' + tld, detail: 'Domains ending in .' + tld + ' are cheap and used a lot in scams.' });
  if (SHORTENERS.has(host)) f.push({ sev: 'low', w: 0.15, title: 'Shortened link hides the real destination', detail: host + ' links can lead anywhere. We followed it to see where it goes.' });
  if (isFreeHost(host) && !isOfficialAny(base)) f.push({ sev: 'medium', w: 0.3, title: 'Hosted on a free website service', detail: host + ' is on ' + base + ', where anyone can make a page in minutes. Banks and big companies do not use these for logins.' });
  const sub = host.split('.').length - base.split('.').length;
  if (sub >= 3 && !known) f.push({ sev: 'medium', w: 0.2, title: 'Unusually long chain of subdomains', detail: 'Long addresses push the real domain (' + base + ') out of sight on phones.' });
  if (u.username || rawUrl.replace(/^https?:\/\//, '').split('/')[0].indexOf('@') !== -1) f.push({ sev: 'high', w: 0.45, title: 'Address contains "@"', detail: 'Everything before "@" is ignored by the browser. It is used to fake a trusted name.' });
  if (u.protocol === 'http:' && !SHORTENERS.has(host) && /^https?:\/\//i.test(rawUrl) && rawUrl.indexOf('http://') === 0) f.push({ sev: 'low', w: 0.1, title: 'Not encrypted (http, not https)', detail: 'Anything typed here can be read by others on the network.' });
  if (/(login|log-in|signin|sign-in|verify|verification|secure|account|update|confirm|unlock|suspend|wallet|recover|billing|webscr|auth)/i.test(host + u.pathname) && !known) {
    f.push({ sev: 'low', w: 0.12, title: 'Login or "verify" wording in the link', detail: 'Phishing links often use words like login, verify, secure or account.' });
  }
  if (rawUrl.length > 120 && !known) f.push({ sev: 'low', w: 0.08, title: 'Very long link', detail: 'Long links can hide where they really go.' });
  if (/\.(exe|scr|msi|apk|zip|rar|iso|img|js|vbs|bat|cmd|ps1|lnk|dmg)(\?|$)/i.test(u.pathname)) f.push({ sev: 'high', w: 0.45, title: 'Link downloads a program or archive', detail: 'Files like ' + u.pathname.split('/').pop() + ' can install malware.' });

  if (!deep) return { info: info, findings: f, checks: [] };

  // --- live lookups (in parallel)
  const checks = [];
  // On shared hosting (x.vercel.app, x.pages.dev, sites.google.com) the registered domain
  // belongs to the platform, so its age says nothing about the site. Skip it.
  const shared = isFreeHost(host) && !isFreeHostRoot(host);
  if (shared) checks.push({ name: 'Domain age (RDAP)', status: 'skipped', note: 'site is on shared hosting (' + base + '), so its own age cannot be looked up' });
  const [rdap, dnsA, page, op, vt, uh] = await Promise.all([
    isIp(host) || shared ? Promise.resolve(null) : rdapAge(base),
    isIp(host) ? Promise.resolve(null) : doh(host, 'A'),
    fetchPage(rawUrl),
    openPhishLookup(rawUrl, host),
    virusTotalLookup(rawUrl, base),
    urlhaus(rawUrl)
  ]);

  // Domain age
  if (rdap) {
    if (rdap.ok && rdap.ageDays != null) {
      info.ageDays = rdap.ageDays;
      info.registered = rdap.registered;
      info.registrar = rdap.registrar;
      if (rdap.ageDays < 30) f.push({ sev: 'critical', w: 0.6, title: 'Brand-new domain: ' + humanAge(rdap.ageDays) + ' old', detail: base + ' was registered on ' + rdap.registered.slice(0, 10) + '. Most scam sites are only days or weeks old.' });
      else if (rdap.ageDays < 180) f.push({ sev: 'low', w: 0.18, title: 'Young domain: ' + humanAge(rdap.ageDays) + ' old', detail: base + ' was registered on ' + rdap.registered.slice(0, 10) + '.' });
      else if (rdap.ageDays > 5 * 365) f.push({ sev: 'good', w: 0, trust: 0.75, title: 'Domain has existed for ' + humanAge(rdap.ageDays), detail: 'Old domains are less likely to be throwaway scam sites (not a guarantee).' });
      checks.push({ name: 'Domain age (RDAP)', status: 'ran', note: base + ': ' + humanAge(rdap.ageDays) });
      // Big brands register look-alikes of their own name through brand-protection registrars
      // to keep them away from scammers. A look-alike held there is probably the real company's.
      if (rdap.registrar && /markmonitor|csc corporate|corporation service company|com laude|safenames|brandshelter|nom-iq|ebrand/i.test(rdap.registrar)) {
        let softened = false;
        f.forEach(function (x) { if (/look-alike|Uses the name/.test(x.title)) { x.w = x.w * 0.45; x.sev = 'medium'; softened = true; } });
        if (softened) f.push({ sev: 'info', w: 0, title: 'Probably owned by the real brand', detail: 'It is registered through ' + rdap.registrar + ', a brand-protection registrar big companies use to buy up look-alike names. Still, use the official address.' });
      }
    } else if (rdap.ok && rdap.notFound) {
      f.push({ sev: 'high', w: 0.35, title: 'Domain is not registered', detail: base + ' has no registration record. It may be expired or taken down.' });
      checks.push({ name: 'Domain age (RDAP)', status: 'ran', note: 'not registered' });
    } else if (rdap.ok) {
      checks.push({ name: 'Domain age (RDAP)', status: 'ran', note: 'registry does not publish a creation date' });
    } else checks.push({ name: 'Domain age (RDAP)', status: 'error', note: rdap.error || 'registry did not answer' });
  }

  if (dnsA) {
    if (dnsA.status === 3 || (!dnsA.answers.length && dnsA.status === 0)) {
      f.push({ sev: 'medium', w: 0.2, title: 'Website does not exist anymore', detail: host + ' has no DNS record, so it does not load. It may have been taken down.' });
    }
    checks.push({ name: 'DNS lookup', status: 'ran', note: dnsA.answers.length ? 'resolves' : 'no record' });
  }

  // Live page
  if (page.ok) {
    info.finalUrl = page.finalUrl;
    info.redirects = page.chain.length - 1;
    const fh = new URL(page.finalUrl).hostname.toLowerCase();
    const fbase = baseDomain(fh);
    if (fbase !== base) {
      info.finalDomain = fbase;
      const finalKnown = isOfficialAny(fbase) || WELL_KNOWN.has(fbase);
      f.push({ sev: finalKnown ? 'info' : 'medium', w: finalKnown ? 0 : 0.2, title: 'Redirects to a different site', detail: 'The link sends you to ' + fh + (page.chain.length > 2 ? ' after ' + (page.chain.length - 1) + ' hops' : '') + '.' });
      // Re-run name checks on where it really lands
      brandSignals(fh).forEach(function (s) {
        f.push({ sev: s.kind === 'lookalike' ? 'critical' : 'high', w: s.kind === 'lookalike' ? 0.75 : 0.6, title: 'Final page impersonates ' + cap(s.brand), detail: 'After redirects you land on ' + fbase + ', not ' + BRANDS[s.brand][0] + '.' });
      });
      if (RISKY_TLDS[fh.split('.').pop()] && !finalKnown) f.push({ sev: 'medium', w: 0.25, title: 'Final site uses a high-abuse ending (.' + fh.split('.').pop() + ')', detail: fh });
    }
    if (page.html) {
      const h = inspectHtml(page.html, fh);
      info.pageTitle = h.title;
      const finalOfficial = isOfficialAny(fbase) || WELL_KNOWN.has(fbase);
      if (h.hasPassword && !finalOfficial) {
        const mismatch = h.brandsOnPage.filter(function (b) { return !isOfficialFor(fbase, b); });
        if (mismatch.length) f.push({ sev: 'critical', w: 0.7, title: 'Fake ' + cap(mismatch[0]) + ' login page', detail: 'The page asks for a password and shows "' + cap(mismatch[0]) + '", but it is on ' + fbase + '.' });
        else f.push({ sev: 'low', w: 0.12, title: 'Page asks for a password', detail: 'Only sign in if you typed the address yourself or are sure this is the real site.' });
      }
      if (h.hasCardField && !finalOfficial) f.push({ sev: 'medium', w: 0.25, title: 'Page asks for card details', detail: 'Check the address carefully before paying.' });
      if (h.externalFormTargets.length && h.hasPassword) f.push({ sev: 'high', w: 0.45, title: 'Form sends what you type to another site', detail: 'The login form posts to ' + h.externalFormTargets[0] + '.' });
      if (h.metaRefresh && !finalOfficial) f.push({ sev: 'low', w: 0.08, title: 'Page auto-redirects', detail: 'It forwards you somewhere else automatically.' });
    }
    checks.push({ name: 'Live page check', status: 'ran', note: 'HTTP ' + page.status + (info.redirects ? ', ' + info.redirects + ' redirect(s)' : '') });
  } else {
    checks.push({ name: 'Live page check', status: 'error', note: page.error || 'could not load' });
  }

  // Blocklists
  if (op.ran) {
    if (op.hit === 'url') f.push({ sev: 'critical', w: 0.97, block: true, title: 'On the OpenPhish phishing blocklist', detail: 'This exact link is a confirmed phishing page.', source: 'OpenPhish' });
    else if (op.hit === 'host') f.push({ sev: 'critical', w: 0.8, block: true, title: 'Domain is on the OpenPhish blocklist', detail: host + ' is hosting confirmed phishing pages.', source: 'OpenPhish' });
    checks.push({ name: 'OpenPhish blocklist', status: 'ran', note: op.hit ? 'LISTED' : 'not listed' });
  } else checks.push({ name: 'OpenPhish blocklist', status: 'error', note: op.error });

  if (vt.ran) {
    const us = (vt.url && vt.url.known && vt.url.stats) || {};
    const ds = (vt.domain && vt.domain.known && vt.domain.stats) || {};
    const mal = Math.max(us.malicious || 0, ds.malicious || 0);
    const susp = Math.max(us.suspicious || 0, ds.suspicious || 0);
    info.virustotal = { urlMalicious: us.malicious || 0, domainMalicious: ds.malicious || 0, engines: (us.harmless || 0) + (us.undetected || 0) + (us.malicious || 0) + (us.suspicious || 0) };
    if (mal >= 3) f.push({ sev: 'critical', w: 0.92, block: true, title: mal + ' security vendors flag this as malicious', detail: 'VirusTotal scan results for ' + (us.malicious >= 3 ? 'this link' : base) + '.', source: 'VirusTotal' });
    else if (mal >= 1) f.push({ sev: 'high', w: 0.45, title: mal + ' security vendor' + (mal > 1 ? 's' : '') + ' flag this', detail: 'VirusTotal shows a small number of detections. Treat with caution.', source: 'VirusTotal' });
    else if (susp >= 2) f.push({ sev: 'medium', w: 0.25, title: 'Marked suspicious by ' + susp + ' vendors', detail: 'VirusTotal', source: 'VirusTotal' });
    checks.push({ name: 'VirusTotal (70+ engines)', status: 'ran', note: mal ? mal + ' malicious' : (vt.url && vt.url.known ? 'clean' : 'link not scanned before; domain ' + (ds.malicious ? 'flagged' : 'clean')) });
  } else checks.push({ name: 'VirusTotal (70+ engines)', status: vt.skipped ? 'skipped' : 'error', note: vt.skipped ? 'API key not set' : vt.error });

  if (uh.ran) {
    if (uh.hit) f.push({ sev: 'critical', w: uh.status === 'online' ? 0.95 : 0.7, block: true, title: 'Listed on URLhaus malware database', detail: 'Known ' + (uh.threat || 'malware') + ' link (' + uh.status + ').', source: 'URLhaus' });
    checks.push({ name: 'URLhaus malware links', status: 'ran', note: uh.hit ? 'LISTED' : 'not listed' });
  } else checks.push({ name: 'URLhaus malware links', status: uh.skipped ? 'skipped' : 'error', note: uh.skipped ? 'API key not set' : uh.error });

  if (info.trusted && !f.some(function (x) { return x.block; })) {
    f.push({ sev: 'good', w: 0, trust: 0.35, title: base + ' is a well-known official site', detail: 'Still check the exact spelling of the address in your browser bar.' });
  }
  return { info: info, findings: f, checks: checks };
}

function cap(s) {
  const special = { paypal: 'PayPal', icloud: 'iCloud', usps: 'USPS', dhl: 'DHL', irs: 'IRS', linkedin: 'LinkedIn', bankofamerica: 'Bank of America',
    wellsfargo: 'Wells Fargo', capitalone: 'Capital One', americanexpress: 'American Express', tmobile: 'T-Mobile', cashapp: 'Cash App',
    ebay: 'eBay', fedex: 'FedEx', whatsapp: 'WhatsApp', docusign: 'DocuSign', metamask: 'MetaMask', sunpass: 'SunPass', ezpass: 'E-ZPass',
    alrajhi: 'Al Rajhi Bank', alrajhibank: 'Al Rajhi Bank', stcpay: 'STC Pay', snb: 'SNB', spl: 'Saudi Post', office365: 'Office 365', citibank: 'Citibank' };
  return special[s] || s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------- text analysis

const TEXT_RULES = [
  { id: 'urgency', w: 0.22, sev: 'medium', title: 'Pressure to act fast', re: /\b(urgent(ly)?|immediately|within (24|48|12|72) ?(hours|hrs|h)|act now|final (notice|warning|reminder)|last (warning|chance|notice)|expires? (today|soon|in)|right away|asap|don'?t delay|time.sensitive)\b/i, detail: 'Scammers rush you so you do not stop to think.' },
  { id: 'threat', w: 0.3, sev: 'high', title: 'Threatens to lock or close your account', re: /\b(account|card|service|access|profile|apple id|mailbox|subscription)\b.{0,40}\b(suspend(ed)?|lock(ed)?|disabled|deactivat\w*|restricted|on hold|terminat\w*|blocked|closed|limited)\b/i, detail: 'Fake "your account is locked" alerts are the most common phishing trick.' },
  { id: 'verify', w: 0.3, sev: 'high', title: 'Asks you to "verify" or "update" your details', re: /\b(verify|confirm|update|validate|re-?activate|reconfirm|unlock)\b.{0,30}\b(account|identity|information|info|details|payment|password|billing|card|apple id|credentials)\b/i, detail: 'Real companies rarely ask you to confirm details through a link.' },
  { id: 'share_code', w: 0.55, sev: 'critical', title: 'Asks you to share a code or password', re: /\b(send|share|give|tell|read|forward|reply with|text (me|us) (back|the))\b.{0,40}\b(code|otp|pin|password|passcode|verification|6.digit)\b/i, detail: 'Never share a login code. No real company or person needs it. This is how accounts get stolen.' },
  { id: 'sensitive', w: 0.18, sev: 'medium', title: 'Mentions passwords, PINs or ID numbers', re: /\b(password|passcode|one.time (code|password)|\botp\b|security code|ssn|social security number|card number|cvv|routing number|iqama|national id)\b/i, detail: 'Be careful any time a message brings up sensitive numbers.' },
  { id: 'payment', w: 0.38, sev: 'high', title: 'Asks for gift cards, crypto or wire transfer', re: /\b(gift ?cards?|itunes card|apple card code|google play card|steam card|bitcoin|\bbtc\b|usdt|tether|crypto(currency)?|wire (transfer|the money)|western union|moneygram|bitcoin atm)\b/i, detail: 'Payments that cannot be reversed are what scammers want. No government or company asks for gift cards.' },
  { id: 'money_ask', w: 0.22, sev: 'medium', title: 'Asks you to send money', re: /\b(send|transfer|wire|lend|loan|pay)\b( me| us| him| her)?.{0,25}(\$\s?\d[\d,]*|\d[\d,]*\s?(dollars|usd|sar|riyals?))/i, detail: 'Any surprise request for money is a top scam sign, even from a "friend" or "family member". Call them on their old number to check.' },
  { id: 'p2p', w: 0.15, sev: 'low', title: 'Mentions Zelle, Cash App or Venmo', re: /\b(zelle|cash ?app|venmo|paypal friends)\b/i, detail: 'Instant transfers usually cannot be reversed. Scammers love them.' },
  { id: 'prize', w: 0.38, sev: 'high', title: 'Says you won a prize or reward', re: /\b(you('ve| have)? (won|been selected)|winner|congratulations|claim (your|the) (prize|reward|gift|refund|money)|lottery|sweepstakes|free (iphone|gift|money)|cash prize|reward points? (expire|redeem))\b/i, detail: 'If you did not enter, you did not win.' },
  { id: 'delivery', w: 0.4, sev: 'high', title: 'Package delivery problem', re: /\b(package|parcel|shipment|delivery|order)\b.{0,50}\b(fail(ed)?|unable|could not be delivered|held|pending|on hold|incomplete address|redeliver\w*|reschedule|customs fee|small fee|address (issue|error|update))\b/i, detail: 'Fake USPS/DHL/Aramex "delivery failed" texts are everywhere. Track packages only on the carrier\'s own app or site.' },
  { id: 'toll', w: 0.45, sev: 'high', title: 'Unpaid toll message', re: /\b(toll|e-?z ?pass|sunpass|fastrak|txtag|toll ?by ?plate)\b.{0,60}\b(unpaid|outstanding|balance|due|fee|penalt\w*|overdue)\b|\bunpaid tolls?\b/i, detail: 'Fake toll texts are a huge scam wave (the FBI has warned about them). Check only on the real toll website.' },
  { id: 'gov', w: 0.25, sev: 'medium', title: 'Claims to be a government agency', re: /\b(irs|tax refund|social security administration|\bssa\b|uscis|immigration|customs and border|\bdmv\b|department of (motor|revenue)|absher|ministry of interior|police department|federal agent)\b/i, detail: 'Government agencies do not text or email out of the blue asking for money or personal info.' },
  { id: 'legal', w: 0.35, sev: 'high', title: 'Threat of arrest, lawsuit or fines', re: /\b(arrest(ed)?|warrant|lawsuit|legal action|court (date|order|summons)|criminal|penalt(y|ies)|deport\w*|fine(s|d)? of)\b/i, detail: 'Scary legal threats are used to make you panic and pay.' },
  { id: 'techsupport', w: 0.4, sev: 'high', title: 'Fake tech support or subscription renewal', re: /\b(virus|infected|hacked|compromised|malware|trojan)\b.{0,60}\b(call|contact|dial)\b|\b(norton|mcafee|geek squad|windows defender)\b.{0,60}\b(renew\w*|charged|subscription|invoice|order)\b/i, detail: 'Real antivirus and tech companies do not ask you to call a number from a pop-up or random email.' },
  { id: 'charge', w: 0.3, sev: 'medium', title: 'Fake charge or "unauthorized purchase" alert', re: /\b(you('ve| have) been charged|order (has been )?(placed|confirmed) for|transaction of \$?\d|unauthori[sz]ed (purchase|transaction|login|sign.?in|access|charge)|if (you did not|this wasn'?t you|you didn'?t) (make|authori[sz]e|place|recogni[sz]e))\b/i, detail: 'This makes you panic and call or click. Check your account directly in the official app instead.' },
  { id: 'job', w: 0.4, sev: 'high', title: 'Too-good-to-be-true job offer', re: /\b(work from home|earn \$?\d[\d,]*\s*(\+\s*)?(per|a|\/)\s*(day|hour|week)|no experience (needed|required)|daily pay|part.?time (job|role|position).{0,40}\$\d|hiring (immediately|now).{0,40}(telegram|whatsapp)|send you a check|purchase (equipment|supplies) (with|from)|mystery shopper|reshipping|like (videos|posts) and earn)\b/i, detail: 'Fake recruiters promise easy money, then ask you to pay or deposit a check. Real jobs interview you first.' },
  { id: 'offplatform', w: 0.15, sev: 'low', title: 'Wants to move the chat to another app', re: /\b(telegram|whatsapp|signal|wechat|text me (at|on)|add me on)\b/i, detail: 'Scammers move you to apps where they cannot be reported or traced.' },
  { id: 'newnumber', w: 0.35, sev: 'high', title: '"New number" or "wrong number" opener', re: /\b(hi (mom|mum|dad)|my new number|lost my phone|this is my new|changed my number|sorry,? wrong number|is this [a-z]+\?)\b/i, detail: 'These openers start family-emergency and romance/crypto scams.' },
  { id: 'greeting', w: 0.15, sev: 'low', title: 'Generic greeting ("Dear Customer")', re: /\b(dear (customer|user|client|member|valued|sir|madam|account ?holder|beneficiary|friend)|hello (customer|user)|attention:? (customer|user))\b/i, detail: 'Your real bank knows your name.' },
  { id: 'clicklink', w: 0.12, sev: 'low', title: 'Pushes you to click a link', re: /\b(click (here|the link|below|on the link)|tap (the link|here|below)|follow (this|the) link|visit the link|open the link)\b/i, detail: 'Go to the site yourself instead of using the link.' },
  { id: 'callnow', w: 0.15, sev: 'low', title: 'Asks you to call a phone number', re: /\b(call|dial|contact)( us)?( now| immediately| at| on)?\s*[:\-]?\s*(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/i, detail: 'Look up the number on the company\'s real website instead.' },
  { id: 'attachment', w: 0.3, sev: 'high', title: 'Mentions a risky file type', re: /\b[\w-]+\.(zip|rar|7z|iso|img|exe|scr|vbs|js|html?|lnk|xlsm|docm|one|msi|apk)\b/i, detail: 'Files like these can install malware. Do not open unexpected attachments.' },
  { id: 'refund', w: 0.3, sev: 'medium', title: 'Promises a refund or money back', re: /\b(refund (of|for|is) \$?\d|eligible for (a )?refund|overpaid|overpayment|claim your refund|stimulus (check|payment)|unclaimed (funds|money))\b/i, detail: 'Refund promises are used to collect bank details.' },
  { id: 'crypto_invest', w: 0.4, sev: 'high', title: 'Investment or crypto "opportunity"', re: /\b(guaranteed (returns?|profit)|double your (money|bitcoin)|investment (opportunity|platform)|trading (platform|signals)|\d{2,3}% (profit|return)|forex|mining pool|airdrop)\b/i, detail: 'Guaranteed profits do not exist. "Pig butchering" crypto scams start like this.' },
  { id: 'secrecy', w: 0.25, sev: 'medium', title: 'Asks you to keep it secret', re: /\b(don'?t tell (anyone|anybody|your|dad|mom|mum|my)|keep (this|it) (confidential|secret|between us|quiet)|do not (share|discuss|tell) (this|anyone))\b/i, detail: 'Scammers isolate you so nobody can warn you.' },
  // Arabic: common Saudi/Gulf scam wording
  { id: 'ar_scam', w: 0.35, sev: 'high', title: 'Arabic scam wording (account update / prize / delivery)', re: /(تحديث (بيانات|البيانات)|إيقاف (الحساب|حسابك)|تم إيقاف|ربحت|مبروك|جائزة|رمز التحقق|كود التحقق|شحنتك|الشحنة معلقة|رسوم توصيل|أبشر|سداد المخالفة)/, detail: 'Fake bank, Absher and delivery messages in Arabic use these phrases.' }
];

function analyzeText(text) {
  const out = [];
  const body = String(text || '').slice(0, 20000);
  TEXT_RULES.forEach(function (r) {
    const m = body.match(r.re);
    if (m) out.push({ sev: r.sev, w: r.w, title: r.title, detail: r.detail, evidence: m[0].slice(0, 80), group: 'text' });
  });
  // Brand mentioned in text (used to compare with sender / links)
  const low = body.toLowerCase();
  const brands = Object.keys(BRANDS).filter(function (b) { return new RegExp('\\b' + b.replace(/(.)/g, '$1') + '\\b').test(low); });
  if (/bank of america/.test(low)) brands.push('bankofamerica');
  if (/wells fargo/.test(low)) brands.push('wellsfargo');
  if (/cash app/.test(low)) brands.push('cashapp');
  if (/(e-?z ?pass)/.test(low)) brands.push('ezpass');
  if (/al ?rajhi|الراجحي/.test(low)) brands.push('alrajhi');
  return { findings: out, brands: Array.from(new Set(brands)) };
}

// ---------------------------------------------------------------- email analysis

function parseEmail(raw) {
  const text = String(raw || '').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  // Headers are only "real" if the paste starts with header lines.
  let i = 0;
  const headers = {};
  let lastKey = null;
  let headerLines = 0;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') { if (headerLines) { i++; break; } continue; }
    const hm = line.match(/^([A-Za-z][A-Za-z0-9-]{1,40}):\s?(.*)$/);
    if (hm) {
      lastKey = hm[1].toLowerCase();
      headers[lastKey] = headers[lastKey] ? headers[lastKey] + '\n' + hm[2] : hm[2];
      headerLines++;
    } else if (/^\s/.test(line) && lastKey) {
      headers[lastKey] += ' ' + line.trim();
    } else break;
  }
  const hasFullHeaders = !!(headers['received'] || headers['authentication-results'] || headers['return-path'] || headers['dkim-signature'] || headers['message-id']);
  const body = headerLines ? lines.slice(i).join('\n') : text;
  return { headers: headers, hasFullHeaders: hasFullHeaders, body: body };
}

function parseAddress(v) {
  if (!v) return null;
  v = String(v).split('\n')[0];
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  const addr = (m ? m[2] : (v.match(/[\w.+'-]+@[\w.-]+\.[a-z]{2,}/i) || [''])[0]).trim().toLowerCase();
  const name = m ? m[1].trim() : '';
  const domain = addr.indexOf('@') !== -1 ? addr.split('@')[1] : '';
  return { name: name, address: addr, domain: domain };
}

async function analyzeEmailHeaders(parsed, textBrands) {
  const f = [];
  const checks = [];
  const info = {};
  const h = parsed.headers;
  // A pasted email without headers: try to find "From: Name <x@y>" anywhere.
  let fromRaw = h['from'];
  if (!fromRaw) {
    const m = parsed.body.match(/^\s*from:\s*(.+)$/im);
    if (m) fromRaw = m[1];
  }
  const from = parseAddress(fromRaw);
  const replyTo = parseAddress(h['reply-to']);
  const returnPath = parseAddress(h['return-path']);
  info.from = from;
  info.hasFullHeaders = parsed.hasFullHeaders;

  if (!from || !from.domain) {
    checks.push({ name: 'Sender check', status: 'skipped', note: 'no sender address found in the paste' });
    return { findings: f, checks: checks, info: info };
  }
  const sbase = baseDomain(from.domain);
  info.senderDomain = sbase;
  const senderOfficial = isOfficialAny(sbase);

  // Display-name spoofing: "PayPal Security <random@gmail.com>"
  const nameLow = (from.name || '').toLowerCase();
  const nameEmail = (from.name || '').match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i);
  if (nameEmail && nameEmail[0].toLowerCase() !== from.address) {
    f.push({ sev: 'critical', w: 0.65, title: 'Sender name shows a fake email address', detail: 'It displays "' + nameEmail[0] + '" but really comes from ' + from.address + '.' });
  }
  const nameBrands = Object.keys(BRANDS).filter(function (b) { return nameLow.replace(/\s+/g, '').indexOf(b) !== -1; });
  const claimed = Array.from(new Set(nameBrands.concat(textBrands)));
  const claimedMismatch = claimed.filter(function (b) { return !isOfficialFor(sbase, b); });
  if (FREE_MAIL.has(sbase) && claimedMismatch.length) {
    f.push({ sev: 'critical', w: 0.65, title: 'Claims to be ' + cap(claimedMismatch[0]) + ' but sent from a free ' + sbase + ' account', detail: 'Real companies email from their own domain, never from Gmail, Outlook or Yahoo.' });
  } else if (nameBrands.length && nameBrands.some(function (b) { return !isOfficialFor(sbase, b); })) {
    const b = nameBrands.find(function (x) { return !isOfficialFor(sbase, x); });
    f.push({ sev: 'high', w: 0.5, title: 'Sender name says "' + cap(b) + '" but the address does not match', detail: 'The email comes from ' + from.address + ', not from ' + BRANDS[b][0] + '.' });
  }
  brandSignals(from.domain).forEach(function (s) {
    f.push({ sev: s.kind === 'lookalike' ? 'critical' : 'high', w: s.kind === 'lookalike' ? 0.75 : 0.55, title: 'Sender domain ' + (s.kind === 'lookalike' ? 'is a look-alike of ' : 'pretends to be ') + cap(s.brand), detail: from.domain + ' is not ' + BRANDS[s.brand][0] + '.' });
  });

  if (replyTo && replyTo.domain && baseDomain(replyTo.domain) !== sbase) {
    f.push({ sev: 'high', w: FREE_MAIL.has(baseDomain(replyTo.domain)) ? 0.45 : 0.35, title: 'Replies go to a different address', detail: 'From ' + from.address + ', but if you hit Reply it goes to ' + replyTo.address + '.' });
  }
  if (returnPath && returnPath.domain && baseDomain(returnPath.domain) !== sbase && !senderOfficial) {
    f.push({ sev: 'low', w: 0.1, title: 'Bounce address is a different domain', detail: 'Return-Path: ' + returnPath.domain + '. Common with mailing services, but worth noting.' });
  }

  // SPF / DKIM / DMARC from Authentication-Results (added by the receiving mail server)
  const ar = [h['authentication-results'], h['arc-authentication-results'], h['received-spf']].filter(Boolean).join(' ').toLowerCase();
  if (ar) {
    const spf = (ar.match(/spf=(\w+)/) || ar.match(/^(pass|fail|softfail|neutral|none)/) || [])[1];
    const dkim = (ar.match(/dkim=(\w+)/) || [])[1];
    const dmarc = (ar.match(/dmarc=(\w+)/) || [])[1];
    info.auth = { spf: spf || 'unknown', dkim: dkim || 'unknown', dmarc: dmarc || 'unknown' };
    if (dmarc === 'fail') f.push({ sev: 'critical', w: 0.7, title: 'DMARC failed: sender is forged', detail: 'The receiving server could not confirm this email really came from ' + sbase + '.' });
    if (spf === 'fail') f.push({ sev: 'high', w: 0.5, title: 'SPF failed', detail: 'The server that sent this is not allowed to send for ' + sbase + '.' });
    else if (spf === 'softfail') f.push({ sev: 'medium', w: 0.25, title: 'SPF soft-fail', detail: 'The sending server is probably not authorized for ' + sbase + '.' });
    if (dkim === 'fail') f.push({ sev: 'high', w: 0.4, title: 'DKIM signature failed', detail: 'The email was changed or the signature is fake.' });
    if (spf === 'pass' && dkim === 'pass' && dmarc === 'pass') f.push({ sev: 'good', w: 0, trust: senderOfficial ? 0.45 : 0.85, title: 'SPF, DKIM and DMARC all passed', detail: 'It really came from ' + sbase + '. That proves who sent it, not that ' + sbase + ' is honest.' });
    checks.push({ name: 'Email authentication (SPF/DKIM/DMARC)', status: 'ran', note: 'SPF ' + (spf || '?') + ', DKIM ' + (dkim || '?') + ', DMARC ' + (dmarc || '?') });
  } else {
    checks.push({ name: 'Email authentication (SPF/DKIM/DMARC)', status: 'skipped', note: parsed.hasFullHeaders ? 'no Authentication-Results header' : 'paste the full headers ("Show original") to run this' });
  }

  // DNS posture + age of the sending domain
  if (!FREE_MAIL.has(sbase)) {
    const [mx, dmarcRec, spfRec, rdap] = await Promise.all([doh(sbase, 'MX'), doh('_dmarc.' + sbase, 'TXT'), doh(sbase, 'TXT'), rdapAge(sbase)]);
    if (mx && !mx.answers.length) f.push({ sev: 'medium', w: 0.25, title: 'Sender domain cannot receive email', detail: sbase + ' has no mail server (MX). Real businesses can be replied to.' });
    const dm = dmarcRec ? dmarcRec.answers.find(function (a) { return /v=dmarc1/i.test(a); }) : null;
    const sp = spfRec ? spfRec.answers.find(function (a) { return /v=spf1/i.test(a); }) : null;
    if (dmarcRec && !dm && spfRec && !sp) f.push({ sev: 'low', w: 0.12, title: 'Sender domain has no SPF or DMARC', detail: 'Anyone can fake email from ' + sbase + '.' });
    info.dns = { mx: mx ? mx.answers.length : null, dmarc: dm || null, spf: sp || null };
    checks.push({ name: 'Sender DNS (MX/SPF/DMARC)', status: mx ? 'ran' : 'error', note: [mx && mx.answers.length ? 'MX ok' : 'no MX', sp ? 'SPF ok' : 'no SPF', dm ? 'DMARC ' + ((dm.match(/p=(\w+)/i) || [])[1] || 'set') : 'no DMARC'].join(', ') });
    if (rdap.ok && rdap.ageDays != null) {
      info.senderAgeDays = rdap.ageDays;
      if (rdap.ageDays < 30) f.push({ sev: 'critical', w: 0.6, title: 'Sender domain is ' + humanAge(rdap.ageDays) + ' old', detail: sbase + ' was registered on ' + rdap.registered.slice(0, 10) + '. Brand-new sender domains are a big red flag.' });
      else if (rdap.ageDays < 180) f.push({ sev: 'medium', w: 0.3, title: 'Sender domain is young (' + humanAge(rdap.ageDays) + ')', detail: 'Registered ' + rdap.registered.slice(0, 10) + '.' });
      checks.push({ name: 'Sender domain age (RDAP)', status: 'ran', note: humanAge(rdap.ageDays) });
    }
  }
  if (senderOfficial && !f.some(function (x) { return x.w >= 0.4; }) && info.auth && info.auth.dmarc === 'pass') {
    info.verifiedOfficial = true;
  }
  return { findings: f, checks: checks, info: info };
}

// ---------------------------------------------------------------- scoring

function combine(findings) {
  let keep = 1;
  let trust = 1;
  let floor = 0;
  findings.forEach(function (x) {
    if (x.w) keep *= (1 - Math.min(0.99, x.w));
    if (x.trust) trust = Math.min(trust, x.trust);
    if (x.block) floor = Math.max(floor, Math.round(x.w * 100));
  });
  // An old domain or a passing check should not hide a critical red flag.
  if (findings.some(function (x) { return x.sev === 'critical'; })) trust = Math.max(trust, 0.9);
  let score = Math.round((1 - keep) * 100 * trust);
  score = Math.max(score, floor);
  return Math.min(99, Math.max(0, score));
}

function verdictFor(score) {
  if (score >= 60) return { verdict: 'scam', label: 'Likely Scam', summary: 'Strong warning signs. Do not click, reply, pay or share anything.' };
  if (score >= 25) return { verdict: 'suspicious', label: 'Suspicious', summary: 'Some red flags. Verify through the official app or website before doing anything.' };
  return { verdict: 'safe', label: 'No Major Red Flags', summary: 'Nothing serious found. That is not a guarantee, so stay careful with links and payments.' };
}

function adviceFor(verdict, type, findings) {
  const ids = new Set(findings.map(function (f) { return f.id || f.title; }));
  const a = [];
  if (verdict === 'scam' || verdict === 'suspicious') {
    a.push('Do not click links or open attachments in it.');
    if (type === 'email') a.push('Do not reply. Report it as phishing in your mail app, then delete it.');
    if (type === 'message') a.push('Do not reply (not even "STOP"). Forward scam texts to 7726 (SPAM) in the US, then block the number.');
    a.push('If it claims to be a company, open their official app or type their website yourself.');
    if (findings.some(function (f) { return /code|password/i.test(f.title); })) a.push('If you already shared a code or password: change the password now and turn on 2FA.');
    if (findings.some(function (f) { return /gift|crypto|wire|Zelle/i.test(f.title); })) a.push('If you already paid: call your bank right away and report it at reportfraud.ftc.gov.');
  } else {
    a.push('Still type important sites yourself instead of using links.');
    a.push('Never share login codes, even with someone who sounds official.');
  }
  return a;
}

// ---------------------------------------------------------------- main

async function analyzePhoneReport(input, region, started) {
  const p = await phoneEngine.analyzePhone(input, region, { home: region === 'SA' ? '966' : region === 'US' ? '1' : null });
  if (p.error) return { ok: false, error: p.error };
  const findings = p.findings;
  if (!findings.some(function (f) { return f.w >= 0.25; })) {
    findings.push({ sev: 'info', w: 0, title: 'No warning signs in the number itself', detail: 'That does not mean the caller is honest: scammers can fake (spoof) any number, even your bank\'s. Check the reports below.' });
  }
  const score = combine(findings);
  const v = verdictFor(score);
  if (v.verdict === 'safe') v.summary = 'Nothing wrong with the number itself. Caller ID can be faked, so judge the call by what they ask for.';
  const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4, good: 5 };
  findings.sort(function (a, b) { return (order[a.sev] - order[b.sev]) || (b.w - a.w); });
  const advice = v.verdict === 'safe' ? [
    'Never give a code, password or payment to someone who called you. Hang up and call the official number yourself.',
    'Real banks, the IRS and police never ask for gift cards, crypto or wire transfers.',
    'Search the reports below to see if others got calls from this number.'
  ] : [
    'Do not call or text back.',
    'Block the number. Do not press any keys or say "yes" if it calls again.',
    'If you already paid or shared a code, call your bank now and change your passwords.'
  ];
  return {
    ok: true, type: 'phone', score: score, verdict: v.verdict, verdictLabel: v.label, summary: v.summary,
    findings: findings.map(function (f) { return { severity: f.sev, title: f.title, detail: f.detail, evidence: null, source: null }; }),
    urls: [], email: null, phone: p.info, checks: p.checks, advice: advice, tookMs: Date.now() - started
  };
}

async function analyze(type, input, opts) {
  opts = opts || {};
  const started = Date.now();
  input = String(input || '').slice(0, 50000);
  if (type === 'phone') return analyzePhoneReport(input, opts.region || 'US', started);
  let findings = [];
  let checks = [];
  const urls = [];
  let emailInfo = null;

  let text = input;
  let textBrands = [];
  if (type === 'email') {
    const parsed = parseEmail(input);
    const t = analyzeText(parsed.body + ' ' + (parsed.headers.subject || ''));
    textBrands = t.brands;
    findings = findings.concat(t.findings);
    const e = await analyzeEmailHeaders(parsed, textBrands);
    findings = findings.concat(e.findings);
    checks = checks.concat(e.checks);
    emailInfo = e.info;
    text = parsed.body;
    // If the email passes auth from an official brand domain, the wording is much less worrying.
    if (e.info.verifiedOfficial) findings.forEach(function (f) { if (f.group === 'text') f.w = f.w * 0.4; });
  } else if (type === 'message') {
    const t = analyzeText(input);
    textBrands = t.brands;
    findings = findings.concat(t.findings);
  }

  let list = type === 'url' ? extractUrls(input).slice(0, 1) : extractUrls(text);
  if (type === 'url' && !list.length) {
    const guess = input.trim().split(/\s+/)[0];
    if (guess) list = extractUrls('https://' + guess.replace(/^https?:\/\//, ''));
  }
  if (type === 'url' && !list.length) {
    return { ok: false, error: 'That does not look like a website address. Try something like example.com/login.' };
  }

  // Deep-check the first 3 links (live lookups); light-check the rest.
  const results = await Promise.all(list.map(function (u, idx) { return analyzeUrl(u, idx < 3); }));

  // One extra Safe Browsing call for every link at once.
  if (list.length) {
    const sb = await safeBrowsing(list.concat(results.map(function (r) { return r.info.finalUrl; }).filter(Boolean)));
    if (sb.ran) {
      results.forEach(function (r) {
        const hit = sb.hits[r.info.url] || (r.info.finalUrl && sb.hits[r.info.finalUrl]);
        if (hit) r.findings.push({ sev: 'critical', w: 0.98, block: true, title: 'Google Safe Browsing: ' + hit.replace(/_/g, ' ').toLowerCase(), detail: 'Google has flagged this link as dangerous.', source: 'Google Safe Browsing' });
      });
      checks.push({ name: 'Google Safe Browsing', status: 'ran', note: Object.keys(sb.hits).length ? 'FLAGGED' : 'not flagged' });
    } else checks.push({ name: 'Google Safe Browsing', status: sb.skipped ? 'skipped' : 'error', note: sb.skipped ? 'API key not set' : sb.error });
  }

  results.forEach(function (r) {
    r.findings.forEach(function (f) {
      // Scale down link red flags on trusted official domains.
      if (r.info.trusted && f.w && !f.block) f.w = f.w * 0.35;
      if (list.length > 1 && f.sev !== 'good') f.title = f.title + ' (' + r.info.host + ')';
    });
    // Trust from a single URL should not cancel red flags found in the message text.
    if (type !== 'url') r.findings = r.findings.filter(function (f) { return !f.trust; }).concat(r.findings.filter(function (f) { return f.trust; }).map(function (f) { return Object.assign({}, f, { trust: 0 }); }));
    findings = findings.concat(r.findings);
    urls.push(r.info);
    (r.checks || []).forEach(function (c) { checks.push(Object.assign({}, c, { name: c.name + (list.length > 1 ? ' — ' + r.info.host : '') })); });
  });

  // Message/email: a brand is mentioned but the link goes elsewhere.
  if (type !== 'url' && textBrands.length && urls.length) {
    urls.forEach(function (ui) {
      const dest = ui.finalDomain || ui.domain;
      if (!dest) return;
      const b = textBrands.find(function (br) { return !isOfficialFor(dest, br) && !isOfficialFor(ui.domain, br); });
      if (b && !SHORTENERS.has(ui.host) && !WELL_KNOWN.has(dest)) {
        findings.push({ sev: 'high', w: 0.5, title: 'Mentions ' + cap(b) + ' but the link goes to ' + dest, detail: 'The real ' + cap(b) + ' site is ' + BRANDS[b][0] + '.' });
      }
    });
  }
  if (type !== 'url' && !urls.length) checks.push({ name: 'Link scanning', status: 'skipped', note: 'no links found in the text' });

  // Phone numbers inside a message or email: check the first one.
  let phoneInfo = null;
  if (type !== 'url') {
    const phones = phoneEngine.extractPhones(text);
    if (phones.length) {
      const claimsBank = textBrands.some(function (b) { return /alrajhi|snb|absher|stcpay|chase|bank|wells|citi|capital|irs/.test(b); });
      const p = await phoneEngine.analyzePhone(phones[0], /^(\+|00)?966|^05/.test(phones[0].replace(/[\s()-]/g, '')) ? 'SA' : 'US', { claimsBank: claimsBank, noSearch: true });
      if (!p.error) {
        phoneInfo = p.info;
        p.findings.forEach(function (f) { if (f.sev !== 'info') findings.push(Object.assign({}, f, { title: f.title + ' (' + p.info.display + ')' })); });
        checks.push({ name: 'Phone number in the text', status: 'ran', note: p.info.display + ' — ' + p.info.type });
      }
    }
  }
  checks.unshift({ name: 'Scam-pattern rules (' + TEXT_RULES.length + ' patterns)', status: type === 'url' ? 'skipped' : 'ran', note: type === 'url' ? 'not needed for a single link' : findings.filter(function (f) { return f.group === 'text'; }).length + ' matched' });

  // For trust signals on a message, cap the reduction.
  findings.forEach(function (f) { if (f.trust === 0) delete f.trust; });
  const score = combine(findings);
  const v = verdictFor(score);
  const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4, good: 5 };
  findings.sort(function (a, b) { return (order[a.sev] - order[b.sev]) || (b.w - a.w); });

  return {
    ok: true,
    type: type,
    score: score,
    verdict: v.verdict,
    verdictLabel: v.label,
    summary: v.summary,
    findings: findings.map(function (f) { return { severity: f.sev, title: f.title, detail: f.detail, evidence: f.evidence || null, source: f.source || null }; }),
    urls: urls,
    email: emailInfo,
    phone: phoneInfo,
    checks: checks,
    advice: adviceFor(v.verdict, type, findings),
    tookMs: Date.now() - started
  };
}

module.exports = {
  analyze: analyze,
  // exported for tests
  _internal: { extractUrls: extractUrls, brandSignals: brandSignals, baseDomain: baseDomain, isPrivateIp: isPrivateIp, analyzeText: analyzeText, parseEmail: parseEmail, combine: combine }
};
