import { useState } from 'react'
import AuthGate, { logOut } from './AuthGate'
import Meals from './Meals'
import Shop from './Shop'
import Week from './Week'
import UpdateBanner from './UpdateBanner'

type Tab = 'meals' | 'week' | 'shop'

const TABS: { id: Tab; label: string; icon: string; blurb: string }[] = [
  { id: 'meals', label: 'Meals', icon: '🍲', blurb: 'Our favourite meals, with filters for veggie, starch, tomato and more.' },
  { id: 'week', label: 'Week', icon: '📅', blurb: 'Dinner for each day, plus a notes line for breakfast and lunch.' },
  { id: 'shop', label: 'Shop', icon: '🛒', blurb: 'The shopping list in Morrisons aisle order.' },
]

const buildTime = new Date(__BUILD_TIME__).toLocaleString('en-GB', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
})

export default function App() {
  const [tab, setTab] = useState<Tab>('meals')
  const current = TABS.find((t) => t.id === tab)!

  return (
    <div className="app">
      <header className="top">
        <h1>Meal Planner</h1>
      </header>

      <UpdateBanner />

      <main className="content">
        <AuthGate>
          {(user) => (
            <>
              {tab === 'meals' ? (
                <Meals />
              ) : tab === 'week' ? (
                <Week />
              ) : tab === 'shop' ? (
                <Shop />
              ) : (
                <>
                  <h2>
                    {current.icon} {current.label}
                  </h2>
                  <p>{current.blurb}</p>
                  <p className="muted">Coming soon.</p>
                </>
              )}
              <p className="muted small">
                Signed in as {user.email} · <button className="link" onClick={logOut}>Sign out</button>
              </p>
            </>
          )}
        </AuthGate>
      </main>

      <footer className="version">
        Version {__APP_VERSION__} · built {buildTime}
      </footer>

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={t.id === tab ? 'active' : ''} onClick={() => setTab(t.id)}>
            <span className="tab-icon">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
