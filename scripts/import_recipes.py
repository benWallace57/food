"""Fetch the recipe pages linked in data/private/meals.json and save ingredients + method
to data/private/recipes.json (git-ignored). Prints what worked and what needs pasting.

Run: python3 scripts/import_recipes.py
"""
import html
import json
import re
import sys
import time
import urllib.request
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"

UNITS = {
    "g": "g", "gram": "g", "grams": "g", "kg": "kg", "ml": "ml", "l": "l", "litre": "l", "litres": "l",
    "tbsp": "tbsp", "tablespoon": "tbsp", "tablespoons": "tbsp", "tsp": "tsp", "teaspoon": "tsp", "teaspoons": "tsp",
    "cup": "cup", "cups": "cup", "oz": "oz", "ounce": "oz", "ounces": "oz", "lb": "lb", "lbs": "lb", "pound": "lb", "pounds": "lb",
    "clove": "clove", "cloves": "clove", "jar": "jar", "jars": "jar", "bag": "bag", "bags": "bag", "head": "head", "pot": "pot", "pinch": "pinch", "handful": "handful", "tin": "tin", "tins": "tin", "can": "tin", "cans": "tin",
    "pack": "pack", "packet": "pack", "slice": "slice", "slices": "slice", "stick": "stick", "bunch": "bunch", "sprig": "sprig", "sprigs": "sprig",
}
VULGAR = {"½": "1/2", "¼": "1/4", "¾": "3/4", "⅓": "1/3", "⅔": "2/3", "⅛": "1/8"}


UNCONFIRMED = "Ingredients were split into quantity, unit and name automatically from the web page. Check the quantities."


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-GB,en;q=0.9"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read().decode("utf-8", "replace")


def to_number(tok):
    for k, v in VULGAR.items():
        tok = tok.replace(k, " " + v if tok[0] != k else v)
    total = Fraction(0)
    for part in tok.split():
        total += Fraction(part)
    return float(total)


QTY = re.compile(r"^\s*(\d+\s+\d+/\d+|\d+/\d+|\d+(?:\.\d+)?\s*[½¼¾⅓⅔⅛]|\d+(?:\.\d+)?|[½¼¾⅓⅔⅛])(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?|[½¼¾⅓⅔⅛]))?\s*")
ALT = re.compile(r"^/\s*\d+\s*(?:lb|oz|g|kg|ml)\b(?:\s*\d+\s*oz)?\s*", re.I)  # "500g/1lb 2oz"
SIZE = re.compile(r"^x\s*(?:\d+(?:\.\d+)?\s*(?:g|kg|ml|l)\b\s*)?", re.I)  # "2 x 400g tins"


def parse_ingredient(raw):
    text = html.unescape(re.sub(r"<[^>]+>", "", raw)).replace("\xa0", " ").strip()
    qty, unit, rest = None, "", text
    m = QTY.match(text)
    if m:
        try:
            qty = to_number(m.group(1).strip())
            rest = SIZE.sub("", text[m.end():])
        except (ValueError, ZeroDivisionError):
            qty, rest = None, text
        m2 = re.match(r"^([A-Za-z]+)\b\.?\s*(?:of\s+)?", rest)
        if m2 and m2.group(1).lower() in UNITS:
            unit = UNITS[m2.group(1).lower()]
            rest = ALT.sub("", rest[m2.end():])
    note = ""
    if re.match(r"^(skinless|boneless|lean|fresh|large|small|ripe)\s*,", rest):
        rest = rest.replace(",", "", 1)  # "skinless, boneless chicken thighs" is one name
    if "," in rest:
        rest, note = [x.strip() for x in rest.split(",", 1)]
    paren = re.search(r"\(([^)]*)\)", rest)
    if paren:
        note = (paren.group(1) + ("; " + note if note else "")).strip()
        rest = (rest[: paren.start()] + rest[paren.end():]).strip()
    return dict(qty=qty, unit=unit, name=rest.strip(" ."), note=note, raw=text)


def walk(o):
    if isinstance(o, dict):
        t = o.get("@type")
        if "Recipe" in (t if isinstance(t, list) else [t]):
            yield o
        for v in o.values():
            yield from walk(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk(v)


def steps_of(instr):
    out = []
    if isinstance(instr, str):
        return [s.strip() for s in re.split(r"\n+", html.unescape(re.sub(r"<[^>]+>", "\n", instr))) if s.strip()]
    for it in instr or []:
        if isinstance(it, str):
            out.append(html.unescape(it).strip())
        elif isinstance(it, dict):
            if it.get("itemListElement"):
                out += steps_of(it["itemListElement"])
            elif it.get("text"):
                out.append(html.unescape(re.sub(r"<[^>]+>", "", it["text"])).strip())
    return [s for s in out if s]


def servings_of(y):
    if isinstance(y, list):
        y = y[0] if y else None
    m = re.search(r"\d+", str(y or ""))
    return int(m.group()) if m else None


def from_page(url):
    page = fetch(url)
    for block in re.findall(r"<script[^>]*application/ld\+json[^>]*>(.*?)</script>", page, re.S):
        try:
            data = json.loads(block)
        except ValueError:
            continue
        for r in walk(data):
            ings = r.get("recipeIngredient") or []
            if ings:
                return dict(
                    servings=servings_of(r.get("recipeYield")),
                    ingredients=[parse_ingredient(i) for i in ings],
                    steps=steps_of(r.get("recipeInstructions")),
                )
    return None


def from_google_doc(url):
    m = re.search(r"/document/(?:u/\d+/)?d/([\w-]+)", url)
    if not m:
        return None
    text = fetch(f"https://docs.google.com/document/d/{m.group(1)}/export?format=txt")
    if "<html" in text[:200].lower():
        return None
    return dict(servings=None, ingredients=[], steps=[], text=text.strip())


def main():
    meals = json.loads((ROOT / "data/private/meals.json").read_text())["meals"]
    todo = [m for m in meals if m.get("recipeUrl")]
    recipes, failed = {}, []
    for i, m in enumerate(todo, 1):
        url = m["recipeUrl"]
        print(f"[{i}/{len(todo)}] {m['name']}", end=" ... ", flush=True)
        try:
            r = from_google_doc(url) if "docs.google.com" in url else from_page(url)
        except Exception as e:  # noqa: BLE001 - report every failure and carry on
            r, why = None, f"{type(e).__name__}: {e}"[:90]
        else:
            why = "no recipe data found on the page" if r is None else ""
        if r:
            recipes[m["id"]] = dict(source=m.get("recipeSource"), url=url, unconfirmed=UNCONFIRMED, **r)
            print(f"ok ({len(r['ingredients'])} ingredients, {len(r['steps'])} steps{', doc text' if r.get('text') else ''})")
        else:
            failed.append((m["name"], url, why))
            print("FAILED -", why)
        time.sleep(1.5)
    (ROOT / "data/private/recipes.json").write_text(json.dumps(recipes, indent=1))
    print(f"\n{len(recipes)} imported, {len(failed)} failed")
    for n, u, w in failed:
        print(" -", n, "|", u, "|", w)


if __name__ == "__main__":
    main()
