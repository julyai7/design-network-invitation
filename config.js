// Where the invitation finds the whales backend.
// Local dev: the whales_test backend started with `make backend` listens on :4400.
// Override per page load with ?api=https://... (handy for pointing at staging).
window.WHALES_CONFIG = {
  apiBase: new URLSearchParams(location.search).get("api") || "http://localhost:4400",
  // ?preview shows the prototype's sample accounts instead of real Google sign-in.
  preview: new URLSearchParams(location.search).has("preview"),
};
