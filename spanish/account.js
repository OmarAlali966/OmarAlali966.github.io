// Accounts: who is logged in on this browser, and the calls to /api/spanish.
const ACCOUNT = (() => {
  const TOKEN = "spanish-dominoes:token", NAME = "spanish-dominoes:name";
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const base = /^(localhost|127\.0\.0\.1)$|\.vercel\.app$/.test(location.hostname) ? "" : "https://omar-alali966-github-io.vercel.app";
  const token = get(TOKEN), name = token ? get(NAME) : null;
  const keyFor = n => n ? "spanish-dominoes:user:" + n.toLowerCase() : "spanish-dominoes:guest";
  async function call(action, body = {}) {
    const text = JSON.stringify({ action, ...body });
    let r, out; try {
      r = await fetch(base + "/api/spanish", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: text, keepalive: text.length < 15000, signal: AbortSignal.timeout(20000) });
      out = await r.json();
    } catch { throw Object.assign(new Error("Could not reach the server. Check your connection and try again."), { status: 0 }); }
    if (!r.ok) throw Object.assign(new Error(out.error || "Something went wrong."), { status: r.status });
    return out;
  }
  const forget = () => { try { localStorage.removeItem(TOKEN); localStorage.removeItem(NAME); } catch {} };
  return {
    name, key: keyFor(name), call, forget,
    // A new account takes over what was learned on this browser before signing up.
    enter(r, isNew) {
      try {
        localStorage.setItem(TOKEN, r.token); localStorage.setItem(NAME, r.name);
        if (isNew) { const g = localStorage.getItem(keyFor(null)); if (g) { localStorage.setItem(keyFor(r.name), g); localStorage.removeItem(keyFor(null)); } }
        return true;
      } catch { return false; }
    },
    dropLocal() { try { localStorage.removeItem(keyFor(name)); } catch {} }
  };
})();
