// Thin HTTP client for the whales backend (whales_test, FastAPI).
// Sign-in reuses the web Google OAuth flow the editor uses:
//   GET  /api/auth/google            -> { auth_url, poll_key }
//   GET  /api/auth/google/poll?key=  -> { pending } | { success, token, email, user, new_user }
//   GET  /api/auth/me                (Bearer) -> UserResponse
//   GET  /api/onboarding/state       (Bearer) -> { connect, upload, sessions }  (not on the backend yet)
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

  // Onboarding state for the "where you are" steps. Until the backend has
  // /api/onboarding/state, a 404 falls back to an empty (new account) state.
  async function onboardingState() {
    try {
      return await request("/api/onboarding/state", { auth: true });
    } catch (e) {
      if (e.status === 404) {
        console.warn("[whales] /api/onboarding/state not found on backend; showing an empty account state.");
        return { connect: { status: "none" }, upload: { count: 0 }, sessions: { count: 0 } };
      }
      throw e;
    }
  }

  window.whalesApi = {
    signInWithGoogle,
    me: () => request("/api/auth/me", { auth: true }),
    onboardingState,
    hasToken: () => !!localStorage.getItem(TOKEN_KEY),
    signOut: () => localStorage.removeItem(TOKEN_KEY),
  };
})();
