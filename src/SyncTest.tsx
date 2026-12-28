import { doc, increment, onSnapshot, setDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { db } from './firebase'

const ref = doc(db, 'sync-test', 'counter')

/** Temporary: a counter shared between phones, to prove sign-in, rules and live sync work. */
export default function SyncTest() {
  const [count, setCount] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(
    () =>
      onSnapshot(
        ref,
        { includeMetadataChanges: true },
        (snap) => {
          setCount(snap.data()?.count ?? 0)
          setPending(snap.metadata.hasPendingWrites)
          setError('')
        },
        (e) => setError(e.code),
      ),
    [],
  )

  return (
    <div className="card">
      <strong>Sync test</strong>
      <p className="muted">Tap on one phone; the number should change on the other.</p>
      <div className="counter">
        <button onClick={() => setDoc(ref, { count: increment(1) }, { merge: true })}>+1</button>
        <span className="count">{count ?? '…'}</span>
        <span className="muted">{pending ? 'saving…' : 'saved'}</span>
      </div>
      {error && <p className="error">Can't reach the database: {error}</p>}
    </div>
  )
}
