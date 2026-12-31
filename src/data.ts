import { supabase } from './supabase'

export type Deck = { id: string; parent_id: string | null; name: string; description: string; version: number; created_at: string }
export type Card = { id: string; deck_id: string; front: string; back: string; description: string; tags: string[]; version: number }
export type Sched = { card_id: string; due: string; state: number; version: number; last_review: string | null; stability: number; difficulty: number; reps: number; lapses: number; elapsed_days: number; scheduled_days: number; learning_steps: number }
export type Settings = { daily_new_limit: number; daily_review_limit: number; desired_retention: number }
export type Day = { activity_date: string; reviewed_cards: number; new_cards: number }
export type Data = { decks: Deck[]; cards: Card[]; sched: Sched[]; settings: Settings; days: Day[]; name?: string }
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
    all<Deck>('decks', '*', 'created_at'), all<Card>('cards', '*', 'created_at'), all<Sched>('card_scheduling', '*', 'due'),
  ])
  const settings = await supabase.from('user_settings').select('*').single()
  if (settings.error) throw settings.error
  const days = await supabase.from('daily_activity').select('*').order('activity_date', { ascending: false }).limit(1000)
  if (days.error) throw days.error
  const profile = await supabase.from('profiles').select('username').single()
  if (profile.error) throw profile.error
  return { name: profile.data.username ?? '', decks, cards, sched, settings: settings.data, days: days.data }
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
export const today = () => new Date().toLocaleDateString('sv')
// сначала повторения по сроку, затем новые, в пределах дневных лимитов
export function queue(data: Data, deckId?: string): Card[] {
  const ids = deckId ? tree(data.decks, deckId) : null
  const map = new Map(data.sched.map(s => [s.card_id, s]))
  const done = data.days.find(d => d.activity_date === today())
  const reviews = Math.max(0, data.settings.daily_review_limit - ((done?.reviewed_cards ?? 0) - (done?.new_cards ?? 0)))
  const learning: Card[] = [], review: Card[] = [], fresh: Card[] = []
  for (const c of data.cards) {
    if (ids && !ids.includes(c.deck_id)) continue
    const s = map.get(c.id)
    if (!s || s.state === 0) fresh.push(c)
    else if (new Date(s.due) <= new Date()) (s.state === 2 ? review : learning).push(c)
  }
  review.sort((a, b) => map.get(a.id)!.due.localeCompare(map.get(b.id)!.due))
  return [...learning, ...review.slice(0, reviews), ...fresh.slice(0, Math.max(0, data.settings.daily_new_limit - (done?.new_cards ?? 0)))]
}
export function streak(days: Day[]) {
  const set = new Set(days.map(d => d.activity_date))
  const d = new Date()
  if (!set.has(today())) d.setDate(d.getDate() - 1)
  let n = 0
  while (set.has(d.toLocaleDateString('sv'))) { n++; d.setDate(d.getDate() - 1) }
  return n
}
