// ---------- small helpers ----------
const $ = s => document.querySelector(s), main = $("#main");
// Everything goes in as text, never as markup.
function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split("."), e = document.createElement(name || "div"); if (cls.length) e.className = cls.join(" ");
  for (const k in props || {}) { const v = props[k]; if (v == null || v === false) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k in e && typeof v !== "string") e[k] = v; else e.setAttribute(k, v === true ? "" : v); }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
}
const btn = (text, onclick, cls = "btn") => h("button." + cls.replace(/ /g, "."), { type: "button", onclick }, text);
const show = (...kids) => main.replaceChildren(...kids.flat(9).filter(Boolean));
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");

// ---------- progress: this browser first, then the account ----------
let S = blank(), C = {}, ready = false, timer = 0, flushing = false; const dirty = new Set(), KEY = ACCOUNT.key;
try { const x = JSON.parse(localStorage.getItem(KEY)); if (x) { S = { ...blank(), ...x.S }; C = x.C || {}; } } catch {}
const hadLocal = S.at > 0, chapterOf = id => Math.floor(lessonOf(id) / 4), status = t => { $("#saved").textContent = t; };
function keepLocal() { try { localStorage.setItem(KEY, JSON.stringify({ S, C })); return true; } catch { return false; } }
function save(...ids) {
  S.at = Date.now(); dirty.add("main"); ids.forEach(id => dirty.add("cards-" + chapterOf(id)));
  const ok = keepLocal(); if (!ACCOUNT.name && !ok) status("This browser is blocking storage, so progress will be lost when you close the page.");
  clearTimeout(timer); timer = setTimeout(flush, 10000);
}
async function flush() {
  if (!ready || flushing || !dirty.size) return; flushing = true;
  try {
    while (dirty.size) {
      const name = [...dirty][0]; dirty.delete(name);
      const ch = +name.slice(6), body = name === "main" ? S : { epoch: S.epoch, c: Object.fromEntries(Object.entries(C).filter(([id]) => chapterOf(id) === ch)) };
      try { await ACCOUNT.call("save", { doc: name, data: body }); } catch (e) { dirty.add(name); throw e; }
    }
    status("Progress saved to your account.");
  } catch (e) { if (e.status === 401) return signedOut(); status("Saved in this browser. Saving to your account failed, trying again soon."); clearTimeout(timer); timer = setTimeout(flush, 10000); }
  flushing = false;
}
async function pull() {
  const { docs } = await ACCOUNT.call("load"), main0 = docs.main || null, cards = Object.keys(docs).filter(k => k !== "main").map(k => docs[k]);
  const before = JSON.stringify([S, C]), old = S.epoch;
  if (main0) S = mergeState(S, main0);
  if (S.epoch !== old) C = {};
  cards.forEach(x => { if ((x.epoch || 0) === S.epoch) C = mergeCards(C, x.c || {}); });
  for (const id in C) if (!cardExists(id)) delete C[id];
  if (S.sess.lesson && S.done.includes(S.sess.lesson.l)) S.sess = {};
  {
    ready = true;
    const remote = {}; cards.forEach(x => Object.assign(remote, x.c));
    if (S.at && JSON.stringify(main0) !== JSON.stringify(S)) dirty.add("main");
    for (const id in C) if (!remote[id] || remote[id][5] < C[id][5]) dirty.add("cards-" + chapterOf(id));
    status("Progress saved to your account."); flush();
  }
  keepLocal(); if (JSON.stringify([S, C]) !== before && !cur) route();
}
// The session ended (a new password, or 180 days). What is not saved yet stays in this browser and is merged at the next login.
function signedOut() { ACCOUNT.forget(); location.hash = "account"; location.reload(); }
async function connect() {
  if (!ACCOUNT.name) { status("Saved in this browser only. Make a free account to keep your progress on every device."); return loaded(); }
  const slow = setTimeout(() => { if (!ready) { status("Saved in this browser for now. The server has not answered yet."); loaded(); } }, 8000);
  try { await pull(); } catch (e) { if (e.status === 401) return signedOut(); status("Saved in this browser for now. Could not reach your account, trying again soon."); setTimeout(connect, 15000); }
  clearTimeout(slow); loaded();
}
let isLoaded = hadLocal; function loaded() { if (!isLoaded) { isLoaded = true; if (!cur) route(); } }
document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); else if (ready) { if (dirty.size) flush(); else pull().catch(() => {}); if (!cur && !["words", "town"].includes(location.hash.slice(1))) route(); } });

// ---------- sound ----------
// Every line is a recording of Hugo, a Mexican Spanish AI voice from elevenlabs.io (audio/hugo/, listed in voice.js), so it sounds the same on every device.
// If a file cannot load, only a Spanish voice of the browser may step in, never an English one.
let voices = [], ac = null, playing = null, turn = 0; const files = {};
const synth = window.speechSynthesis, loadVoices = () => { voices = synth?.getVoices().filter(v => /^es/i.test(v.lang)) || []; }; loadVoices(); synth?.addEventListener?.("voiceschanged", loadVoices);
const lineOf = text => VOICE[text.split("/")[0].trim().toLowerCase()], canSpeak = () => S.audio;
// "ambient" follows the iPhone silent switch and shows nothing at the top of the screen. "playback" is heard on silent,
// but iPhones then show a speaker and the site name there. The person picks in Settings. The microphone needs its own mode.
const playMode = () => S.loud ? "playback" : "ambient";
const audioMode = m => { try { if (navigator.audioSession && navigator.audioSession.type !== m) navigator.audioSession.type = m; } catch {} };
const sound = () => { if (!listening) audioMode(playMode()); ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== "running") ac.resume().catch(() => {}); return ac; };
let listening = false, stale = false;
// After the microphone, or after leaving the page and coming back, an iPhone can keep a sound output that is silent or at the
// wrong speed even though it says it is running. So make a new one at the next tap.
function renew() { stale = false; const old = ac; ac = null; hush(); try { old?.close(); } catch {} }
const left = () => { if (listening) return; hush(); if (ac) stale = true; };
document.addEventListener("visibilitychange", () => { if (document.hidden) left(); }); addEventListener("pagehide", left);
// Phones only allow sound after a touch, and pause it after a call or the lock screen: wake it on every tap.
for (const t of ["touchend", "click"]) document.addEventListener(t, () => { if (listening) return; if (stale) renew(); if (S.audio) sound(); }, { capture: true, passive: true });
// A download cut off by leaving the page may never finish, so give up after a while and let the next tap try again.
const load = name => files[name] ||= fetch("spanish/audio/hugo/" + name + ".mp4", { signal: AbortSignal.timeout?.(12000) }).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => sound().decodeAudioData(b)).catch(e => { delete files[name]; throw e; });
// Play one line out of a recording. Lines sit about 0.27 s apart, so take some of the silence on both sides:
// phones disagree by about 0.05 s on where a file starts, and a tight cut loses the first or last letter.
const PAD = .115;
function playPart(ctx, buf, start, dur, { rate = 1, wait = 0 } = {}) {
  const from = Math.max(0, start - PAD), len = Math.min(buf.duration - from, start + dur + PAD - from), t = ctx.currentTime + wait, s = ctx.createBufferSource(), g = ctx.createGain(), end = t + len / rate;
  s.buffer = buf; s.playbackRate.value = rate; s.connect(g).connect(ctx.destination);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .01); g.gain.setValueAtTime(1, end - .015); g.gain.linearRampToValueAtTime(0, end);
  s.start(t, from, len); playing = s; return len / rate;
}
const hush = () => { turn++; try { playing?.stop(); } catch {} playing = null; synth?.cancel(); };
function voice() { const score = v => (/es[-_](US|MX|419)/i.test(v.lang) ? 4 : 0) + (/google|natural|premium|enhanced|siri|paulina/i.test(v.name) ? 3 : 0) - (/eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i.test(v.name) ? 5 : 0); return [...voices].sort((a, b) => score(b) - score(a))[0]; }
async function speak(text, rate = 1, again) {
  if (!S.audio) return; hush(); const mine = turn, at = lineOf(text), slowly = rate < 1 || S.slow;
  try {
    const ctx = sound(), buf = await load(at[0] + (slowly ? "s" : "")); if (mine !== turn) return;
    const wait = Math.max(0, 420 - (performance.now() - rang)) / 1000;
    playPart(ctx, buf, at[slowly ? 3 : 1], at[slowly ? 4 : 2], { wait });
    const clock = ctx.currentTime; setTimeout(() => { if (mine === turn && ctx === ac && !again && !listening && !document.hidden && ctx.currentTime === clock) { renew(); speak(text, rate, true); } }, 700); // stuck: try once with a new output
  } catch { if (mine !== turn) return; const v = voice(); if (v) { const u = new SpeechSynthesisUtterance(text.split("/")[0]); u.voice = v; u.lang = v.lang; u.rate = .92 * rate; synth.speak(u); } }
}
const lengthOf = text => (lineOf(text)?.[S.slow ? 4 : 2] || 1) * 1000 + PAD * 2000;
const speaker = () => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 20 20"); s.setAttribute("aria-hidden", "true"); const p = document.createElementNS(s.namespaceURI, "path"); p.setAttribute("d", "M2 7h4l5-4v14l-5-4H2zM13 6.5a5 5 0 0 1 0 7v-2a3 3 0 0 0 0-3zM14.5 3.5a9 9 0 0 1 0 13v-2a7 7 0 0 0 0-9z"); s.append(p); return s; };
const listen = (text, label = "Listen") => canSpeak() ? h("button.play", { type: "button", onclick: () => speak(text) }, speaker(), label) : null;
const slow = text => canSpeak() ? h("button.play", { type: "button", onclick: () => speak(text, .7) }, "Slower") : null;
function clack() {
  if (!S.clack) return; try {
    sound(); const n = ac.sampleRate * .05, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * .12));
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = 1900; g.gain.value = .8; s.connect(f).connect(g).connect(ac.destination); s.start();
  } catch {}
}

// Two rising bell notes for a right answer
let rang = -1e4; const justRang = () => performance.now() - rang < 250;
async function ding() {
  if (!S.ding || justRang()) return; rang = performance.now(); try {
    sound(); if (ac.state !== "running") await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 600))]); // right after the microphone, sound needs a moment to come back
    rang = performance.now();
    [[784, 0], [1175, .11]].forEach(([hz, at]) => {
      const t = ac.currentTime + .01 + at, g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.42, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + .55); g.connect(ac.destination);
      [[1, 1], [2, .25]].forEach(([k, v]) => { const o = ac.createOscillator(), p = ac.createGain(); o.frequency.value = hz * k; p.gain.value = v; o.connect(p).connect(g); o.start(t); o.stop(t + .6); });
    });
  } catch {}
}

// ---------- domino tiles ----------
const CHAIN = dominoChain(), PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function domino(a, b, cls = "") {
  const ns = "http://www.w3.org/2000/svg", el = (n, o) => { const e = document.createElementNS(ns, n); for (const k in o) e.setAttribute(k, o[k]); return e; };
  const s = el("svg", { viewBox: "0 0 124 64", class: "dom " + cls, "aria-hidden": "true" });
  s.append(el("rect", { class: "body", x: 2, y: 2, width: 120, height: 60, rx: 9 }), el("line", { class: "mid", x1: 62, x2: 62, y1: 11, y2: 53 }));
  [a, b].forEach((n, side) => PIPS[n].forEach(p => s.append(el("circle", { class: "pip", cx: 32 + side * 60 + (p % 3 - 1) * 16, cy: 32 + (Math.floor(p / 3) - 1) * 16, r: 5 }))));
  return s;
}

// ---------- today ----------
const stage = (title, lead, ...kids) => h("section.stage", { "data-stage": "" }, h("div.wall", null, h("h1", null, title), h("p.lead", null, lead), ...kids));
const floor = (...kids) => h("section.floor", null, h("div.inner", null, ...kids));
const today = () => S.days[dayKey()] || {}, bump = (k, n = 1) => { const d = S.days[dayKey()] ||= {}; d[k] = (d[k] || 0) + n; };
const nextLesson = () => COURSE.findIndex((_, i) => !S.done.includes(i));
const dueNow = () => dueIds(C).length, reviewsLeft = () => Math.min(dueNow(), Math.max(0, PACE[S.pace].cap - (today().rev || 0)));
const PARTS = ["Words", "Rule", "Sentences", "Talk", "Recall"];
let picked = null; const still = matchMedia("(prefers-reduced-motion: reduce)");
const world = (mode, at, done = S.done) => World.view(mode, at ?? Math.max(0, nextLesson() < 0 ? 27 : nextLesson()), done);
function plan() {
  const ses = S.sess.lesson, n = nextLesson(), r = reviewsLeft();
  if (ses) { const p = ses.q[ses.i]?.p ?? 4, inPart = ses.q.filter(x => x.p === p).length, at = ses.q.slice(0, ses.i).filter(x => x.p === p).length; return { title: "Carry on with “" + COURSE[ses.l].title + "”", text: `You stopped at lesson ${ses.l + 1}, ${PARTS[p].toLowerCase()}, step ${at + 1} of ${inPart}.`, label: "Continue the lesson", go: () => startLesson(ses.l) }; }
  if (r) return { title: "First, " + (r === 1 ? "one quick review" : r + " quick reviews"), text: "These are the ones you are about to forget." + (n >= 0 && (today().les || 0) < PACE[S.pace].lessons ? ` Then lesson ${n + 1}, ${COURSE[n].title.toLowerCase()}.` : ""), label: "Start reviews", go: startReview };
  if (n < 0) return { title: "The whole set is on the table", text: "All 28 lessons are finished. Come back for reviews, they keep everything alive.", label: "Practice flashcards", go: () => location.hash = "cards" };
  if ((today().les || 0) < PACE[S.pace].lessons) return { title: `Lesson ${n + 1}: ${COURSE[n].title}`, text: `After this you can ${COURSE[n].can}. It takes about 10 to 15 minutes, and you can stop anywhere.`, label: "Start the lesson", go: () => startLesson(n) };
  return { done: true, title: "Done for today", text: "Stopping now is part of the method: sleep and a gap make tomorrow’s recall stronger. If you still have energy, take one more tile.", label: "Take the next tile", go: () => startLesson(n) };
}
function pageToday() {
  const p = plan(), hour = new Date().getHours(), hi = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches", n = nextLesson(), st = streak(S.days), words = Object.keys(C).filter(i => i[0] === "w").length;
  const cols = matchMedia("(max-width: 640px)").matches ? 4 : 7, chain = h("div.chain", { style: `--cols:${cols}` }), about = h("div");
  const sel = picked ?? (n < 0 ? 27 : n);
  const cells = CHAIN.map(([a, b], i) => {
    const row = Math.floor(i / cols), back = row % 2, c = i % cols, state = S.done.includes(i) ? "done" : i === n ? "next" : "";
    return h("button", { type: "button", style: `grid-row:${row + 1};grid-column:${back ? cols - c : c + 1}`, "aria-pressed": String(i === sel), "aria-label": `Lesson ${i + 1}, ${COURSE[i].title}${state === "done" ? ", finished" : state ? ", next" : ""}`, onclick: () => { picked = i; cells.forEach((x, k) => x.setAttribute("aria-pressed", String(k === i))); about.replaceChildren(aboutLesson(i)); } }, back ? domino(b, a, state) : domino(a, b, state));
  });
  chain.append(...cells); about.append(aboutLesson(sel));
  show(stage(p.title, p.text, h("div.row", null, btn(p.label, p.go, "btn go big"), btn("Walk around town", () => { location.hash = "town"; }, "btn big")), h("p.facts", null, `${hi}${ACCOUNT.name ? ", " + ACCOUNT.name : ""}. ${S.done.length} of 28 tiles laid, ${plural(words, "word")} in memory${st ? ", " + plural(st, "day") + " in a row" : ""}.`)),
    floor(h("h2", null, "Your table"), h("p.soft", null, "Each finished lesson lays one tile. Tap a tile to look inside."), chain, about, settings()));
  World.onpick = i => { cells[i].click(); about.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "center" }); };
}
function aboutLesson(i) {
  const L = COURSE[i], done = S.done.includes(i), n = nextLesson(), mid = S.sess.lesson?.l === i;
  return h("div.panel.about", null, h("h3", null, `Lesson ${i + 1}: ${L.title}`), h("p", null, `${CHAPTERS[Math.floor(i / 4)]}. You learn to ${L.can}. Rule: ${L.rule.name}.`),
    h("ul", null, LESSON_WORDS[i].map(id => h("li", null, h("b", null, WORDS[id].es), " " + WORDS[id].en))),
    done ? h("div.row", null, btn("Do it again", () => startLesson(i, true)), btn("Flashcards", () => startPractice(LESSON_WORDS[i])))
    : i === n ? h("div.row", null, btn(mid ? "Continue" : "Start", () => startLesson(i), "btn go"), !mid && btn("I know this, test me", () => startTest(i)))
    : h("p.soft", null, `Opens after lesson ${i}.`));
}
function settings() {
  const check = (k, t) => h("label.field", null, h("input", { type: "checkbox", checked: S[k], onchange: e => { S[k] = e.target.checked; save(); if (k === "clack") clack(); if (k === "ding") ding(); if (k === "slow" || k === "loud") speak("Buenas tardes. Quiero un café, por favor."); } }), t);
  let sure = false; const reset = btn("Start over from zero", () => {
    if (!sure) { sure = true; reset.textContent = "Tap again to erase all progress"; setTimeout(() => { sure = false; reset.textContent = "Start over from zero"; }, 5000); return; }
    S = { ...blank(), epoch: Date.now() }; C = {}; picked = null; save(); for (let i = 0; i < 7; i++) dirty.add("cards-" + i); route();
  }, "link");
  return h("details.set", null, h("summary", null, "Settings"), h("div.panel.stack", null,
    h("label.field", null, "Pace", h("select", { onchange: e => { S.pace = e.target.value; save(); route(); } }, [["light", "Light: 1 lesson, up to 20 reviews"], ["steady", "Steady: 1 lesson, up to 40 reviews"], ["fast", "Fast: 2 lessons, up to 60 reviews"]].map(([v, t]) => h("option", { value: v, selected: S.pace === v }, t)))),
    check("audio", "Spanish audio (turn off when you cannot listen)"), check("loud", "Play sound when my iPhone is on silent (shows a speaker at the top)"), check("slow", "Slower voice"), check("ding", "Chime for right answers"), check("clack", "Domino sound"), reset));
}

// ---------- study ----------
let cur = null; // { kind, l, q, i, missed, ok, all, redo }
const isWord = t => ["meet", "pick", "hear", "type", "card"].includes(t);
function begin(c) { hush(); cur = { i: 0, missed: [], ok: 0, all: 0, ...c }; if (location.hash !== "#study") location.hash = "study"; else step(); }
function startLesson(l, redo) { const s = S.sess.lesson; if (!redo && s?.l === l) return begin({ kind: "lesson", ...s }); begin({ kind: "lesson", l, redo, q: lessonQueue(l, S.done) }); if (!redo) keep(); }
function startReview() { begin({ kind: "review", q: reviewQueue(C, reviewsLeft()) }); }
function startTest(l) { begin({ kind: "test", l, q: testQueue(l) }); }
let toEnglish = true; function startPractice(ids) { begin({ kind: "practice", q: shuffle(ids).map(id => ({ p: 0, t: "card", id, rid: C[id] && C[id][0] <= endOfDay() ? id : null, free: true, rev: !toEnglish })) }); }
// The open exercise, kept for this tab only, so a refresh comes back to the same step.
const OPEN = KEY + ":open";
function keepOpen() { try { if (!cur) return sessionStorage.removeItem(OPEN); const { undo, ...x } = cur; sessionStorage.setItem(OPEN, JSON.stringify(x)); } catch {} }
function reopen() {
  let x = null; try { x = JSON.parse(sessionStorage.getItem(OPEN)); } catch {}
  if (!x && S.sess.lesson) x = { kind: "lesson", ...S.sess.lesson };
  if (x && Array.isArray(x.q) && x.q.length) cur = x; return !!cur;
}
function keep() { if (cur?.kind === "lesson" && !cur.redo) { const { l, q, i, missed, ok, all } = cur; S.sess = { lesson: { l, q, i, missed, ok, all } }; save(); } }
function next() { step(); window.scrollTo(0, 0); }
// Record an answer. The place is saved right away, so closing the page loses nothing.
function record(ok, grade, scored = true) {
  const it = cur.q[cur.i]; cur.i++; cur.undo = null;
  if (scored) { bump("n"); if (!it.again) { cur.all++; if (ok) cur.ok++; } }
  if (!ok && scored && cur.kind !== "test") { const id = it.t === "clip" ? null : it.id || it.rid || (it.t === "drill" ? "r:" + it.l : `s:${it.l}.${it.k}`); if (id && !cur.missed.includes(id)) cur.missed.push(id); if ((it.again || 0) < 2) cur.q.splice(Math.min(cur.i + 4, cur.q.length), 0, { ...it, p: cur.q[Math.min(cur.i + 3, cur.q.length - 1)]?.p ?? it.p, again: (it.again || 0) + 1 }); }
  if (it.rid && !it.again) { const old = C[it.rid]; C[it.rid] = rate(old, grade); if (cur.kind === "review") bump("rev"); cur.undo = { rid: it.rid, old }; save(it.rid); } else if (cur.kind !== "lesson" || cur.redo) save();
  keep(); keepOpen();
}
function step() {
  if (!cur) return route(); keepOpen(); if (cur.i >= cur.q.length) return finish();
  const it = cur.q[cur.i], bar = h("div.bar", null, h("span", null, cur.kind === "lesson" ? `Lesson ${cur.l + 1}: ${COURSE[cur.l].title}` : { review: "Reviews", test: `Test for lesson ${cur.l + 1}`, practice: "Flashcards", clips: "Clips" }[cur.kind]), btn(cur.kind === "lesson" && !cur.redo ? "Save and stop" : "Stop", () => { cur = null; location.hash = "today"; }, "link"));
  const share = p => { const a = cur.q.filter(x => x.p === p).length, b = cur.q.slice(0, cur.i).filter(x => x.p === p).length; return a ? b / a * 100 : 0; };
  const parts = h("ol.parts", null, (cur.kind === "lesson" ? PARTS : [`${cur.i + 1} of ${cur.q.length}`]).map((n, p) => h("li", { "aria-current": it.p === p ? "step" : null }, h("i", null, h("b", { style: `width:${share(p)}%` })), n)));
  const ask = h("div.ask"), ans = h("div.answer"); show(h("div.study", null, h("div.plate", null, bar, parts), h("div.slab", null, ask, ans)));
  STEP[it.t](it, ask, ans); (ans.querySelector("input") || main).focus({ preventScroll: true });
}
function after(ans, ok, { say, answer, note, extra, undo } = {}) {
  const go = btn("Continue", next, "btn go"); if (ok) ding(); if (!justRang()) clack();
  const box = h("div.after", { role: "status" }, h("p.verdict." + (ok == null ? "" : ok ? "good" : "bad"), null, ok == null ? "" : ok ? ["Right", "¡Eso es!", "¡Muy bien!"][Math.floor(Math.random() * 3)] : cur.kind === "test" ? "Not yet." : "Not yet. It will come back soon."), answer && h("p.line", { lang: "es" }, answer), note && h("p", null, note), extra, h("div.row", null, go, say && listen(say, "Listen again"), undo));
  if (ok == null) box.firstChild.remove(); ans.append(box); if (say) speak(say); go.focus({ preventScroll: true }); go.scrollIntoView({ block: "nearest" });
}
// Buttons 1, 2, 3… with the right one marked after the tap
function options(ans, list, right, done, lang) {
  const all = list.map(t => h("button.opt", { type: "button", lang, "data-k": "", onclick: () => { all.forEach(b => { b.disabled = true; b.removeAttribute("data-k"); if (b.textContent === right) b.classList.add("right"); else if (b === me(t)) b.classList.add("wrong"); }); if (t === right) ding(); done(t === right, t); } }, t)), me = t => all[list.indexOf(t)];
  ans.append(h("div.opts", null, all));
}
function decoys(id, key, n) {
  const w = WORDS[id], pool = [...shuffle(LESSON_WORDS[w.l]), ...shuffle(LESSON_WORDS.slice(0, w.l).flat()), ...shuffle(LESSON_WORDS[w.l + 1] || [])], out = [w[key]];
  for (const x of pool) { const v = WORDS[x][key]; if (out.length <= n && !out.includes(v)) out.push(v); } return shuffle(out);
}
// Only the special letters this word really has. Offering all of them made people think every word needs one.
const typeBox = (ans, word, onSubmit) => {
  const input = h("input.typed", { type: "text", lang: "es", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": "Your answer in Spanish" });
  const form = h("form.opts", { onsubmit: e => { e.preventDefault(); if (form.done) return; form.done = true; input.disabled = true; bar.remove(); row.remove(); onSubmit(input.value); } }, input);
  const bar = h("div.accents", { "aria-label": "Accents" }, [..."áéíóúñü"].filter(c => word.all.toLowerCase().includes(c)).map(c => h("button", { type: "button", "aria-label": "Insert " + c, onmousedown: e => e.preventDefault(), onclick: () => { input.setRangeText(c, input.selectionStart, input.selectionEnd, "end"); input.focus(); } }, c)));
  const row = h("div.row", null, h("button.btn.go", { type: "submit" }, "Check"), btn("I don’t know", () => { input.value = ""; form.requestSubmit(); }));
  if (bar.children.length) form.append(bar); form.append(row); ans.append(form);
};
function builder(it, ask, ans, dictate) {
  const { es, en } = parse.sent(it.l, it.k), names = /^(Omar|Ana|Miami|Arabia|Riad)$/, toks = es.replace(/[¿?¡!.,…;:]/g, "").split(/\s+/).map((t, i) => i || names.test(t) ? t : t.toLowerCase());
  const extra = shuffle(LESSON_WORDS[it.l].map(id => strict(WORDS[id].es).split(" ").at(-1))).filter(t => !toks.map(x => x.toLowerCase()).includes(t)).slice(0, 2);
  dictate = dictate && canSpeak(); ask.append(h("p.task", null, dictate ? "Build what you hear" : "Say it in Spanish"), dictate ? h("div.row", null, listen(es, "Play"), slow(es)) : h("p.line", null, en)); if (dictate) speak(es);
  const picked = [], out = h("div.tiles.out", { "aria-label": "Your sentence" }), bank = h("div.tiles"), chips = shuffle([...toks, ...extra]).map(t => { const c = h("button.chip", { type: "button", lang: "es", onclick: () => { if (!picked.includes(c)) { picked.push(c); clack(); draw(); } } }, t); return c; });
  const draw = () => { out.replaceChildren(...picked.map((c, i) => h("button.chip", { type: "button", lang: "es", onclick: () => { picked.splice(i, 1); draw(); } }, c.textContent))); chips.forEach(c => { c.classList.toggle("used", picked.includes(c)); }); check.disabled = !picked.length; };
  const check = btn("Check", () => { const ok = strict(picked.map(c => c.textContent).join(" ")) === strict(es); bank.remove(); row.remove(); out.querySelectorAll("button").forEach(b => b.disabled = true); record(ok, ok ? 3 : 1); after(ans, ok, { say: es, answer: es, note: en }); }, "btn go");
  const row = h("div.row", null, check); bank.append(...chips); ans.append(out, bank, row); draw();
}
const STEP = {
  meet(it, ask, ans) {
    const w = WORDS[it.id]; ask.append(h("p.task", null, "New word. Take a guess, a wrong one helps too."), h("p.word", { lang: "es" }, w.es), listen(w.es)); speak(w.es);
    options(ans, shuffle([w.en, ...shuffle(LESSON_WORDS[w.l].map(i => WORDS[i].en).filter(e => e !== w.en)).slice(0, 2)]), w.en, () => { record(true, 3, false); after(ans, null, { say: w.es, extra: h("div.hook", null, h("b", null, w.es + " = " + w.en + ". "), w.hook) }); });
  },
  pick(it, ask, ans) { const w = WORDS[it.id]; ask.append(h("p.task", null, "Which one means"), h("p.word", null, w.en)); options(ans, decoys(it.id, "es", 3), w.es, ok => { record(ok, ok ? 3 : 1); after(ans, ok, { say: w.es, note: ok ? "" : `${w.en} is ${w.es}. ${w.hook}` }); }, "es"); },
  hear(it, ask, ans) { const w = WORDS[it.id], a = canSpeak(); ask.append(h("p.task", null, a ? "What do you hear?" : "What does it mean?"), a ? h("div.row", null, listen(w.es, "Play"), slow(w.es)) : h("p.word", { lang: "es" }, w.es)); if (a) speak(w.es); options(ans, decoys(it.id, "en", 3), w.en, ok => { record(ok, ok ? 3 : 1); after(ans, ok, { say: w.es, answer: w.es, note: w.en }); }); },
  match(it, ask, ans) {
    ask.append(h("p.task", null, "Match the pairs")); let a = null, left = it.ids.length, slips = 0;
    const cell = (id, key) => { const b = h("button.opt", { type: "button", lang: key === "es" ? "es" : null, "aria-pressed": "false", onclick: () => tap(b) }, WORDS[id][key]); b.id_ = id; b.key = key; return b; };
    const tap = b => {
      if (b.key === "es") speak(WORDS[b.id_].es);
      if (a === b) { b.setAttribute("aria-pressed", "false"); a = null; return; }
      if (!a || a.key === b.key) { a?.setAttribute("aria-pressed", "false"); a = b; b.setAttribute("aria-pressed", "true"); return; }
      if (a.id_ === b.id_) { [a, b].forEach(x => { x.setAttribute("aria-pressed", "false"); x.disabled = true; x.classList.add("gone"); }); ding(); if (!justRang()) clack(); if (!--left) { record(true, 3, false); after(ans, true, { note: slips ? plural(slips, "slip") + " along the way." : "No slips." }); } } else { slips++; a.setAttribute("aria-pressed", "false"); const x = b; x.classList.add("wrong"); setTimeout(() => x.classList.remove("wrong"), 500); }
      a = null;
    };
    const L = shuffle(it.ids).map(i => cell(i, "es")), R = shuffle(it.ids).map(i => cell(i, "en")); ans.append(h("div.pairs", null, L.map((x, i) => [x, R[i]])));
  },
  rule(it, ask, ans) { const r = COURSE[it.l].rule; ask.append(h("p.task", null, "The one rule for today"), h("h2", null, r.name)); ans.append(ruleBody(r)); const g = btn("Try it", () => { record(true, 3, false); next(); }, "btn go"); ans.append(h("div.row", null, g)); },
  drill(it, ask, ans) {
    const d = parse.drill(it.l, it.k), [x, y] = d.q.split("___"), gap = h("span.gap", null, "\u00a0"), start = !x.replace(/[¿¡\s]/g, ""), cap = t => start && !/^[¿¡]/.test(t) ? t[0].toUpperCase() + t.slice(1) : t; ask.append(h("p.task", null, "Fill the gap"), h("p.line", { lang: "es" }, x, gap, y), h("p.soft", null, d.en));
    options(ans, shuffle([d.a, ...d.wrong]), d.a, ok => { gap.textContent = cap(d.a); record(ok, ok ? 3 : 1); after(ans, ok, { say: x + d.a + y, note: ok ? "" : COURSE[it.l].rule.name + ": " + COURSE[it.l].rule.body }); }, "es");
  },
  build(it, ask, ans) { builder(it, ask, ans, false); }, dict(it, ask, ans) { builder(it, ask, ans, true); },
  scene(it, ask, ans) {
    const lines = parse.scene(it.l), chat = h("div.chat", { "aria-live": "polite" }); let i = 0, slips = 0; ask.append(h("p.task", null, "Your turn to talk. Pick the reply that fits."), chat);
    const say = (s, me) => { chat.append(h("p" + (me ? ".me" : ""), { lang: "es" }, s.es, h("small", { lang: "en" }, s.en))); speak(s.es); };
    const run = () => {
      ans.replaceChildren(); while (i < lines.length && lines[i].who === "A") say(lines[i++]);
      if (i >= lines.length) { record(true, 3, false); after(ans, true, { note: slips ? plural(slips, "wrong turn") + ", but you got through it." : "A whole conversation, no wrong turns." }); return; }
      const s = lines[i]; const opts = shuffle([s.es, s.wrong]); options(ans, opts, s.es, ok => { if (!ok) slips++; i++; const g = btn("Next", () => { say(s, true); setTimeout(run, canSpeak() && i < lines.length ? lengthOf(s.es) + 350 : 0); ans.replaceChildren(); }, "btn go"); ans.append(h("p", null, ok ? "That fits: " + s.en : "Better: " + s.es + " " + s.en), h("div.row", null, g)); g.focus({ preventScroll: true }); g.scrollIntoView({ block: "nearest" }); }, "es");
    }; run();
  },
  // Watch a short clip, then choose what happened, or what one of them said
  clip(it, ask, ans) {
    const [l, , , , question, ...choices] = CLIPS[it.c], lines = clipLines(it.c), said = it.ask === "said", k = lines.reduce((b, x, i) => x.es.length > lines[b].es.length ? i : b, 0), line = lines[k];
    const view = clipPlayer(it.c, said ? k : null), text = h("div.script", null, lines.map(x => h("p", { lang: "es" }, h("b", null, x.who === "A" ? "Her: " : "Him: "), x.es, h("small", { lang: "en" }, x.en))));
    ask.classList.add("watch"); ask.append(view, h("p.word.q", null, said ? `What did ${line.who === "A" ? "she" : "he"} say?` : question), h("button.play", { type: "button", onclick: () => view.play() }, speaker(), "Play again"));
    if (navigator.userActivation?.hasBeenActive !== false) view.play();
    let opts = choices, right = choices[0];
    if (said) { const here = lines.map(x => x.es), pool = [l, l - 1, l + 1, l - 2, l + 2].filter(i => COURSE[i]).flatMap(i => parse.scene(i).map(x => x.es)).filter((x, i, a) => !here.includes(x) && a.indexOf(x) === i).sort((a, b) => Math.abs(a.length - line.es.length) - Math.abs(b.length - line.es.length)); right = line.es; opts = [right, ...shuffle(pool.slice(0, 4)).slice(0, 2)]; }
    options(ans, shuffle(opts), right, ok => { if (!cur.redo) { S.clips ||= {}; S.clips[it.c] = (S.clips[it.c] || 0) + 1; } hush(); record(ok, ok ? 3 : 1); after(ans, ok, { extra: text }); }, said ? "es" : null);
  },
  // The phone writes down what it heard, and that decides right or wrong. It checks the words, not the accent.
  say(it, ask, ans) {
    const { es, en } = parse.sent(it.l, it.k), Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const line = h("p.line.spoken", { lang: "es" }), out = h("div", { role: "status" }), paint = ok => line.replaceChildren(...es.split(" ").flatMap((w, i) => [i ? " " : "", h("span" + (ok ? ok[i] ? ".said" : ".missed" : ""), null, w)])); paint();
    ask.append(h("p.task", null, "Say it out loud"), line, h("p.soft", null, en));
    const skip = btn("Skip, I can’t talk now", () => { hush(); record(true, 3, false); next(); }, "link"), row = h("div.row", null);
    const tell = (t, cls = "") => out.replaceChildren(h("p" + cls, null, t));
    let live = null;
    const mic = btn("Tap and speak", () => {
      if (live) return live();
      hush(); listening = true; audioMode("play-and-record"); paint(); tell("Listening… say it now."); mic.textContent = "Stop listening"; mic.classList.add("live");
      const r = new Rec(); let best = null, text = "", problem = "", quiet = 0, over = false;
      r.lang = "es-MX"; r.maxAlternatives = 3; r.interimResults = true; // iPhones can be very late with a final result, so judge what has been heard so far
      const stop = wait => { try { r.stop(); } catch {} clearTimeout(quiet); quiet = setTimeout(end, wait); };
      const end = () => {
        if (over) return; over = true; live = null; clearTimeout(quiet); clearTimeout(limit); try { r.abort(); } catch {}
        listening = false; stale = true; audioMode(playMode()); if (!out.isConnected) return;
        mic.classList.remove("live"); mic.textContent = "Try again";
        if (!best) return tell(problem || "I did not hear anything. Tap the button, wait for “Listening”, then speak.");
        paint(best.words);
        if (best.ok) { out.remove(); row.remove(); record(true, 3); return after(ans, true, { say: es, note: best.score === 1 ? "Correct, every word." : "Correct. Only the marked word was not clear." }); }
        out.replaceChildren(h("p.verdict.bad", null, "Not correct yet"), h("p", null, "I heard: “" + text + "”"), h("p.soft", null, "Listen again and repeat the marked words."));
      };
      const limit = setTimeout(() => stop(1200), 9000); live = () => stop(700);
      r.onresult = e => {
        const parts = [...e.results], said = [parts.map(x => x[0].transcript).join(" "), ...[...parts.at(-1)].map(x => x.transcript)];
        for (const t of said) { if (!t.trim()) continue; const c = checkSpeech(t, es); if (!best || c.score >= best.score) { best = c; text = t.trim(); } }
        if (best?.score === 1) stop(500); else { clearTimeout(quiet); quiet = setTimeout(() => stop(800), 1800); }
      };
      r.onerror = e => {
        problem = { "not-allowed": "The microphone is blocked. Allow the microphone for this site in your browser settings, then try again.", "service-not-allowed": "Voice checking is off on this phone. On iPhone: Settings, General, Keyboard, turn on Enable Dictation. Then open this page in Safari and try again.", "audio-capture": "No microphone was found.", network: "Voice checking needs a better internet connection. Try again.", "language-not-supported": "This browser cannot check Spanish. Listen and repeat, then skip." }[e.error] || "";
        end();
      };
      r.onend = end; try { r.start(); } catch { problem = "Voice checking could not start. Try again."; end(); }
    }, "btn go");
    row.append(...[Rec && mic, listen(es), slow(es), skip].filter(Boolean)); ans.append(out, row);
    if (!Rec) { skip.textContent = "I said it, continue"; tell("This browser cannot check your voice. Open the page in Safari or Chrome for that."); }
  },
  type(it, ask, ans) {
    const w = WORDS[it.id]; ask.append(h("p.task", null, "Write it in Spanish"), h("p.word", null, w.en));
    typeBox(ans, w, v => { const r = checkWord(v, w), ok = r.grade > 1; record(ok, r.grade);
      const u = cur.undo, undo = !ok && v.trim() && u && btn("I knew it, just a typo", () => { C[u.rid] = rate(u.old, 2); cur.missed = cur.missed.filter(x => x !== u.rid); const k = cur.q.findIndex((x, j) => j >= cur.i && x.again && x.id === it.id); if (k >= 0) cur.q.splice(k, 1); cur.ok++; save(u.rid); next(); }, "link");
      after(ans, ok, { say: w.es, answer: w.all.split("/").join(" or "), note: r.note || (ok ? "" : w.hook), undo }); });
  },
  card(it, ask, ans) {
    const w = WORDS[it.id], due = it.rid && !it.again; ask.append(h("p.task", null, "Say the answer first, then flip"), h("p.word", { lang: it.rev ? "en" : "es" }, it.rev ? w.en : w.es), !it.rev && listen(w.es)); if (!it.rev) speak(w.es);
    const flip = h("button.btn.go", { type: "button", "data-flip": "", onclick: () => {
      flip.remove(); clack(); const slab = ans.closest(".slab"); slab.classList.add("flip"); if (it.rev) speak(w.es); const mark = g => { if (g > 1) ding(); record(g > 1, g); next(); }, old = C[it.id];
      const g = (due ? [[1, "Forgot"], [2, "Hard"], [3, "Good"], [4, "Easy"]] : [[1, "Again"], [3, "Got it"]]).map(([n, t]) => h("button.opt", { type: "button", "data-k": "", onclick: () => mark(n) }, t, due && h("small", null, intervalText(rate(old, n)[0] - Date.now()))));
      ans.append(h("p.word", { lang: it.rev ? "es" : "en", style: "text-align:center" }, it.rev ? w.es : w.en), h("p.hook", null, w.hook), it.rev && listen(w.es), h("div.grades" + (due ? "" : ".two"), null, g)); g[due ? 2 : 1].focus({ preventScroll: true });
    } }, "Flip the card"); ans.append(flip); setTimeout(() => flip.focus({ preventScroll: true }));
  }
};
const ruleBody = r => h("div.rule", null, h("p", null, r.body), h("table", null, h("tbody", null, r.table.map(([a, b]) => h("tr", null, h("td", { lang: "es" }, a), h("td", null, b))))), h("p.hook", null, r.trap));
function finish() {
  const c = cur, L = COURSE[c.l], misses = c.missed.filter(i => i[0] === "w"); cur = null; keepOpen(); let head, body, again = null, tile = null;
  const learn = grade => { const ids = [...LESSON_WORDS[c.l], "r:" + c.l, ...L.sentences.map((_, k) => `s:${c.l}.${k}`)].filter(id => !C[id]); ids.forEach(id => C[id] = rate(null, grade(id))); S.done = [...new Set([...S.done, c.l])].sort((a, b) => a - b); S.sess = {}; picked = null; return ids; };
  if (c.kind === "lesson" && !c.redo) { const ids = learn(id => c.missed.includes(id) ? 1 : 2); bump("les"); bump("done"); save(...ids); tile = c.l; head = "Tile laid"; body = `You can now ${L.can}. First tries right: ${c.ok} of ${c.all}. The words come back over the next days, just before they fade.`; }
  else if (c.kind === "lesson") { bump("done"); save(); head = "Lesson repeated"; body = `First tries right: ${c.ok} of ${c.all}.`; }
  else if (c.kind === "test") { if (c.ok >= 10) { const ids = learn(() => 4); bump("done"); save(...ids); tile = c.l; head = "You already know this one"; body = `${c.ok} of ${c.all} right. The tile is laid and you can move on.`; } else { save(); head = "Worth doing the lesson"; body = `${c.ok} of ${c.all} right. You need 10 to skip it. The test already helped: trying first makes the lesson stick better.`; } }
  else if (c.kind === "review") { bump("done"); save(); head = "Reviews done"; body = `${c.ok} of ${c.all} remembered on the first try.` + (c.ok < c.all ? " The rest come back tomorrow." : ""); }
  else if (c.kind === "clips") { bump("done"); save(); head = "That’s a wrap"; body = `${c.ok} of ${c.all} right on the first try.`; again = btn("More clips", () => startClips(), "btn go big"); }
  else { save(); head = "Deck finished"; body = `${c.ok} of ${c.all} known on the first try.`; }
  const p = plan(), t = tile != null && CHAIN[tile];
  const extra = [misses.length > 0 && h("div.panel", null, h("h3", null, "Look at these once more"), h("table", null, h("tbody", null, misses.map(i => h("tr", null, h("td", { lang: "es" }, WORDS[i].es), h("td", null, WORDS[i].en)))))), tile != null && h("div.panel", null, h("h3", null, "Use it in real life"), h("p", null, L.mission))].filter(Boolean);
  show(stage(head, body, t && h("div.laid", null, domino(t[0], t[1], "done")), h("div.row", null, again, btn(p.done ? "Done for today" : p.label, p.done ? () => location.hash = "today" : p.go, "btn go big"), !p.done && btn("Back to today", () => location.hash = "today"))), extra.length > 0 && floor(extra));
  if (tile != null) { world("end", tile, S.done.filter(i => i !== tile)); World.lay(tile, clack); } else world("end"); window.scrollTo(0, 0); main.focus({ preventScroll: true });
}

// ---------- clips ----------
// Five clips from finished lessons, the least watched first
function startClips(ids) {
  if (!ids) { const open = CLIPS.map((_, i) => i).filter(i => S.done.includes(CLIPS[i][0])), pool = open.length >= 3 ? open : [0, 1, 2, 3, 4, 5].filter(i => !open.includes(i)).concat(open), seen = i => S.clips?.[i] || 0; ids = shuffle(pool).sort((a, b) => seen(a) - seen(b)).slice(0, 5); }
  begin({ kind: "clips", q: ids.flatMap(c => ["what", "said"].map(ask => ({ p: 0, t: "clip", c, l: CLIPS[c][0], ask }))) });
}
function pageClips() {
  show(stage("Clips", "Watch a few seconds, then choose what happened or what they said.", h("div.row", null, btn("Play 5 clips", () => startClips(), "btn go big"))),
    floor(h("h2", null, "All clips"), h("p.soft", null, "Each one uses words from its lesson. The first ones are the easiest."), h("div.reel", null, COURSE.map((L, l) => {
      const ids = CLIPS.map((_, i) => i).filter(i => CLIPS[i][0] === l), pic = h("div.art"); pic.innerHTML = ART(ids[0]);
      return h("button.film", { type: "button", onclick: () => startClips(ids) }, pic, h("b", null, `${l + 1}. ${L.title}`), h("small", null, plural(ids.length, "clip") + (ids.every(i => S.clips?.[i]) ? ", watched" : "")));
    }))));
}

// ---------- other pages ----------
function pageCards() {
  const due = dueNow(), learned = Object.keys(C).filter(i => i[0] === "w"), hard = learned.filter(i => C[i][4] > 0 || C[i][2] >= 7);
  const deck = (t, n, go, cls = "") => h("button.deck" + cls, { type: "button", disabled: !n, onclick: go }, t, h("small", null, n ? plural(n, "card") : "Nothing here yet"));
  const dir = h("select", { "aria-label": "Card direction", onchange: e => { toEnglish = e.target.value === "es"; } }, h("option", { value: "es", selected: toEnglish }, "Spanish first"), h("option", { value: "en", selected: !toEnglish }, "English first (harder, better for speaking)"));
  show(stage("Flashcards", "Say the answer before you flip. That effort is what builds the memory.", h("div.row", null, dir)),
    floor(h("div.decks", null, deck("Due today", due, () => begin({ kind: "review", q: reviewQueue(C, 999) }), due ? ".due" : ""), deck("All learned words", learned.length, () => startPractice(learned)), deck("Hard ones", hard.length, () => startPractice(hard)), CHAPTERS.map((n, c) => { const ids = LESSON_WORDS.slice(c * 4, c * 4 + 4).flat(); return deck(`${c + 1}. ${n}`, ids.length, () => startPractice(ids)); }))));
}
function pageWords() {
  const list = h("div.panel.list"), draw = q => { q = loose(q); const f = Object.values(WORDS).filter(w => !q || loose(w.all).includes(q) || loose(w.en).includes(q)); list.replaceChildren(...f.map(w => { const c = C[w.id]; return h("div.w", null, canSpeak() ? h("button.play.icon", { type: "button", "aria-label": "Listen to " + w.es, onclick: () => speak(w.es) }, speaker()) : h("span"), h("b", { lang: "es" }, w.all.split("/").join(" or ")), h("span", null, w.en), h("span.state", null, !c ? "Lesson " + (w.l + 1) : c[1] < 4 ? "New" : c[1] < 21 ? "Growing" : "Strong")); })); if (!f.length) list.append(h("p", null, "No word matches. Try fewer letters.")); };
  show(stage("Words", "Every word in the course. Strong means you should still know it in three weeks.", h("input", { type: "search", placeholder: "Search Spanish or English", "aria-label": "Search words", oninput: e => draw(e.target.value) })), floor(list)); draw("");
}
function pageRules() { show(stage("Rules", "One rule per lesson. Open any of them whenever you need it."), floor(h("div.rules", null, COURSE.map((L, i) => h("details.panel", { open: S.done.includes(i) && i === S.done.at(-1) }, h("summary", null, h("b", null, `${i + 1}. ${L.rule.name}`)), ruleBody(L.rule)))), h("p", { style: "margin-top:26px" }, h("a", { href: "#how" }, "How this method works")))); }
function pageHow() {
  const a = (t, u) => h("a", { href: u, target: "_blank", rel: "noopener" }, t), sec = (t, ...x) => h("section", null, h("h2", null, t), ...x.map(y => h("p", null, y)));
  show(stage("How it works", "Five ideas from memory research do the work. You only press the button."), floor(h("div.how", null,
    sec("You pull it out of memory", "Rereading feels easy and does little. In one study, people who kept testing themselves remembered about 80% of foreign words a week later. Those who stopped testing remembered about 35%.", a("Karpicke and Roediger, 2008", "https://pubmed.ncbi.nlm.nih.gov/18276894/")),
    sec("It comes back just before you forget", "Reviews are spread out, and the gap grows each time you remember. A review of 48 experiments found spacing clearly helps people learn a second language.", a("Kim and Webb, 2022", "https://eld.bl.uk/catalog/100152978253_0x000001"), ["The schedule uses ", a("FSRS", "https://expertium.github.io/Algorithm.html"), ", an open scheduler also used by the flashcard app Anki. Duolingo has published ", a("its own version", "https://preview.aclanthology.org/fix_video/P16-1174.pdf"), " of the idea."]),
    sec("Rules get mixed", "Each lesson adds drills from older rules, so you must choose the right rule and not just repeat it. For Spanish verbs this helped over several sessions, but one later thesis found no difference, so treat it as likely, not certain.", a("Pan and others, 2019", "https://sc-pan.github.io/pdf/PLPR_2019.pdf"), a("TCU thesis, 2024", "https://repository.tcu.edu/handle/116099117/66764")),
    sec("Small steps, one button", "Each lesson has 8 words, 1 rule, 4 sentences and 1 conversation. You guess, recognise, then write from memory. Wrong answers return a few steps later. Your place is saved after every answer."),
    sec("What it cannot do", "These 28 lessons and 224 words are a strong start, not fluency. Speaking with real people does the rest, so each lesson ends with one small task to do outside the page."),
    sec("The voice", ["Hugo, a Mexican Spanish AI voice made with ", a("ElevenLabs", "https://elevenlabs.io"), ". This is a free, non-commercial site."]))));
}

// ---------- account ----------
function pageAccount() {
  let msg; const say = t => { msg.textContent = t; };
  const field = (id, label, type, auto, extra) => h("label.fill", { for: id }, label, h("input", { id, type, autocomplete: auto, required: true, autocapitalize: "none", spellcheck: "false", ...extra }));
  const val = id => $("#" + id).value;
  const form = (id, label, fields, go) => { const b = h("button.btn.go", { type: "submit" }, label); return h("form.stack", { id, onsubmit: async e => { e.preventDefault(); b.disabled = true; say("One moment…"); try { await go(); } catch (x) { say(x.message); } b.disabled = false; } }, fields, b); };
  const name = () => field("a-name", "Username", "text", "username", { minLength: 3, maxLength: 20 });
  const pass = (label, auto) => field("a-pass", label, "password", auto, { minLength: 8, maxLength: 128 });
  const home = () => { history.replaceState(null, "", "#today"); location.reload(); };
  const swap = (text, to) => btn(text, () => draw(to), "link");
  // Shown once, right after it is made. The server keeps only a hash.
  const showCode = r => show(stage("Save your recovery code", "It is the only way back in if you forget your password. Take a screenshot or write it down.", h("p.word.code", null, r.code), h("div.row", null, btn("I saved it, start learning", home, "btn go big"))));
  const enter = (r, isNew) => { if (!ACCOUNT.enter(r, isNew)) throw new Error("This browser is blocking storage, so you cannot stay logged in."); r.code ? showCode(r) : home(); };
  function draw(kind) {
    msg = h("p.note", { role: "status" });
    if (ACCOUNT.name) {
      const out = btn("Log out", async () => {
        out.disabled = true; clearTimeout(timer); await flush(); if (ready && (dirty.size || flushing)) { out.disabled = false; return say("Your last answers are not saved to your account yet. Check your connection and try again."); }
        try { await ACCOUNT.call("logout"); } catch {} if (ready) ACCOUNT.dropLocal(); ACCOUNT.forget(); home();
      }, "btn go");
      const gone = h("details.set", null, h("summary", null, "Delete my account"), h("div.panel", null, form("f-remove", "Delete everything", [h("p", null, "This erases your username and all your progress for good."), pass("Your password", "current-password")], async () => { await ACCOUNT.call("remove", { password: val("a-pass") }); ACCOUNT.dropLocal(); ACCOUNT.forget(); home(); })));
      return show(stage(ACCOUNT.name, "You are logged in. Your progress is saved to your account, so you can carry on from any phone or computer.", h("div.row", null, out), msg), floor(gone));
    }
    const [title, lead, f, links] = {
      signup: ["Make your account", "Free, and no email needed. Your progress follows you to any phone or computer.", () => form("f-signup", "Make my account", [name(), pass("Password, 8 characters or more", "new-password")], async () => enter(await ACCOUNT.call("signup", { name: val("a-name"), password: val("a-pass") }), true)), [["I already have an account", "login"]]],
      login: ["Log in", "Carry on where you stopped.", () => form("f-login", "Log in", [name(), pass("Password", "current-password")], async () => enter(await ACCOUNT.call("login", { name: val("a-name"), password: val("a-pass") }))), [["Make a new account", "signup"], ["I forgot my password", "reset"]]],
      reset: ["New password", "Use the recovery code you saved when you made your account.", () => form("f-reset", "Set new password", [name(), field("a-code", "Recovery code", "text", "off"), pass("New password, 8 characters or more", "new-password")], async () => enter(await ACCOUNT.call("reset", { name: val("a-name"), code: val("a-code"), password: val("a-pass") }))), [["Back to log in", "login"]]]
    }[kind];
    show(stage(title, lead, f(), msg, h("div.row", null, links.map(l => swap(...l)))));
  }
  draw("signup");
}

// ---------- routing and keys ----------
function route() {
  const r = location.hash.slice(1) || "today"; if (r === "study" && !cur && !reopen()) { location.replace("#today"); return; }
  if (r !== "study") { cur = null; keepOpen(); hush(); } document.body.classList.toggle("studying", r === "study" || r === "town");
  document.querySelectorAll("nav a").forEach(a => a.getAttribute("href") === "#" + r ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  world(r === "study" ? "study" : r === "today" ? "today" : "page", r === "study" ? cur.l : undefined);
  document.body.classList.toggle("short", r !== "today" && r !== "study" && r !== "town");
  if (r === "study") return step(); if (!isLoaded) return show(h("p.lead", null, "Getting your progress…"));
  ({ today: pageToday, town: pageTown, clips: pageClips, cards: pageCards, words: pageWords, rules: pageRules, how: pageHow, account: pageAccount }[r] || pageToday)();
}
addEventListener("hashchange", () => { route(); scrollTo(0, 0); });
addEventListener("keydown", e => { if (!cur || e.target.matches("input") || e.metaKey || e.ctrlKey || e.altKey) return; const k = +e.key; if (k >= 1 && k <= 9) main.querySelectorAll("[data-k]")[k - 1]?.click(); else if (e.key === " " && !e.target.matches("button")) { const f = main.querySelector("[data-flip]"); if (f) { e.preventDefault(); f.click(); } } });
matchMedia("(max-width: 640px)").addEventListener("change", () => { if (!cur && (location.hash.slice(1) || "today") === "today") route(); });
if (ACCOUNT.name) $("#who").textContent = ACCOUNT.name;
World.titles = COURSE.map((l, i) => `Lesson ${i + 1}: ${l.title}`); route(); connect(); World.start();
// The slab leans a little toward the pointer, like a tile in your hand
addEventListener("pointermove", e => { const s = document.querySelector(".slab"); if (!s || e.pointerType === "touch" || still.matches) return; s.style.setProperty("--ry", ((e.clientX / innerWidth - .5) * 7).toFixed(2) + "deg"); s.style.setProperty("--rx", ((.5 - e.clientY / innerHeight) * 5).toFixed(2) + "deg"); }, { passive: true });
