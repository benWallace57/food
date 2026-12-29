import { useMemo, useState } from 'react'
import { DEFAULT_AISLES, isDefaultStaple } from './aisles'
import { cookTotals, fmtDay, toISO, usePlans, type Plan } from './plans'
import { useRecipes } from './recipes'
import { addExtra, clearTrolley, removeExtra, setAisleOrder, setFlag, setItemAisle, setStaple, useShopList, useShopSettings } from './shoplist'
import { amountText, buildItems, capital, extraItem, type Item } from './shopping'

type Mode = 'home' | 'store'

function Row({ item, done, guessed, onToggle, onMore, showMeals }: {
  item: Item; done: boolean; guessed: boolean; onToggle: () => void; onMore: () => void; showMeals: boolean
}) {
  const amount = amountText(item)
  return (
    <li className={`shop-row ${done ? 'done' : ''}`}>
      <button className="tick" onClick={onToggle} aria-label={done ? 'untick' : 'tick'}>{done ? '✓' : ''}</button>
      <div className="shop-text" onClick={onToggle}>
        <span>{amount && <strong>{amount} </strong>}{capital(item.name)}</span>
        {showMeals && item.meals.length > 0 && <span className="muted small"> ({item.meals.join(', ')})</span>}
      </div>
      {guessed && <span className="tag chk" title="Claude guessed this aisle. Tap ⋯ to set it.">?</span>}
      <button className="more" onClick={onMore} aria-label="item options">⋯</button>
    </li>
  )
}

export default function Shop() {
  const { plans } = usePlans()
  const recipes = useRecipes()
  const settings = useShopSettings()
  const [selected, setSelected] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('home')
  const [sheet, setSheet] = useState<Item | null>(null)
  const [ordering, setOrdering] = useState(false)
  const [text, setText] = useState('')

  const sorted = useMemo(() => [...(plans ?? [])].sort((a, b) => b.id.localeCompare(a.id)), [plans])
  const today = toISO(new Date())
  const plan: Plan | undefined =
    sorted.find((p) => p.id === selected) ?? sorted.find((p) => p.dates[p.dates.length - 1] >= today) ?? sorted[0]
  const list = useShopList(plan?.id)

  const order = useMemo(() => {
    const own = (settings.aisleOrder ?? []).filter((a) => DEFAULT_AISLES.includes(a))
    return [...own, ...DEFAULT_AISLES.filter((a) => !own.includes(a))]
  }, [settings.aisleOrder])

  const { items, missing } = useMemo(() => {
    if (!plan) return { items: [] as Item[], missing: [] as string[] }
    const built = buildItems(plan, cookTotals(plan), recipes)
    const extras = Object.entries(list.extras ?? {}).map(([id, e]) => extraItem(id, e.text))
    return { items: [...built.items, ...extras], missing: built.missing }
  }, [plan, recipes, list.extras])

  if (plans === null) return <p className="muted">Loading…</p>
  if (!plan) return <p className="muted">Make a plan in the Week tab first.</p>

  const aisleOf = (i: Item) => settings.itemAisles?.[i.norm] ?? i.guessedAisle
  const isGuessed = (i: Item) => !settings.itemAisles?.[i.norm]
  const isStaple = (i: Item) => settings.staples?.[i.norm] ?? isDefaultStaple(i.name)
  const have = (i: Item) => list.have?.[i.key] ?? isStaple(i)

  const groups = order
    .map((aisle) => ({
      aisle,
      items: items.filter((i) => aisleOf(i) === aisle).sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .filter((g) => g.items.length > 0)

  const toBuy = items.filter((i) => !have(i))
  const inTrolley = toBuy.filter((i) => list.trolley?.[i.key]).length
  const notes = plan.dates.filter((d) => plan.days[d]?.notes?.trim())

  const move = (i: number, d: -1 | 1) => {
    const next = [...order]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    setAisleOrder(next)
  }

  return (
    <>
      <div className="bar">
        <select value={plan.id} onChange={(e) => setSelected(e.target.value)}>
          {sorted.map((p) => (
            <option key={p.id} value={p.id}>{fmtDay(p.dates[0])} – {fmtDay(p.dates[p.dates.length - 1])}</option>
          ))}
        </select>
        <div className="seg">
          <button className={mode === 'home' ? 'on' : ''} onClick={() => setMode('home')}>At home</button>
          <button className={mode === 'store' ? 'on' : ''} onClick={() => setMode('store')}>In store</button>
        </div>
      </div>

      {mode === 'home' ? (
        <>
          <p className="muted">Tap what we already have to strike it off. Staples like oil and spices start struck off.</p>
          {missing.length > 0 && (
            <div className="card">
              <strong>No ingredients yet for</strong>
              <p>{missing.join(', ')}</p>
              <p className="muted">Add ingredients in Meals → open the meal → Ingredients &amp; method, or add items below.</p>
            </div>
          )}
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { addExtra(plan.id, text.trim()); setText('') } }}>
            <input className="search" placeholder="Add an item, e.g. Pain au choc ×4" value={text} onChange={(e) => setText(e.target.value)} />
            <button className="primary" type="submit" disabled={!text.trim()}>Add</button>
          </form>
          {notes.length > 0 && (
            <details className="card">
              <summary>From your day notes</summary>
              {notes.map((d) => <p key={d} className="note-line"><strong>{fmtDay(d)}:</strong> {plan.days[d].notes}</p>)}
            </details>
          )}
          {groups.length === 0 && <p className="muted">Nothing on the list yet.</p>}
          {groups.map((g) => (
            <section key={g.aisle}>
              <h3 className="aisle">{g.aisle}</h3>
              <ul className="shop">
                {g.items.map((i) => (
                  <Row key={i.key} item={i} done={have(i)} guessed={isGuessed(i)} showMeals
                    onToggle={() => setFlag(plan.id, 'have', i.key, !have(i))} onMore={() => setSheet(i)} />
                ))}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <>
          <div className="bar">
            <strong>{inTrolley} of {toBuy.length} in the trolley</strong>
            <span>
              <button className="link" onClick={() => setOrdering(true)}>Aisle order</button>{' · '}
              <button className="link" onClick={() => confirm('Untick everything in the trolley?') && clearTrolley(plan.id)}>Clear ticks</button>
            </span>
          </div>
          {groups.map((g) => {
            const buy = g.items.filter((i) => !have(i)).sort((a, b) => Number(!!list.trolley?.[a.key]) - Number(!!list.trolley?.[b.key]) || a.name.localeCompare(b.name))
            if (buy.length === 0) return null
            const left = buy.filter((i) => !list.trolley?.[i.key]).length
            return (
              <section key={g.aisle}>
                <h3 className="aisle">{g.aisle} <span className="muted">{left > 0 ? left : '✓'}</span></h3>
                <ul className="shop">
                  {buy.map((i) => (
                    <Row key={i.key} item={i} done={!!list.trolley?.[i.key]} guessed={isGuessed(i)} showMeals={false}
                      onToggle={() => setFlag(plan.id, 'trolley', i.key, !list.trolley?.[i.key])} onMore={() => setSheet(i)} />
                  ))}
                </ul>
              </section>
            )
          })}
          {toBuy.length === 0 && <p className="muted">Nothing to buy. Check “At home” in case everything is struck off.</p>}
        </>
      )}

      {sheet && (
        <div className="sheet-bg" onClick={() => setSheet(null)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <strong>{capital(sheet.name)}</strong>
            <p className="muted">Which aisle is it in? We'll remember.</p>
            <div className="chips">
              {order.map((a) => (
                <button key={a} className={`chip ${aisleOf(sheet) === a && !isGuessed(sheet) ? 'on' : ''}`} onClick={() => { setItemAisle(sheet.norm, a); setSheet(null) }}>{a}</button>
              ))}
            </div>
            <label className="row">
              <input type="checkbox" checked={isStaple(sheet)} onChange={(e) => setStaple(sheet.norm, e.target.checked)} />
              Always in the cupboard (starts struck off)
            </label>
            <div className="row">
              {sheet.extraId && (
                <button className="link" onClick={() => { removeExtra(plan.id, sheet.extraId!); setSheet(null) }}>Delete this item</button>
              )}
              <button className="link" onClick={() => setSheet(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {ordering && (
        <div className="sheet-bg" onClick={() => setOrdering(false)}>
          <div className="sheet tall" onClick={(e) => e.stopPropagation()}>
            <strong>Aisle order</strong>
            <p className="muted">A draft Morrisons layout. Move aisles to match the order you walk round.</p>
            {order.map((a, i) => (
              <div key={a} className="bar">
                <span>{a}</span>
                <span>
                  <button className="stepper-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label="move up">↑</button>
                  <button className="stepper-btn" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label="move down">↓</button>
                </span>
              </div>
            ))}
            <button className="link" onClick={() => setOrdering(false)}>Done</button>
          </div>
        </div>
      )}
    </>
  )
}
