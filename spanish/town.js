// The town: walk down the street, go into a place, and choose what to say. A wrong line confuses the person,
// and you have to say sorry before you can try again. Every line here has a recording in voice.js.
// Step: { n: what they say, g: what you want to do, ok: lines that work, no: lines that do not, pay/pick: tap an answer, get: thing you receive, slip: why a line is wrong }
const TOWN = [
  { id: "cafe", sign: "CAFÉ", name: "Café", todo: "Order a coffee", bg: "cafe", cost: 5, steps: [
    { n: "Hola, buenas tardes.", g: "Say hello back.", ok: ["Buenas tardes."], no: ["Muchas gracias.", "¡Nos vemos!"] },
    { n: "¿Qué quieres?", g: "Order a coffee, any way you like it.", ok: ["Quiero un café, por favor.", "Un café con leche, por favor."], no: ["Está allí, en la calle.", "Yo tengo un carro."] },
    { n: "¿Con azúcar?", g: "Tell them if you want sugar.", ok: ["Sin azúcar, por favor.", "¡Sí, por favor!"], no: ["Son las cinco.", "Está lejos de aquí."] },
    { n: "Aquí tienes. ¿Todo bien?", g: "All good. Ask how much it is.", get: "cup", ok: ["Sí. ¿Cuánto cuesta?"], no: ["¿Qué hora es?", "No puedo dormir."] },
    { n: "Cuesta cinco dólares.", g: "Listen to the price and pay.", pay: 5, pick: ["$5", "$2", "$10"] },
    { n: "Gracias.", g: "Say thank you and leave.", ok: ["¡Muchas gracias!"], no: ["¿Qué buscas?", "No, no me gusta."] }] },
  { id: "work", sign: "TRABAJO", name: "Work", todo: "Help your boss, earn $20", bg: "office", earn: 20, steps: [
    { n: "¿Hablas español?", g: "Say yes, you speak Spanish.", ok: ["Sí, hablo español."], no: ["Sí, tengo un carro.", "Está aquí."] },
    { n: "¿A qué hora te levantas?", g: "Say what time you get up.", ok: ["Me levanto a las cinco.", "Me levanto a las ocho."], no: ["Cuesta cinco dólares.", "Voy a la tienda."] },
    { n: "¿Trabajas mañana?", g: "Say yes, you always work early.", ok: ["Sí, siempre trabajo temprano."], no: ["Sí, comí mucho.", "Sí, muy divertido."] },
    { n: "Perdón, ¿puedes ayudar?", g: "Say yes and ask what they need.", ok: ["Sí, ¿qué necesitas?"], no: ["Sí, está delicioso.", "Sí, a las diez."] },
    { n: "No puedo abrir la puerta.", g: "Offer to open the door.", ok: ["Yo puedo abrir la puerta."], no: ["Quiero cerrar la tienda.", "No tengo carro."] },
    { n: "¡Muchas gracias!", g: "Say it is no problem.", ok: ["No hay problema."], no: ["Hay un problema.", "¿Y después?"] }] },
  { id: "shop", sign: "TIENDA", name: "Store", todo: "Buy a book", bg: "shop", cost: 10, steps: [
    { n: "¿Qué buscas?", g: "Say you want a book, because you are learning Spanish.", ok: ["Un libro. Aprendo español."], no: ["Quiero un café.", "Está allí, en la calle."] },
    { n: "¿Quieres este libro?", g: "You like the other one. Ask for that one.", ok: ["No, quiero ese, por favor."], no: ["No, voy al aeropuerto.", "No, siempre me acuesto tarde."] },
    { n: "Aquí tienes. ¿Todo bien?", g: "Ask how much the book costs.", get: "book", ok: ["¿Cuánto cuesta el libro?"], no: ["¿Qué lees?", "¿Cuánto cuesta el café?"] },
    { n: "Cuesta diez dólares.", g: "Listen to the price and pay.", pay: 10, pick: ["$10", "$5", "$2"] },
    { n: "¿Por qué estudias español?", g: "Say why.", ok: ["Estudio porque quiero hablar mejor.", "Porque vivo en Miami y es importante."], no: ["A las ocho.", "Voy a la tienda."] },
    { n: "Ojalá tengas buena suerte.", g: "They wished you luck. Thank them.", ok: ["Muchas gracias."], no: ["¿Con azúcar?", "Perdón, no entiendo."] }] },
  { id: "food", sign: "RESTAURANTE", name: "Restaurant", todo: "Eat dinner and pay", bg: "food", cost: 10, steps: [
    { n: "Buenas tardes.", g: "Ask for a table for two.", ok: ["Quisiera una mesa para dos."], no: ["Esta mesa es vieja.", "Dos y tres son cinco."] },
    { n: "Buenas tardes. ¿Qué quieres comer?", g: "Order rice with chicken.", ok: ["Quiero el arroz con pollo."], no: ["Comí arroz con pollo.", "Quiero cerrar la tienda."], slip: { "Comí arroz con pollo.": "“Comí” means I ate. You want “quiero”, I want." } },
    { n: "¿Todo bien con el pollo?", g: "Say yes, it is delicious.", get: "plate", ok: ["Sí, está delicioso."], no: ["Mi padre tiene una casa.", "Sí, va al aeropuerto."] },
    { n: "¿Te gusta el pescado?", g: "Say no, you do not like it.", ok: ["No, no me gusta."], no: ["No, no tengo un perro.", "No, no lo encuentro."] },
    { n: "¿Todo bien?", g: "You are finished. Ask for the bill.", ok: ["La cuenta, por favor."], no: ["Un café sin azúcar, por favor.", "El baño está a la izquierda."] },
    { n: "Cuesta diez dólares.", g: "Listen to the price and pay.", pay: 10, pick: ["$10", "$2", "$5"] }] },
  { id: "beach", sign: "PLAYA", name: "Beach", todo: "Talk with a friend", bg: "beach", steps: [
    { n: "¡Hola! Buenos días.", g: "Say hi and ask how they are.", ok: ["Hola, ¿cómo estás?"], no: ["¿Cuánto cuesta?", "¿Quieres este libro?"] },
    { n: "Bien, gracias.", g: "Ask if they live in Miami.", ok: ["¿Vives en Miami?"], no: ["¿Eres estudiante?", "Miami es una ciudad grande."] },
    { n: "Sí, vivo cerca de la playa.", g: "Say “How nice!”", ok: ["¡Qué bien!"], no: ["¡Necesitas dormir!", "¡Aquí está!"] },
    { n: "¿Qué lees?", g: "Say it is a book and you are learning Spanish.", get: "book", ok: ["Un libro. Aprendo español."], no: ["Quiero agua y un café.", "Mi hermana escucha música."] },
    { n: "¡Hablas muy bien!", g: "Thank them.", ok: ["¡Muchas gracias!"], no: ["No hablo español.", "Hay muchos carros aquí."] },
    { n: "¿Comemos en el restaurante?", g: "Say yes, let’s go.", ok: ["Sí, vamos."], no: ["Sí, siempre.", "Está lejos de aquí."] }] },
  { id: "bus", sign: "ESTACIÓN", name: "Bus station", todo: "Find the airport bus", bg: "station", steps: [
    { n: "Buenos días.", g: "Say excuse me and ask for help.", ok: ["Perdón, ¿puedes ayudar?"], no: ["No puedo dormir.", "Quiero cerrar la tienda."] },
    { n: "Sí, ¿qué necesitas?", g: "Say you are going to the airport.", ok: ["Voy al aeropuerto."], no: ["Voy a la tienda.", "¿Dónde está tu hermano?"] },
    { n: "El autobús está allí, a la derecha.", g: "Ask if it goes to the airport.", ok: ["¿Va al aeropuerto?"], no: ["¿Va este autobús a la playa?", "¿Vas a la estación?"] },
    { n: "Sí, va al aeropuerto.", g: "Ask what time.", ok: ["¿A qué hora?"], no: ["¿Es caro?", "¿Qué?"] },
    { n: "A las ocho.", g: "When does the bus leave?", pick: ["8:00", "10:00", "5:30"] },
    { n: "Tienes que esperar aquí.", g: "Say you can wait.", ok: ["Puedo esperar."], no: ["No puedo dormir.", "Voy a salir."] }] },
  { id: "party", sign: "FIESTA", name: "Party", todo: "Make a new friend", bg: "party", last: true, steps: [
    { n: "Hola, ¿cómo estás hoy?", g: "Say you are fine.", ok: ["Bien, gracias."], no: ["Buenos días.", "Un perro pequeño."] },
    { n: "¿Dónde trabajas?", g: "Say where you work.", ok: ["Trabajo en Miami.", "Trabajo en una tienda."], no: ["Trabajo a las ocho.", "Ayer trabajé hasta tarde."], slip: { "Trabajo a las ocho.": "They asked where, not when." } },
    { n: "¿Tienes un perro?", g: "Say no, you do not have a dog.", ok: ["No, no tengo un perro."], no: ["Sí, tengo un carro.", "No, tengo una casa pequeña."] },
    { n: "¿Qué hiciste el fin de semana?", g: "Say what you did.", ok: ["Ayer fui a la playa.", "Vi una película muy divertida."], no: ["El fin de semana voy a viajar.", "La tienda cierra a las diez."], slip: { "El fin de semana voy a viajar.": "“Voy a” is the future. They asked about the past." } },
    { n: "¿Vas a seguir con el español?", g: "Say yes, you want to speak every day.", ok: ["Sí, quiero hablar todos los días."], no: ["No tengo mucho dinero.", "Sí, terminamos a las cinco."] },
    { n: "¡Buena suerte! Ojalá tengas muchos amigos aquí.", g: "Thank them and wish them well.", ok: ["Gracias. Espero que estés bien."], no: ["Quiero un café con leche.", "¿Hay un problema?"] },
    { n: "¡Nos vemos! Hasta mañana.", g: "Say goodbye.", ok: ["¡Nos vemos!"], no: ["Mucho gusto", "Hola, buenos días."] }] }
];
const HUH = ["Perdón, no entiendo.", "No entiendo.", "¿Qué?"], SORRY = ["Perdón", "Disculpe"], NOT_SORRY = ["¡Qué bueno!", "¿Y después?", "¡Buen plan!", "Estoy feliz aquí."], OKAY = "No hay problema.", SLOWLY = "¿Podría hablar más despacio?";

// English for every line comes from the lessons themselves
const enOf = (() => { let m; return es => { if (!m) { m = {}; const put = (e, n) => { m[e.trim().toLowerCase()] ??= n; }; COURSE.forEach(c => { [...c.scene.map(x => x.split("|").slice(1)), ...c.sentences.map(x => x.split("|")), ...c.words.map(x => x.split("|"))].forEach(x => x[0].split("/").forEach(e => put(e, x[1]))); }); } const k = es.toLowerCase(); return m[k] || m[k.replace(/\.$/, "")] || m[k + "."] || MORE[k] || ""; }; })();
const MORE = { "no entiendo.": "I do not understand.", "yo tengo un carro.": "I have a car.", "son las cinco.": "It is five o’clock.", "voy a la tienda.": "I am going to the store.", "hay un problema.": "There is a problem.", "quiero un café.": "I want a coffee.", "¿cuánto cuesta el café?": "How much does the coffee cost?", "ojalá tengas buena suerte.": "I hope you have good luck.", "esta mesa es vieja.": "This table is old.", "dos y tres son cinco.": "Two and three are five.", "un café sin azúcar, por favor.": "A coffee without sugar, please.", "hola, ¿cómo estás?": "Hi, how are you?", "quiero agua y un café.": "I want water and a coffee.", "no hablo español.": "I do not speak Spanish.", "hay muchos carros aquí.": "There are many cars here.", "voy a salir.": "I am going to go out.", "un perro pequeño.": "A small dog.", "trabajo a las ocho.": "I work at eight.", "ayer fui a la playa.": "Yesterday I went to the beach.", "la tienda cierra a las diez.": "The store closes at ten.", "quiero un café con leche.": "I want a coffee with milk." };

// ---------- drawing ----------
const THING = {
  cup: '<path d="M-13-16h26l-4 28h-18z" fill="#FFF9EE"/><path d="M-12-8h24l-1.600 9h-20.800z" fill="#C91562"/><rect x="-15" y="-20" width="30" height="6" rx="3" fill="#35091F"/>',
  book: '<rect x="-15" y="-19" width="30" height="34" rx="2" fill="#2B9C8F"/><rect x="-11" y="-19" width="3" height="34" fill="#17806D"/><rect x="-4" y="-11" width="14" height="4" fill="#FFF9EE"/><rect x="-4" y="-4" width="10" height="3" fill="#FFF9EE"/>',
  plate: '<ellipse cx="0" cy="8" rx="26" ry="7" fill="#FFF9EE"/><ellipse cx="-6" cy="3" rx="13" ry="7" fill="#FFE9B0"/><path d="M2 3q4-16 16-10q6 9-8 13z" fill="#B4622E"/><circle cx="19" cy="-9" r="3.500" fill="#FFF9EE"/>'
};
const FOOD_BG = '<rect width="320" height="200" fill="#17806D"/><rect y="0" width="320" height="12" fill="#0B4F47"/><rect x="24" y="26" width="58" height="52" rx="3" fill="#FFF9EE"/><rect x="29" y="31" width="48" height="42" fill="#4B1F5E"/><circle cx="64" cy="44" r="7" fill="#FFE3A1"/><rect x="238" y="26" width="58" height="52" rx="3" fill="#FFF9EE"/><rect x="243" y="31" width="48" height="42" fill="#4B1F5E"/><path d="M110 0v20M160 0v26M210 0v20" stroke="#35091F" stroke-width="2"/><g fill="#F2AE1C"><circle cx="110" cy="28" r="10"/><circle cx="160" cy="35" r="11"/><circle cx="210" cy="28" r="10"/></g><rect y="120" width="320" height="80" fill="#0F5F54"/>';
const COUNTER = { cafe: ["#8D0A41", "#C91562"], shop: ["#8A5230", "#C98252"], food: ["#E9D6C4", "#FFF9EE"], office: ["#7A4A20", "#C98252"], party: ["#8D0A41", "#FFF9EE"] };
const person = (g, k) => ART[g](k), foe = g => g === "her" ? "him" : "her";
function roomArt(p, look, k) {
  const c = COUNTER[p.bg];
  return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${p.bg === "food" ? FOOD_BG : ART.BG[p.bg]()}<g transform="translate(222 92)"><g class="who npc">${person(foe(look.g), k)}<path class="hm" d="M-9 15q4.500-6 9 0t9 0" stroke="#7A1F2E" stroke-width="2.800" fill="none" stroke-linecap="round"/><g class="huh"><circle cx="-38" cy="-34" r="15" fill="#FFF9EE"/><path d="M-43-38q0-6 5.500-6t5.500 5.500q0 4-5.500 6v2.500" stroke="#C91562" stroke-width="3.600" fill="none" stroke-linecap="round"/><circle cx="-37.500" cy="-25" r="2.300" fill="#C91562"/></g></g></g><g transform="translate(98 92)"><g class="come"><g class="who me">${person(look.g, look.k)}</g></g></g>${c ? `<rect y="172" width="320" height="28" fill="${c[0]}"/><rect y="168" width="320" height="8" fill="${c[1]}"/>` : ""}<g transform="translate(160 ${c ? 156 : 168})"><g class="thing"></g></g></svg>`;
}
const SW = 1640, SH = 250, doorX = i => 130 + i * 230;
function streetArt() {
  const col = ["#E4572E", "#5B7C99", "#C91562", "#17806D", "", "#8A6BB1", "#4B1F5E"], R = (x, y, w, h, f, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`;
  const palm = x => `<g transform="translate(${x} 206)"><path d="M-4 0Q2-44-3-86L4-86Q9-42 6 0Z" fill="#8A5230"/>${["-46 -76", "-38 -106", "40 -106", "48 -74", "4 -120"].map(q => { const [a, b] = q.split(" "); return `<path d="M0-86Q${a * .5} ${b - 14} ${a} ${b}Q${a * .4} ${+b + 12} 0-86Z" fill="#17806D"/>`; }).join("")}</g>`;
  const cloud = (x, y) => `<g fill="#FFF9EE" opacity=".85"><ellipse cx="${x}" cy="${y}" rx="26" ry="9"/><ellipse cx="${x + 10}" cy="${y - 7}" rx="14" ry="9"/></g>`;
  let s = R(0, 0, SW, SH, "#8FD3E4") + `<circle cx="300" cy="34" r="17" fill="#FFD257"/>` + [70, 420, 700, 1010, 1330, 1560].map((x, i) => cloud(x, 22 + i % 3 * 9)).join("");
  for (let x = 0; x < SW; x += 82) s += R(x, 104 - (x * 7 % 41), 76, 110, x / 82 % 2 ? "#BFE3E6" : "#AED9DF"); // far houses
  TOWN.forEach((p, i) => {
    const x = doorX(i), w = 172, l = x - w / 2, sign = `<g>${R(x - 62, 82, 124, 24, "#FFF9EE", 4)}<text x="${x}" y="99.500" text-anchor="middle" font-family="Archivo, sans-serif" font-weight="850" font-size="${p.sign.length > 9 ? 13.5 : 16}" fill="#35091F">${p.sign}</text></g>`;
    if (p.id === "beach") { s += `<g class="spot" data-p="${i}">${R(l, 120, w, 92, "#1E9BB8")}<path d="M${l} 138q21-8 43 0t43 0t43 0t43 0v7q-21 8-43 0t-43 0t-43 0t-43 0z" fill="#CDEFF3"/>${R(l, 168, w, 44, "#F3D8A6")}<path d="M${x - 58} 176q24-40 58-20z" fill="#C91562"/><path d="M${x - 36} 160l12 38" stroke="#35091F" stroke-width="3"/>${R(x - 1.5, 104, 3, 100, "#7A3B1E")}${sign}</g>` + palm(l + w - 14); return; }
    s += `<g class="spot" data-p="${i}">${R(l, 58, w, 152, col[i], 3)}${R(l - 4, 52, w + 8, 9, "#FFF9EE", 2)}${[l + 14, l + w - 44].map(a => R(a, 124, 30, 42, "#FFF9EE", 2) + R(a + 3.5, 127.5, 23, 35, p.id === "party" ? "#FFD257" : "#9AD6E6")).join("")}${R(x - 21, 128, 42, 82, "#FFF9EE", 3)}${R(x - 17, 132, 34, 78, "#7A2A10", 2)}<circle cx="${x + 11}" cy="174" r="2.500" fill="#FFD257"/>${Array.from({ length: 8 }, (_, k) => `<path d="M${x - 40 + k * 10} 112h10v9q-5 6-10 0z" fill="${k % 2 ? "#FFF9EE" : "#F2AE1C"}"/>`).join("")}${sign}</g>`;
    if (i < TOWN.length - 1 && i % 2) s += palm(l + w + 29);
  });
  return s + R(0, 208, SW, 20, "#E6C3A5") + R(0, 226, SW, 5, "#C79C7C") + R(0, 231, SW, 30, "#5C4A5A") + Array.from({ length: 28 }, (_, k) => R(k * 62, 241, 30, 3, "#F2AE1C")).join("");
}
const walker = look => `<g class="legs"><rect class="leg l" x="-19" y="112" width="15" height="62" rx="6" fill="#35324E"/><rect class="leg r" x="4" y="112" width="15" height="62" rx="6" fill="#3F3C5C"/></g><g class="bob">${person(look.g, look.k)}</g>`;

// ---------- playing ----------
const PLACE = ACCOUNT.key + ":town"; let T = null, live = 0; // live: which screen is running; older timers stop when it changes
const nap = ms => new Promise(r => setTimeout(r, ms)), stars = n => h("span.stars", { role: "img", "aria-label": n + " of 3 stars" }, h("b", null, "★".repeat(n)), "★".repeat(3 - n));
function keepTown() { try { sessionStorage.setItem(PLACE, JSON.stringify(T)); } catch {} }
const wallet = () => S.town ||= { look: null, money: 20, stars: {} };

function pageTown() {
  live++; if (!T) { try { T = JSON.parse(sessionStorage.getItem(PLACE)); } catch {} T ||= { x: 40, at: null }; }
  if (!wallet().look) return pickLook(); if (T.at != null && TOWN[T.at]) return enter(T.at, true); street();
}
const leaveTown = () => h("a.link", { href: "#today" }, "Leave");
function pickLook() {
  const card = (g, k) => { const b = h("button.look", { type: "button", "aria-label": `${g === "her" ? "Woman" : "Man"} ${k + 1}`, onclick: () => { wallet().look = { g, k }; T = { x: 40, at: null }; save(); pageTown(); } }); b.innerHTML = `<svg viewBox="-52 -56 104 116" aria-hidden="true">${person(g, k)}</svg>`; return b; };
  show(h("div.town.pick", null, h("div.hud", null, h("b", null, "The town"), leaveTown()), h("div.board", null, h("h2", null, "Who are you?"), h("p", null, "Walk around town, go into places and choose what to say. If you say the wrong thing, people get confused and you have to fix it."), h("div.looks", null, [0, 1, 2].map(k => card("her", k)), [0, 1, 2].map(k => card("him", k))))));
}
const openNow = i => !TOWN[i].last || TOWN.every((p, k) => p.last || wallet().stars[p.id]);

function street(note) {
  const me = ++live, W = wallet(); T.at = null; keepTown();
  const view = h("div.street"), go = h("button.btn.go.door", { type: "button", hidden: true, onclick: () => tryDoor(near()) }), msg = h("p.msg", { role: "status" }, note || "Tap the street to walk. Tap a door to go in.");
  view.innerHTML = `<svg viewBox="0 0 ${SW} ${SH}" aria-hidden="true">${streetArt()}<g class="you"><g class="face">${walker(W.look)}</g></g></svg>`; view.append(go);
  const svg = view.firstChild, you = svg.querySelector(".you"), face = svg.querySelector(".face"); let goal = T.x, want = null, last = 0, raf = 0, dir = 1;
  const near = () => TOWN.findIndex((_, i) => Math.abs(doorX(i) - T.x) < 46);
  const place = () => { const k = view.clientHeight / SH, w = view.clientWidth, cam = Math.max(0, Math.min(SW * k - w, T.x * k - w / 2)); svg.style.width = SW * k + "px"; svg.style.transform = `translateX(${-cam}px)`; you.setAttribute("transform", `translate(${T.x} 145) scale(.42)`); face.setAttribute("transform", `scale(${dir} 1)`); const i = near(); go.hidden = i < 0; if (i >= 0) go.textContent = `Go in: ${TOWN[i].name}`; return [k, cam]; };
  const tick = now => {
    raf = 0; if (me !== live || !view.isConnected) return; const dt = Math.min(.05, last ? (now - last) / 1000 : .016), d = goal - T.x, step = 230 * dt; last = now;
    if (Math.abs(d) <= step || still.matches) { T.x = goal; you.classList.remove("walk"); place(); keepTown(); last = 0; if (want != null) { const i = want; want = null; tryDoor(i); } return; }
    dir = d < 0 ? -1 : 1; T.x += dir * step; you.classList.add("walk"); place(); raf = requestAnimationFrame(tick);
  };
  const walk = (x, i = null) => { goal = Math.max(30, Math.min(SW - 30, x)); want = i; if (!raf) raf = requestAnimationFrame(tick); };
  const tryDoor = i => {
    if (i < 0) return; const p = TOWN[i];
    if (!openNow(i)) return void (msg.textContent = "The party starts when you have finished the other places.");
    if (p.cost > W.money) return void (msg.textContent = `You need $${p.cost} here and you have $${W.money}. Go to work to earn some.`);
    enter(i);
  };
  view.addEventListener("click", e => { if (e.target.closest(".door")) return; const [k, cam] = place(), x = (e.clientX - view.getBoundingClientRect().left + cam) / k, p = e.target.closest(".spot"); p ? walk(doorX(+p.dataset.p), +p.dataset.p) : walk(x); });
  const keys = e => { if (me !== live || !view.isConnected) return removeEventListener("keydown", keys); if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); walk(T.x + (e.key === "ArrowRight" ? 60 : -60)); } }; addEventListener("keydown", keys);
  const size = () => { if (me !== live || !view.isConnected) return removeEventListener("resize", size); place(); }; addEventListener("resize", size);
  const done = TOWN.filter(p => W.stars[p.id]).length;
  show(h("div.town", null, h("div.hud", null, h("b", null, "The town"), h("span.cash", null, "$" + W.money), leaveTown()), view, h("div.board", null, msg, h("h3", null, done === TOWN.length ? "You did the whole day in Spanish!" : `Your day: ${done} of ${TOWN.length} done`),
    h("div.todo", null, TOWN.map((p, i) => h("button", { type: "button", class: openNow(i) ? null : "shut-door", onclick: () => walk(doorX(i), i) }, h("b", null, p.name), h("small", null, openNow(i) ? p.todo : "Finish the others first"), W.stars[p.id] ? stars(W.stars[p.id]) : null))), h("button.link", { type: "button", onclick: () => { W.look = null; save(); pageTown(); } }, "Change your character"))));
  place(); if (you.getBoundingClientRect && !raf) requestAnimationFrame(() => me === live && place());
}

function enter(i, again) {
  const me = ++live, W = wallet(), p = TOWN[i], look = W.look, npc = foe(look.g); if (!again || T.at !== i) Object.assign(T, { at: i, i: 0, slips: 0, said: [], tried: [], huh: null, x: doorX(i) }); keepTown();
  const on = () => me === live && room.isConnected, room = h("div.room"), bubble = h("div.bubble", { role: "status" }), board = h("div.board"), cash = h("span.cash", null, "$" + W.money);
  room.innerHTML = roomArt(p, look, i); room.append(bubble); const q = s => room.querySelector(s), mood = x => q(".npc").classList.toggle("confused", x);
  show(h("div.town.inside", null, h("div.hud", null, h("b", null, p.name), cash, btn("Go outside", () => { T.at = null; street(); }, "link")), room, board)); if (again) q(".come").classList.remove("come");
  const give = t => { q(".thing").innerHTML = THING[t] || ""; };
  // One person says one line, out loud when the sound is on. Resolves when they finish.
  async function talk(who, es, { slowly, en } = {}) {
    if (!on()) return; hush(); const mine = turn, g = who === "me" ? look.g : npc, at = lineOf(es), her = g === "her"; let ms = 900 + es.length * 38;
    bubble.className = "bubble " + who; bubble.replaceChildren(h("p", { lang: "es" }, es), en ? h("small", null, enOf(es)) : ""); let rate = her ? (slowly ? 1.12 : HIGH) : 1;
    if (S.audio && at && navigator.userActivation?.hasBeenActive !== false) try {
      const slowRec = her || slowly, ctx = sound(), buf = await Promise.race([load(at[0] + (slowRec ? "s" : "")), nap(6000).then(() => { throw 0; })]); if (ctx.state !== "running") await Promise.race([ctx.resume(), nap(500)]);
      if (!on() || mine !== turn) return; ms = playPart(ctx, buf, at[slowRec ? 3 : 1], at[slowRec ? 4 : 2], { rate }) * 1000 + 120;
    } catch {}
    if (!on()) return; q("." + who).classList.add("talk"); await nap(ms); q("." + who)?.classList.remove("talk");
  }
  // Show choices and wait for a tap
  const choose = (title, list, tools) => new Promise(r => { board.replaceChildren(h("p.goal", null, title), h("div.opts", null, shuffle(list).map(t => h("button.opt", { type: "button", lang: /^[$\d]/.test(t) ? null : "es", onclick: () => { board.querySelectorAll("button").forEach(b => { b.disabled = true; }); r(t); } }, t))), tools || ""); });
  const wait = text => board.replaceChildren(h("p.goal.soft", null, text)), say = t => talk("me", t, { en: true });

  // They did not understand: say sorry, then try the same thing again
  async function sorry() {
    mood(true); const s = p.steps[T.i], bad = [...NOT_SORRY].sort(() => Math.random() - .5).slice(0, 2); let left = [SORRY[T.slips % 2], ...bad];
    while (on()) {
      const said = T.huh, t = await choose(h("span", null, said.pick ? `That is not right. You chose ${said.t}. ` : `They are confused. You said “${enOf(said.t)}” `, s.slip?.[said.t] ? s.slip[said.t] + " " : null, h("b", null, "Say sorry.")), left); if (!on()) return;
      wait("…"); await say(t); if (!on()) return;
      if (SORRY.includes(t)) { ding(); await nap(350); mood(false); T.huh = null; keepTown(); await talk("npc", OKAY, { en: true }); return nap(250); }
      left = left.filter(x => x !== t); await talk("npc", HUH[2], { en: true });
    }
  }
  (async () => {
    p.steps.slice(0, T.i + 1).forEach(s => s.get && give(s.get)); if (!again) { wait("…"); await nap(still.matches ? 0 : 650); }
    if (T.huh) await sorry();
    while (on() && T.i < p.steps.length) {
      const s = p.steps[T.i]; if (s.get) give(s.get); wait("Listen…"); await talk("npc", s.n); if (!on()) return;
      const tools = h("div.row.tools", null, h("button.play", { type: "button", onclick: () => talk("npc", s.n, { en: bubble.querySelector("small") }) }, speaker(), "Again"), h("button.play", { type: "button", onclick: async e => { e.currentTarget.disabled = true; await say(SLOWLY); if (on()) await talk("npc", s.n, { slowly: true, en: true }); } }, "I don’t understand"));
      const good = s.ok || [s.pick[0]], all = s.ok ? [...good, ...s.no] : s.pick, t = await choose(s.g, all.filter(x => !T.tried.includes(x)), tools); if (!on()) return; wait("…");
      if (s.ok) await say(t); if (!on()) return;
      if (good.includes(t)) {
        ding(); bump("n"); if (s.ok) T.said.push(t); T.i++; T.tried = [];
        if (s.pay) { W.money -= s.pay; cash.textContent = "$" + W.money; cash.classList.add("pop"); setTimeout(() => cash.classList.remove("pop"), 500); T.paid = s.pay; }
        save(); keepTown(); await nap(s.ok ? 300 : 700);
      } else {
        T.slips++; T.tried.push(t); T.huh = { t, pick: !s.ok }; keepTown(); mood(true); await talk("npc", s.ok ? HUH[(T.slips - 1) % 3] : HUH[2], { en: true }); if (!on()) return; await sorry();
      }
    }
    if (on()) finishPlace();
  })();

  function finishPlace() {
    const n = T.slips ? T.slips < 3 ? 2 : 1 : 3, said = T.said, slips = T.slips; if (p.earn) { W.money += p.earn; cash.textContent = "$" + W.money; }
    W.stars[p.id] = Math.max(n, W.stars[p.id] || 0); T.at = null; save(); keepTown(); ding(); bubble.className = "bubble gone";
    const all = TOWN.every(x => W.stars[x.id]);
    board.replaceChildren(h("h2", null, all && p.last ? "You did the whole day in Spanish!" : "You did it!"), h("p.big", null, stars(n)), h("p", null, slips ? `You confused them ${slips === 1 ? "once" : slips + " times"}, and you fixed it.` : "They understood everything you said.", p.earn ? ` You earned $${p.earn}.` : ""),
      h("div.row", null, btn("Back to the street", () => street(), "btn go"), btn("Play again", () => { if (p.cost > W.money) return street(`You need $${p.cost} to go back in. Go to work to earn some.`); enter(i); }, "btn")),
      h("h3", null, "What you said"), h("div.script", null, said.map(t => h("button.line-again", { type: "button", onclick: () => speak(t) }, speaker(), h("span", null, h("b", { lang: "es" }, t), h("small", null, enOf(t))))))); board.scrollTop = 0;
  }
}
