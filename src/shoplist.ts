import { deleteField, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { db } from './firebase'

/** Remembered across weeks. */
export interface ShopSettings {
  aisleOrder?: string[]
  itemAisles?: Record<string, string> // normalised item name -> aisle
  staples?: Record<string, boolean> // normalised item name -> always in the cupboard?
}

/** One list per plan. */
export interface ShopList {
  have?: Record<string, boolean> // "already got it" (this plan only)
  trolley?: Record<string, boolean> // "in the trolley"
  extras?: Record<string, { text: string }> // our own items
}

const settingsRef = doc(db, 'settings', 'shopping')
const listRef = (planId: string) => doc(db, 'lists', planId)

export function useShopSettings() {
  const [s, setS] = useState<ShopSettings>({})
  useEffect(() => onSnapshot(settingsRef, (d) => setS((d.data() as ShopSettings) ?? {})), [])
  return s
}

export function useShopList(planId: string | undefined) {
  const [l, setL] = useState<ShopList>({})
  useEffect(() => {
    setL({})
    if (!planId) return
    return onSnapshot(listRef(planId), (d) => setL((d.data() as ShopList) ?? {}))
  }, [planId])
  return l
}

export const setFlag = (planId: string, group: 'have' | 'trolley', key: string, value: boolean) =>
  setDoc(listRef(planId), { [group]: { [key]: value } }, { merge: true })

export const addExtra = (planId: string, text: string) => {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  return setDoc(listRef(planId), { extras: { [id]: { text } } }, { merge: true })
}

export const removeExtra = (planId: string, id: string) =>
  setDoc(listRef(planId), { extras: { [id]: deleteField() } }, { merge: true })

export const clearTrolley = (planId: string) => updateDoc(listRef(planId), { trolley: deleteField() }).catch(() => {})

export const setItemAisle = (norm: string, aisle: string) =>
  setDoc(settingsRef, { itemAisles: { [norm]: aisle } }, { merge: true })

export const setStaple = (norm: string, staple: boolean) =>
  setDoc(settingsRef, { staples: { [norm]: staple } }, { merge: true })

export const setAisleOrder = (order: string[]) => setDoc(settingsRef, { aisleOrder: order }, { merge: true })
