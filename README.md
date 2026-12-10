# Design intelligence network invitation

The invitation to July AI's 7-day design experiment: an envelope, the pitch, data promises, then **Accept**, which signs the designer in with Google through the whales backend and shows their setup state.

Plain static site, no build step: `index.html`, `config.js` (backend URL), `api.js` (HTTP client).

## Run locally

1. Start the whales backend from [julyai7/whales_test](https://github.com/julyai7/whales_test) on `:4400` (`make backend` there; it needs the team `.env` with `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI`).
2. Here: `make dev`, then open http://localhost:5173.

Port 5173 is used because the backend's CORS allowlist already includes `http://localhost:5173`.

## Options

| URL | What it does |
|---|---|
| `?api=https://…` | Point at another backend (default `http://localhost:4400`) |
| `?preview` | Prototype mode: sample accounts instead of real Google sign-in |

## Backend calls

| Call | Used for |
|---|---|
| `GET /api/auth/google?client=web` | Start Google sign-in; returns `auth_url`, `poll_key` |
| `GET /api/auth/google/poll?key=` | Wait for the popup to finish; returns the JWT |
| `GET /api/auth/me` | Restore a returning visitor from the saved token |
| `GET /api/onboarding/state` | Setup steps (connect / upload / sessions). **Not on the backend yet**: a 404 falls back to an empty new-account state |
