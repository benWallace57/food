export type MealKind = 'savoury' | 'sweet' | 'side' | 'try'

export interface Meal {
  id: string
  name: string
  kind: MealKind
  detail: string | null
  protein: 'meat' | 'fish' | 'veg' | 'other' | null
  main: string | null
  starches: string[]
  starchGroups: string[]
  veggie: boolean
  tomato: boolean
  comments: string | null
  recipeSource: string | null
  recipeUrl: string | null
  count2026: number // times cooked this year (from the old tracker sheet)
  needsDetails: boolean
  favourite?: boolean
  /** Things Claude changed or guessed; shown amber until someone confirms. */
  unconfirmed?: string[]
}
