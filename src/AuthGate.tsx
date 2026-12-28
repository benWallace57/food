import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { useEffect, useState, type ReactNode } from 'react'
import { auth, googleProvider } from './firebase'

export function useUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined) // undefined = still checking
  useEffect(() => onAuthStateChanged(auth, setUser), [])
  return user
}

export const logOut = () => signOut(auth)

export default function AuthGate({ children }: { children: (user: User) => ReactNode }) {
  const user = useUser()
  const [error, setError] = useState('')

  if (user === undefined) return <p className="muted pad">Loading…</p>
  if (user) return <>{children(user)}</>

  return (
    <div className="pad">
      <p>Sign in to see the meal plan.</p>
      <button
        className="primary"
        onClick={() => signInWithPopup(auth, googleProvider).catch((e) => setError(String(e.code ?? e)))}
      >
        Sign in with Google
      </button>
      {error && <p className="error">Sign-in failed: {error}</p>}
    </div>
  )
}
