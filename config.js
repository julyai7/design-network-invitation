// Where the invitation finds the whales backend.
// Served from localhost: production whales (api.gojuly.ai, whose CORS list includes localhost:5173), so the local
// page shows the real designers; ?api=local uses the whales_test backend started with `make backend` on :4400.
// Anywhere else (the Vercel deploy): this site's own /api, which vercel.json forwards to
// production whales (api.gojuly.ai), the way the whales web app does. Same origin, so the
// backend's CORS list doesn't need this site.
// Override with ?api=https://... (handy for pointing at staging or production). On localhost the choice is
// remembered in this browser, so reloads and the sign-in return keep it; ?api=local forgets it and uses :4400.
const WHALES_LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
const WHALES_PROD = "https://api.gojuly.ai";
const WHALES_API = (() => {
  const q = new URLSearchParams(location.search).get("api");
  if (!WHALES_LOCAL) return q || location.origin;
  try {
    if (q === "local") localStorage.removeItem("whales_api");
    else if (q) localStorage.setItem("whales_api", q);
    return q === "local" ? "http://localhost:4400" : q || localStorage.getItem("whales_api") || WHALES_PROD;
  } catch (e) { return q === "local" ? "http://localhost:4400" : q || WHALES_PROD; }
})();
window.WHALES_CONFIG = {
  apiBase: WHALES_API,
  // ?preview shows the prototype's sample accounts instead of real Google sign-in.
  preview: new URLSearchParams(location.search).has("preview"),
};
