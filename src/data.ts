import { supabase } from './supabase'

export type Deck = { id: string; parent_id: string | null; name: string; description: string; version: number; created_at: string }
export type Card = { id: string; deck_id: string; front: string; back: string; description: string; tags: string[]; version: number }
export type Sched = { card_id: string; due: string; state: number }
export type Data = { decks: Deck[]; cards: Card[]; sched: Sched[] }
type Table = 'decks' | 'cards'

async function all<T>(table: string, columns: string, order: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).order(order).order('id').range(from, from + 999)
    if (error) throw error
    rows.push(...(data as T[]))
    if (data.length < 1000) return rows
  }
}
export async function load(): Promise<Data> {
  const [decks, cards, sched] = await Promise.all([
    all<Deck>('decks', '*', 'created_at'), all<Card>('cards', '*', 'created_at'), all<Sched>('card_scheduling', 'card_id,due,state', 'due'),
  ])
  return { decks, cards, sched }
}
// version защищает от перезаписи правок с другого устройства
export async function save(table: Table, values: object, old?: { id: string; version: number }) {
  const q = old
    ? supabase.from(table).update({ ...values, version: old.version + 1 }).eq('id', old.id).eq('version', old.version)
    : supabase.from(table).insert(values)
  const { data, error } = await q.select('id')
  if (error) throw error
  if (!data.length) throw new Error('Запись изменена на другом устройстве. Откройте её заново и повторите.')
}
export async function remove(table: Table, id: string) {
  const { error } = await supabase.from(table).delete().eq('id', id)
  if (error) throw error
}
// колода вместе с вложенными
export function tree(decks: Deck[], id: string): string[] {
  return [id, ...decks.filter(d => d.parent_id === id).flatMap(d => tree(decks, d.id))]
}
export function counts(data: Data, cards: Card[]) {
  const map = new Map(data.sched.map(s => [s.card_id, s]))
  let fresh = 0, due = 0
  for (const c of cards) {
    const s = map.get(c.id)
    if (!s || s.state === 0) fresh++
    else if (new Date(s.due) <= new Date()) due++
  }
  return { total: cards.length, fresh, due, learned: cards.length - fresh }
}
export type Run = (action: () => Promise<unknown>) => Promise<boolean>
