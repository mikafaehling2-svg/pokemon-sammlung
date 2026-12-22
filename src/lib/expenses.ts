/** Eigene Ausgaben (Tabelle expenses, siehe supabase/007_ausgaben.sql). Nur für den Besitzer sichtbar. */
import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'

export type ExpenseKind = 'sealed' | 'single' | 'grading' | 'shipping' | 'accessory' | 'other'
export const KIND_LABEL: Record<ExpenseKind, string> = {
  sealed: 'Booster / Display / ETB',
  single: 'Einzelkarten',
  grading: 'Grading-Gebühren',
  shipping: 'Versand',
  accessory: 'Zubehör',
  other: 'Sonstiges',
}

export type Expense = {
  id: string
  user_id: string
  kind: ExpenseKind
  title: string
  set_id: string | null
  amount: number
  spent_on: string
  shop: string | null
  note: string | null
  created_at: string
}
export type NewExpense = Pick<Expense, 'kind' | 'title' | 'set_id' | 'amount' | 'spent_on' | 'shop' | 'note'>

type State = { userId: string | null; loaded: boolean; missing: boolean; error: string | null; expenses: Expense[] }
let state: State = { userId: null, loaded: false, missing: false, error: null, expenses: [] }
const listeners = new Set<() => void>()
const set = (p: Partial<State>) => {
  state = { ...state, ...p }
  listeners.forEach((l) => l())
}

const isMissing = (msg?: string) => !!msg && /expenses/i.test(msg) && /(does not exist|schema cache|not find)/i.test(msg)
const sortList = (l: Expense[]) => [...l].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at))
const fromDb = (e: Expense): Expense => ({ ...e, amount: Number(e.amount) })

async function load(uid: string) {
  const { data, error } = await supabase.from('expenses').select('*').eq('user_id', uid)
  if (state.userId !== uid) return
  const missing = isMissing(error?.message)
  set({ loaded: true, missing, error: missing ? null : (error?.message ?? null), expenses: sortList(((data as Expense[]) ?? []).map(fromDb)) })
}

export function useExpenseSync(userId: string | null) {
  useEffect(() => {
    if (!userId) set({ userId: null, loaded: false, expenses: [], error: null })
    else if (state.userId !== userId) {
      set({ userId, loaded: false })
      void load(userId)
    }
  }, [userId])
}

export function useExpenses() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

function check(error: { message: string } | null) {
  if (!error) return
  if (isMissing(error.message)) throw new Error('Ausgaben sind noch nicht eingerichtet (007_ausgaben.sql im Supabase SQL Editor ausführen).')
  throw new Error(error.message)
}

export async function addExpense(e: NewExpense) {
  const { data, error } = await supabase.from('expenses').insert(e).select().single()
  check(error)
  set({ expenses: sortList([fromDb(data as Expense), ...state.expenses]) })
}

export async function updateExpense(id: string, patch: Partial<NewExpense>) {
  const { data, error } = await supabase.from('expenses').update(patch).eq('id', id).select().single()
  check(error)
  set({ expenses: sortList(state.expenses.map((x) => (x.id === id ? fromDb(data as Expense) : x))) })
}

export async function deleteExpense(id: string) {
  const { error } = await supabase.from('expenses').delete().eq('id', id)
  check(error)
  set({ expenses: state.expenses.filter((x) => x.id !== id) })
}
