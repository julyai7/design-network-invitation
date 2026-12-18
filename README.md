# Design intelligence network invitation

The invitation to July AI's 7-day design experiment: an envelope, the pitch, data promises, then **Accept**, which signs the designer in with Google through the whales backend and shows their setup state.

Plain static site, no build step: `index.html`, `config.js` (backend URL), `api.js` (HTTP client).

## Run locally

1. (Only for `?api=local`.) Start the whales backend from [julyai7/whales_test](https://github.com/julyai7/whales_test) on `:4400` (`make backend` there; it needs the team `.env` with `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI`).
2. Here: `make dev`, then open http://localhost:5173. It talks to production whales by default.

Port 5173 is used because the backend's CORS allowlist already includes `http://localhost:5173`.

## Options

| URL | What it does |
|---|---|
| `?api=https://…` | Point at another backend (remembered on localhost; default production, `?api=local` for `:4400`) |
| `?preview` | Prototype mode: sample accounts instead of real Google sign-in |

## Backend calls

| Call | Used for |
|---|---|
| `GET /api/auth/google?client=web` | Start Google sign-in; returns `auth_url`, `poll_key` |
| `GET /api/auth/google/poll?key=` | Wait for the popup to finish; returns the JWT |
| `GET /api/auth/me` | Restore a returning visitor from the saved token |
| `GET /api/onboarding/state` | Setup steps (connect / upload / sessions). A 404 falls back to an empty new-account state |
| `POST /api/design-network/accept` | Record that the designer accepted the experiment terms |
| `GET /api/design-network/me` | Whether they accepted, plus their About you answers, other email and gallery pick |
| `PUT /api/design-network/about` | Save the "Tell us about yourself" answers |
| `PUT` / `DELETE /api/design-network/other-email` | Save (or clear) whether they use Claude Code under another email |
| `GET /api/design-network/designers` | The Designer Gallery: other participants who shared About you (name and answers, never email) |
| `PUT /api/design-network/selection` | Pick whose layer to use (one at a time; `null` unselects) |
| `GET /api/intake/assets`, `POST`, `DELETE` | The designer's uploaded work |
| `GET /api/agent-pairings/command` | Their personal install command |

The design-network endpoints beyond `accept` and `me` need julyai7/whales_test PR "Design Network: About you, gallery and layer pick". Until it ships they 404: About you and the other email stay in this browser, and the gallery shows its sample designs.
