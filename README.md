# Meal Planner

A phone app for planning the week's dinners from our favourite meals, keeping our own versions of recipes, and shopping by aisle.

- **Live app:** https://benwallace57.github.io/food/ (open in Chrome on Android → ⋮ → Add to Home screen)
- **Plan:** [PLAN.md](PLAN.md)
- **Backlog / questions:** [BACKLOG.md](BACKLOG.md)
- **How the auto-updating phone app works (reusable):** [docs/phone-app-deploy.md](docs/phone-app-deploy.md)

## Develop

```
npm install
npm run dev                         # http://localhost:5173/food/ (no offline/update behaviour)
npm run build && npm run preview    # http://localhost:4173/food/ (as deployed, with the service worker)
```

Every push to `main` deploys automatically via GitHub Actions.
