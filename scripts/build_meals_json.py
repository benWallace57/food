"""Turn Meals.xlsx into data/private/meals.json (git-ignored; the repo is public).

Applies the default answers from BACKLOG.md and prints everything it had to guess,
so the guesses can be reviewed. Run: python3 scripts/build_meals_json.py
"""
import json
import re
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
wb = openpyxl.load_workbook(ROOT / "Meals.xlsx")

STARCH_GROUPS = {
    "pasta": {"pasta", "orzo", "gnocchi"},
    "rice": {"rice", "brown rice", "risotto rice"},
    "potato": {"potato", "mash", "chips", "sweet potato"},
    "noodles": {"noodles", "udon noodles"},
    "bread & wraps": {"bread", "wraps", "pizza", "naan", "tortilla chips"},
    "grains": {"cous cous", "grains"},
    "pastry": {"pastry"},
}


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def clean(v):
    return v.strip() if isinstance(v, str) and v.strip() else None


def link_of(cell):
    if cell.hyperlink and cell.hyperlink.target:
        return cell.hyperlink.target
    m = re.match(r'=hyperlink\("([^"]+)"', str(cell.value or ""), re.I)
    return m.group(1) if m else None


def source_of(cell):
    v = clean(cell.value)
    m = re.match(r'=hyperlink\("[^"]+",\s*"([^"]+)"\)', v or "", re.I)
    return m.group(1) if m else v


def groups(starches):
    out = []
    for s in starches:
        g = next((g for g, members in STARCH_GROUPS.items() if s in members), "other")
        if g not in out:
            out.append(g)
    return out


guesses, meals = [], {}
flags = {}  # meal id -> reasons Claude changed or guessed something (shown amber until confirmed)


def flag(meal_id, reason):
    flags.setdefault(meal_id, []).append(reason)


# --- savouries ---
ws = wb["savouries"]
for row in ws.iter_rows(min_row=2):
    name = clean(row[0].value)
    if not name:
        continue
    starches = [x.strip().lower() for x in (clean(row[4].value) or "").split(",") if x.strip()]
    m = dict(
        id=slug(name), name=name, kind="savoury", detail=clean(row[1].value),
        protein=clean(row[2].value), main=clean(row[3].value), starches=starches,
        veggie=clean(row[5].value) == "Y", tomato=clean(row[6].value) == "Y",
        comments=clean(row[7].value), recipeSource=source_of(row[8]), recipeUrl=link_of(row[8]),
        count2026=0, needsDetails=False,
    )
    meals[m["id"]] = m

# --- defaults for ambiguous entries (BACKLOG.md "Data questions") ---
def fix(name, why, **changes):
    m = meals[slug(name)]
    m.update(changes)
    flag(slug(name), why[0].upper() + why[1:] + " (a guess).")
    guesses.append(f"{name}: {why}")

flag("lasagne", "Removed the recipe link: it pointed at the vegetable lasagne recipe.")
meals[slug("Lasagne")]["recipeUrl"] = None
meals[slug("Lasagne")]["recipeSource"] = None
guesses.append("Lasagne: removed the link (it was the vegetable lasagne recipe)")
flag("veg-lasagne", "Given the BBC vegetable lasagne link (it was on the Lasagne row).")
meals[slug("Veg Lasagne")]["recipeUrl"] = "https://www.bbcgoodfood.com/recipes/easy-vegetable-lasagne"
meals[slug("Veg Lasagne")]["recipeSource"] = "BBC Good Food"
guesses.append("Veg Lasagne: given the BBC vegetable lasagne link")
fix("Veg Pie", "marked veggie", veggie=True)
fix("Nachos", "starch set to tortilla chips", starches=["tortilla chips"])
fix("Quiche", "main ingredient set to egg", main="egg")
fix("Potato & meat traybake", "main sausage/chicken, starch potato", main="sausage / chicken", starches=["potato"])
fix("Vegetable Soup", "starch set to bread", starches=["bread"])
flag("mexican-mince-rice", "Recipe link was stored as a formula in the spreadsheet; I read the address out of it.")
for m in meals.values():
    m["starchGroups"] = groups(m["starches"])

# --- tracker ---
TRACKER_MAP = {
    "Chilli Con Carne / Burritos": "Chilli Con Carne",
    "Roast Veg Red Pesto Pasta": "Red Pesto Veg",
    "Green Pesto Pasta": "Green Pesto Veg",
    "Veg Risotto": "Courgette & Pea Risotto",
    "Chicken / Bacon / Gammon Risotto": "Bacon & Pea Risotto",
    "Cauliflower & Chickpea Curry": "Slow Cooker Korma",
    "Spinach & Cauliflower Korma Curry": "Slow Cooker Korma",
    "Bacon / Chicken Stir Fry": "Chicken Stir Fry",
    "Chimchurri Potato Sausage / Chicken": "Potato & meat traybake",
    "Fish / Fishcakes & Chips": "Fish & Chips",
    "Chicken / Sausage Pasta Bake": "Sausage Pasta Bake",
    "Chicken Udon Noodles": "Sesame stir fry",
    "Mexican Beef Rice": "Mexican Mince Rice",
    "Kievs": "Chicken Kievs",
    "Halloumi Pineapple Burgers": "Spiced Halloumi Burger",
    "Salmon Noodle Bowl": "Salmon & Avo Noodles",
    "Hummus Veg Flatbread": "Roasted Veg Flatbread",
    "Thai Green Curry": "Veggie Thai Green Curry",
    "Roast Chicken": "Roast Dinner",
    "Quiche & Pots & Veg": "Quiche",
    "Sausasage Red Pesto Pasta": "Red Pesto Sausage Pasta",
    "Spaghetti Bolognese": "Spaghetti Bogolganse",
    "Veg Dahl": "Slow Cooker Veg Dahl",
    "Pork Paprikash": "Slow Cooker Pork Paprikash",
    "Veg Enchiladas": "Veggie Enchiladas",
    "Sausage & Mash": "Sausages & Mash",
    "Veg Stir Fry": "Veggie Stir Fry",
    "Veg Fajitas": "Veggie Fajitas",
}
SPECIALS = {"Freezer", "Meal Out / Takeout", "At Friends"}
by_norm = {norm(m["name"]): m for m in meals.values()}
specials, new_from_tracker = {}, []
for row in wb["2026 tracker"].iter_rows(min_row=2, max_col=2):
    t, n = clean(row[0].value), row[1].value
    if not t or not isinstance(n, (int, float)):
        continue
    if t in SPECIALS:
        specials[t] = int(n)
        continue
    target = TRACKER_MAP.get(t)
    m = meals.get(slug(target)) if target else by_norm.get(norm(t))
    if m is not None and target:
        flag(m["id"], f"Tracker row '{t}' ({int(n)}×) was counted here.")
    if m is None:
        m = dict(id=slug(t), name=t, kind="savoury", detail=None, protein=None, main=None,
                 starches=[], starchGroups=[], veggie=False, tomato=False, comments=None,
                 recipeSource=None, recipeUrl=None, count2026=0, needsDetails=True)
        meals[m["id"]] = m
        new_from_tracker.append(t)
        flag(m["id"], "Added from your 2026 tracker; the details are empty.")
    m["count2026"] += int(n)

# --- sweets, sides, to-try ---
for sheet, kind in (("sweets", "sweet"), ("sides", "side")):
    for row in wb[sheet].iter_rows(min_row=2):
        name = clean(row[0].value)
        if name:
            meals[slug(name)] = dict(
                id=slug(name), name=name, kind=kind, detail=clean(row[1].value), protein=None, main=None,
                starches=[], starchGroups=[], veggie=False, tomato=False, comments=clean(row[2].value),
                recipeSource=source_of(row[3]), recipeUrl=link_of(row[3]), count2026=0, needsDetails=False)
for row in wb["recommendations"].iter_rows(min_row=2):
    name = clean(row[0].value)
    if name:
        meals[slug(name)] = dict(
            id=slug(name), name=name.capitalize() if name.islower() else name, kind="try",
            detail=("Recommended by " + clean(row[1].value)) if clean(row[1].value) else None,
            protein=None, main=None, starches=[], starchGroups=[], veggie=False, tomato=False,
            comments=None, recipeSource=None, recipeUrl=link_of(row[2]), count2026=0, needsDetails=False)

for mid, reasons in flags.items():
    if mid in meals:
        meals[mid]["unconfirmed"] = reasons

out = ROOT / "data" / "private"
out.mkdir(parents=True, exist_ok=True)
(out / "meals.json").write_text(json.dumps(dict(meals=list(meals.values()), specials=specials), indent=1))

kinds = {}
for m in meals.values():
    kinds[m["kind"]] = kinds.get(m["kind"], 0) + 1
(out / "meals-flags.json").write_text(json.dumps(dict(flags={k: v for k, v in flags.items() if k in meals}), indent=1))
print("wrote", out / "meals.json", kinds, "and meals-flags.json:", len(flags), "flagged")
print("\nGuesses applied:"); [print(" -", g) for g in guesses]
print("\nNew meals created from the tracker (need details):"); [print(" -", t) for t in new_from_tracker]
print("\nSpecials:", specials)
print("\nTracker total on meals:", sum(m["count2026"] for m in meals.values()))
print("\nSavouries with no recipe link:", sum(1 for m in meals.values() if m["kind"] == "savoury" and not m["recipeUrl"]))
