// Where the invitation finds the whales backend.
// Served from localhost: the whales_test backend started with `make backend` on :4400.
// Anywhere else (the Vercel deploy): this site's own /api, which vercel.json forwards to
// production whales (api.gojuly.ai), the way the whales web app does. Same origin, so the
// backend's CORS list doesn't need this site.
// Override per page load with ?api=https://... (handy for pointing at staging).
const WHALES_LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
window.WHALES_CONFIG = {
  apiBase: new URLSearchParams(location.search).get("api") || (WHALES_LOCAL ? "http://localhost:4400" : location.origin),
  // ?preview shows the prototype's sample accounts instead of real Google sign-in.
  preview: new URLSearchParams(location.search).has("preview"),
};
