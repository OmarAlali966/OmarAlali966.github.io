// Short animated clips: a few lines of a lesson's conversation, acted out, then a question.
// [lesson, first line, last line, place, question, right answer, wrong, wrong]
const CLIPS = [
  [0, 0, 1, "street", "What just happened?", "They said good morning", "They said goodbye", "They said good night"],
  [0, 2, 3, "street", "How is the man?", "He is fine", "He is tired", "He is sick"],
  [1, 0, 1, "cafe", "What does the man want?", "A coffee", "Water", "Milk"],
  [1, 2, 3, "cafe", "How does he want his coffee?", "Without sugar", "With sugar", "With milk"],
  [2, 0, 1, "party", "What is happening?", "They are meeting for the first time", "They are ordering food", "They are saying goodbye"],
  [2, 2, 3, "party", "Where is the man from?", "Saudi Arabia", "Miami", "Mexico"],
  [3, 0, 1, "shop", "What does she ask him?", "If he speaks Spanish", "If he is a student", "Where he lives"],
  [3, 2, 4, "shop", "What is he looking for?", "The bathroom", "The beach", "A coffee"],
  [4, 0, 1, "home", "Who are they talking about?", "His family", "His boss", "His teacher"],
  [4, 2, 3, "home", "Where is his brother?", "In Miami", "At home", "In Saudi Arabia"],
  [5, 0, 1, "street", "What does he have?", "A car", "A dog", "A big house"],
  [5, 2, 4, "street", "Who has a dog?", "Her sister", "The man", "Nobody"],
  [6, 0, 1, "cafe", "What is his house like?", "Small", "Big", "New"],
  [6, 2, 3, "cafe", "What else do we learn about the house?", "It is old but pretty", "It is new and pretty", "It is old and ugly"],
  [7, 0, 1, "shop", "What happens with the book?", "He wants a different one", "He takes the one she offers", "He does not want a book"],
  [7, 2, 4, "shop", "What does he tell her?", "Everything is good", "He is tired", "He needs help"],
  [8, 0, 1, "beach", "What does she learn about the beach?", "It is far", "It is near", "It is closed"],
  [8, 2, 3, "street", "Where is the store?", "Over there, on the street", "Near the beach", "At the station"],
  [9, 0, 1, "office", "How does he feel today?", "Very tired", "Very happy", "Sick"],
  [9, 2, 3, "office", "So what is going on with him?", "He is busy", "He is sick", "He is sad"],
  [9, 4, 5, "office", "What does she offer him?", "A coffee", "A book", "Her car"],
  [10, 0, 1, "station", "Where is he going?", "To the airport", "To the station", "To the beach"],
  [10, 2, 4, "station", "What does he find out about the bus?", "It goes to the airport", "It goes to the beach", "It is not running"],
  [11, 0, 1, "cafe", "How many coffees does he want?", "Two", "One", "Five"],
  [11, 3, 4, "cafe", "How much does it cost?", "Five dollars", "Two dollars", "Ten dollars"],
  [12, 0, 1, "party", "Where does he work?", "In Miami", "At home", "At a school"],
  [12, 2, 4, "party", "Where does he study Spanish?", "At home", "At school", "At the beach"],
  [13, 0, 1, "beach", "Where does he live?", "Near the beach", "Near the airport", "Far from Miami"],
  [13, 2, 3, "beach", "What is he doing?", "Reading a book", "Writing a letter", "Eating"],
  [13, 4, 5, "beach", "What do they decide?", "To eat at the restaurant", "To cook at home", "To go to the beach"],
  [14, 0, 1, "office", "What time is it?", "5:30", "5:00", "6:30"],
  [14, 2, 5, "office", "When does he work tomorrow?", "At eight", "At five", "He does not work"],
  [15, 0, 1, "cafe", "What does he order?", "Rice with chicken", "Rice with fish", "Meat"],
  [15, 2, 3, "cafe", "What does he not like?", "Fish", "Chicken", "Rice"],
  [16, 0, 1, "home", "What is his weekend plan?", "To watch a movie", "To go to the beach", "To work"],
  [16, 2, 4, "home", "What will he do after that?", "Eat chicken", "Go to sleep", "Clean the house"],
  [17, 0, 1, "door", "What is happening?", "She asks him for help", "She invites him for a coffee", "She says goodbye"],
  [17, 2, 3, "door", "What is the problem?", "She cannot open the door", "She lost her phone", "She is very tired"],
  [18, 0, 1, "home", "Why can he not go out?", "He has to clean", "He has to work", "He is sick"],
  [18, 2, 4, "home", "What will she do?", "Wait for him", "Go home", "Clean with him"],
  [19, 0, 1, "street", "What are his plans for today?", "He has none", "He has to work", "He has to study"],
  [19, 2, 3, "street", "What does she ask about?", "A good restaurant", "A cheap store", "A new car"],
  [20, 0, 1, "office", "When does he get up?", "At five", "At eight", "At ten"],
  [20, 2, 4, "office", "Why does he need to sleep?", "He goes to bed late", "He gets up late", "He is sick"],
  [21, 0, 1, "home", "What is he looking for?", "His phone", "His car", "His book"],
  [21, 2, 5, "home", "How does it end?", "The phone is found", "The phone stays lost", "They leave by car"],
  [22, 0, 1, "street", "What did he do yesterday?", "He worked with his boss", "He stayed at home", "He went to the beach"],
  [22, 2, 5, "street", "How did he go home?", "He walked", "By bus", "By car"],
  [23, 0, 1, "office", "Where was he last night?", "At a party", "At work", "At home"],
  [23, 2, 5, "office", "How was his night?", "Fun, and he ate a lot", "Boring, with no food", "Bad, he was sick"],
  [24, 0, 1, "home", "Where did he live as a child?", "In Riyadh", "In Miami", "In Mexico"],
  [24, 2, 3, "home", "Why did he like school?", "He had many friends", "It was near his house", "It was easy"],
  [25, 0, 1, "office", "How do they speak to each other?", "Politely", "Like old friends", "Angrily"],
  [25, 2, 5, "office", "When is the meeting?", "At ten", "At eight", "There is no meeting"],
  [26, 0, 1, "cafe", "Why does he study Spanish?", "He lives in Miami and it matters there", "His boss wants him to", "He is going on a trip"],
  [26, 2, 3, "cafe", "What does he think of Spanish?", "A little hard, but he likes it", "Very easy", "Hard, and he does not like it"],
  [27, 0, 1, "party", "What does he want to do?", "Speak every day", "Stop studying", "Leave Miami"],
  [27, 4, 5, "party", "What are they doing?", "Saying goodbye", "Meeting for the first time", "Ordering food"]
];
const clipLines = c => { const [l, a, b] = CLIPS[c]; return parse.scene(l).slice(a, b + 1); };

// ---------- drawing: 320 by 200, everything here is fixed art, no text from outside ----------
const ART = (() => {
  const R = (x, y, w, h, f, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`, O = (x, y, r, f, ry = r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${f}"/>`, P = (d, f) => `<path d="${d}" fill="${f}"/>`;
  const palm = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${P("M-4 0Q2-40-3-78L4-78Q9-38 6 0Z", "#8A5230")}${["-50 -70", "-42 -98", "44 -98", "52 -68", "4 -112"].map(q => { const [a, b] = q.split(" "); return P(`M0-78Q${a * .5} ${b - 14} ${a} ${b}Q${a * .4} ${+b + 12} 0-78Z`, "#17806D"); }).join("")}</g>`;
  const window_ = (x, y, w, h, sky = "#9AD6E6") => R(x, y, w, h, "#FFF9EE", 3) + R(x + 5, y + 5, w - 10, h - 10, sky) + R(x + w / 2 - 1.5, y + 4, 3, h - 8, "#FFF9EE");
  const BG = {
    street: () => R(0, 0, 320, 200, "#8FD3E4") + O(270, 34, 17, "#FFD257") + R(-5, 48, 80, 130, "#E4572E") + R(75, 30, 74, 148, "#F2AE1C") + R(149, 56, 86, 122, "#C91562") + R(235, 40, 90, 138, "#2B9C8F") + window_(14, 70, 34, 38) + window_(94, 50, 36, 40) + window_(174, 74, 36, 36) + window_(262, 62, 36, 40) + R(92, 118, 34, 60, "#7A3B1E", 2) + R(0, 162, 320, 40, "#E6C3A5"),
    cafe: () => R(0, 0, 320, 200, "#F0B347") + R(0, 0, 320, 14, "#8D0A41") + R(20, 40, 280, 6, "#7A3B1E") + R(20, 82, 280, 6, "#7A3B1E") + [32, 60, 90, 140, 168, 232, 262].map((x, i) => R(x, 22, 16, 18, ["#FFF9EE", "#C91562", "#2B9C8F"][i % 3], 4)).join("") + [40, 72, 120, 150, 200, 244, 276].map((x, i) => R(x, 58, 12, 24, ["#17806D", "#E4572E", "#FFF9EE"][i % 3], 5)).join("") + [60, 160, 260].map(x => R(x - 1, 14, 2, 14, "#35091F") + P(`M${x - 13} 36Q${x} 18 ${x + 13} 36Z`, "#35091F")).join(""),
    home: () => R(0, 0, 320, 200, "#2F8F8A") + window_(118, 22, 84, 62) + R(26, 30, 44, 34, "#F2AE1C", 2) + O(48, 47, 10, "#C91562") + R(20, 118, 280, 60, "#C9502E", 16) + R(34, 104, 252, 44, "#DE6A43", 14) + R(0, 176, 320, 24, "#D9B48F") + R(284, 60, 3, 90, "#35091F") + P("M268 62L276 38H296L304 62Z", "#FFE3A1"),
    door: () => R(0, 0, 320, 200, "#F2AE1C") + R(118, 18, 84, 160, "#7A2A10", 3) + R(126, 26, 68, 152, "#C9502E", 2) + R(134, 36, 52, 48, "#B2401F", 2) + R(134, 96, 52, 66, "#B2401F", 2) + O(184, 102, 4, "#FFD257") + R(0, 172, 320, 30, "#E6C3A5") + O(44, 150, 20, "#17806D", 26) + R(30, 158, 28, 24, "#C91562", 3) + window_(240, 40, 50, 52),
    beach: () => R(0, 0, 320, 200, "#8FD3E4") + O(160, 40, 20, "#FFD257") + R(0, 92, 320, 46, "#1E9BB8") + P("M0 100Q40 94 80 100T160 100T240 100T320 100V106Q280 100 240 106T160 106T80 106T0 106Z", "#CDEFF3") + R(0, 134, 320, 70, "#F3D8A6") + palm(28, 150, 1.05) + palm(300, 146, .9),
    station: () => R(0, 0, 320, 200, "#A9DCE8") + R(0, 150, 320, 50, "#8B8894") + R(70, 44, 184, 100, "#C91562", 12) + R(82, 58, 160, 40, "#DDF3F7", 5) + [120, 160, 200].map(x => R(x, 58, 4, 40, "#C91562")).join("") + O(108, 146, 14, "#35091F") + O(216, 146, 14, "#35091F") + O(108, 146, 6, "#D9BFA4") + O(216, 146, 6, "#D9BFA4") + R(12, 30, 4, 130, "#35091F") + R(0, 26, 34, 24, "#F2AE1C", 4),
    shop: () => R(0, 0, 320, 200, "#8E3B63") + [22, 66, 110].map((y, r) => R(14, y + 34, 292, 5, "#F6D9B8") + Array.from({ length: 22 }, (_, i) => R(18 + i * 13, y + (i * 7 + r * 5) % 9, 10, 34 - (i * 7 + r * 5) % 9, ["#F2AE1C", "#2B9C8F", "#E4572E", "#FFF9EE", "#3FA9D0"][(i * 3 + r) % 5], 1)).join("")).join("") + R(0, 172, 320, 30, "#D9B48F"),
    office: () => R(0, 0, 320, 200, "#DCE9E4") + window_(22, 20, 74, 66) + window_(224, 20, 74, 66) + O(160, 40, 20, "#35091F") + O(160, 40, 17, "#FFF9EE") + R(0, 150, 320, 50, "#A9643A") + R(0, 146, 320, 8, "#C98252") + R(132, 108, 56, 36, "#35091F", 4) + R(136, 112, 48, 28, "#3FA9D0", 2) + R(156, 142, 8, 8, "#35091F"),
    party: () => R(0, 0, 320, 200, "#4B1F5E") + P("M0 14Q80 44 160 18T320 14V17Q240 46 160 21T0 17Z", "#FFF9EE") + [20, 52, 84, 118, 150, 184, 216, 250, 284].map((x, i) => P(`M${x} ${[22, 29, 30, 27, 21, 25, 30, 29, 23][i]}l14 0l-7 16Z`, ["#F2AE1C", "#FF7DB0", "#72DCCB"][i % 3])).join("") + R(0, 140, 320, 60, "#C91562") + R(0, 136, 320, 6, "#FFF9EE") + [70, 160, 250].map(x => O(x, 128, 9, "#F2AE1C", 5)).join("")
  };
  const HER = [["#C68A5E", "#2A1420", "#FF7DB0", 0], ["#A86B43", "#120A10", "#F2AE1C", 1], ["#E3AE86", "#7A3B1E", "#FFF9EE", 2], ["#8A5230", "#1C0E16", "#72DCCB", 1]], HIM = [["#C98F63", "#20121A", "#17806D", 1], ["#B4764B", "#120A10", "#FFF9EE", 0], ["#DBA57C", "#3A2016", "#3FA9D0", 1]];
  const face = (skin, hair) => `<g class="eyes">${O(-9, -3, 2.6, "#20121A", 3.4)}${O(9, -3, 2.6, "#20121A", 3.4)}</g><path d="M-14-11q5-4 10-1M4-12q5-3 10 1" stroke="${hair}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M0-1q3 6-1 7" stroke="#0003" stroke-width="2" fill="none"/><path class="shut" d="M-7 13q7 6 14 0" stroke="#7A1F2E" stroke-width="2.6" fill="none" stroke-linecap="round"/><g class="open">${O(0, 14, 7, "#7A1F2E", 5.5)}${O(0, 17, 4, "#E86A7A", 2)}</g>`;
  function her(k) { const [skin, hair, top, style] = HER[k % HER.length];
    const back = [P("M-28-4C-32-42 32-42 28-4C32 26 36 46 26 58H-26C-36 46-32 26-28-4Z", hair), O(0, -34, 14, hair) + P("M-26 0C-30-40 30-40 26 0V14H-26Z", hair), P("M-27 0C-32-42 32-42 27 0L30 24Q0 34-30 24Z", hair)][style];
    return back + P("M-44 122C-44 68-28 54 0 54S44 68 44 122Z", top) + P("M-9 22H9V52Q0 62-9 52Z", skin) + O(0, 0, 23, skin, 27) + P("M-24-4C-24-34 24-36 24-4C16-10 8-20 2-22C-6-14-16-8-24-4Z", hair) + O(-23, 10, 3, "#FFD257") + O(23, 10, 3, "#FFD257") + face(skin, hair); }
  function him(k) { const [skin, hair, top, beard] = HIM[k % HIM.length];
    return P("M-50 122C-50 70-32 54 0 54S50 70 50 122Z", top) + P("M-11 20H11V52Q0 64-11 52Z", skin) + O(-24, 1, 4.5, skin, 6) + O(24, 1, 4.5, skin, 6) + O(0, 0, 24, skin, 28) + (beard ? P("M-24 2C-24 40 24 40 24 2C20 12 14 7 0 7S-20 12-24 2Z", hair) + O(0, 14, 9.5, skin, 7) : "") + P("M-25-4C-30-40 30-40 25-4C22-14 18-18 0-18S-22-14-25-4Z", hair) + face(skin, hair); }
  const draw = c => { const [l, , , place] = CLIPS[c]; return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="cam">${BG[place]()}<g transform="translate(98 90)"><g class="who A">${her(l)}</g></g><g transform="translate(222 90)"><g class="who B">${him(l)}</g></g></g></svg>`; };
  return Object.assign(draw, { BG, her, him }); // the town uses the same people and places
})();

// ---------- player ----------
// The woman's lines use the slow recording played faster: normal speed, higher voice.
const HIGH = 1.27;
function clipPlayer(c, only) {
  const lines = clipLines(c).filter((_, i) => only == null || i === only), box = h("div.clip"), art = h("div.art"), bar = h("i"), cap = h("p.cap", { lang: "es" });
  art.innerHTML = ART(c);
  const big = h("button.start", { type: "button", "aria-label": "Play the clip", onclick: () => play() }); big.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>';
  box.append(art, h("div.time", null, bar), cap, big);
  const cam = art.querySelector(".cam"), shot = who => { const s = 1.5, x = who === "A" ? 98 : 222; cam.style.transform = who ? `translate(${Math.min(0, Math.max(320 - 320 * s, 160 - x * s))}px, ${88 - 88 * s}px) scale(${s})` : "none"; art.querySelectorAll(".who").forEach(g => g.classList.toggle("talk", g.classList.contains(who))); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function play() {
    hush(); const mine = turn, gone = () => mine !== turn || !box.isConnected; box.classList.add("playing"); cap.textContent = ""; let bufs = null;
    if (S.audio) try { const ctx = sound(); bufs = await Promise.race([Promise.all(lines.map(x => { const at = lineOf(x.es); return load(at[0] + (x.who === "A" ? "s" : "")); })), sleep(9000).then(() => { throw 0; })]); if (ctx.state !== "running") await Promise.race([ctx.resume(), sleep(500)]); } catch { bufs = null; }
    if (gone()) return box.classList.remove("playing");
    const long = lines.map(x => { const at = lineOf(x.es); return (x.who === "A" ? at[4] / HIGH : at[2]) * 1000 + 330; }), total = long.reduce((a, b) => a + b, 500);
    bar.style.transition = "none"; bar.style.width = "0"; bar.offsetWidth; bar.style.transition = `width ${total}ms linear`; bar.style.width = "100%";
    shot(null); await sleep(only == null ? 350 : 100);
    for (let i = 0; i < lines.length; i++) {
      if (gone()) break; const x = lines[i], at = lineOf(x.es); shot(x.who);
      if (bufs) { const her = x.who === "A"; playPart(sound(), bufs[i], at[her ? 3 : 1], at[her ? 4 : 2], { rate: her ? HIGH : 1 }); }
      else cap.textContent = x.es; // no sound: show the words instead
      await sleep(long[i] - 200); art.querySelectorAll(".who").forEach(g => g.classList.remove("talk")); await sleep(200);
    }
    if (mine === turn) shot(null); box.classList.remove("playing"); box.classList.add("seen");
  }
  box.play = play; return box;
}
