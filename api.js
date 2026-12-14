// Thin HTTP client for the whales backend (whales_test, FastAPI).
// Sign-in reuses the web Google OAuth flow the editor uses:
//   GET  /api/auth/google            -> { auth_url, poll_key }
//   GET  /api/auth/google/poll?key=  -> { pending } | { success, token, email, user, new_user }
//   GET  /api/auth/me                (Bearer) -> UserResponse
//   GET  /api/onboarding/state       (Bearer) -> { connect, upload, sessions }
//   POST /api/design-network/accept  (Bearer) {terms_accepted} -> { accepted_at, new_account }
//   POST /api/design-network/accept  also returns { slack }: where they are in the experiment's Slack channel
//   GET  /api/design-network/me      (Bearer) -> { accepted_at | null, about, other_email, selected_designer_id, team_ids, slack }
//   POST /api/design-network/slack-email (Bearer) {email} -> same as /me
//   PUT  /api/design-network/about   (Bearer) { company, portfolio, market, yoe, style } -> about
//   PUT  /api/design-network/other-email (Bearer) { answer: "same"|"work", email } ; DELETE to ask again
//   GET  /api/design-network/designers (Bearer) -> [{ user_id, name, about, has_layer }]   the gallery
//   PUT  /api/design-network/selection (Bearer) { designer_user_id | null }               the team's lead
//   PUT  /api/design-network/team     (Bearer) { designer_user_ids } -> { designer_user_ids, lead_id }   their team
//   GET  /api/design-network/leaderboard (Bearer) -> { as_of, layers: [{ user_id, name, calls, previous, callers }], recent: [{ user_id, kind, at }] }
//   GET  /api/design-network/overview (Bearer) -> { layer: "ready"|"drafting", summary: { text, edited, needs_edit } | null, products: [{ id, name, goal }] }
//   PUT  /api/design-network/overview/summary (Bearer) { text } -> summary     their words become beliefs of theirs
//   PUT  /api/design-network/overview/products/:id (Bearer) { goal } -> { id, name, goal }
//   GET  /api/agent-pairings/command (Bearer) -> { install_command }
//   POST /api/intake/helper/token    (Bearer) -> { token, email }   chat helper upload token, 24h
//   GET  /api/intake/assets          (Bearer) -> [{ id, product, filename, asset_type, source, source_url, status, status_reason, created_at }]
//   GET  /api/intake/assets/:id/file (Bearer) -> the stored bytes (302 to S3 in production)
//   DELETE /api/intake/assets/:id    (Bearer)
//   POST /api/intake/assets          (Bearer) multipart file, product
//   POST /api/intake/assets/import/{figma|url} (Bearer) {url, product}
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
    if (!res.ok) {
      let detail = "", body = null;
      try { body = await res.json(); detail = (body.detail && (body.detail.message || body.detail)) || ""; } catch (e) {}
      // `detail` keeps the backend's whole answer, e.g. a 409's possible_duplicates.
      throw Object.assign(new Error(typeof detail === "string" && detail ? detail : path + " → HTTP " + res.status),
        { status: res.status, detail: body && body.detail });
    }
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
        sessions: { count: r.sessions.count, needed: r.sessions.needed, latest: r.sessions.latest || [] },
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

  // Has this account accepted the invitation, and where are they in the experiment's Slack?
  // { accepted: true / false, slack }, or { accepted: null } when the backend can't say (404):
  // the caller then lets them through, as before the check existed.
  // One /me request at a time: it can ask Slack, and the Welcome page reads it from two places on load.
  let meInFlight = null;
  function networkMe() {
    if (!meInFlight) meInFlight = request("/api/design-network/me", { auth: true }).finally(() => { meInFlight = null; });
    return meInFlight;
  }
  async function inviteStatus() {
    try {
      const r = await networkMe();
      return { accepted: !!r.accepted_at, slack: r.slack || null };
    } catch (e) {
      if (e.status === 404) return { accepted: null, slack: null };
      throw e;
    }
  }
  const accepted = async () => (await inviteStatus()).accepted;

  // They use another address for Slack: the backend looks that one up instead. Returns { slack }.
  async function setSlackEmail(email) {
    return request("/api/design-network/slack-email", {
      auth: true, method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
  }

  window.whalesApi = {
    accepted,
    inviteStatus,
    setSlackEmail,
    signInWithGoogle,
    networkMe,
    saveAbout: (a) => request("/api/design-network/about", {
      auth: true, method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company: a.company, portfolio: a.portfolio || "", market: a.market, yoe: a.yoe, style: a.style }),
    }),
    saveOtherEmail: (answer, email) => request("/api/design-network/other-email", {
      auth: true, method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer, email: email || null }),
    }),
    clearOtherEmail: async () => {
      const res = await fetch(base() + "/api/design-network/other-email", { method: "DELETE", headers: { Authorization: "Bearer " + localStorage.getItem(TOKEN_KEY) } });
      if (!res.ok && res.status !== 204) throw Object.assign(new Error("Couldn't clear it"), { status: res.status });
    },
    designers: () => request("/api/design-network/designers", { auth: true }),
    selectDesigner: (id) => request("/api/design-network/selection", {
      auth: true, method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ designer_user_id: id }),
    }),
    setTeam: (ids) => request("/api/design-network/team", {
      auth: true, method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ designer_user_ids: ids }),
    }),
    // Step 4's short overview of their layer: its summary and their products' goals, each editable.
    overview: () => request("/api/design-network/overview", { auth: true }),
    setSummary: (text) => request("/api/design-network/overview/summary", {
      auth: true, method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }),
    }),
    setProductGoal: (id, goal) => request("/api/design-network/overview/products/" + encodeURIComponent(id), {
      auth: true, method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal }),
    }),
    acceptExperiment,
    me: () => request("/api/auth/me", { auth: true }),
    // The experiment's leaderboard: layers by calls from other designers, never who called.
    leaderboard: () => request("/api/design-network/leaderboard", { auth: true }),
    onboardingState,
    installCommand: () => request("/api/agent-pairings/command", { auth: true }).then((r) => r.install_command),
    listAssets: () => request("/api/intake/assets", { auth: true }),
    deleteAsset: async (id) => {
      const t = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(base() + "/api/intake/assets/" + encodeURIComponent(id), { method: "DELETE", headers: { Authorization: "Bearer " + t } });
      if (!res.ok && res.status !== 204) throw Object.assign(new Error("Couldn't remove it"), { status: res.status });
    },
    assetFile: async (id) => {
      const res = await fetch(base() + "/api/intake/assets/" + encodeURIComponent(id) + "/file", { headers: { Authorization: "Bearer " + localStorage.getItem(TOKEN_KEY) } });
      if (!res.ok) throw Object.assign(new Error("Couldn't open it"), { status: res.status });
      return res.blob();
    },
    helperToken: () => request("/api/intake/helper/token", { auth: true, method: "POST" }),
    // `choice` answers a 409 about a name close to one of their products: {same_as: "<their product>"} or
    // {new_product: true}.
    uploadFile(file, product, choice = {}) {
      const fd = new FormData(); fd.append("file", file); if (product) fd.append("product", product);
      if (choice.same_as) fd.append("same_as", choice.same_as);
      if (choice.new_product) fd.append("new_product", "true");
      return request("/api/intake/assets", { auth: true, method: "POST", body: fd });
    },
    importLink(kind, url, product, choice = {}) {
      if (!/^https?:\/\//i.test(url)) url = "https://" + url;
      return request("/api/intake/assets/import/" + kind, {
        auth: true, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, product: product || null, same_as: choice.same_as || null, new_product: !!choice.new_product }),
      });
    },
    hasToken: () => !!localStorage.getItem(TOKEN_KEY),
    signOut: () => localStorage.removeItem(TOKEN_KEY),
  };
})();
