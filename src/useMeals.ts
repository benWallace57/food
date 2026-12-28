import { collection, onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { db } from './firebase'
import type { Meal } from './types'

export const mealsCol = collection(db, 'meals')

export function useMeals() {
  const [meals, setMeals] = useState<Meal[] | null>(null)
  const [error, setError] = useState('')
  useEffect(
    () =>
      onSnapshot(
        mealsCol,
        (snap) => setMeals(snap.docs.map((d) => d.data() as Meal)),
        (e) => setError(e.code),
      ),
    [],
  )
  return { meals, error }
}
