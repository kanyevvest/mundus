import { useEffect, useMemo, useRef, useState } from 'react'
import { createEmptyCard, fsrs, generatorParameters, Grade } from 'ts-fsrs'
import { Answer } from './offline'
import { Card, Data, Sched, queue, today, tree } from './data'

const grades = ['Не помню', 'Сложно', 'Хорошо', 'Легко']

export default function Study({ onAnswer, data, id, onExit, onRestart }: { onAnswer: (a: Answer) => Promise<void>; data: Data; id?: string; onExit: () => void; onRestart: () => void }) {
  const [list, setList] = useState(() => {
    const map = new Map(data.sched.map(s => [s.card_id, s]))
    return queue(data, id).map(card => ({ card, s: map.get(card.id) as Sched | undefined }))
  })
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [error, setError] = useState('')
  const [results, setResults] = useState([0, 0, 0, 0])
  const [free, setFree] = useState(false)
  const busy = useRef(false)
  const [mix, setMix] = useState(() => localStorage.getItem('mundus-mix') !== 'off')
  // сторона выбирается заново для каждой карточки
  const flip = useMemo(() => mix && Math.random() < 0.5, [index, free, mix])
  const reviewId = useRef(crypto.randomUUID())
  const item: { card: Card; s?: Sched } | undefined = list[index]

  // свободный режим: все карточки в случайном порядке, расписание не меняется
  function practice() {
    const ids = id ? tree(data.decks, id) : null
    const cards = data.cards.filter(c => !ids || ids.includes(c.deck_id))
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]]
    }
    setList(cards.map(card => ({ card, s: undefined })))
    setIndex(0); setShown(false); setError(''); setFree(true)
  }

  async function rate(g: number) {
    if (!item || busy.current) return
    if (free) {
      if (g === 1) setList(l => [...l, l[index]])
      setShown(false)
      return setIndex(i => i + 1)
    }
    busy.current = true
    const now = new Date()
    const f = fsrs(generatorParameters({ request_retention: data.settings.desired_retention, enable_fuzz: true }))
    const before = item.s ? { ...item.s, due: new Date(item.s.due), last_review: item.s.last_review ? new Date(item.s.last_review) : undefined } : createEmptyCard(now)
    const next = f.next(before, now, g as Grade).card
    const version = item.s?.version ?? 0
    try {
      await onAnswer({ p_id: reviewId.current, p_card: item.card.id, p_version: version, p_rating: g, p_day: today(), p_at: now.toISOString(), s: { ...next } })
    } catch (e) { return setError('Не удалось сохранить ответ: ' + (e as Error).message) }
    finally { busy.current = false }
    // короткие интервалы повторяем в этой же сессии
    if (next.due.getTime() - now.getTime() < 20 * 60_000) {
      const s = { ...next, card_id: item.card.id, version: version + 1, due: next.due.toISOString(), last_review: now.toISOString() }
      setList(l => [...l, { card: item.card, s }])
    }
    reviewId.current = crypto.randomUUID()
    setResults(r => r.map((v, i) => (i === g - 1 ? v + 1 : v)))
    setError('')
    setShown(false)
    setIndex(i => i + 1)
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onExit()
      if (e.repeat || !item) return
      if (e.code === 'Space') { e.preventDefault(); setShown(true) }
      else if (shown && ['1', '2', '3', '4'].includes(e.key)) rate(Number(e.key))
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  return (<>
    <div className="row">
      <b>{data.decks.find(d => d.id === id)?.name ?? 'Все колоды'}</b>
      {!free && <button className="link" onClick={practice}>Свободный режим</button>}
      <button className="link" aria-pressed={mix} onClick={() => { localStorage.setItem('mundus-mix', mix ? 'off' : 'on'); setMix(!mix); setShown(false) }}>
        Случайная сторона: {mix ? 'вкл' : 'выкл'}
      </button>
      <button className="link" onClick={onExit}>Выйти</button>
    </div>
    {error && <p role="status">{error} <button className="link" onClick={onRestart}>Обновить сессию</button></p>}
    {!item ? (<>
      <h1>{index ? 'Сессия завершена' : 'На сейчас всё'}</h1>
      {index > 0 && !free && <p>Ответов: {index}. {grades.map((g, i) => `${g}: ${results[i]}`).join(', ')}.</p>}
      <p>{free ? 'Расписание не изменилось.' : 'Карточки можно повторить и сейчас, без изменения расписания.'}</p>
      {data.cards.length > 0 && <button onClick={practice}>{free ? 'Ещё раз' : 'Повторить все карточки'}</button>}
      <button onClick={onExit}>Готово</button>
    </>) : (<>
      <p>Карточка {index + 1}, осталось {list.length - index}</p>
      <div key={`${index}-${shown}`} className="item flash">
        <b>{flip ? item.card.back : item.card.front}</b>
        {shown && <><hr /><span>{flip ? item.card.front : item.card.back}</span>{item.card.description && <p>{item.card.description}</p>}</>}
      </div>
      <div className="answers">
        {!shown ? <button onClick={() => setShown(true)}>Показать ответ</button>
          : free ? <>
            <button onClick={() => rate(1)}>Не помню</button>
            <button onClick={() => rate(3)}>Помню</button>
          </> : grades.map((g, i) => <button key={g} onClick={() => rate(i + 1)}>{g}</button>)}
      </div>
    </>)}
  </>)
}
