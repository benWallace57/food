import { collection, deleteDoc, deleteField, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { db } from './firebase'

export interface Ingredient {
  qty: number | null
  unit: string
  name: string
  note: string
}

export interface RecipeBody {
  servings: number | null
  ingredients: Ingredient[]
  steps: string[]
  notes?: string
}

export interface RecipeDoc {
  /** As imported (read-only reference). Null when we typed the recipe ourselves. */
  original: (RecipeBody & { source: string | null; url: string | null; text?: string }) | null
  /** Our edited version. Null until we make one. */
  ours: RecipeBody | null
  /** Why this recipe needs checking (set when Claude added or interpreted it). */
  unconfirmed?: string
}

export const recipesCol = collection(db, 'recipes')

/** undefined = loading, null = no recipe saved yet. */
export function useRecipe(mealId: string) {
  const [recipe, setRecipe] = useState<RecipeDoc | null | undefined>(undefined)
  useEffect(
    () => onSnapshot(doc(recipesCol, mealId), (s) => setRecipe(s.exists() ? (s.data() as RecipeDoc) : null)),
    [mealId],
  )
  return recipe
}

export const confirmRecipe = (mealId: string) => updateDoc(doc(recipesCol, mealId), { unconfirmed: deleteField() })

/** meal id -> reason, for recipes still waiting to be confirmed. */
export function useFlaggedRecipes() {
  const [flagged, setFlagged] = useState<Record<string, string>>({})
  useEffect(
    () =>
      onSnapshot(query(recipesCol, where('unconfirmed', '!=', null)), (s) =>
        setFlagged(Object.fromEntries(s.docs.map((d) => [d.id, String(d.data().unconfirmed)]))),
      ),
    [],
  )
  return flagged
}

const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

export const saveOurs = (mealId: string, ours: RecipeBody) =>
  setDoc(doc(recipesCol, mealId), { ours: clean(ours) }, { merge: true })

export async function resetOurs(mealId: string, hasOriginal: boolean) {
  if (hasOriginal) await updateDoc(doc(recipesCol, mealId), { ours: null })
  else await deleteDoc(doc(recipesCol, mealId))
}

// ---- reading ingredient text ----
const UNITS: Record<string, string> = {
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', ml: 'ml', l: 'l', litre: 'l', litres: 'l',
  tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
  cup: 'cup', cups: 'cup', oz: 'oz', lb: 'lb', lbs: 'lb',
  clove: 'clove', cloves: 'clove', jar: 'jar', jars: 'jar', bag: 'bag', bags: 'bag', head: 'head', pot: 'pot', pinch: 'pinch', handful: 'handful', tin: 'tin', tins: 'tin', can: 'tin', cans: 'tin',
  pack: 'pack', packet: 'pack', slice: 'slice', slices: 'slice', bunch: 'bunch',
}
const VULGAR: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }

function toNumber(tok: string): number | null {
  let total = 0
  for (const part of tok.replace(/([½¼¾⅓⅔⅛])/g, ' $1 ').trim().split(/\s+/)) {
    if (part in VULGAR) total += VULGAR[part]
    else if (part.includes('/')) {
      const [a, b] = part.split('/').map(Number)
      if (!b) return null
      total += a / b
    } else if (!Number.isNaN(Number(part))) total += Number(part)
    else return null
  }
  return total
}

/** "2 tbsp olive oil, to serve" → { qty: 2, unit: 'tbsp', name: 'olive oil', note: 'to serve' } */
export function parseIngredient(line: string): Ingredient {
  let rest = line.replace(/\s+/g, ' ').trim()
  let qty: number | null = null
  let unit = ''
  const m = rest.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?\s*[½¼¾⅓⅔⅛]|\d+(?:\.\d+)?|[½¼¾⅓⅔⅛])(?:\s*(?:-|–|to)\s*(?:\d+(?:\.\d+)?|[½¼¾⅓⅔⅛]))?\s*/)
  if (m) {
    qty = toNumber(m[1])
    if (qty !== null) {
      rest = rest.slice(m[0].length).replace(/^x\s*(?:\d+(?:\.\d+)?\s*(?:g|kg|ml|l)\b\s*)?/i, '')
      const u = rest.match(/^([A-Za-z]+)\b\.?\s*(?:of\s+)?/)
      if (u && UNITS[u[1].toLowerCase()]) {
        unit = UNITS[u[1].toLowerCase()]
        rest = rest.slice(u[0].length)
      }
    } else rest = line.trim()
  }
  let note = ''
  const comma = rest.indexOf(',')
  if (comma >= 0) {
    note = rest.slice(comma + 1).trim()
    rest = rest.slice(0, comma)
  }
  const paren = rest.match(/\(([^)]*)\)/)
  if (paren) {
    note = [paren[1], note].filter(Boolean).join('; ')
    rest = rest.replace(paren[0], '')
  }
  return { qty, unit, name: rest.replace(/\s+/g, ' ').trim().replace(/\.$/, ''), note }
}

// ---- showing ----
export function fmtQty(n: number | null): string {
  if (n === null) return ''
  const whole = Math.floor(n + 1e-9)
  const frac = n - whole
  const f = [[0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']].find(([v]) => Math.abs(frac - (v as number)) < 0.02)
  if (Math.abs(frac) < 0.02) return String(whole)
  if (f) return (whole ? String(whole) : '') + f[1]
  return String(Math.round(n * 100) / 100)
}

export const ingredientText = (i: Ingredient) =>
  [fmtQty(i.qty), i.unit, i.name].filter(Boolean).join(' ') + (i.note ? `, ${i.note}` : '')

const key = (i: Ingredient) => i.name.toLowerCase().trim()

/** What we changed compared with the original recipe. */
export function diffRecipes(orig: RecipeBody, ours: RecipeBody) {
  const o = new Map(orig.ingredients.map((i) => [key(i), i]))
  const u = new Map(ours.ingredients.map((i) => [key(i), i]))
  const removed = orig.ingredients.filter((i) => !u.has(key(i)))
  const added = ours.ingredients.filter((i) => !o.has(key(i)))
  const changed = ours.ingredients.filter((i) => {
    const b = o.get(key(i))
    return b && (b.qty !== i.qty || b.unit !== i.unit)
  }).map((i) => ({ from: o.get(key(i))!, to: i }))
  return { removed, added, changed }
}

/** Every saved recipe, keyed by meal id (used to build the shopping list). */
export function useRecipes() {
  const [recipes, setRecipes] = useState<Record<string, RecipeDoc>>({})
  useEffect(
    () => onSnapshot(recipesCol, (s) => setRecipes(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as RecipeDoc])))),
    [],
  )
  return recipes
}
