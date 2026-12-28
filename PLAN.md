# Meal planner: plan

A phone app for picking the week's meals from our favourites, keeping our own versions of recipes, and producing a shopping list ordered by aisle.

## 1. What I found

### The spreadsheet (`Meals.xlsx`)

| Sheet | Contents | Notes |
|---|---|---|
| savouries | 81 meals | Columns: name, detail, main thing (meat / fish / veg / other), main ingredient (chicken, mince…), starch (pasta, rice, mash…, sometimes two, e.g. "noodles, rice"), veggie Y, tomato-based Y, comments, recipe source and link |
| sweets | 6 bakes | Name, detail, comments, link |
| sides | 2 | Same layout |
| recommendations | 3 "to try" | Who recommended it, link |
| 2026 tracker | 66 meals with a count of how often we had each this year | Includes non-meals: "Freezer", "Meal Out / Takeout", "At Friends" |

Recipe sources: about 30 web links (BBC Good Food 15, Tesco 4, Jamie Oliver 3, blogs 4, 4 family Google Docs) and some cookbook page references (Green Roasting Tin, Foolproof Slow Cooker, Blue Dragon kits).

Data problems to tidy up during import:
- The **tracker names don't match the meal names** ("Chilli Con Carne / Burritos", "Roast Veg Red Pesto Pasta", "Kievs"), so they need a one-off mapping.
- Some tracker meals aren't in the list at all: Moussaka, Broccoli Orzo, Tortellini, Lamb Koftas, Carrot & Cheese Tart, All Day Breakfast, Pancakes.
- **Lasagne** (meat) links to the *vegetable* lasagne recipe.
- **Veg Pie** has no veggie Y.
- **Nachos** has starch "?".
- **Quiche** has no main ingredient.
- **Mexican Mince Rice** has its link stored as a formula string rather than a real link.
- **Sesame stir fry** says "tofu* chicken", meaning we swap the tofu for chicken. This is exactly the "our version" feature.

### Recipe import test
I fetched four of the linked pages:
- **BBC Good Food, Jamie Oliver and blogs:** the ingredients, method and servings are published in a standard machine-readable format (schema.org `Recipe`). One click can import them.
- **Tesco Real Food:** blocks automated requests, so those recipes need a paste-the-text fallback.
- **Cookbooks:** typed in once (or copy-pasted from a photo's text).

### GitHub setup (from the quiz repo)
- The quiz repo pushes to `benWallace57/quiz` over the `github.com-personal` SSH alias, with the personal noreply email set in the repo's git config.
- It is served from GitHub Pages.
- This repo would copy that: `benWallace57/food`, Pages deployed automatically by a GitHub Action on every push to `main`.

### Existing apps I looked at
| App | Why not just use it |
|---|---|
| **Mealie / Tandoor** (open source) | Closest match: recipe import from URL, meal plan, shopping list. But they need a server running 24/7, which isn't free unless you have a Raspberry Pi or home server. **If you do, Mealie covers maybe 70% of this and is worth trying first.** |
| **Paprika, AnyList, Plan to Eat** | Good, but paid. They don't keep "original vs our version" side by side, don't support free-text day plans like "Mum & Dad cook", and you can't change them. |
| **Grocy** | Pantry/stock tracking. Too heavy, and also needs a server. |

The ideas worth taking from these:
- Import from a URL using the schema.org Recipe data.
- Merge ingredients across meals (2 onions + 1 onion = 3 onions).
- Remember which aisle each ingredient lives in once you've told it.
- Have a "staples" list.

## 2. Recommended approach

**A Progressive Web App (PWA)**: a website that installs to the home screen and behaves like an app, with no app store.

| Concern | Choice | Why |
|---|---|---|
| Runs on mobile | PWA, "Add to Home Screen" on iPhone or Android | Native apps cost $99/yr on iPhone or need sideloading. A PWA is free and has no store review. |
| Auto-update on push | GitHub Action builds and deploys to GitHub Pages on every push to `main` | Same as the quiz repo. The phone picks up the new version next time the app opens. |
| Free to run | GitHub Pages (free) + **Firebase Firestore** on the free Spark plan (no card needed) | The free limits (1 GB stored, 50k reads and 20k writes a day) are far beyond what two people planning meals will use. |
| Save / store / return data, shared between both phones | Firestore, with Google sign-in limited to our two accounts by security rules. It works offline in the shop and syncs when back on signal. | Both phones see the same plan and list live. Ticking things off in the shop on one phone shows on the other. |
| Tech | Vite + React + TypeScript | A real build step is worth it at this size, unlike the quiz's single HTML files. |
| Importing a recipe from a link | Phase 1: a local Python script imports all the existing links in one go. Later: a free Cloudflare Worker, so pasting a link in the app imports it. | Browsers can't fetch other sites' pages directly (CORS), so a small helper is needed for in-app import. |

Alternatives I rejected:
- **Supabase:** pauses free projects after 7 days without use, e.g. while on holiday.
- **The GitHub repo itself as the database:** a free Pages repo must be public, so the shopping lists would be public, and two phones editing at once would conflict.
- **Phone-only storage:** no sharing between phones, and iPhone can clear it.

Note: the repo and the site address will be public (free GitHub Pages requires it). The **data** isn't in the repo; it's in Firestore behind sign-in.

## 3. How it works

### Meal library
- Every meal from the spreadsheet, with filters:
  - veggie / not
  - meat / fish / veg / other
  - starch (pasta, rice, potato/mash/chips, noodles, bread/wraps, …)
  - tomato-based
  - main ingredient
  - has a recipe
  - sweets / sides / to try
- Plus filters the spreadsheet can't do: **"not had in a while"** and **"most / least often"**, based on cooked history (this replaces the yearly tracker sheet).
- Search by name.

### Week planner (the paper sheet)
- Pick a date range; it doesn't have to be Mon–Sun (your example ran Wed–Sun).
- Each day has **one dinner slot and a notes line**.
  - **Dinner** holds one of:
    - a meal from the library, with portions (default 2; set 1 when one of us is out)
    - **leftovers of** an earlier dinner. Picking this bumps the earlier meal's portions (2 → 4) so the shopping list buys enough. Also works for "leftovers made into something" (Gammon → Gammon risotto).
    - one-tap **Freezer**, **Takeout / meal out**, **At friends**
    - free text ("Mum & Dad cook", "Christmas Day with parents")
  - **Notes** is free text for breakfast, lunch and anything else ("Fun breakfast – 4 pain au choc", "Lunch – soup").
- Anything in the notes that needs buying goes on the shopping list as your own items.
- A **balance strip** for the week, e.g. "3 veggie / 2 meat · pasta ×3, rice ×1, potato ×1", to help keep the mix.
- **Our typical week**, which a later "suggest a week" button can follow:

  | Day | Dinner |
  |---|---|
  | 1 | Meat meal A (cook 4) |
  | 2 | Veggie meal (cook 4) |
  | 3 | Leftovers A |
  | 4 | Meat meal B (cook 4) |
  | 5 | Leftovers veggie |
  | 6 | Leftovers B |
  | 7 | Freezer / takeout |

  So typically 3 cooks a week, each making 4 portions.
- When the week's over, mark what we actually cooked; this feeds the history.

### Recipes: the original and our version
Each meal can have:
- **Original:** the imported recipe (ingredients, method, servings, source link). Kept read-only as a reference.
- **Our version:** starts as a copy and is ours to edit. Swap ingredients, change quantities, add notes ("fresh lemongrass better than dried").
- The app shows what differs: "~~tofu~~ → chicken", "~~yogurt + grill~~ → mozzarella + oven".

Ingredients are stored as structured lines (quantity, unit, name, note) so they can be scaled and merged. The import does this splitting automatically, and you can fix any line it gets wrong.

### Shopping list: three different "removals"
1. **Substitution (permanent):** edit *our version* of the recipe. It changes every future week.
2. **"Already got it" (this week only):** when building the list, tap to strike out things in the cupboard. The recipe doesn't change. Staples (oil, salt, spices) can start struck out by default.
3. **"In the trolley" (in the shop):** tick off as you go. This syncs live to the other phone.

How the list is built:
- It's generated from the week's planned meals, scaled to servings and merged across meals: "Onions 3 (Chilli, Dahl)".
- **Add your own items** with a quantity and note: "Pain au choc ×4", "1 orange for Ben, if D&H don't have spare", "Aloe vera Vaseline tin".
- **Ordered by aisle:** I draft a typical **Morrisons** layout and you reorder it once in store. Each item remembers its aisle after the first time you assign it.
- **Planning and shopping happen on different screens.** "Already got it" is used at home, "in the trolley" in the shop.

## 4. Build phases
Each phase is usable on its own.

0. **Phone app test (now)**
   - `benWallace57/food` repo with a Pages deploy Action.
   - A placeholder app you install on both Androids. Push a change and watch the "new version ready" banner appear.
   - This proves the free, auto-updating process before any features. It's written up for reuse in [docs/phone-app-deploy.md](docs/phone-app-deploy.md), including the GitHub and Firebase free limits.
1. **Library**
   - You create a Firebase project (needs your Google account; I'll give exact clicks) and paste me the web config.
   - Google sign-in for both of you.
   - Import script: spreadsheet → tidy JSON (with the fixes in [BACKLOG.md](BACKLOG.md)) → Firestore.
   - Meal list with filters and search.
2. **Week planner**: days, slots, free text, leftovers, balance strip, mark-as-cooked history.
3. **Recipes**
   - Bulk-import the ~25 importable links.
   - Original vs our version, with editing and the differences shown.
   - Paste-text fallback for Tesco, cookbooks and Google Docs.
4. **Shopping list**: generation, merging, scaling, own items, aisle order, "already got it" and "in the trolley", staples.
5. **Nice-to-haves**
   - In-app "import from link" (Cloudflare Worker).
   - Suggest a balanced week.
   - Share the list as text (WhatsApp).
   - Sweets / sides / to-try sections.
   - Copy last week's plan.

## 5. Decisions (28 Dec 2026)

1. **Sharing:** live between both phones → Firebase + Google sign-in for both accounts.
2. **Shop:** in store, mostly **Morrisons** → one saved aisle order.
3. **Week layout:** dinner only, plus a notes line per day.
4. **Spreadsheet:** import once; the app becomes home for meals and the yearly tracker, with a "download as spreadsheet" backup. `Meals.xlsx` stays local and is git-ignored (the repo is public).
5. **Phones:** both Android → install via Chrome. iPhone quirks are ignored for now.
6. **Portions:**
   - 2 by default; 1 when one of us is out.
   - Usually cook 4 so there are leftovers. "Leftovers" slots bump the original meal's portions.
   - Weeks often end with a freezer meal or takeout.
7. **Staples:** oil, salt, pepper, dried herbs and spices, stock cubes start struck out. Editable.
8. **Family recipes:** on paper. Ben will photograph them, tracked in [BACKLOG.md](BACKLOG.md). Recipe photos are for me to transcribe; they won't be stored in the app, because Firebase's free plan has no file storage.
9. **Location:** `benWallace57/food`, public; the folder stays in WSL (`~/food`) for now.
10. **Mealie:** not now. Ben has a Raspberry Pi and may do IoT projects later; ideas go in the backlog.

Data questions and recipes to send are collected in [BACKLOG.md](BACKLOG.md).
