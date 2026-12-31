import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { Data, Run, counts, load, queue, streak, today } from './data'
import { Answer, db, flush } from './offline'
import { ChartColumn, GraduationCap, House, Layers, Settings } from 'lucide-react'
import Auth from './Auth'
import Study from './Study'
import Stats from './Stats'
import Account from './Account'
import Decks from './Decks'
import Confirm from './Confirm'

declare const __BUILD__: string

export default function App() {
  const [session, setSession] = useState<Session | null>()
  const [recovery, setRecovery] = useState(false)
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (s) localStorage.setItem('recall-user', JSON.stringify({ id: s.user.id, email: s.user.email }))
      if (event === 'SIGNED_OUT') localStorage.removeItem('recall-user')
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return <main>Загрузка…</main>
  if (recovery) return <Auth recovery onDone={() => setRecovery(false)} />
  // без сети токен не обновить: открываем сохранённые данные
  const saved = !session && !navigator.onLine ? JSON.parse(localStorage.getItem('recall-user') ?? 'null') : null
  const user = session?.user ?? saved
  if (!user) return <Auth />
  return <Shell key={user.id} uid={user.id} email={user.email ?? ''} />
}

function Shell({ uid, email }: { uid: string; email: string }) {
  const [hash, setHash] = useState(location.hash)
  const [data, setData] = useState<Data>()
  const [status, setStatus] = useState('')
  const [round, setRound] = useState(0)

  const [sync, setSync] = useState('Синхронизация')
  const chain = useRef(Promise.resolve())

  const refresh = useCallback(() => chain.current = chain.current.then(async () => {
    setSync('Синхронизация')
    try {
      const failed = await flush(uid)
      if (failed) throw new Error(failed.message)
      const fresh = await load()
      if (!(await db.keys(`o:${uid}:`)).length) setData(fresh)
      setStatus(''); setSync('Синхронизировано')
    } catch (e) {
      setSync(navigator.onLine ? 'Ошибка синхронизации' : 'Офлайн')
      if (navigator.onLine) setStatus((e as Error).message)
    }
  }), [uid])
  useEffect(() => { db.get<Data>(`c:${uid}`).then(c => c && setData(d => d ?? c)) }, [uid])
  useEffect(() => { if (data) db.set(`c:${uid}`, data) }, [data, uid])

  async function answer(a: Answer) {
    await db.set(`o:${uid}:${a.p_at}:${a.p_id}`, a)
    setData(d => {
      if (!d) return d
      const old = d.sched.find(x => x.card_id === a.p_card)
      const row = { ...a.s, card_id: a.p_card, version: a.p_version + 1, due: a.s.due.toISOString(), last_review: a.p_at } as unknown as Data['sched'][number]
      const day = d.days.find(x => x.activity_date === a.p_day) ?? { activity_date: a.p_day, reviewed_cards: 0, new_cards: 0 }
      return { ...d, sched: [...d.sched.filter(x => x !== old), row],
        days: [{ ...day, reviewed_cards: day.reviewed_cards + 1, new_cards: day.new_cards + (!old || old.state === 0 ? 1 : 0) }, ...d.days.filter(x => x.activity_date !== a.p_day)] }
    })
    refresh()
  }
  async function signOut() {
    await refresh()
    if ((await db.keys(`o:${uid}:`)).length) return setStatus('Есть неотправленные ответы. Подключитесь к сети и повторите выход.')
    await db.del(`c:${uid}`)
    await supabase.auth.signOut({ scope: 'local' })
  }
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(''), 5000)
    return () => clearTimeout(timer)
  }, [status])
  const run: Run = async action => {
    try { await action(); await refresh(); setStatus('Сохранено'); return true }
    catch (e) { await refresh(); setStatus((e as Error).message); return false }
  }
  useEffect(() => {
    const route = () => setHash(location.hash)
    addEventListener('hashchange', route)
    addEventListener('focus', refresh)
    addEventListener('online', refresh)
    addEventListener('offline', refresh)
    refresh()
    return () => { removeEventListener('hashchange', route); removeEventListener('focus', refresh); removeEventListener('online', refresh); removeEventListener('offline', refresh) }
  }, [refresh])

  const [, page = '', id] = hash.split('/')
  const n = data && counts(data, data.cards)
  const links = [['', 'Обзор', House], ['decks', 'Колоды', Layers], ['study', 'Учить', GraduationCap], ['stats', 'Статистика', ChartColumn], ['settings', 'Настройки', Settings]] as const

  return (<>
    <nav className="menu">
      {links.map(([p, title, Icon]) => <a key={p} href={'#/' + p} aria-current={page === p ? 'page' : undefined}><Icon size={20} />{title}</a>)}
    </nav>
    <main className="app" key={page}>
      <small>{sync}</small>
      {status && <div className="toast" role="status">{status} <button className="link" onClick={() => setStatus('')}>Закрыть</button></div>}
      {page === 'study' && data ? (
        <Study key={`${id}-${round}`} onAnswer={answer} data={data} id={id}
          onExit={() => { refresh(); location.hash = '#/' }}
          onRestart={async () => { await refresh(); setRound(r => r + 1) }} />
      ) : page === 'stats' && data ? <Stats data={data} /> : page === 'settings' ? (<>
        <h1>Настройки</h1>
        <p>{email}</p>
        {data && <Account uid={uid} name={data.name ?? ''} onSaved={refresh} />}
        <p>Версия от {new Date(Number(__BUILD__)).toLocaleDateString('ru')}. Сеть: {navigator.onLine ? 'есть' : 'нет'}. Состояние: {sync}.</p>
        <p>На iPhone: откройте сайт в Safari, нажмите «Поделиться», затем «На экран „Домой“». На компьютере: значок установки в адресной строке Chrome или Edge.</p>
        {data && (
          <form onSubmit={e => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            run(async () => {
              const { error } = await supabase.from('user_settings').update({
                daily_new_limit: Number(f.get('new')), daily_review_limit: Number(f.get('review')), desired_retention: Number(f.get('retention')) / 100,
              }).not('user_id', 'is', null)
              if (error) throw error
              setStatus('')
            }).then(ok => { if (ok) setStatus('Настройки сохранены') })
          }}>
            <label>Новых карточек в день<input name="new" type="number" min="0" required defaultValue={data.settings.daily_new_limit} /></label>
            <label>Повторений в день<input name="review" type="number" min="0" required defaultValue={data.settings.daily_review_limit} /></label>
            <label>Желаемое запоминание, %<input name="retention" type="number" min="70" max="97" required defaultValue={Math.round(data.settings.desired_retention * 100)} /></label>
            <button>Сохранить</button>
          </form>
        )}
        <button onClick={signOut}>Выйти</button>
        <Confirm label="Удалить аккаунт" text="Аккаунт, колоды, карточки и история удалятся навсегда."
          onYes={() => run(async () => {
            const { error } = await supabase.rpc('delete_account')
            if (error) throw error
            await supabase.auth.signOut({ scope: 'local' })
          })} />
      </>) : !data || !n ? <>{[1, 2, 3].map(i => <div key={i} className="skeleton" />)}</> : page === 'decks' ? <Decks key={id} data={data} id={id} run={run} /> : (<>
        <h1>Привет, {data.name || email.split('@')[0]}</h1>
        <p>Карточек на сегодня</p>
        <strong className="big">{queue(data).length}</strong>
        <a className="button" href="#/study">Начать повторение</a>
        <progress value={data.days.find(d => d.activity_date === today())?.reviewed_cards ?? 0}
          max={(data.days.find(d => d.activity_date === today())?.reviewed_cards ?? 0) + queue(data).length || 1} />
        <p>Серия дней: {streak(data.days)}</p>
        <p>Всего карточек: {n.total}. Новых: {n.fresh}. Изученных: {n.learned}.</p>
        <h2>Колоды</h2>
        {data.decks.slice(-3).reverse().map(d => <a key={d.id} className="item" href={'#/decks/' + d.id}>{d.name}</a>)}
        {!data.decks.length && <a href="#/decks">Создайте первую колоду</a>}
      </>)}
    </main>
  </>)
}
