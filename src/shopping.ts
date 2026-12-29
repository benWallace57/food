import { guessAisle } from './aisles'
import type { Dinner, Plan } from './plans'
import type { RecipeDoc } from './recipes'

export interface Item {
  key: string // normalised name + unit class; identifies the line within a list
  norm: string // normalised name; remembers aisle / staple choices across weeks
  name: string
  qty: number | null
  unit: string
  meals: string[]
  guessedAisle: string
  extraId?: string // set for our own items
}

const DROP = new Set([
  'large', 'small', 'medium', 'fresh', 'finely', 'roughly', 'chopped', 'sliced', 'diced', 'ripe', 'good', 'quality',
  'extra', 'virgin', 'boneless', 'skinless', 'whole', 'heaped', 'level', 'big', 'little', 'normal', 'the', 'of', 'a',
  'grated', 'crushed', 'halved', 'quartered', 'peeled', 'trimmed', 'torn', 'picked', 'juiced', 'zested', 'melted',
  'divided', 'bashed', 'minced', 'shredded', 'roughly', 'thinly', 'freshly', 'mixed-colour',
])
const STOP = new Set(['cut', 'plus', 'to', 'for', 'with', 'such', 'if', 'or', 'and'])

function singular(w: string) {
  if (w.endsWith('oes')) return w.slice(0, -2)
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y'
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && w.length > 3) return w.slice(0, -1)
  return w
}

export function normName(name: string): string {
  let words = name.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w && !DROP.has(w))
  const stop = words.findIndex((w, i) => i > 0 && STOP.has(w))
  if (stop > 0 && words[stop] !== 'or' && words[stop] !== 'and') words = words.slice(0, stop)
  if (words.length) words[words.length - 1] = singular(words[words.length - 1])
  return words.join(' ')
}

/** "x 400g cans chopped tomatoes" / "small bunch coriander" → the container becomes the unit. */
function splitContainer(qty: number | null, unit: string, name: string): [number | null, string, string] {
  const m = name.trim().match(/^(?:x\s*)?(?:\d+\s*g\s*)?(?:small |large |big |little )?(cans?|tins?|packs?|packets?|bunch|handful|pouch|splash|knob|pinch)\b\s*(?:of\s+)?(.*)$/i)
  if (!m || !m[2] || unit) return [qty, unit, name]
  const w = m[1].toLowerCase()
  const u = /^(can|tin)/.test(w) ? 'tin' : /^pack/.test(w) ? 'pack' : w
  return [qty ?? 1, u, m[2]]
}

/** g and kg add together; ml and l add together; everything else stays as written. */
function unitClass(qty: number | null, unit: string): [number | null, string] {
  if (qty === null) return [null, unit]
  if (unit === 'kg') return [qty * 1000, 'g']
  if (unit === 'l') return [qty * 1000, 'ml']
  return [qty, unit]
}

export function buildItems(
  plan: Plan,
  totals: Record<string, { own: number; left: number }>,
  recipes: Record<string, RecipeDoc>,
) {
  const acc = new Map<string, Item>()
  const missing: string[] = []
  for (const date of plan.dates) {
    const dn = plan.days[date]?.dinner as Dinner | null
    if (dn?.type !== 'meal') continue
    const t = totals[date]
    const portions = t.own + t.left
    const rec = recipes[dn.mealId]
    const body = rec?.ours ?? rec?.original
    if (!body || body.ingredients.length === 0) {
      missing.push(dn.name)
      continue
    }
    const factor = portions / (body.servings || portions)
    for (const ing of body.ingredients) {
      const [rq, ru, rname] = splitContainer(ing.qty, ing.unit, ing.name)
      const norm = normName(rname)
      if (!norm) continue
      const [q, unit] = unitClass(rq === null ? null : rq * factor, ru)
      const key = `${norm}|${unit}`
      const have = acc.get(key)
      if (have) {
        if (q !== null) have.qty = (have.qty ?? 0) + q
        if (!have.meals.includes(dn.name)) have.meals.push(dn.name)
      } else {
        acc.set(key, { key, norm, name: rname.trim(), qty: q, unit, meals: [dn.name], guessedAisle: guessAisle(rname, unit) })
      }
    }
  }
  return { items: [...acc.values()], missing: [...new Set(missing)] }
}

export function extraItem(id: string, text: string): Item {
  const norm = normName(text) || text.toLowerCase()
  return { key: `x:${id}`, norm, name: text, qty: null, unit: '', meals: [], guessedAisle: guessAisle(text), extraId: id }
}

const COUNTED = new Set(['', 'tin', 'clove', 'pack', 'bunch', 'jar', 'bag', 'slice', 'stick', 'sprig', 'handful', 'pouch', 'splash', 'knob', 'pinch', 'head', 'pot'])

/** What to show for the amount: whole numbers for things you can't half-buy, kg/l for big amounts. */
export function amountText(item: Item): string {
  if (item.qty === null) return ''
  let q = item.qty
  let unit = item.unit
  if (unit === 'g' && q >= 1000) { q /= 1000; unit = 'kg' }
  else if (unit === 'ml' && q >= 1000) { q /= 1000; unit = 'l' }
  else if (COUNTED.has(unit)) q = Math.ceil(q - 1e-6)
  else if (unit === 'g' || unit === 'ml') q = Math.ceil(q / 5) * 5
  const n = Math.round(q * 100) / 100
  const frac = n - Math.floor(n)
  const sym = frac === 0.5 ? '½' : frac === 0.25 ? '¼' : frac === 0.75 ? '¾' : ''
  const txt = sym ? `${Math.floor(n) || ''}${sym}` : String(n)
  return unit ? `${txt} ${unit}` : txt
}

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
