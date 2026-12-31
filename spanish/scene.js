// The 3D courtyard behind every page: seven rooms, 28 giant dominoes, one per lesson.
// The page works without it. app.js talks to it through World.view(), World.lay() and World.onpick.
const World = (() => {
  const LIB = "spanish/vendor/three.min.js";
  const still = matchMedia("(prefers-reduced-motion: reduce)"), phone = matchMedia("(max-width: 760px)");
  const H = 2.3, W = 1.16, T = .36, N = 28;
  const api = { ready: false, onpick: null, view, lay, titles: [] };
  let want = { mode: "today", at: 0, done: [] }, T3, renderer, scene, cam, sun, sky, glow, ball, cube, tiles = [], gates = [], leaves, canvas, tag;
  let pos, look, toPos, toLook, off = [0, 0], toOff = [0, 0], mouse = [0, 0], raf = 0, last = 0, falling = null, hover = -1, moving = true, slow = 0, ratio = 1.5, night = null, held = null;

  // Where tile i stands. Rooms hold four tiles, with a gap for the wall between rooms.
  const zAt = i => -(i * 2.75 + Math.floor(i / 4) * 2.6), xAt = i => Math.sin(i * .62) * 1.5;
  const room = i => Math.max(0, Math.min(6, Math.floor(i / 4)));
  const GATE = ["#F2AE1C", "#E2437F", "#8C74C4", "#EC6A35", "#F4E6D8", "#2F86B5"], SIDE = ["#E2437F", "#8C74C4", "#F2AE1C", "#2F86B5", "#E2437F", "#EC6A35", "#F2AE1C"];

  function start() {
    canvas = document.getElementById("world"); tag = document.getElementById("tag"); if (!canvas) return;
    const s = document.createElement("script"); s.src = LIB; s.async = true;
    s.onload = () => { try { build(); } catch (e) { console.warn("3D is off:", e.message); document.body.classList.add("flat"); } };
    s.onerror = () => document.body.classList.add("flat"); document.head.append(s);
  }

  function build() {
    T3 = window.THREE; renderer = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap;
    scene = new T3.Scene(); cam = new T3.PerspectiveCamera(38, 1, .1, 140); pos = new T3.Vector3(); look = new T3.Vector3(); toPos = new T3.Vector3(); toLook = new T3.Vector3();
    sky = new T3.HemisphereLight("#fff", "#fff", 1); scene.add(sky);
    sun = new T3.DirectionalLight("#fff", 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 }); scene.add(sun, sun.target);
    glow = new T3.PointLight("#FFB46B", 0, 13, 1.6); scene.add(glow);
    const grain = plaster(), wall = c => new T3.MeshStandardMaterial({ color: c, roughness: .95, bumpMap: grain, bumpScale: 1.6 });

    const ground = new T3.Mesh(new T3.PlaneGeometry(90, 170), wall("#E9B79E")); ground.rotation.x = -Math.PI / 2; ground.position.z = -55; ground.receiveShadow = true; scene.add(ground);
    for (let r = 0; r < 7; r++) {
      const front = zAt(r * 4) + 2.4, back = zAt(r * 4 + 3) - 3.95, mid = (front + back) / 2, len = front - back;
      if (r < 6) { const g = gate(r, xAt(r * 4 + 3.5), wall(GATE[r])); g.position.z = back; g.userData.z = back; gates.push(g); scene.add(g); }
      // right side: a long wall, a raised water channel and a spout
      const side = block(.7, 5.2 + (r % 3) * 1.4, len * .74, wall(SIDE[r])); side.position.set(9.4, side.userData.h / 2, mid - len * .1); scene.add(side);
      const trough = block(2.5, .55, len * .62, wall("#F4E6D8")); trough.position.set(6.6, .27, mid - .6); scene.add(trough);
      const water = new T3.Mesh(new T3.PlaneGeometry(2.1, len * .62 - .4), new T3.MeshStandardMaterial({ color: "#1F8C97", roughness: .06, metalness: .55 })); water.rotation.x = -Math.PI / 2; water.position.set(6.6, .562, mid - .6); scene.add(water);
      const spout = block(1.9, .22, .7, wall(SIDE[r])); spout.position.set(8.3, 3.1, mid - .6); scene.add(spout);
      const fall = new T3.Mesh(new T3.PlaneGeometry(.58, 2.5), new T3.MeshBasicMaterial({ color: "#E8FBFF", transparent: true, opacity: .62, side: T3.DoubleSide })); fall.position.set(7.33, 1.82, mid - .6); fall.rotation.y = -Math.PI / 2.6; scene.add(fall);
      // left side: a lower wall and steps, seen on phones and between moves
      const left = block(.7, 4.2, len * .6, wall(SIDE[(r + 3) % 7])); left.position.set(-7.6, 2.1, mid - .4); scene.add(left);
      for (let k = 0; k < 3; k++) { const st = block(2.4 - k * .7, .5, 2.6, wall("#F4E6D8")); st.position.set(-6 - k * .35, .25 + k * .5, back + 2.1); scene.add(st); }
    }
    const end = block(44, 11, .8, wall("#E2437F")); end.position.set(0, 5.5, zAt(27) - 9); scene.add(end);

    // one mirror ball, as in the courtyards of Luis Barragán
    cube = new T3.CubeCamera(.1, 60, new T3.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: T3.LinearMipmapLinearFilter }));
    ball = new T3.Mesh(new T3.SphereGeometry(.78, 48, 32), new T3.MeshStandardMaterial({ color: "#fff", metalness: 1, roughness: .03, envMap: cube.renderTarget.texture })); ball.castShadow = true; scene.add(ball, cube);

    dominoes(); palm();
    paint(); resize(); addEventListener("resize", resize);
    new MutationObserver(paint).observe(document.documentElement, { attributeFilter: ["data-theme"] }); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paint);
    document.addEventListener("visibilitychange", wake); still.addEventListener("change", wake);
    addEventListener("pointermove", e => { if (e.pointerType === "touch") return; mouse = [e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1]; point(e); wake(); }, { passive: true });
    addEventListener("click", e => { if (e.target.matches?.("[data-stage]") && want.mode === "today") { const i = hit(e); if (i >= 0) api.onpick?.(i); } });
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); document.body.classList.add("flat"); cancelAnimationFrame(raf); });
    api.ready = true; document.body.classList.add("deep"); aim(true); if (held != null) { const h = held; held = null; lay(...h); }
  }

  function block(w, h, d, m) { const b = new T3.Mesh(new T3.BoxGeometry(w, h, d), m); b.castShadow = b.receiveShadow = true; b.userData.h = h; return b; }
  function plaster() {
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), d = g.createImageData(256, 256); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 118 + rnd() * 26; d.data[i + 3] = 255; } g.putImageData(d, 0, 0);
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${rnd() > .5 ? "255,255,255" : "0,0,0"},.05)`; g.lineWidth = 4 + rnd() * 14; g.beginPath(); const x = rnd() * 256, y = rnd() * 256; g.moveTo(x, y); g.quadraticCurveTo(x + 40, y - 30 + rnd() * 60, x + 90, y); g.stroke(); }
    const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(3, 3); return t;
  }
  // A wall you walk through. Each room ends with a different opening.
  function gate(r, x, mat) {
    const w = 2.1, h = [5, 4.2, 5.6, 4.6, 5.8, 4.4][r], tall = [7.6, 9, 7.2, 8.4, 7.4, 9.2][r], s = new T3.Shape();
    s.moveTo(-22, 0); s.lineTo(x - w, 0);
    if (r % 3 === 1) { s.lineTo(x - w, h - w); s.absarc(x, h - w, w, Math.PI, 0, true); s.lineTo(x + w, 0); }
    else if (r % 3 === 2) { for (let k = 0; k < 3; k++) { s.lineTo(x - w + k * .6, h - 2 + k * .9); s.lineTo(x - w + (k + 1) * .6, h - 2 + k * .9); } for (let k = 2; k >= 0; k--) { s.lineTo(x + w - (k + 1) * .6, h - 2 + k * .9); s.lineTo(x + w - k * .6, h - 2 + k * .9); } s.lineTo(x + w, 0); }
    else { s.lineTo(x - w, h); s.lineTo(x + w, h); s.lineTo(x + w, 0); }
    s.lineTo(22, 0); s.lineTo(22, tall); s.lineTo(-22, tall); s.lineTo(-22, 0);
    if (r % 2 === 0) { const o = new T3.Path(); o.absarc(x + 5, tall - 2.2, .95, 0, Math.PI * 2, true); s.holes.push(o); }
    const m = new T3.Mesh(new T3.ExtrudeGeometry(s, { depth: .75, bevelEnabled: false, curveSegments: 28 }), mat); m.castShadow = m.receiveShadow = true;
    const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 9, uv.getY(i) / 9); return m;
  }
  function dominoes() {
    const s = new T3.Shape(), r = .16, a = W / 2, b = H / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2); s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
    const e = .05, body = new T3.ExtrudeGeometry(s, { depth: T - e * 2, bevelEnabled: true, bevelSize: e, bevelOffset: -e, bevelThickness: e, bevelSegments: 5, curveSegments: 10 }); body.translate(0, b, -T / 2 + e);
    const ivory = new T3.MeshPhysicalMaterial({ color: "#FFF6E4", roughness: .34, clearcoat: 1, clearcoatRoughness: .12, envMap: cube.renderTarget.texture, envMapIntensity: .35 }), ink = new T3.MeshStandardMaterial({ color: "#35091F", roughness: .3 }), brass = new T3.MeshStandardMaterial({ color: "#C98B2B", metalness: .9, roughness: .28, envMap: cube.renderTarget.texture });
    const dot = new T3.SphereGeometry(.105, 20, 10); dot.scale(1, 1, .22); const bar = new T3.BoxGeometry(W * .8, .035, .02), pin = new T3.SphereGeometry(.075, 18, 10);
    for (let i = 0; i < N; i++) {
      const hinge = new T3.Group(), turn = new T3.Group(), t = new T3.Mesh(body, ivory); t.castShadow = t.receiveShadow = true; t.userData.i = i;
      const line = new T3.Mesh(bar, ink), p = new T3.Mesh(pin, brass); line.position.set(0, b, T / 2 + .002); p.position.set(0, b, T / 2 + .015);
      const dots = new T3.InstancedMesh(dot, ink, Math.max(1, CHAIN[i][0] + CHAIN[i][1])), m = new T3.Matrix4(); let k = 0; dots.count = CHAIN[i][0] + CHAIN[i][1]; dots.frustumCulled = false;
      CHAIN[i].forEach((n, half) => PIPS[n].forEach(q => dots.setMatrixAt(k++, m.makeTranslation((q % 3 - 1) * .32, b + (half ? -1 : 1) * .56 + (1 - Math.floor(q / 3)) * .32, T / 2 + .004))));
      // the tile turns on its far bottom edge, so it falls away from you and lands face up
      const g = new T3.Group(); g.add(t, line, p, dots); g.position.z = T / 2; hinge.add(g); hinge.position.z = -T / 2; turn.add(hinge);
      turn.position.set(xAt(i), 0, zAt(i)); turn.rotation.y = Math.atan2(xAt(i) - xAt(i + 1), 2.75) * .8; scene.add(turn); tiles.push({ turn, hinge, body: t });
    }
  }
  // Palm leaves out of view, between the sun and the walls. Only their moving shadow is seen.
  function palm() {
    const s = new T3.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(1.6, .3, 3.3, 0); s.quadraticCurveTo(1.6, -.16, 0, 0); const g = new T3.ShapeGeometry(s, 6), m = new T3.MeshBasicMaterial({ side: T3.DoubleSide, colorWrite: false, depthWrite: false });
    leaves = new T3.Group(); for (let f = 0; f < 7; f++) { const frond = new T3.InstancedMesh(g, m, 34), x = new T3.Object3D(); for (let k = 0; k < 34; k++) { const side = k % 2 ? 1 : -1, along = k / 34 * 5.5; x.position.set(along, -along * along * .045, 0); x.rotation.set(0, 0, side * (1.15 - along * .1)); x.scale.setScalar(.75 * (1 - along / 9)); x.updateMatrix(); frond.setMatrixAt(k, x.matrix); } frond.castShadow = true; frond.frustumCulled = false; frond.rotation.z = f / 7 * Math.PI * 2; frond.userData.r = frond.rotation.z; leaves.add(frond); }
    scene.add(leaves);
  }

  function paint() {
    const set = document.documentElement.dataset.theme, dark = set ? set === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; if (dark === night) return; night = dark;
    const c = document.createElement("canvas"); c.width = 4; c.height = 256; const g = c.getContext("2d"), l = g.createLinearGradient(0, 0, 0, 256);
    (night ? [[0, "#0F2F3A"], [.45, "#4B3A55"], [.75, "#C25A5E"], [1, "#E88A5C"]] : [[0, "#3FA9D0"], [.5, "#9AD6E6"], [1, "#FBEBD8"]]).forEach(s => l.addColorStop(...s)); g.fillStyle = l; g.fillRect(0, 0, 4, 256);
    const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; scene.background = t; scene.fog = new T3.Fog(night ? "#6E4452" : "#F3DFD2", 26, 95);
    sky.color.set(night ? "#8FA9D8" : "#DDF1FF"); sky.groundColor.set(night ? "#5B2A3C" : "#F0A890"); sky.intensity = night ? .8 : 1.55;
    sun.color.set(night ? "#FF9A6E" : "#FFF0D2"); sun.intensity = night ? 1.1 : 2.9; glow.intensity = night ? 38 : 0; mirror(); wake();
  }
  function mirror() { if (!cube || !ball) return; ball.visible = false; cube.position.copy(ball.position); cube.update(renderer, scene); ball.visible = true; }
  // On a touch screen the browser bar and the keyboard change the height all the time. Keep the tallest height
  // seen at this width, so the courtyard does not rescale between questions.
  let VW = 0, VH = 0; const touch = matchMedia("(pointer: coarse)");
  function measure() { const same = touch.matches && innerWidth === VW, h = same ? Math.max(VH, innerHeight) : innerHeight, changed = innerWidth !== VW || h !== VH; VW = innerWidth; VH = h; canvas.style.height = touch.matches ? h + "px" : ""; return changed; }
  function resize(e) { if (!measure() && e?.type === "resize") return; const w = VW, h = VH; renderer.setPixelRatio(Math.min(devicePixelRatio, ratio)); renderer.setSize(w, h, false); cam.aspect = w / h; aim(); wake(); }

  // Camera place for each kind of page
  function aim(jump) {
    if (!api.ready) return; const m = want.mode, i = Math.max(0, Math.min(N - 1, want.at)), x = xAt(i), z = zAt(i), small = phone.matches;
    if (m === "study") { toPos.set(x + 1.4, 3.4, z + 7.6); toLook.set(x + .4, 1.9, z - 5); toOff = [0, small ? .16 : 0]; }
    else if (m === "end") { toPos.set(x + (small ? 2.2 : 3.1), 3.5, z + (small ? 6.6 : 5.6)); toLook.set(x, .7, z - 1.1); toOff = small ? [0, .27] : [.23, 0]; }
    else if (m === "today") { toPos.set(x + (small ? 1.7 : 2.5), 3.1, z + 9.2); toLook.set(x + (small ? .35 : .7), small ? 1.5 : 2.5, z - 3); toOff = small ? [0, .27] : [.23, 0]; }
    else { toPos.set(x + 3.6, 4.6, z + 8.4); toLook.set(x + .6, 2.4, z - 5); toOff = small ? [0, .3] : [.23, .12]; }
    tiles.forEach((t, k) => { if (falling?.i !== k) t.hinge.rotation.x = want.done.includes(k) ? -Math.PI / 2 : 0; });
    gates.forEach(g => g.visible = g.userData.z < z - 1);
    ball.position.set(x + 3.5, .78, z - 1.3); glow.position.set(x - 1.6, 2.6, z + 2.2);
    sun.target.position.set(x + 1, 0, z - 5); sun.position.set(x - 9, 17, z + 12); leaves.position.set(x - 3.8, 11.5, z + 3.6); leaves.lookAt(sun.position);
    if (jump || still.matches) { pos.copy(toPos); look.copy(toLook); off = [...toOff]; } moving = true; mirror(); wake();
  }
  function view(mode, at, done) { want = { mode, at, done: [...done] }; hover = -1; if (tag) tag.hidden = true; aim(); }
  // Knock tile i over. Calls hitGround when it lands.
  function lay(i, hitGround) {
    if (!api.ready) { held = [i, hitGround]; if (document.body.classList.contains("flat")) hitGround?.(); return; }
    if (still.matches) { hitGround?.(); return; }
    falling = { i, a: .015, v: 0, wait: .75, hits: 0, hitGround }; tiles[i].hinge.rotation.x = 0; wake();
  }

  function wake() { if (!api.ready || raf || document.hidden) return; last = 0; raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; const dt = Math.min(.05, last ? (now - last) / 1000 : .016); if (last && now - last > 45) { if (++slow > 40 && ratio > .8) { ratio *= .75; slow = 0; resize(); } } else slow = Math.max(0, slow - 1); last = now;
    if (falling) { const f = falling; if ((f.wait -= dt) < 0) { f.v += Math.sin(f.a) * 11 * dt; f.a += f.v * dt; if (f.a >= Math.PI / 2) { f.a = Math.PI / 2; if (!f.hits++) f.hitGround?.(); f.v *= -.24; if (Math.abs(f.v) < .25 || f.hits > 4) falling = null; } tiles[f.i].hinge.rotation.x = -f.a; } }
    const k = still.matches ? 1 : 1 - Math.exp(-dt * 2.6), par = still.matches || phone.matches ? 0 : 1; pos.lerp(toPos, k); look.lerp(toLook, k); off[0] += (toOff[0] - off[0]) * k; off[1] += (toOff[1] - off[1]) * k;
    const goX = pos.x + mouse[0] * .55 * par, goY = pos.y - mouse[1] * .3 * par, ease = moving && last && cam.userData.set ? 1 - Math.exp(-dt * 6) : 1; cam.position.x += (goX - cam.position.x) * ease; cam.position.y += (goY - cam.position.y) * ease; cam.position.z = pos.z; cam.userData.set = true; cam.lookAt(look);
    const w = VW, h = VH; cam.fov = phone.matches ? 54 : 38; cam.setViewOffset(w, h, -off[0] * w, off[1] * h, w, h);
    if (!still.matches) leaves.children.forEach((f, n) => f.rotation.z = f.userData.r + Math.sin(now / 1700 + n * 1.3) * .035);
    renderer.render(scene, cam); label();
    // Pages for reading and studying hold still once the camera has arrived, to save battery.
    const settled = pos.distanceTo(toPos) < .01 && Math.abs(goX - cam.position.x) < .004; if (!still.matches && !document.hidden && (falling || !settled || (want.mode === "today" && scrollY < innerHeight))) raf = requestAnimationFrame(frame);
  }

  let ray, v; const spot = e => { const b = canvas.getBoundingClientRect(); return new T3.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); };
  function hit(e) { ray ||= new T3.Raycaster(); ray.setFromCamera(spot(e), cam); return ray.intersectObjects(tiles.map(t => t.body))[0]?.object.userData.i ?? -1; }
  function point(e) { const on = want.mode === "today" && e.target.matches?.("[data-stage]"); hover = on ? hit(e) : -1; document.body.style.cursor = hover >= 0 ? "pointer" : ""; }
  function label() {
    if (!tag) return; const i = hover >= 0 ? hover : want.at; if (want.mode !== "today" || scrollY > 40 || !api.titles[i] || (hover < 0 && want.done.includes(i))) { tag.hidden = true; return; }
    v ||= new T3.Vector3(); v.set(xAt(i), want.done.includes(i) ? .9 : H + .42, zAt(i) - (want.done.includes(i) ? H / 2 : 0)).project(cam); tag.textContent = api.titles[i]; tag.hidden = false; tag.style.transform = `translate(${(v.x / 2 + .5) * innerWidth}px, ${(.5 - v.y / 2) * innerHeight}px) translate(-50%, -100%)`;
  }
  addEventListener("scroll", () => wake(), { passive: true });
  api.start = start; return api;
})();
