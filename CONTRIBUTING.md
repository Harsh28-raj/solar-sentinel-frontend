# Contributing

## Workflow

1. Branch from `main`: `feature/<name>` or `fix/<name>`.
2. Open a pull request. Vercel builds a preview URL for it automatically.
3. **Merging to `main` deploys to production.** Merge only when the checklist passes.

## Pull request checklist

- [ ] `npm run lint` has no errors.
- [ ] `npm run build` succeeds.
- [ ] The changed pages work on the Vercel preview, including after a page refresh.
- [ ] No hard-coded backend URLs (use `src/config/api.js`).
- [ ] No secrets in code, and no secret behind a `VITE_` prefix.
- [ ] If `package.json` changed, `package-lock.json` is committed too (`npm ci` must work).
- [ ] Docs are updated if behaviour, configuration or data sources changed.
- [ ] Nothing simulated or rule-based is labelled as live or AI.

## Conventions

- **Components:** functional components and hooks. PascalCase file names (`MyWidget.jsx`).
- **Files and assets:** no spaces in file names. Assets go under `src/assets/<category>/`.
- **API access:** only via `src/utils/*Api.js`. Normalize payloads before they reach components.
- **Styling:** CSS variables from `styles/theme.css`, with feature CSS in `styles/`.
- **Effects:** every interval, listener and request is cleaned up in the effect's return.
- **Commits:** imperative mood, e.g. `Add proton flux card to dashboard`.

## Backend changes

API changes belong in [solar-sentinel-backend](https://github.com/Harsh28-raj/solar-sentinel-backend). Agree on the response shape there first. The backend only adds fields, so the frontend can ship after it.
