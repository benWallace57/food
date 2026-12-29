import { FieldPath, collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { db } from './firebase'
import type { Meal } from './types'

export type Dinner =
  | { type: 'meal'; mealId: string; name: string; portions: number }
  | { type: 'leftovers'; fromDate: string; portions: number; label?: string }
  | { type: 'freezer' | 'takeout' | 'friends' }
  | { type: 'text'; text: string }

export interface Day {
  dinner: Dinner | null
  notes: string
}

export interface Plan {
  id: string // the start date, yyyy-mm-dd
  dates: string[]
  days: Record<string, Day>
}

export const DEFAULT_PORTIONS = 2
const plansCol = collection(db, 'plans')

export function usePlans() {
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [error, setError] = useState('')
  useEffect(
    () =>
      onSnapshot(
        plansCol,
        (snap) => setPlans(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Plan)),
        (e) => setError(e.code),
      ),
    [],
  )
  return { plans, error }
}

// ---- dates (local time, as yyyy-mm-dd strings) ----
const pad = (n: number) => String(n).padStart(2, '0')
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const fmtDay = (s: string) =>
  fromISO(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

// ---- writes ----
/** `taken` = ids that already exist, so a new plan never overwrites an old one with the same first day. */
export async function createPlan(start: string, nights: number, taken: string[] = []) {
  const dates: string[] = []
  const days: Record<string, Day> = {}
  const d = fromISO(start)
  for (let i = 0; i < nights; i++) {
    const iso = toISO(d)
    dates.push(iso)
    days[iso] = { dinner: null, notes: '' }
    d.setDate(d.getDate() + 1)
  }
  let id = start
  for (let n = 2; taken.includes(id); n++) id = `${start}-${n}`
  await setDoc(doc(plansCol, id), { dates, days })
  return id
}

const field = (date: string, ...rest: string[]) => new FieldPath('days', date, ...rest)

export const setDinner = (planId: string, date: string, dinner: Dinner | null) =>
  updateDoc(doc(plansCol, planId), field(date, 'dinner'), dinner)

export const setPortions = (planId: string, date: string, portions: number) =>
  updateDoc(doc(plansCol, planId), field(date, 'dinner', 'portions'), portions)

export const setNotes = (planId: string, date: string, notes: string) =>
  updateDoc(doc(plansCol, planId), field(date, 'notes'), notes)

export const deletePlan = (planId: string) => deleteDoc(doc(plansCol, planId))

// ---- derived ----

/** For each meal night: portions for that night, and portions that later nights eat as leftovers. */
export function cookTotals(plan: Plan) {
  const out: Record<string, { own: number; left: number }> = {}
  for (const date of plan.dates) {
    const dn = plan.days[date]?.dinner
    if (dn?.type === 'meal') out[date] = { own: dn.portions, left: 0 }
  }
  for (const date of plan.dates) {
    const dn = plan.days[date]?.dinner
    if (dn?.type === 'leftovers' && out[dn.fromDate]) out[dn.fromDate].left += dn.portions
  }
  return out
}

/** The meal behind a night: the meal itself, or the meal the leftovers came from. */
export function mealForNight(plan: Plan, date: string, byId: Map<string, Meal>): Meal | null {
  const dn = plan.days[date]?.dinner
  if (dn?.type === 'meal') return byId.get(dn.mealId) ?? null
  if (dn?.type === 'leftovers') {
    const src = plan.days[dn.fromDate]?.dinner
    if (src?.type === 'meal') return byId.get(src.mealId) ?? null
  }
  return null
}

export function balance(plan: Plan, byId: Map<string, Meal>) {
  const nights: Record<string, number> = {}
  const starch: Record<string, number> = {}
  let cooks = 0
  let leftovers = 0
  let empty = 0
  const add = (o: Record<string, number>, k: string) => (o[k] = (o[k] ?? 0) + 1)
  for (const date of plan.dates) {
    const dn = plan.days[date]?.dinner
    if (!dn) { empty++; continue }
    if (dn.type === 'meal') cooks++
    if (dn.type === 'leftovers') leftovers++
    if (dn.type === 'freezer') add(nights, 'freezer')
    else if (dn.type === 'takeout') add(nights, 'takeout')
    else if (dn.type === 'friends') add(nights, 'at friends')
    else if (dn.type === 'text') add(nights, 'other plans')
    else {
      const m = mealForNight(plan, date, byId)
      if (!m) continue
      add(nights, m.veggie ? 'veggie' : (m.protein ?? 'other'))
      m.starchGroups.forEach((g) => add(starch, g))
    }
  }
  return { nights, starch, cooks, leftovers, empty }
}

/** Times each meal has been cooked: planned meal nights that are today or earlier (added to the old 2026 tracker counts). */
export function cookedCounts(plans: Plan[]) {
  const today = toISO(new Date())
  const out: Record<string, number> = {}
  for (const p of plans)
    for (const date of p.dates) {
      const dn = p.days[date]?.dinner
      if (date <= today && dn?.type === 'meal') out[dn.mealId] = (out[dn.mealId] ?? 0) + 1
    }
  return out
}
