import { useEffect, useMemo, useRef, useState } from 'react'
import Meals from './Meals'
import {
  DEFAULT_PORTIONS, balance, cookTotals, createPlan, deletePlan, fmtDay, setDinner,
  setNotes, setPortions, fromISO, toISO, usePlans, type Dinner, type Plan,
} from './plans'
import { useMeals } from './useMeals'

const SPECIALS: { type: 'freezer' | 'takeout' | 'friends'; label: string }[] = [
  { type: 'freezer', label: '🧊 Freezer' },
  { type: 'takeout', label: '🥡 Takeout / meal out' },
  { type: 'friends', label: '🏠 At friends' },
]

function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <span className="stepper" onClick={(e) => e.stopPropagation()}>
      <button onClick={() => onChange(Math.max(1, value - 1))} aria-label="fewer portions">−</button>
      <span>{value} {value === 1 ? 'portion' : 'portions'}</span>
      <button onClick={() => onChange(value + 1)} aria-label="more portions">+</button>
    </span>
  )
}

/** Saves when the panel closes (or the field loses focus), so notes are never lost. */
function NotesField({ initial, onSave }: { initial: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(initial)
  const latest = useRef(v)
  const saved = useRef(initial)
  latest.current = v
  const save = () => {
    if (latest.current !== saved.current) {
      saved.current = latest.current
      onSave(latest.current)
    }
  }
  useEffect(() => save, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <textarea
      className="notes"
      rows={3}
      placeholder="Breakfast, lunch, other plans…"
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={save}
    />
  )
}

function BigStepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="big-stepper">
      <span className="muted">{label}</span>
      <div className="big-row">
        <button onClick={onMinus} aria-label={`${label} minus 1`}>−</button>
        <span className="big-value">{value}</span>
        <button onClick={onPlus} aria-label={`${label} plus 1`}>+</button>
      </div>
    </div>
  )
}

function NewPlan({ onCreate, onCancel, taken }: { onCreate: (id: string) => void; onCancel?: () => void; taken: string[] }) {
  const today = toISO(new Date())
  const [start, setStart] = useState(today)
  const [nights, setNights] = useState(7)
  const shift = (n: number) => {
    const d = fromISO(start)
    d.setDate(d.getDate() + n)
    setStart(toISO(d))
  }
  return (
    <div className="new-plan">
      <h2>New plan</h2>
      <BigStepper
        label="First day"
        value={start === today ? `Today · ${fmtDay(start)}` : fmtDay(start)}
        onMinus={() => shift(-1)}
        onPlus={() => shift(1)}
      />
      <BigStepper
        label="Days"
        value={String(nights)}
        onMinus={() => setNights(Math.max(1, nights - 1))}
        onPlus={() => setNights(Math.min(14, nights + 1))}
      />
      <button className="primary big" onClick={async () => onCreate(await createPlan(start, nights, taken))}>Create plan</button>
      {onCancel && <button className="link" onClick={onCancel}>Cancel</button>}
    </div>
  )
}

export default function Week() {
  const { plans, error } = usePlans()
  const { meals } = useMeals()
  const [selected, setSelected] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<string | null>(null) // date being edited
  const [picking, setPicking] = useState<string | null>(null) // date choosing a meal for
  const [freeText, setFreeText] = useState('')

  const byId = useMemo(() => new Map((meals ?? []).map((m) => [m.id, m])), [meals])

  if (error) return <p className="error">Can't load plans: {error}</p>
  if (plans === null) return <p className="muted">Loading…</p>

  const sorted = [...plans].sort((a, b) => b.id.localeCompare(a.id))
  const today = toISO(new Date())
  const plan: Plan | undefined =
    sorted.find((p) => p.id === selected) ?? sorted.find((p) => p.dates[p.dates.length - 1] >= today) ?? sorted[0]

  if (creating || !plan) {
    return (
      <NewPlan
        taken={sorted.map((p) => p.id)}
        onCreate={(id) => { setSelected(id); setCreating(false) }}
        onCancel={plan ? () => setCreating(false) : undefined}
      />
    )
  }

  if (picking) {
    return (
      <>
        <div className="bar">
          <strong>Dinner for {fmtDay(picking)}</strong>
          <button className="link" onClick={() => setPicking(null)}>Cancel</button>
        </div>
        <Meals
          onPick={(m) => {
            setDinner(plan.id, picking, { type: 'meal', mealId: m.id, name: m.name, portions: DEFAULT_PORTIONS })
            setPicking(null)
          }}
        />
      </>
    )
  }

  const totals = cookTotals(plan)
  const bal = balance(plan, byId)
  const label = (d: Dinner | null): string => {
    if (!d) return '＋ Add dinner'
    if (d.type === 'meal') return d.name
    if (d.type === 'leftovers') {
      const src = plan.days[d.fromDate]?.dinner
      const from = src?.type === 'meal' ? src.name : '(meal removed)'
      return d.label ? `Leftovers → ${d.label}` : `Leftovers: ${from}`
    }
    if (d.type === 'text') return d.text
    return SPECIALS.find((s) => s.type === d.type)!.label
  }
  const nightsText = Object.entries(bal.nights).map(([k, n]) => `${n} ${k}`).join(' · ')
  const starchText = Object.entries(bal.starch).map(([k, n]) => `${k} ×${n}`).join(', ')
  const leftoverSources = (date: string) =>
    plan.dates.filter((d) => d < date && plan.days[d]?.dinner?.type === 'meal')

  return (
    <>
      <div className="bar">
        <select value={plan.id} onChange={(e) => setSelected(e.target.value)}>
          {sorted.map((p) => (
            <option key={p.id} value={p.id}>
              {fmtDay(p.dates[0])} – {fmtDay(p.dates[p.dates.length - 1])}
            </option>
          ))}
        </select>
        <button className="link" onClick={() => setCreating(true)}>+ New plan</button>
      </div>

      <div className="card balance">
        <strong>This plan</strong>
        <p>{nightsText || 'Nothing planned yet'}</p>
        {starchText && <p className="muted">Starch: {starchText}</p>}
        <p className="muted">
          {bal.cooks} to cook · {bal.leftovers} leftover {bal.leftovers === 1 ? 'night' : 'nights'}
          {bal.empty > 0 && ` · ${bal.empty} not planned`}
        </p>
      </div>

      <ul className="meals">
        {plan.dates.map((date) => {
          const day = plan.days[date] ?? { dinner: null, notes: '' }
          const dn = day.dinner
          const t = totals[date]
          return (
            <li key={date} className="meal day" onClick={() => { setEditing(date); setFreeText('') }}>
              <strong>{fmtDay(date)}</strong>
              <div className={`dinner ${dn ? '' : 'empty'}`}>{label(dn)}</div>
              {dn?.type === 'meal' && (
                <div className="row">
                  <Stepper value={dn.portions} onChange={(n) => setPortions(plan.id, date, n)} />
                  {t && t.left > 0 && <span className="muted">cook {t.own + t.left} ({t.left} for leftovers)</span>}
                </div>
              )}
              {dn?.type === 'leftovers' && (
                <div className="row"><Stepper value={dn.portions} onChange={(n) => setPortions(plan.id, date, n)} /></div>
              )}
              {day.notes && <p className="note-line">📝 {day.notes}</p>}
            </li>
          )
        })}
      </ul>

      <p>
        <button className="link" onClick={() => confirm('Delete this whole plan?') && deletePlan(plan.id)}>Delete this plan</button>
      </p>

      {editing && (
        <div className="sheet-bg" onClick={() => setEditing(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <strong>{fmtDay(editing)}</strong>
            <p className="muted">Notes (breakfast, lunch, other plans)</p>
            <NotesField
              initial={plan.days[editing]?.notes ?? ''}
              onSave={((planId, date) => (v: string) => setNotes(planId, date, v))(plan.id, editing)}
            />
            <p className="muted">Dinner</p>
            <button className="primary wide" onClick={() => { setPicking(editing); setEditing(null) }}>Choose from our meals</button>

            {leftoverSources(editing).length > 0 && (
              <>
                <p className="muted">Leftovers of…</p>
                {leftoverSources(editing).map((d) => {
                  const src = plan.days[d].dinner as Extract<Dinner, { type: 'meal' }>
                  return (
                    <button key={d} className="wide" onClick={() => {
                      setDinner(plan.id, editing, { type: 'leftovers', fromDate: d, portions: DEFAULT_PORTIONS })
                      setEditing(null)
                    }}>
                      {src.name} <span className="muted">({fmtDay(d)})</span>
                    </button>
                  )
                })}
              </>
            )}

            <p className="muted">Or…</p>
            <div className="chips">
              {SPECIALS.map((s) => (
                <button key={s.type} className="chip" onClick={() => { setDinner(plan.id, editing, { type: s.type }); setEditing(null) }}>
                  {s.label}
                </button>
              ))}
            </div>
            <div className="row">
              <input className="search" placeholder="Something else, e.g. Mum & Dad cook" value={freeText} onChange={(e) => setFreeText(e.target.value)} />
              <button className="primary" disabled={!freeText.trim()} onClick={() => {
                setDinner(plan.id, editing, { type: 'text', text: freeText.trim() })
                setEditing(null)
              }}>Save</button>
            </div>
            <div className="row">
              {plan.days[editing]?.dinner && (
                <button className="link" onClick={() => { setDinner(plan.id, editing, null); setEditing(null) }}>Clear dinner</button>
              )}
              <button className="link" onClick={() => setEditing(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
