# Free, auto-updating phone app from a GitHub repo

How this repo becomes an app on an Android home screen that updates itself whenever we push to `main`. Written so the same steps work for other projects.

## How it fits together

```
git push (main) ──► GitHub Action builds the site ──► GitHub Pages hosts it
                                                          │
phone opens the app ──► service worker checks for a new version ──► "A new version is ready · Update"
```

- **PWA (Progressive Web App):** a website with a *manifest* (name, icon, colours) and a *service worker* (a script that caches the app so it opens offline and checks for updates). Chrome on Android offers to install it like a normal app. There's no app store and no fee.
- **GitHub Pages:** free hosting for the built site at `https://<user>.github.io/<repo>/`.
- **GitHub Action** ([.github/workflows/deploy.yml](../.github/workflows/deploy.yml)): on every push to `main` it runs `npm ci && npm run build` and publishes `dist/` to Pages. It takes about a minute.
- **Update banner** ([src/UpdateBanner.tsx](../src/UpdateBanner.tsx)): checks for a new version when the app is opened or brought back to the front, and hourly while open. When one has downloaded it shows **Update**; tapping it reloads into the new version.
- **Version line** at the bottom of the app: commit SHA and build time, so you can see which version a phone is on.

## Reusing it for a new project

1. Scaffold:
   ```
   npm create vite@latest <name> -- --template react-ts
   npm install -D vite-plugin-pwa
   ```
2. Copy these files from this repo and change the names:
   - [vite.config.ts](../vite.config.ts): set `BASE = '/<repo>/'` and the manifest `name` / `short_name` / colours.
   - [src/UpdateBanner.tsx](../src/UpdateBanner.tsx) and [src/globals.d.ts](../src/globals.d.ts). Put `<UpdateBanner />` near the top of the app.
   - [.github/workflows/deploy.yml](../.github/workflows/deploy.yml): unchanged.
   - [scripts/make_icons.py](../scripts/make_icons.py): change the drawing. It needs Pillow and writes 192, 512 and maskable PNGs to `public/`.
   - The `<link rel="icon">` and `theme-color` lines in [index.html](../index.html), with the `/<repo>/` paths.
3. Create the repo on the personal account and push. The `GH_TOKEN` prefix uses the personal account for this one command without switching the active `gh` account:
   ```
   git init -b main
   git config user.name benWallace57
   git config user.email benWallace57@users.noreply.github.com
   GH_TOKEN=$(gh auth token -u benWallace57) gh repo create benWallace57/<repo> --public --source . \
       --remote origin --push
   git remote set-url origin git@github.com-personal:benWallace57/<repo>.git
   ```
4. Turn on Pages, set to build from Actions (one time per repo):
   ```
   GH_TOKEN=$(gh auth token -u benWallace57) gh api -X POST repos/benWallace57/<repo>/pages -f build_type=workflow
   ```
   Then re-run the first deploy (`gh workflow run deploy.yml`) or push again.
5. On the phone:
   - Open `https://benwallace57.github.io/<repo>/` in **Chrome**.
   - Tap **⋮ → Add to Home screen → Install**.

### Testing an update
1. Change something visible, push, and wait about a minute for the Action. Check the repo's **Actions** tab.
2. On the phone, close the app and open it again, or switch away and back. The **A new version is ready** banner appears within a few seconds. Tap **Update**.
3. The version line at the bottom now shows the new commit.

If the banner doesn't appear: swipe the app away completely and reopen it. If that fails, open the URL in Chrome and pull down to refresh. Service workers are cautious by design; they never swap the app out mid-use without asking.

## Gotchas
- **The `base` path must match the repo name** (`/food/`), or the page loads blank.
- **Free Pages needs a public repo.** Private repos with Pages need GitHub Pro (about $4/month). Anything personal must stay out of git (see `.gitignore`) and live in the database instead.
- **Use HTTPS.** Service workers only run on HTTPS or `localhost`; Pages provides HTTPS automatically.
- **Use hash URLs** (`#/week`) for screens. Pages can't route `/food/week` to the app, so a refreshed deep link would 404.
- **Local testing:** `npm run dev` doesn't run the service worker. `npm run build && npm run preview` does, at `http://localhost:4173/food/`.

## Free-tier limits

### GitHub (public repo)
| Thing | Limit |
|---|---|
| Pages site size | 1 GB |
| Pages bandwidth | 100 GB / month (soft limit) |
| Actions minutes | Unlimited for public repos |
| Repo size | Keep under 1 GB; files over 100 MB are rejected |

### Firebase Spark plan (no card needed)
Checked 28 Dec 2026 on firebase.google.com/pricing.

| Service | Free limit | What it means for us |
|---|---|---|
| Firestore storage | 1 GiB | Hundreds of thousands of recipes. Text is tiny. |
| Firestore reads | 50,000 / day | Each document fetched or pushed to a phone counts once. A full meal list load is ~100 reads. Two phones opening the app dozens of times a day is a few thousand at most, and the offline cache cuts that further. |
| Firestore writes | 20,000 / day | Each tick on the shopping list is 1 write. |
| Firestore deletes | 20,000 / day | |
| Firestore network egress | 10 GiB / month | |
| Authentication (Google sign-in) | 50,000 monthly users | We're 2. |
| Firebase Hosting | 10 GB stored, 360 MB/day transfer | Not used; GitHub Pages hosts the app. |
| **Cloud Functions** | **Not available on Spark** | No server code. Use a free Cloudflare Worker if needed (e.g. importing a recipe from a link). |
| **Cloud Storage (files and photos)** | **Not available on Spark** | No photo uploads to Firebase. Options: keep photos small and store them inside a Firestore document (max 1 MiB each), or keep them out of the app. |

- **When a limit is hit:** Firestore refuses further requests of that kind until the daily reset (midnight US Pacific, about 8am UK). Nothing is charged and nothing is deleted. The app keeps working from its offline cache, and edits sync once the quota resets.
- **Paying is opt-in.** Exceeding Spark never bills you. Going beyond it means switching to the pay-as-you-go Blaze plan, which needs a card.

Comparison for other projects: **Supabase** free projects pause after 7 days without use. Fine for demos, risky for something used weekly.
