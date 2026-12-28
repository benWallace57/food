import { doc, limit, onSnapshot, query, updateDoc, writeBatch } from 'firebase/firestore'
import { useEffect, useMemo, useState } from 'react'
import { db } from './firebase'
import { cookedCounts, usePlans } from './plans'
import RecipeView from './RecipeView'
import { recipesCol } from './recipes'
import type { Meal, MealKind } from './types'
import { mealsCol, useMeals } from './useMeals'

type View = MealKind | 'fav'

const KINDS: { id: View; label: string }[] = [
  { id: 'fav', label: '★ Favourites' },
  { id: 'savoury', label: 'Dinners' },
  { id: 'sweet', label: 'Sweets' },
  { id: 'side', label: 'Sides' },
  { id: 'try', label: 'To try' },
]
const PROTEINS = ['meat', 'fish', 'veg', 'other'] as const
const STARCHES = ['pasta', 'rice', 'potato', 'noodles', 'bread & wraps', 'grains', 'pastry']

type Sort = 'name' | 'most' | 'least'

/** One-off: load the cleaned-up spreadsheet (data/private/meals.json) into the database. */
function ImportMeals() {
  const [status, setStatus] = useState('')

  async function onFile(file: File) {
    try {
      const { meals } = JSON.parse(await file.text()) as { meals: Meal[] }
      setStatus(`Importing ${meals.length} meals…`)
      const batch = writeBatch(db)
      for (const m of meals) batch.set(doc(mealsCol, m.id), m)
      await batch.commit()
      setStatus('')
    } catch (e) {
      setStatus(`Import failed: ${e instanceof Error ? e.message : e}`)
    }
  }

  return (
    <div className="card">
      <strong>No meals yet</strong>
      <p className="muted">Choose the meals.json file made from the spreadsheet.</p>
      <input type="file" accept=".json,application/json" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {status && <p className="muted">{status}</p>}
    </div>
  )
}

/** Load a recipes file made on the laptop. Imported recipes become the "original"; entries marked `ours` are our own recipes. Never overwrites our edits. */
function ImportRecipes() {
  const [none, setNone] = useState(false)
  const [status, setStatus] = useState('')
  useEffect(() => onSnapshot(query(recipesCol, limit(1)), (s) => setNone(s.empty)), [])

  async function onFile(file: File) {
    try {
      const data = JSON.parse(await file.text()) as Record<string, Record<string, unknown>>
      setStatus('Importing…')
      const batch = writeBatch(db)
      for (const [id, r] of Object.entries(data)) {
        if (r.ours) {
          batch.set(doc(recipesCol, id), { ours: r.ours }, { merge: true })
        } else {
          const { source, url, text, servings, ingredients, steps } = r
          batch.set(doc(recipesCol, id), { original: { source, url, text: text ?? null, servings, ingredients, steps } }, { merge: true })
        }
      }
      await batch.commit()
      setStatus(`Imported ${Object.keys(data).length} recipes.`)
    } catch (e) {
      setStatus(`Import failed: ${e instanceof Error ? e.message : e}`)
    }
  }

  return (
    <details className="card" open={none}>
      <summary>{none ? 'No recipes imported yet' : 'Import a recipes file'}</summary>
      <p className="muted">Choose a recipes .json file made on the laptop.</p>
      <input type="file" accept=".json,application/json" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      {status && <p className="muted">{status}</p>}
    </details>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className={`chip ${on ? 'on' : ''}`} onClick={onClick}>
      {children}
    </button>
  )
}

function MealCard({ m, count, onPick }: { m: Meal; count: number; onPick?: (m: Meal) => void }) {
  const [open, setOpen] = useState(false)
  const [recipeOpen, setRecipeOpen] = useState(false)
  return (
    <li className="meal" onClick={() => setOpen(!open)}>
      <div className="meal-top">
        <div className="meal-head">
        <span className="meal-name">{m.name}</span>
        <span className="tags">
          {m.veggie && <span className="tag veg">veggie</span>}
          {m.protein && m.protein !== 'veg' && <span className="tag">{m.protein}</span>}
          {m.starches.length > 0 && <span className="tag">{m.starches.join(', ')}</span>}
          {m.tomato && <span className="tag tom">tomato</span>}
        </span>
        </div>
        <button
          className="star"
          aria-label={m.favourite ? 'Remove from favourites' : 'Add to favourites'}
          onClick={(e) => { e.stopPropagation(); updateDoc(doc(mealsCol, m.id), { favourite: !m.favourite }) }}
        >
          {m.favourite ? '★' : '☆'}
        </button>
      </div>
      {open && (
        <div className="meal-body">
          {m.detail && <p>{m.detail}</p>}
          {m.main && <p className="muted">Main: {m.main}</p>}
          {m.comments && <p>📝 {m.comments}</p>}
          {count > 0 && <p className="muted">Cooked {count}× in 2026</p>}
          {onPick && (
            <button className="primary" onClick={(e) => { e.stopPropagation(); onPick(m) }}>Choose this</button>
          )}
          {m.needsDetails && <p className="muted">Needs details (added from the tracker).</p>}
          <button className="primary" onClick={(e) => { e.stopPropagation(); setRecipeOpen(true) }}>Ingredients &amp; method</button>
          {recipeOpen && <div onClick={(e) => e.stopPropagation()}><RecipeView meal={m} onClose={() => setRecipeOpen(false)} /></div>}
        </div>
      )}
    </li>
  )
}

export default function Meals({ onPick }: { onPick?: (m: Meal) => void }) {
  const { meals, error } = useMeals()
  const { plans } = usePlans()
  const cooked = useMemo(() => cookedCounts(plans ?? []), [plans])
  const total = (m: Meal) => m.count2026 + (cooked[m.id] ?? 0)
  const [kind, setKind] = useState<View>('savoury')
  const [search, setSearch] = useState('')
  const [veggie, setVeggie] = useState<'any' | 'veggie' | 'notveg'>('any')
  const [protein, setProtein] = useState<string | null>(null)
  const [starch, setStarch] = useState<string | null>(null)
  const [tomato, setTomato] = useState<'any' | 'yes' | 'no'>('any')
  const [recipeOnly, setRecipeOnly] = useState(false)
  const [sort, setSort] = useState<Sort>('name')

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = (meals ?? []).filter(
      (m) =>
        (kind === 'fav' ? m.favourite : m.kind === kind) &&
        (!q || [m.name, m.detail, m.main, m.comments].some((f) => f?.toLowerCase().includes(q))) &&
        (veggie === 'any' || (veggie === 'veggie') === m.veggie) &&
        (!protein || m.protein === protein) &&
        (!starch || m.starchGroups.includes(starch)) &&
        (tomato === 'any' || (tomato === 'yes') === m.tomato) &&
        (!recipeOnly || m.recipeUrl),
    )
    return list.sort((a, b) =>
      sort === 'most' ? total(b) - total(a) || a.name.localeCompare(b.name)
      : sort === 'least' ? total(a) - total(b) || a.name.localeCompare(b.name)
      : a.name.localeCompare(b.name),
    )
  }, [meals, kind, search, veggie, protein, starch, tomato, recipeOnly, sort, cooked])

  if (error) return <p className="error">Can't load meals: {error}</p>
  if (meals === null) return <p className="muted">Loading…</p>
  if (meals.length === 0) return <ImportMeals />

  const isDinner = kind === 'savoury' || kind === 'fav'
  const clear = () => {
    setSearch(''); setVeggie('any'); setProtein(null); setStarch(null); setTomato('any'); setRecipeOnly(false)
  }

  return (
    <>
      <div className="chips">
        {KINDS.map((k) => (
          <Chip key={k.id} on={kind === k.id} onClick={() => setKind(k.id)}>{k.label}</Chip>
        ))}
      </div>
      <input className="search" type="search" placeholder="Search meals…" value={search} onChange={(e) => setSearch(e.target.value)} />

      {isDinner && (
        <>
          <div className="chips">
            <Chip on={veggie === 'veggie'} onClick={() => setVeggie(veggie === 'veggie' ? 'any' : 'veggie')}>Veggie</Chip>
            <Chip on={veggie === 'notveg'} onClick={() => setVeggie(veggie === 'notveg' ? 'any' : 'notveg')}>Not veggie</Chip>
            {PROTEINS.filter((p) => p !== 'veg').map((p) => (
              <Chip key={p} on={protein === p} onClick={() => setProtein(protein === p ? null : p)}>{p}</Chip>
            ))}
            <Chip on={tomato === 'yes'} onClick={() => setTomato(tomato === 'yes' ? 'any' : 'yes')}>Tomato</Chip>
            <Chip on={tomato === 'no'} onClick={() => setTomato(tomato === 'no' ? 'any' : 'no')}>No tomato</Chip>
            <Chip on={recipeOnly} onClick={() => setRecipeOnly(!recipeOnly)}>Has recipe</Chip>
          </div>
          <div className="chips">
            {STARCHES.map((s) => (
              <Chip key={s} on={starch === s} onClick={() => setStarch(starch === s ? null : s)}>{s}</Chip>
            ))}
          </div>
        </>
      )}

      <div className="bar">
        <span className="muted">{shown.length} shown</span>
        <button className="link" onClick={clear}>Clear filters</button>
        {isDinner && (
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="name">A–Z</option>
            <option value="most">Most cooked</option>
            <option value="least">Least cooked</option>
          </select>
        )}
      </div>

      <ul className="meals">
        {shown.map((m) => <MealCard key={m.id} m={m} count={total(m)} onPick={onPick} />)}
      </ul>
      {!onPick && <ImportRecipes />}
      {shown.length === 0 && (
        <p className="muted">{kind === 'fav' && !meals.some((m) => m.favourite) ? 'No favourites yet. Tap the ☆ on a meal.' : 'Nothing matches those filters.'}</p>
      )}
    </>
  )
}
