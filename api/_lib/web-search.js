// api/_lib/web-search.js
// "Search everywhere" for a phone number: runs a real web search, keeps only pages that
// actually contain the number, counts scam/spam reports, and pulls out the names and
// labels that public pages put next to the number (e.g. "Comcast", "Medicare scam").
//
// Uses whichever search key is set in Vercel (first match wins):
//   BRAVE_SEARCH_KEY  (api.search.brave.com)
//   TAVILY_API_KEY    (api.tavily.com)
//   SERPER_API_KEY    (google.serper.dev, Google results)
//
// Privacy rule: people-search / background-check sites are always dropped, so this
// cannot be used to unmask a private person's name and address.

'use strict';

const PEOPLE_SEARCH = ['whitepages.com', 'spokeo.com', 'beenverified.com', 'truepeoplesearch.com', 'fastpeoplesearch.com', 'intelius.com',
  'peoplefinders.com', 'radaris.com', 'thatsthem.com', 'mylife.com', 'instantcheckmate.com', 'truthfinder.com', 'spydialer.com',
  'usphonebook.com', 'nuwber.com', 'cyberbackgroundchecks.com', 'peoplelooker.com', 'searchpeoplefree.com', 'zabasearch.com',
  'addresses.com', '411.com', 'anywho.com', 'clustrmaps.com', 'peoplesearchnow.com', 'smartbackgroundchecks.com', 'publicrecordsnow.com',
  'fastbackgroundcheck.com', 'idcrawl.com', 'socialcatfish.com', 'peekyou.com', 'pipl.com', 'checkpeople.com', 'peoplewhiz.com',
  'officialusa.com', 'neighbor.report', 'advancedbackgroundchecks.com', 'veripages.com', 'reversephonecheck.com', 'callersmart.com',
  'phonebooks.com', 'infotracer.com', 'publicdatausa.com', 'locatefamily.com', 'peoplebyname.com', 'unmask.com', 'usa-people-search.com',
  'searchpeoplefree.com', 'freepeopledirectory.com', 'premierbackgroundchecks.com', 'persopo.com', 'golookup.com', 'ussearch.com'];

const SCAM_WORDS = /\b(scam(mer|mers|s)?|spam(mer)?|fraud(ulent)?|robo-?calls?|phishing|harass(ing|ment)?|fake|impersonat\w*|extort\w*|do ?n[o']?t (answer|pick up|call back)|telemarket\w*|suspicious|pretend\w* to be|posing as|warrant|social security scam|irs scam|unwanted call)\b/i;

const GENERIC = new Set(('phone number numbers call calls caller callers called who whose reverse lookup look up search free report reports reported ' +
  'scam scams spam complaints complaint area code home page reviews review find people owner owners cell mobile unknown info information ' +
  'details location telephone contact us usa united states caller id identify identification is this calling me answer should i ' +
  'telemarketer telemarketing robocall robocalls the a an of for and or to from on in at by with tel phone-number missed details business ' +
  'customer service toll free toll-free number lookup official site website login sign in got get getting received receiving ' +
  'impersonator impersonators scammer scammers fraudster texts text message messages sms whatsapp rating score safe trusted dangerous ' +
  'harassing unsolicited robocaller ringing rang missed spoof spoofed spoofing alert warning beware').split(' '));

// Trims filler words off a phrase: "Who called me? Social Security Administration impersonator" -> "Social Security Administration"
function cleanLabel(seg) {
  seg = String(seg || '').replace(/\br\/\w+/g, ' ').replace(/\(?\+?\d[\d\s().-]{6,}\d\)?/g, ' ').replace(/\s+/g, ' ').trim();
  const parts = seg.split(/[?!]\s*/).map(function (p) { return p.trim(); }).filter(Boolean);
  seg = parts.length ? parts[parts.length - 1] : '';
  seg = seg.split(/\.\s/)[0].replace(/[.,;:"]+$/g, '').trim();
  let words = seg.split(/\s+/).filter(Boolean);
  const isGeneric = function (w) { return GENERIC.has(w.toLowerCase().replace(/[^a-z0-9&'-]/g, '')); };
  while (words.length && isGeneric(words[0])) words.shift();
  while (words.length && isGeneric(words[words.length - 1])) words.pop();
  if (!words.length || words.length > 5) return null;
  if (!/^[A-Z0-9]/.test(words[0])) return null;
  const out = words.join(' ');
  if (out.length < 3 || out.length > 45 || /\d{3,}/.test(out)) return null;
  return out;
}

const SITE_LABELS = /^(reddit|800notes|tellows|youtube|facebook|twitter|x|instagram|tiktok|linkedin|yelp|bbb|better business bureau|nomorobo|robokiller|hiya|truecaller|shouldianswer|should i answer|whocallsme|who calls me|callercenter|callercomplaints|okcaller|showcaller|sync\.me|numlookup|wikipedia|quora|google|bing|scam detector|scamwatch|whocalled|who called us|calleridtest|unknownphone|lookup\.robokiller)$/i;

const cache = new Map(); // e164 -> { at, data }

function strip(html) {
  return String(html || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}

function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } }

function isPeopleSearch(host) {
  return PEOPLE_SEARCH.some(function (d) { return host === d || host.endsWith('.' + d); });
}

async function timed(url, opts, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(function () { ctrl.abort(); }, ms || 7000);
  try { return await fetch(url, Object.assign({}, opts, { signal: ctrl.signal })); } finally { clearTimeout(t); }
}

async function runSearch(query) {
  if (process.env.BRAVE_SEARCH_KEY) {
    const r = await timed('https://api.search.brave.com/res/v1/web/search?count=20&q=' + encodeURIComponent(query), {
      headers: { accept: 'application/json', 'x-subscription-token': process.env.BRAVE_SEARCH_KEY }
    });
    if (!r.ok) throw new Error('Brave status ' + r.status);
    const j = await r.json();
    return { provider: 'Brave Search', results: ((j.web && j.web.results) || []).map(function (x) { return { title: x.title, url: x.url, snippet: [x.description].concat(x.extra_snippets || []).join(' ') }; }) };
  }
  if (process.env.TAVILY_API_KEY) {
    const r = await timed('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.TAVILY_API_KEY },
      body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query: query, max_results: 20, search_depth: 'basic' })
    });
    if (!r.ok) throw new Error('Tavily status ' + r.status);
    const j = await r.json();
    return { provider: 'Tavily', results: (j.results || []).map(function (x) { return { title: x.title, url: x.url, snippet: x.content }; }) };
  }
  if (process.env.SERPER_API_KEY) {
    const r = await timed('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.SERPER_API_KEY },
      body: JSON.stringify({ q: query, num: 20 })
    });
    if (!r.ok) throw new Error('Serper status ' + r.status);
    const j = await r.json();
    return { provider: 'Google (Serper)', results: (j.organic || []).map(function (x) { return { title: x.title, url: x.link, snippet: x.snippet }; }) };
  }
  return null;
}

// Forms of the number people write online.
function numberForms(e164, cc) {
  const n = e164.slice(1 + cc.length);
  const forms = [e164, cc + n];
  if (cc === '1' && n.length === 10) {
    forms.push(n, n.slice(0, 3) + '-' + n.slice(3, 6) + '-' + n.slice(6), '(' + n.slice(0, 3) + ') ' + n.slice(3, 6) + '-' + n.slice(6), n.slice(0, 3) + '.' + n.slice(3, 6) + '.' + n.slice(6));
  } else {
    forms.push('0' + n);
  }
  return forms;
}

function mentionsNumber(text, e164, cc) {
  const digits = String(text || '').replace(/\D/g, '');
  const n = e164.slice(1 + cc.length);
  return digits.indexOf(n) !== -1;
}

// Pulls short name-like labels from titles and snippets.
function candidates(r, cc, e164) {
  const out = [];
  const host = hostOf(r.url);
  const siteBase = host.split('.').slice(-2, -1)[0] || '';
  const n = e164.slice(1 + cc.length);
  // 1) Title pieces: "Comcast Customer Service | 1-800-934-6489 | ..." -> "Comcast"
  strip(r.title).split(/\s[|–—•·:]\s|\s-\s|\|/).forEach(function (seg) {
    const label = cleanLabel(seg);
    if (!label) return;
    if (SITE_LABELS.test(label) || label.toLowerCase().replace(/[^a-z0-9]/g, '') === siteBase) return;
    out.push(label);
  });
  // 2) Snippet phrases: "claims to be from Amazon", "caller ID shows MEDICARE", "posing as the IRS", "This is the IRS"
  const sn = strip(r.snippet);
  const re = /\b(?:[Cc]laim(?:s|ed|ing)? to be(?: from)?|[Pp]retend(?:s|ed|ing)? to be(?: from)?|[Pp]osing as|[Ii]mpersonating|[Cc]aller ID (?:says|shows|showed|reads)|[Ii]dentif(?:y|ies|ied) (?:as|themselves as)|[Ss]aid (?:they were|it was) (?:from|with)|[Cc]alling from|[Tt]his is|[Bb]elongs to)\s+(?:the\s+|a\s+|an\s+)?([A-Z][\w&'-]*(?:\s+(?:of\s+)?[A-Z][\w&'-]*){0,3})/g;
  let m;
  while ((m = re.exec(sn))) {
    const label = cleanLabel(m[1]);
    if (label && label.indexOf(n) === -1) out.push(label);
  }
  return out;
}

async function searchNumber(e164, cc) {
  const hit = cache.get(e164);
  if (hit && Date.now() - hit.at < 6 * 3600 * 1000) return hit.data;

  const forms = numberForms(e164, cc);
  const query = forms.slice(0, cc === '1' ? 4 : 3).map(function (f) { return '"' + f + '"'; }).join(' OR ');
  let res;
  try { res = await runSearch(query); } catch (e) { return { ran: false, error: String(e.message || e) }; }
  if (!res) return { ran: false, skipped: true };

  let dropped = 0;
  const pages = [];
  res.results.forEach(function (r) {
    const host = hostOf(r.url);
    if (!host) return;
    if (isPeopleSearch(host)) { dropped++; return; }
    const text = strip(r.title) + ' ' + strip(r.snippet) + ' ' + r.url;
    if (!mentionsNumber(text, e164, cc)) return;
    const scam = text.match(SCAM_WORDS);
    pages.push({ title: strip(r.title).slice(0, 140), url: r.url, site: host, snippet: strip(r.snippet).slice(0, 260), scamWord: scam ? scam[0] : null, _r: r });
  });

  // Count each name once per site, keep names seen on 2+ different sites (or 1 site if it is the only signal).
  const tally = {};
  pages.forEach(function (p) {
    const seen = new Set();
    candidates(p._r, cc, e164).forEach(function (c) {
      const key = c.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      tally[key] = tally[key] || { name: c, sites: new Set() };
      tally[key].sites.add(p.site);
    });
  });
  const names = Object.keys(tally).map(function (k) { return { name: tally[k].name, count: tally[k].sites.size }; })
    .filter(function (x) { return x.count >= 2 || (pages.length <= 2 && x.count >= 1); })
    .sort(function (a, b) { return b.count - a.count; }).slice(0, 4);

  const data = {
    ran: true,
    provider: res.provider,
    total: pages.length,
    scamReports: pages.filter(function (p) { return p.scamWord; }).length,
    droppedPeopleSearch: dropped,
    names: names,
    pages: pages.slice(0, 8).map(function (p) { return { title: p.title, url: p.url, site: p.site, snippet: p.snippet, scamWord: p.scamWord }; })
  };
  cache.set(e164, { at: Date.now(), data: data });
  if (cache.size > 2000) cache.clear();
  return data;
}

module.exports = { searchNumber: searchNumber, _internal: { candidates: candidates, isPeopleSearch: isPeopleSearch, mentionsNumber: mentionsNumber, strip: strip } };
