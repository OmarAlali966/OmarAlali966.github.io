// Pure logic: no page, no storage. Tested in tests.js.
const WORDS = {}, LESSON_WORDS = [];
COURSE.forEach((l, li) => LESSON_WORDS.push(l.words.map(w => {
  const [es, en, hook] = w.split("|"), id = "w:" + es;
  WORDS[id] = { id, es: es.split("/")[0], all: es, en, hook, l: li };
  return id;
})));
const parse = {
  drill: (l, k) => { const [q, a, w, en] = COURSE[l].drills[k].split("|"); return { q, a, wrong: w.split(","), en }; },
  sent: (l, k) => { const [es, en] = COURSE[l].sentences[k].split("|"); return { es, en }; },
  scene: l => COURSE[l].scene.map(s => { const [who, es, en, wrong] = s.split("|"); return { who, es, en, wrong }; })
};
const lessonOf = id => id[0] === "w" ? WORDS[id].l : +id.slice(2).split(".")[0];
const cardExists = id => id[0] === "w" ? !!WORDS[id] : id[0] === "r" ? !!COURSE[+id.slice(2)] : !!COURSE[lessonOf(id)]?.sentences[+id.split(".")[1]];

// The 28 tiles of a double-six set laid so touching ends always match (an Eulerian trail).
function dominoChain() {
  const left = Array.from({ length: 7 }, (_, a) => Array.from({ length: 7 }, (_, b) => b));
  const stack = [0], trail = [];
  while (stack.length) {
    const v = stack[stack.length - 1];
    if (left[v].length) {
      const n = left[v].includes(v) ? v : left[v][0];
      left[v].splice(left[v].indexOf(n), 1);
      if (n !== v) left[n].splice(left[n].indexOf(v), 1);
      stack.push(n);
    } else trail.push(stack.pop());
  }
  return trail.slice(1).map((n, i) => [trail[i], n]);
}

const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const strict = s => s.toLowerCase().replace(/[¿?¡!.,…;:"“”]/g, "").replace(/\s+/g, " ").trim();
const loose = s => strict(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const noArt = s => s.replace(/^(el|la|los|las) /, "");
function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
// Grades: 1 forgot, 2 hard, 3 good, 4 easy
function checkWord(input, word) {
  const inp = strict(input), alts = word.all.split("/");
  if (!inp) return { grade: 1, note: "" };
  for (const a of alts) if (strict(a) === inp) return { grade: 3, note: "" };
  for (const a of alts) if (loose(a) === loose(inp)) return { grade: 3, note: "Right. Watch the accent: " + a };
  for (const a of alts) if (loose(inp) === noArt(loose(a))) return { grade: 2, note: "Right. Learn it with its article: " + a };
  for (const a of alts) if (noArt(loose(inp)) === noArt(loose(a)) && noArt(loose(a)) !== loose(a)) return { grade: 1, note: "Right word, wrong gender." };
  const other = Object.values(WORDS).some(w => w !== word && w.all.split("/").some(a => loose(a) === loose(inp)));
  if (!other) for (const a of alts) { const x = loose(inp), y = loose(a); if (y.length >= 6 && x.at(-1) === y.at(-1) && oneEdit(x, y)) return { grade: 2, note: "Small spelling slip: " + a }; }
  return { grade: 1, note: "" };
}

// Compare what the phone heard with the sentence, in order. Each word is right or not; one slip is allowed in 5 words or more.
const DIGITS = ["cero", "un", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"];
const NAMES = /^(omar|riad|miami)$/; // names are often misheard, so any word there is fine
const heardWords = t => loose(t.replace(/\b(\d{1,2}):00\b/g, "$1").replace(/\b\d{1,2}\b/g, n => DIGITS[+n] || n)).split(" ").filter(Boolean);
function checkSpeech(heard, target) {
  const w = strict(target).split(" "), a = w.map(loose), b = heardWords(heard), hit = (i, j) => a[i] === b[j] || NAMES.test(a[i]);
  const T = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) T[i][j] = Math.max(T[i + 1][j], T[i][j + 1], hit(i, j) ? 1 + T[i + 1][j + 1] : 0);
  const words = a.map(() => false); let i = 0, j = 0;
  while (i < a.length && j < b.length) { if (hit(i, j) && T[i][j] === 1 + T[i + 1][j + 1]) { words[i] = true; i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++; }
  const n = words.filter(Boolean).length;
  return { words, score: n / a.length, ok: n >= a.length - (a.length >= 5 ? 1 : 0) };
}

const DAY = 864e5;
const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const addDays = (key, n) => { const [y, m, d] = key.split("-").map(Number); return dayKey(new Date(y, m - 1, d + n, 12).getTime()); };
const endOfDay = (t = Date.now()) => { const d = new Date(t); d.setHours(23, 59, 59, 999); return d.getTime(); };
// Days in a row. One missed day in any seven is forgiven, so a single slip does not wipe it out.
function streak(days, today = dayKey()) {
  let n = 0, k = days[today]?.done ? today : addDays(today, -1), sinceMiss = 7;
  for (;;) {
    if (days[k]?.done) { n++; sinceMiss++; }
    else if (n && sinceMiss >= 6 && days[addDays(k, -1)]?.done) sinceMiss = 0;
    else if (!n && !days[today]?.done && k === addDays(today, -1) && days[addDays(k, -1)]?.done) sinceMiss = 0;
    else break;
    k = addDays(k, -1);
  }
  return n;
}

// Card = [due, stability, difficulty, reps, lapses, last review, state]
let scheduler = null;
function rate(card, grade, now = Date.now()) {
  if (typeof FSRS !== "undefined") {
    scheduler ||= FSRS.fsrs({ request_retention: 0.9, enable_fuzz: false, enable_short_term: false });
    const c = card ? { due: new Date(card[0]), stability: card[1], difficulty: card[2], elapsed_days: 0, scheduled_days: 0, learning_steps: 0, reps: card[3], lapses: card[4], last_review: new Date(card[5]), state: card[6] } : FSRS.createEmptyCard(new Date(now));
    const r = scheduler.next(c, new Date(now), grade).card;
    return [r.due.getTime(), +r.stability.toFixed(3), +r.difficulty.toFixed(3), r.reps, r.lapses, now, r.state];
  }
  // Backup if the scheduler library cannot load: a simple growing interval.
  const s = card ? card[1] : 1, ns = grade === 1 ? Math.max(1, s * .3) : s * [0, 0, 1.3, 2.5, 3.5][grade];
  return [now + Math.max(1, Math.round(ns)) * DAY, +ns.toFixed(3), card ? card[2] : 5, (card ? card[3] : 0) + 1, (card ? card[4] : 0) + (grade === 1 ? 1 : 0), now, 2];
}
const intervalText = ms => { const d = Math.max(1, Math.round(ms / DAY)); return d < 30 ? d + (d === 1 ? " day" : " days") : d < 365 ? Math.round(d / 30) + " mo" : (d / 365).toFixed(1) + " yr"; };

const blank = () => ({ v: 1, epoch: 0, at: 0, done: [], days: {}, pace: "steady", audio: true, clack: true, ding: true, slow: false, loud: false, sess: {} });
function mergeState(a, b) {
  if ((a.epoch || 0) !== (b.epoch || 0)) return { ...blank(), ...((a.epoch || 0) > (b.epoch || 0) ? a : b) }; // "start over" beats older progress
  const [n, o] = a.at >= b.at ? [a, b] : [b, a], days = { ...o.days };
  for (const k in n.days) { const x = n.days[k], y = days[k] || {}; days[k] = {}; for (const f of new Set([...Object.keys(x), ...Object.keys(y)])) days[k][f] = Math.max(x[f] || 0, y[f] || 0); }
  return { ...blank(), ...n, days, done: [...new Set([...a.done, ...b.done])].sort((x, y) => x - y) };
}
function mergeCards(a, b) { const out = { ...a }; for (const id in b) if (!out[id] || b[id][5] > out[id][5]) out[id] = b[id]; return out; }

function lessonQueue(l, done) {
  const w = LESSON_WORDS[l], q = [], add = (p, t, x) => q.push({ p, t, ...x });
  [0, 4].forEach(o => {
    const s = w.slice(o, o + 4);
    s.forEach(id => add(0, "meet", { id }));
    shuffle(s).forEach((id, i) => add(0, i % 2 ? "pick" : "hear", { id }));
    add(0, "match", { ids: s });
  });
  add(1, "rule", { l });
  const old = shuffle(done.filter(x => x !== l)).slice(0, 2).map(x => ({ l: x, k: Math.floor(Math.random() * COURSE[x].drills.length) }));
  const own = COURSE[l].drills.map((_, k) => ({ l, k }));
  own.slice(0, 2).forEach(d => add(1, "drill", d));
  shuffle([...own.slice(2), ...old]).forEach(d => add(1, "drill", d)); // mixed with older rules
  COURSE[l].sentences.forEach((_, k) => add(2, k % 2 ? "dict" : "build", { l, k }));
  if (typeof CLIPS !== "undefined") { const c = CLIPS.findIndex(x => x[0] === l); add(3, "clip", { l, c, ask: "what" }); add(3, "clip", { l, c, ask: "said" }); }
  add(3, "scene", { l });
  add(3, "say", { l, k: 0 }); add(3, "say", { l, k: 2 });
  shuffle(w).forEach(id => add(4, "type", { id }));
  return q;
}
function testQueue(l) {
  return [...shuffle(LESSON_WORDS[l]).map(id => ({ p: 0, t: "type", id })), ...shuffle(COURSE[l].drills.map((_, k) => k)).slice(0, 4).map(k => ({ p: 0, t: "drill", l, k }))];
}
const dueIds = (cards, now = Date.now()) => Object.keys(cards).filter(id => cardExists(id) && cards[id][0] <= endOfDay(now)).sort((a, b) => cards[a][0] - cards[b][0]);
function reviewQueue(cards, cap) {
  return shuffle(dueIds(cards).slice(0, cap)).map(id => {
    if (id[0] === "w") return { p: 0, t: cards[id][1] < 4 ? "card" : "type", id, rid: id };
    if (id[0] === "r") { const l = +id.slice(2); return { p: 0, t: "drill", l, k: Math.floor(Math.random() * COURSE[l].drills.length), rid: id }; }
    const [l, k] = id.slice(2).split(".").map(Number); return { p: 0, t: "build", l, k, rid: id };
  });
}
const PACE = { light: { lessons: 1, cap: 20 }, steady: { lessons: 1, cap: 40 }, fast: { lessons: 2, cap: 60 } };
if (typeof module !== "undefined") module.exports = { checkSpeech, WORDS, LESSON_WORDS, dominoChain, checkWord, streak, rate, mergeState, mergeCards, lessonQueue, testQueue, reviewQueue, dueIds, blank, dayKey, addDays, parse, cardExists, DAY, PACE };
