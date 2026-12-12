// Thin HTTP client for the whales backend (whales_test, FastAPI).
// Sign-in reuses the web Google OAuth flow the editor uses:
//   GET  /api/auth/google            -> { auth_url, poll_key }
//   GET  /api/auth/google/poll?key=  -> { pending } | { success, token, email, user, new_user }
//   GET  /api/auth/me                (Bearer) -> UserResponse
//   GET  /api/onboarding/state       (Bearer) -> { connect, upload, sessions }
//   POST /api/design-network/accept  (Bearer) {terms_accepted} -> { accepted_at, new_account }
//   GET  /api/design-network/me      (Bearer) -> { accepted_at | null }
(function () {
  const TOKEN_KEY = "whales_invite_token";
  const base = () => window.WHALES_CONFIG.apiBase.replace(/\/$/, "");

  async function request(path, { auth = false, ...init } = {}) {
    const headers = new Headers(init.headers || {});
    if (auth) {
      const t = localStorage.getItem(TOKEN_KEY);
      if (!t) throw Object.assign(new Error("not signed in"), { status: 401 });
      headers.set("Authorization", "Bearer " + t);
    }
    const res = await fetch(base() + path, { ...init, headers });
    if (!res.ok) throw Object.assign(new Error(path + " → HTTP " + res.status), { status: res.status });
    return res.json();
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Must be called from a click handler: the popup is opened synchronously so
  // browsers don't block it, then pointed at Google once the URL arrives.
  async function signInWithGoogle() {
    const popup = window.open("", "whales-google", "width=500,height=640");
    try {
      const start = await request("/api/auth/google?client=web");
      if (start.error) throw new Error(start.error);
      if (popup) popup.location.href = start.auth_url;
      else window.open(start.auth_url, "whales-google", "width=500,height=640");

      const deadline = Date.now() + 5 * 60 * 1000;
      while (Date.now() < deadline) {
        await sleep(1200);
        const r = await request("/api/auth/google/poll?key=" + encodeURIComponent(start.poll_key));
        if (r.pending) continue;
        if (!r.success) throw new Error(r.error || "Google sign-in was cancelled.");
        localStorage.setItem(TOKEN_KEY, r.token);
        return { token: r.token, email: r.email, name: r.user || r.email, newUser: !!r.new_user };
      }
      throw new Error("Sign-in timed out. Try again.");
    } catch (e) {
      if (popup && !popup.closed) popup.close();
      throw e;
    }
  }

  // "2 minutes ago", "yesterday", "3 days ago", or a date past a month.
  function ago(iso) {
    if (!iso) return null;
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) { const m = Math.floor(s / 60); return m + (m === 1 ? " minute ago" : " minutes ago"); }
    if (s < 86400) { const h = Math.floor(s / 3600); return h + (h === 1 ? " hour ago" : " hours ago"); }
    const d = Math.floor(s / 86400);
    if (d === 1) return "yesterday";
    if (d < 30) return d + " days ago";
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

  // Onboarding state for the "where you are" steps, in the shape the page
  // renders: connect.last_used and upload.summary are display text. A backend
  // without /api/onboarding/state (404) falls back to an empty (new account) state.
  async function onboardingState() {
    try {
      const r = await request("/api/onboarding/state", { auth: true });
      const parts = [];
      if (r.upload.files) parts.push(plural(r.upload.files, "file", "files"));
      if (r.upload.links) parts.push(plural(r.upload.links, "link", "links"));
      return {
        connect: { ...r.connect, last_used: ago(r.connect.last_used_at) },
        upload: { count: r.upload.count, summary: parts.join(" · ") },
        sessions: { count: r.sessions.count },
      };
    } catch (e) {
      if (e.status === 404) {
        console.warn("[whales] /api/onboarding/state not found on backend; showing an empty account state.");
        // unknown: the backend can't say yet, so Welcome hides its setup block rather than show "not yet" for everything.
        return { unknown: true, connect: { status: "none" }, upload: { count: 0 }, sessions: { count: 0 } };
      }
      throw e;
    }
  }

  // Record that this designer accepted the experiment (they ticked the terms box to get here).
  // Returns { accepted_at, new_account }, or null if it couldn't be recorded: that never blocks
  // the designer, it only means the team's Design Network Experiment tab won't list them.
  async function acceptExperiment() {
    try {
      return await request("/api/design-network/accept", {
        auth: true, method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ terms_accepted: true }),
      });
    } catch (e) {
      console.warn("[whales] couldn't record the experiment acceptance:", e.message);
      return null;
    }
  }

  // Has this account accepted the invitation? true / false, or null when the backend can't say
  // (no such endpoint yet, 404): the caller then lets them through, as before the check existed.
  async function accepted() {
    try {
      return !!(await request("/api/design-network/me", { auth: true })).accepted_at;
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  }

  window.whalesApi = {
    accepted,
    signInWithGoogle,
    acceptExperiment,
    me: () => request("/api/auth/me", { auth: true }),
    onboardingState,
    hasToken: () => !!localStorage.getItem(TOKEN_KEY),
    signOut: () => localStorage.removeItem(TOKEN_KEY),
  };
})();
