// api/_lib/phone-engine.js
// Phone number checks for the Scam Checker. No AI.
//   - Parses and validates the number (US/Canada NANP rules, Saudi formats, country codes)
//   - Flags ranges scammers use: one-ring Caribbean area codes that look domestic,
//     premium-rate (900, +881/882/883/979), invalid or spoofed-looking numbers
//   - Gives one-click searches of public scam-report sites ("did people talk about it")
//   - Optional: carrier + line type (VoIP or mobile) via Twilio Lookup if
//     TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are set in Vercel.
//   - Live web search for reports and the names public pages put next to the number
//   - Caller-ID name (Twilio CNAM) shown only for BUSINESS numbers.
// By design it never reveals a private person: people-search sites are filtered out
// and consumer caller-ID names are hidden.

'use strict';

const webSearch = require('./web-search');

const COUNTRY = {
  '1': 'United States / Canada', '7': 'Russia / Kazakhstan', '20': 'Egypt', '27': 'South Africa', '30': 'Greece', '31': 'Netherlands',
  '32': 'Belgium', '33': 'France', '34': 'Spain', '36': 'Hungary', '39': 'Italy', '40': 'Romania', '41': 'Switzerland', '43': 'Austria',
  '44': 'United Kingdom', '45': 'Denmark', '46': 'Sweden', '47': 'Norway', '48': 'Poland', '49': 'Germany', '51': 'Peru', '52': 'Mexico',
  '53': 'Cuba', '54': 'Argentina', '55': 'Brazil', '56': 'Chile', '57': 'Colombia', '58': 'Venezuela', '60': 'Malaysia', '61': 'Australia',
  '62': 'Indonesia', '63': 'Philippines', '64': 'New Zealand', '65': 'Singapore', '66': 'Thailand', '81': 'Japan', '82': 'South Korea',
  '84': 'Vietnam', '86': 'China', '90': 'Turkey', '91': 'India', '92': 'Pakistan', '93': 'Afghanistan', '94': 'Sri Lanka', '95': 'Myanmar',
  '98': 'Iran', '211': 'South Sudan', '212': 'Morocco', '213': 'Algeria', '216': 'Tunisia', '218': 'Libya', '220': 'Gambia', '221': 'Senegal',
  '222': 'Mauritania', '223': 'Mali', '224': 'Guinea', '225': 'Ivory Coast', '226': 'Burkina Faso', '227': 'Niger', '228': 'Togo', '229': 'Benin',
  '230': 'Mauritius', '231': 'Liberia', '232': 'Sierra Leone', '233': 'Ghana', '234': 'Nigeria', '235': 'Chad', '236': 'Central African Rep.',
  '237': 'Cameroon', '239': 'Sao Tome', '240': 'Equatorial Guinea', '241': 'Gabon', '242': 'Congo', '243': 'DR Congo', '244': 'Angola',
  '249': 'Sudan', '250': 'Rwanda', '251': 'Ethiopia', '252': 'Somalia', '253': 'Djibouti', '254': 'Kenya', '255': 'Tanzania', '256': 'Uganda',
  '257': 'Burundi', '258': 'Mozambique', '260': 'Zambia', '261': 'Madagascar', '263': 'Zimbabwe', '264': 'Namibia', '265': 'Malawi',
  '266': 'Lesotho', '267': 'Botswana', '268': 'Eswatini', '269': 'Comoros', '351': 'Portugal', '352': 'Luxembourg', '353': 'Ireland',
  '354': 'Iceland', '355': 'Albania', '356': 'Malta', '357': 'Cyprus', '358': 'Finland', '359': 'Bulgaria', '370': 'Lithuania', '371': 'Latvia',
  '372': 'Estonia', '373': 'Moldova', '374': 'Armenia', '375': 'Belarus', '376': 'Andorra', '377': 'Monaco', '378': 'San Marino',
  '380': 'Ukraine', '381': 'Serbia', '382': 'Montenegro', '383': 'Kosovo', '385': 'Croatia', '386': 'Slovenia', '387': 'Bosnia', '389': 'North Macedonia',
  '420': 'Czechia', '421': 'Slovakia', '423': 'Liechtenstein', '500': 'Falklands', '501': 'Belize', '502': 'Guatemala', '503': 'El Salvador',
  '504': 'Honduras', '505': 'Nicaragua', '506': 'Costa Rica', '507': 'Panama', '509': 'Haiti', '591': 'Bolivia', '593': 'Ecuador', '595': 'Paraguay',
  '598': 'Uruguay', '670': 'Timor-Leste', '673': 'Brunei', '674': 'Nauru', '675': 'Papua New Guinea', '676': 'Tonga', '677': 'Solomon Islands',
  '678': 'Vanuatu', '679': 'Fiji', '682': 'Cook Islands', '683': 'Niue', '685': 'Samoa', '686': 'Kiribati', '687': 'New Caledonia', '688': 'Tuvalu',
  '689': 'French Polynesia', '690': 'Tokelau', '691': 'Micronesia', '692': 'Marshall Islands', '850': 'North Korea', '852': 'Hong Kong', '853': 'Macau',
  '855': 'Cambodia', '856': 'Laos', '870': 'Inmarsat (satellite)', '880': 'Bangladesh', '881': 'Global satellite network', '882': 'International networks',
  '883': 'International networks', '886': 'Taiwan', '960': 'Maldives', '961': 'Lebanon', '962': 'Jordan', '963': 'Syria', '964': 'Iraq', '965': 'Kuwait',
  '966': 'Saudi Arabia', '967': 'Yemen', '968': 'Oman', '970': 'Palestine', '971': 'United Arab Emirates', '972': 'Israel', '973': 'Bahrain',
  '974': 'Qatar', '975': 'Bhutan', '976': 'Mongolia', '977': 'Nepal', '979': 'International premium rate', '992': 'Tajikistan', '993': 'Turkmenistan',
  '994': 'Azerbaijan', '995': 'Georgia', '996': 'Kyrgyzstan', '998': 'Uzbekistan'
};

// Countries behind most "one-ring" (wangiri) callback scams: they call once and hang up
// so you call back a number that charges per minute.
const WANGIRI = new Set(['216', '222', '223', '224', '225', '226', '228', '229', '231', '232', '233', '234', '235', '236', '237', '242', '243',
  '252', '257', '261', '269', '371', '375', '381', '382', '383', '387', '670', '674', '675', '677', '678', '682', '683', '686', '688', '690', '691', '692']);
const PREMIUM_CODES = { '870': 'satellite', '881': 'satellite', '882': 'international network', '883': 'international network', '979': 'international premium-rate' };

// Area codes inside +1 that are NOT the US: calls look domestic but are billed internationally.
const NANP_FOREIGN = {
  '242': 'Bahamas', '246': 'Barbados', '264': 'Anguilla', '268': 'Antigua and Barbuda', '284': 'British Virgin Islands', '345': 'Cayman Islands',
  '441': 'Bermuda', '473': 'Grenada', '649': 'Turks and Caicos', '658': 'Jamaica', '876': 'Jamaica', '664': 'Montserrat', '721': 'Sint Maarten',
  '758': 'St. Lucia', '767': 'Dominica', '784': 'St. Vincent', '809': 'Dominican Republic', '829': 'Dominican Republic', '849': 'Dominican Republic',
  '868': 'Trinidad and Tobago', '869': 'St. Kitts and Nevis'
};
const TOLL_FREE = new Set(['800', '833', '844', '855', '866', '877', '888']);
const PERSONAL = new Set(['500', '521', '522', '523', '524', '525', '526', '527', '528', '529', '533', '544', '566', '577', '588']);

function countryOf(digits) {
  for (let len = 3; len >= 1; len--) {
    const cc = digits.slice(0, len);
    if (COUNTRY[cc]) return cc;
  }
  return null;
}

// Turns what the user typed into E.164 (+15551234567). region: 'US' | 'SA' | 'INTL'
function normalize(raw, region) {
  let s = String(raw || '').trim();
  if (/[a-z]/i.test(s.replace(/\b(ext|x)\.?\s*\d+$/i, ''))) {
    // Vanity numbers like 1-800-FLOWERS: map letters to keypad digits.
    const map = { a: 2, b: 2, c: 2, d: 3, e: 3, f: 3, g: 4, h: 4, i: 4, j: 5, k: 5, l: 5, m: 6, n: 6, o: 6, p: 7, q: 7, r: 7, s: 7, t: 8, u: 8, v: 8, w: 9, x: 9, y: 9, z: 9 };
    s = s.replace(/[a-z]/gi, function (c) { return map[c.toLowerCase()]; });
  }
  s = s.replace(/\s*(ext|x)\.?\s*\d+$/i, '');
  const plus = /^\s*(\+|00)/.test(s);
  let d = s.replace(/\D/g, '');
  if (/^00/.test(s.trim())) d = d.replace(/^00/, '');
  if (!d) return null;
  if (plus) return '+' + d;
  if (region === 'SA') {
    if (/^966/.test(d)) return '+' + d;
    return '+966' + d.replace(/^0/, '');
  }
  if (region === 'INTL') return '+' + d;
  // US / Canada default
  if (d.length === 10) return '+1' + d;
  if (d.length === 11 && d[0] === '1') return '+' + d;
  return '+' + d;
}

function pretty(e164, cc) {
  const n = e164.slice(1 + cc.length);
  if (cc === '1' && n.length === 10) return '+1 (' + n.slice(0, 3) + ') ' + n.slice(3, 6) + '-' + n.slice(6);
  if (cc === '966' && n.length === 9) return '+966 ' + n.slice(0, 2) + ' ' + n.slice(2, 5) + ' ' + n.slice(5);
  return '+' + cc + ' ' + n.replace(/(\d{2})(?=\d)/g, '$1 ');
}

function reportLinks(e164, cc) {
  const n = e164.slice(1 + cc.length);
  const forms = [e164];
  if (cc === '1' && n.length === 10) forms.push(n, n.slice(0, 3) + '-' + n.slice(3, 6) + '-' + n.slice(6), '(' + n.slice(0, 3) + ') ' + n.slice(3, 6) + '-' + n.slice(6));
  else forms.push('0' + n);
  const q = forms.map(function (f) { return '"' + f + '"'; }).join(' OR ');
  const links = [
    { label: 'Google: scam reports', url: 'https://www.google.com/search?q=' + encodeURIComponent(q + ' scam OR spam OR fraud') },
    { label: 'Reddit discussions', url: 'https://www.reddit.com/search/?q=' + encodeURIComponent('"' + (cc === '1' ? n : e164) + '"') }
  ];
  if (cc === '1' && n.length === 10) {
    links.push({ label: '800notes reports', url: 'https://800notes.com/Phone.aspx/1-' + n.slice(0, 3) + '-' + n.slice(3, 6) + '-' + n.slice(6) });
  }
  return links;
}

function reportPlaces(cc) {
  if (cc === '1') return [
    { label: 'Report a scam call to the FTC', url: 'https://reportfraud.ftc.gov' },
    { label: 'Report unwanted calls (Do Not Call)', url: 'https://www.donotcall.gov/report.html' }
  ];
  return [];
}

async function twilioLookup(e164) {
  const sid = process.env.TWILIO_ACCOUNT_SID, tok = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !tok) return { ran: false, skipped: true };
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, 6000);
  try {
    const r = await fetch('https://lookups.twilio.com/v2/PhoneNumbers/' + encodeURIComponent(e164) + '?Fields=line_type_intelligence,caller_name', {
      headers: { authorization: 'Basic ' + Buffer.from(sid + ':' + tok).toString('base64') }, signal: ctrl.signal
    });
    if (!r.ok) throw new Error('status ' + r.status);
    const j = await r.json();
    const lt = j.line_type_intelligence || {};
    const cn = j.caller_name || {};
    return { ran: true, valid: j.valid, carrier: lt.carrier_name || null, type: lt.type || null, callerName: cn.caller_name || null, callerType: cn.caller_type || null };
  } catch (e) {
    return { ran: false, error: e.name === 'AbortError' ? 'timed out' : String(e.message || e) };
  } finally { clearTimeout(timer); }
}

// Returns { info, findings, checks } in the same shape the main engine uses.
async function analyzePhone(raw, region, opts) {
  opts = opts || {};
  const f = [];
  const checks = [];
  const e164 = normalize(raw, region);
  if (!e164) return { error: 'That does not look like a phone number.' };
  const digits = e164.slice(1);
  if (digits.length < 7 || digits.length > 15) return { error: 'That number is too ' + (digits.length < 7 ? 'short' : 'long') + ' to be a real phone number.' };
  const cc = countryOf(digits);
  if (!cc) return { error: 'Unknown country code +' + digits.slice(0, 3) + '. Check the number.' };
  const nat = digits.slice(cc.length);
  const info = { e164: e164, display: pretty(e164, cc), countryCode: cc, country: COUNTRY[cc], type: 'Unknown' };

  if (cc === '1') {
    const area = nat.slice(0, 3), exch = nat.slice(3, 6);
    info.areaCode = area;
    if (nat.length !== 10) {
      f.push({ sev: 'high', w: 0.45, title: 'Not a valid US/Canada number', detail: 'US and Canada numbers have exactly 10 digits after +1. This one has ' + nat.length + '.' });
    } else if (/^[01]/.test(area) || area[1] === '9' || /^\d11$/.test(area) || /^[01]/.test(exch) || /^\d11$/.test(exch)) {
      f.push({ sev: 'high', w: 0.5, title: 'This number cannot exist', detail: 'Area code ' + area + ' or prefix ' + exch + ' is not allowed in the US/Canada system. Caller ID showing it was almost certainly faked (spoofed).' });
      info.type = 'Invalid';
    } else if (exch === '555' && /^01\d\d$/.test(nat.slice(6))) {
      info.type = 'Fictional (555-01xx)';
      f.push({ sev: 'medium', w: 0.3, title: 'Fictional number (555-01xx)', detail: 'Numbers in 555-0100 to 555-0199 are reserved for movies and TV. A real caller cannot have one.' });
    } else if (NANP_FOREIGN[area]) {
      info.country = NANP_FOREIGN[area];
      info.type = 'International (looks domestic)';
      f.push({ sev: 'high', w: 0.45, title: 'Looks like a US number but it is in ' + NANP_FOREIGN[area], detail: 'Area code ' + area + ' is outside the US. If it called once and hung up, do not call back: "one-ring" scams charge you international or premium rates.' });
    } else if (TOLL_FREE.has(area)) {
      info.type = 'Toll-free';
      f.push({ sev: 'info', w: 0.05, title: 'Toll-free number', detail: 'Businesses use these, but tech-support and refund scammers do too. Check it matches the number on the company\'s real website.' });
    } else if (area === '900' || area === '976') {
      info.type = 'Premium-rate';
      f.push({ sev: 'critical', w: 0.6, title: 'Premium-rate number (' + area + ')', detail: 'Calling it can cost several dollars per minute. Common in prize and "call back" scams.' });
    } else if (PERSONAL.has(area)) {
      info.type = 'Personal / follow-me number';
      f.push({ sev: 'medium', w: 0.25, title: 'Non-geographic personal number (' + area + ')', detail: 'These forward to any phone and are hard to trace.' });
    } else {
      info.type = 'US / Canada (geographic)';
    }
  } else if (cc === '966') {
    if (/^5\d{8}$/.test(nat)) info.type = 'Saudi mobile';
    else if (/^1\d{7}$/.test(nat)) info.type = 'Saudi landline';
    else if (/^800\d{7}$/.test(nat)) info.type = 'Saudi toll-free';
    else if (/^9200\d{5}$/.test(nat)) info.type = 'Saudi unified business number (9200)';
    else {
      f.push({ sev: 'medium', w: 0.3, title: 'Not a standard Saudi number format', detail: 'Saudi mobiles are 05XXXXXXXX (+966 5XXXXXXXX). This does not match a normal format, so it may be faked.' });
      info.type = 'Unusual format';
    }
    if (info.type === 'Saudi mobile' && opts.claimsBank) {
      f.push({ sev: 'medium', w: 0.25, title: 'A personal mobile claiming to be a bank or government', detail: 'Saudi banks and Absher contact you from official short or 9200 numbers, and never ask for your OTP.' });
    }
  } else {
    info.type = 'International';
    if (nat.length < 6 || nat.length > 13) f.push({ sev: 'medium', w: 0.3, title: 'Unusual length for ' + COUNTRY[cc], detail: 'This number has ' + nat.length + ' digits after the country code.' });
  }

  if (PREMIUM_CODES[cc]) {
    info.type = 'Premium / ' + PREMIUM_CODES[cc];
    f.push({ sev: 'critical', w: 0.6, title: 'Premium ' + PREMIUM_CODES[cc] + ' number (+' + cc + ')', detail: 'Calls to +' + cc + ' can cost many dollars per minute. Never call back an unknown +' + cc + ' number.' });
  } else if (WANGIRI.has(cc)) {
    f.push({ sev: 'high', w: 0.35, title: 'Country often used in one-ring scams (' + COUNTRY[cc] + ')', detail: 'Missed calls from +' + cc + ' are a known "wangiri" trick to make you call back at high rates. If you do not know anyone there, do not call back.' });
  }
  if (opts.home && cc !== opts.home && !PREMIUM_CODES[cc] && !WANGIRI.has(cc) && cc !== '1') {
    f.push({ sev: 'low', w: 0.1, title: 'Foreign number (' + COUNTRY[cc] + ')', detail: 'Unexpected calls or WhatsApp messages from abroad are common in job and investment scams.' });
  }

  checks.push({ name: 'Number format and range rules', status: 'ran', note: info.type });

  const [tw, ws] = await Promise.all([twilioLookup(e164), opts.noSearch ? Promise.resolve({ ran: false, skipped: true }) : webSearch.searchNumber(e164, cc)]);
  if (tw.ran) {
    info.carrier = tw.carrier;
    info.lineType = tw.type;
    if (tw.valid === false) f.push({ sev: 'high', w: 0.45, title: 'Carrier says this number is not in service', detail: 'It was probably spoofed for the call or text.' });
    if (tw.type === 'nonFixedVoip') f.push({ sev: 'medium', w: 0.3, title: 'Internet (VoIP) number', detail: 'Free apps hand these out in seconds. Scammers use them because they are cheap and hard to trace.' + (tw.carrier ? ' Provider: ' + tw.carrier + '.' : '') });
    if (tw.callerType === 'BUSINESS' && tw.callerName) info.callerName = tw.callerName;
    else if (tw.callerType === 'CONSUMER') info.callerName = 'Private person (name hidden for privacy)';
    checks.push({ name: 'Carrier and line type (Twilio)', status: 'ran', note: [tw.type, tw.carrier].filter(Boolean).join(', ') || 'no data' });
    checks.push({ name: 'Caller ID name (CNAM)', status: 'ran', note: tw.callerType === 'BUSINESS' ? 'business: ' + tw.callerName : tw.callerType === 'CONSUMER' ? 'private person (hidden)' : 'no name on file' });
  } else checks.push({ name: 'Carrier and line type (Twilio)', status: tw.skipped ? 'skipped' : 'error', note: tw.skipped ? 'not set up' : tw.error });

  if (ws.ran) {
    info.web = ws;
    if (ws.scamReports >= 3) f.push({ sev: 'critical', w: 0.65, title: ws.scamReports + ' public pages report this number as a scam or spam', detail: 'People online have reported calls or texts from this number. See the pages below.', source: ws.provider });
    else if (ws.scamReports >= 1) f.push({ sev: 'high', w: 0.35, title: ws.scamReports + ' public page' + (ws.scamReports > 1 ? 's' : '') + ' mention' + (ws.scamReports > 1 ? '' : 's') + ' this number with scam or spam', detail: 'Read what they say below before trusting the caller.', source: ws.provider });
    else if (ws.total) f.push({ sev: 'info', w: 0, title: 'Found on ' + ws.total + ' public page' + (ws.total > 1 ? 's' : '') + ', none call it a scam', detail: 'Check below who the pages say it belongs to.' });
    else f.push({ sev: 'info', w: 0, title: 'No public pages mention this number', detail: 'Brand-new or throwaway numbers have no history. That is common for scammers too, so judge the call by what they ask for.' });
    if (ws.names.length) info.possibleNames = ws.names;
    checks.push({ name: 'Web search for reports (' + ws.provider + ')', status: 'ran', note: ws.total + ' pages mention it, ' + ws.scamReports + ' with scam/spam' + (ws.droppedPeopleSearch ? ', ' + ws.droppedPeopleSearch + ' people-search sites hidden' : '') });
  } else {
    checks.push({ name: 'Web search for reports', status: ws.skipped ? 'skipped' : 'error', note: ws.skipped ? 'search key not set' : ws.error });
  }

  info.reportLinks = reportLinks(e164, cc);
  info.reportPlaces = reportPlaces(cc);
  checks.push({ name: 'Public scam reports', status: 'ran', note: 'search links below (opens Google, Reddit' + (cc === '1' ? ', 800notes' : '') + ')' });
  return { info: info, findings: f, checks: checks };
}

// Finds phone numbers inside a message, e.g. "call 1-888-555-0199" or "+966 55 123 4567".
function extractPhones(text) {
  const out = [];
  const re = /(?:\+|00)\d[\d\s().-]{6,18}\d|\(?\b[2-9]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b|\b05\d[\s-]?\d{3}[\s-]?\d{4}\b/g;
  let m;
  while ((m = re.exec(String(text || ''))) && out.length < 3) {
    const d = m[0].replace(/\D/g, '');
    if (d.length >= 9 && out.indexOf(m[0].trim()) === -1) out.push(m[0].trim());
  }
  return out;
}

module.exports = { analyzePhone: analyzePhone, extractPhones: extractPhones, normalize: normalize };
