// Where the invitation finds the whales backend.
// Served from localhost: the whales_test backend started with `make backend` on :4400.
// Anywhere else (the Vercel deploy): production whales.
// Override per page load with ?api=https://... (handy for pointing at staging).
const WHALES_LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
window.WHALES_CONFIG = {
  apiBase: new URLSearchParams(location.search).get("api") || (WHALES_LOCAL ? "http://localhost:4400" : "https://whales.gojuly.ai"),
  // ?preview shows the prototype's sample accounts instead of real Google sign-in.
  preview: new URLSearchParams(location.search).has("preview"),
};
