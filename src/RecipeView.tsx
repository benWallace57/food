import { useState } from 'react'
import {
  confirmRecipe, diffRecipes, fmtQty, ingredientText, parseIngredient, resetOurs, saveOurs, useRecipe,
  type Ingredient, type RecipeBody,
} from './recipes'
import type { Meal } from './types'

const blank = (): RecipeBody => ({ servings: 2, ingredients: [], steps: [], notes: '' })

function Body({ r }: { r: RecipeBody }) {
  return (
    <>
      {r.servings && <p className="muted">Serves {r.servings}</p>}
      <ul className="ings">
        {r.ingredients.map((i, n) => <li key={n}>{ingredientText(i)}</li>)}
      </ul>
      {r.steps.length > 0 && (
        <>
          <strong>Method</strong>
          <ol className="steps">{r.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
        </>
      )}
      {r.notes && <p>📝 {r.notes}</p>}
    </>
  )
}

function Editor({ start, onSave, onCancel }: { start: RecipeBody; onSave: (r: RecipeBody) => void; onCancel: () => void }) {
  const [r, setR] = useState<RecipeBody>(start)
  const [paste, setPaste] = useState('')
  const setIng = (n: number, patch: Partial<Ingredient>) =>
    setR({ ...r, ingredients: r.ingredients.map((i, k) => (k === n ? { ...i, ...patch } : i)) })

  return (
    <div className="editor">
      <label className="row">
        Serves
        <input type="number" min={1} value={r.servings ?? ''} onChange={(e) => setR({ ...r, servings: e.target.value ? Number(e.target.value) : null })} />
      </label>

      <strong>Ingredients</strong>
      {r.ingredients.map((i, n) => (
        <div key={n} className="ing-row">
          <input className="q" key={`${n}:${fmtQty(i.qty)}`} inputMode="decimal" placeholder="qty" defaultValue={fmtQty(i.qty)}
            onBlur={(e) => {
              const t = e.target.value.trim()
              setIng(n, { qty: t === '' ? null : parseIngredient(t + ' x').qty })
            }} />
          <input className="u" placeholder="unit" value={i.unit} onChange={(e) => setIng(n, { unit: e.target.value })} />
          <input className="nm" placeholder="ingredient" value={i.name} onChange={(e) => setIng(n, { name: e.target.value })} />
          <input className="nt" placeholder="note (e.g. chopped)" value={i.note} onChange={(e) => setIng(n, { note: e.target.value })} />
          <button className="x" aria-label="remove" onClick={() => setR({ ...r, ingredients: r.ingredients.filter((_, k) => k !== n) })}>✕</button>
        </div>
      ))}
      <button className="link" onClick={() => setR({ ...r, ingredients: [...r.ingredients, { qty: null, unit: '', name: '', note: '' }] })}>
        + Add ingredient
      </button>

      <p className="muted">Or paste ingredients, one per line:</p>
      <textarea className="notes" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'400g pasta\n2 tbsp olive oil\n1 onion, chopped'} />
      <button
        className="link"
        disabled={!paste.trim()}
        onClick={() => {
          const added = paste.split('\n').map((l) => l.trim()).filter(Boolean).map(parseIngredient)
          setR({ ...r, ingredients: [...r.ingredients, ...added] })
          setPaste('')
        }}
      >
        Add pasted lines
      </button>

      <strong>Method (one step per line)</strong>
      <textarea className="notes" rows={6} value={r.steps.join('\n')} onChange={(e) => setR({ ...r, steps: e.target.value.split('\n') })} />
      <strong>Our notes</strong>
      <textarea className="notes" rows={2} value={r.notes ?? ''} placeholder="e.g. fresh lemongrass is better" onChange={(e) => setR({ ...r, notes: e.target.value })} />

      <div className="row">
        <button
          className="primary"
          onClick={() => onSave({
            ...r,
            ingredients: r.ingredients.filter((i) => i.name.trim()),
            steps: r.steps.map((s) => s.trim()).filter(Boolean),
          })}
        >
          Save
        </button>
        <button className="link" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

export default function RecipeView({ meal, onClose }: { meal: Meal; onClose: () => void }) {
  const recipe = useRecipe(meal.id)
  const [editing, setEditing] = useState<RecipeBody | null>(null)
  const [tab, setTab] = useState<'ours' | 'original'>('ours')

  const orig = recipe?.original ?? null
  const ours = recipe?.ours ?? null
  const showing = ours ? tab : 'original'

  async function save(r: RecipeBody) {
    await saveOurs(meal.id, r)
    setEditing(null)
    setTab('ours')
  }

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet tall" onClick={(e) => e.stopPropagation()}>
        <div className="bar">
          <strong>{meal.name}</strong>
          <button className="link" onClick={onClose}>Close</button>
        </div>

        {recipe === undefined && <p className="muted">Loading…</p>}
        {recipe?.unconfirmed && !editing && (
          <div className="check-box">
            <p>{recipe.unconfirmed}</p>
            <button className="primary" onClick={() => confirmRecipe(meal.id)}>Confirm ✓ looks right</button>
          </div>
        )}

        {editing ? (
          <Editor start={editing} onSave={save} onCancel={() => setEditing(null)} />
        ) : recipe === null ? (
          <>
            <p className="muted">No ingredients saved for this meal yet.</p>
            {meal.recipeUrl && <a href={meal.recipeUrl} target="_blank" rel="noreferrer">Open the recipe page ↗</a>}
            <button className="primary" onClick={() => setEditing(blank())}>Add ingredients</button>
          </>
        ) : recipe ? (
          <>
            {ours && orig && (
              <div className="chips">
                <button className={`chip ${tab === 'ours' ? 'on' : ''}`} onClick={() => setTab('ours')}>Our version</button>
                <button className={`chip ${tab === 'original' ? 'on' : ''}`} onClick={() => setTab('original')}>Original</button>
              </div>
            )}
            {showing === 'ours' && ours && orig && (() => {
              const d = diffRecipes(orig, ours)
              if (!d.removed.length && !d.added.length && !d.changed.length) return null
              return (
                <div className="card diff">
                  <strong>What we changed</strong>
                  {d.removed.map((i, n) => <p key={'r' + n}><s>{ingredientText(i)}</s></p>)}
                  {d.added.map((i, n) => <p key={'a' + n}>+ {ingredientText(i)}</p>)}
                  {d.changed.map((c, n) => <p key={'c' + n}>{c.to.name}: <s>{fmtQty(c.from.qty)} {c.from.unit}</s> → {fmtQty(c.to.qty)} {c.to.unit}</p>)}
                </div>
              )
            })()}

            {showing === 'ours' && ours ? <Body r={ours} /> : orig ? (
              <>
                <Body r={orig} />
                {orig.text && <pre className="doc">{orig.text}</pre>}
                {orig.url && <a href={orig.url} target="_blank" rel="noreferrer">Original page{orig.source ? ` · ${orig.source}` : ''} ↗</a>}
              </>
            ) : null}

            <div className="row">
              {showing === 'ours' && ours ? (
                <>
                  <button className="primary" onClick={() => setEditing(ours)}>Edit our version</button>
                  <button className="link" onClick={() => confirm('Throw away our changes?') && resetOurs(meal.id, !!orig)}>
                    {orig ? 'Reset to original' : 'Delete'}
                  </button>
                </>
              ) : orig ? (
                <button className="primary" onClick={() => setEditing({ ...orig, notes: '' })}>Make our version</button>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
