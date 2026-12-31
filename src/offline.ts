import { supabase } from './supabase'
function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((ok, fail) => {
    const open = indexedDB.open('recall', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const t = open.result.transaction('kv', mode)
      const r = fn(t.objectStore('kv'))
      t.oncomplete = () => { open.result.close(); ok(r.result) }
      t.onerror = t.onabort = () => { open.result.close(); fail(t.error) }
    }
  })
}
export const db = {
  get: <T>(k: string) => tx<T | undefined>('readonly', s => s.get(k)),
  set: (k: string, v: unknown) => tx('readwrite', s => s.put(v, k)),
  del: (k: string) => tx('readwrite', s => s.delete(k)),
  keys: (p: string) => tx<string[]>('readonly', s => s.getAllKeys(IDBKeyRange.bound(p, p + '\uffff'))),
}
export type Answer = { p_id: string; p_card: string; p_version: number; p_rating: number; p_day: string; p_at: string; s: { due: Date; state: number } & Record<string, unknown> }

export async function flush(uid: string) {
  for (const key of await db.keys(`o:${uid}:`)) {
    const a = await db.get<Answer>(key)
    if (!a) continue
    let { error } = await supabase.rpc('submit_review', a)
    // конфликт или удалённая карточка: расписание сервера не трогаем, ответ сохраняем в историю
    if (error && ['P0001', '23505', '23503'].includes(error.code)) {
      const row = { id: a.p_id, card_id: a.p_card as string | null, rating: a.p_rating, reviewed_at: a.p_at, review_day: a.p_day, next_due_date: a.s.due }
      error = (await supabase.from('card_reviews').insert(row)).error
      if (error?.code === '23503') error = (await supabase.from('card_reviews').insert({ ...row, card_id: null })).error
      if (error?.code === '23505') error = null
    }
    if (error) return error
    await db.del(key)
  }
  return null
}
