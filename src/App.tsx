import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { Data, Run, counts, load } from './data'
import Auth from './Auth'
import Decks from './Decks'
import Confirm from './Confirm'

export default function App() {
  const [session, setSession] = useState<Session | null>()
  const [recovery, setRecovery] = useState(false)
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return <main>Загрузка…</main>
  if (recovery) return <Auth recovery onDone={() => setRecovery(false)} />
  if (!session) return <Auth />
  return <Shell key={session.user.id} email={session.user.email ?? ''} />
}

function Shell({ email }: { email: string }) {
  const [hash, setHash] = useState(location.hash)
  const [data, setData] = useState<Data>()
  const [status, setStatus] = useState('')

  const refresh = useCallback(async () => {
    try { setData(await load()); setStatus('') }
    catch (e) { setStatus('Не удалось загрузить: ' + (e as Error).message) }
  }, [])
  const run: Run = async action => {
    try { await action(); await refresh(); return true }
    catch (e) { await refresh(); setStatus((e as Error).message); return false }
  }
  useEffect(() => {
    const route = () => setHash(location.hash)
    addEventListener('hashchange', route)
    addEventListener('focus', refresh)
    addEventListener('online', refresh)
    refresh()
    return () => { removeEventListener('hashchange', route); removeEventListener('focus', refresh); removeEventListener('online', refresh) }
  }, [refresh])

  const [, page = '', id] = hash.split('/')
  const n = data && counts(data, data.cards)
  const links = [['', 'Обзор'], ['decks', 'Колоды'], ['settings', 'Настройки']]

  return (<>
    <nav className="menu">
      {links.map(([p, title]) => <a key={p} href={'#/' + p} aria-current={page === p ? 'page' : undefined}>{title}</a>)}
    </nav>
    <main className="app">
      {status && <p role="status">{status} <button className="link" onClick={refresh}>Обновить</button></p>}
      {page === 'settings' ? (<>
        <h1>Настройки</h1>
        <p>{email}</p>
        <button onClick={() => supabase.auth.signOut()}>Выйти</button>
        <Confirm label="Удалить аккаунт" text="Аккаунт, колоды, карточки и история удалятся навсегда."
          onYes={() => run(async () => {
            const { error } = await supabase.rpc('delete_account')
            if (error) throw error
            await supabase.auth.signOut({ scope: 'local' })
          })} />
      </>) : !data || !n ? <p>Загрузка…</p> : page === 'decks' ? <Decks key={id} data={data} id={id} run={run} /> : (<>
        <h1>Привет, {email.split('@')[0]}</h1>
        <p>К повторению сегодня</p>
        <strong className="big">{n.due}</strong>
        <p>Всего карточек: {n.total}. Новых: {n.fresh}. Изученных: {n.learned}.</p>
        <h2>Колоды</h2>
        {data.decks.slice(-3).reverse().map(d => <a key={d.id} className="item" href={'#/decks/' + d.id}>{d.name}</a>)}
        {!data.decks.length && <a href="#/decks">Создайте первую колоду</a>}
      </>)}
    </main>
  </>)
}
