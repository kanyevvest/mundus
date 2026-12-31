import { FormEvent, useState } from 'react'
import { Card, Data, Deck, Run, counts, remove, save, tree } from './data'
import Confirm from './Confirm'

type Props = { data: Data; id?: string; run: Run }

export default function Decks({ data, id, run }: Props) {
  const deck = data.decks.find(d => d.id === id)
  const [editDeck, setEditDeck] = useState<Deck | 'new' | null>(null)
  const [editCard, setEditCard] = useState<Card | 'new' | null>(null)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const children = data.decks.filter(d => d.parent_id === (deck?.id ?? null))
  const own = data.cards.filter(c => c.deck_id === deck?.id)
  const tags = [...new Set(own.flatMap(c => c.tags))].sort()
  const q = query.toLowerCase()
  const shown = own.filter(c => (!tag || c.tags.includes(tag)) &&
    [c.front, c.back, c.description, ...c.tags].join(' ').toLowerCase().includes(q))

  async function submitDeck(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const old = editDeck === 'new' ? undefined : editDeck!
    const values = { name: String(f.get('name')).trim(), description: String(f.get('description')), ...(old ? {} : { parent_id: deck?.id ?? null }) }
    if (await run(() => save('decks', values, old))) setEditDeck(null)
  }
  async function submitCard(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const text = (k: string) => String(f.get(k)).trim()
    const values = { front: text('front'), back: text('back'), description: text('description'), deck_id: text('deck_id'),
      tags: [...new Set(text('tags').split(',').map(t => t.trim()).filter(Boolean))] }
    if (await run(() => save('cards', values, editCard === 'new' ? undefined : editCard!))) setEditCard(null)
  }
  const d = editDeck && editDeck !== 'new' ? editDeck : undefined
  const c = editCard && editCard !== 'new' ? editCard : undefined

  return (<>
    {deck && <a href={deck.parent_id ? `#/decks/${deck.parent_id}` : '#/decks'}>Назад</a>}
    <h1>{deck?.name ?? 'Колоды'}</h1>
    {deck?.description && <p>{deck.description}</p>}
    <div className="row">
      {deck && <a className="button" href={`#/study/${deck.id}`}>Учить</a>}
      {deck && <button onClick={() => setEditCard('new')}>Новая карточка</button>}
      <button className="link" onClick={() => setEditDeck('new')}>{deck ? 'Вложенная колода' : 'Новая колода'}</button>
      {deck && <button className="link" onClick={() => setEditDeck(deck)}>Переименовать</button>}
      {deck && <Confirm label="Удалить колоду" text="Колода, вложенные колоды и все их карточки будут удалены."
        onYes={async () => { if (await run(() => remove('decks', deck.id))) location.hash = '#/decks' }} />}
    </div>
    {editDeck && (
      <form key={d?.id ?? 'new'} onSubmit={submitDeck}>
        <input name="name" required maxLength={100} pattern=".*\S.*" placeholder="Название" defaultValue={d?.name} autoFocus />
        <input name="description" placeholder="Описание" defaultValue={d?.description} />
        <button>Сохранить</button>
        <button type="button" className="link" onClick={() => setEditDeck(null)}>Отмена</button>
      </form>
    )}
    {editCard && (
      <form key={c?.id ?? 'new'} onSubmit={submitCard}>
        <textarea name="front" required placeholder="Вопрос" defaultValue={c?.front} autoFocus />
        <textarea name="back" required placeholder="Ответ" defaultValue={c?.back} />
        <textarea name="description" placeholder="Дополнительно" defaultValue={c?.description} />
        <input name="tags" placeholder="Теги через запятую" defaultValue={c?.tags.join(', ')} />
        <select name="deck_id" defaultValue={c?.deck_id ?? deck?.id}>
          {data.decks.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <button>Сохранить</button>
        <button type="button" className="link" onClick={() => setEditCard(null)}>Отмена</button>
      </form>
    )}
    {children.map(x => {
      const ids = tree(data.decks, x.id)
      const n = counts(data, data.cards.filter(k => ids.includes(k.deck_id)))
      return (
        <a key={x.id} className="item" href={`#/decks/${x.id}`}>
          <b>{x.name}</b>
          {x.description && <p>{x.description}</p>}
          <p>Карточек: {n.total}, новых: {n.fresh}, к повторению: {n.due}</p>
          <p>Создана {new Date(x.created_at).toLocaleDateString('ru')}</p>
        </a>
      )
    })}
    {!deck && !children.length && <p>Колод пока нет. Создайте первую.</p>}
    {deck && (<>
      <input type="search" placeholder="Поиск по карточкам" value={query} onChange={e => setQuery(e.target.value)} />
      {tags.length > 0 && (
        <select value={tag} onChange={e => setTag(e.target.value)}>
          <option value="">Все теги</option>
          {tags.map(t => <option key={t}>{t}</option>)}
        </select>
      )}
      {!shown.length && <p>{own.length ? 'Ничего не найдено.' : 'В колоде нет карточек.'}</p>}
      {shown.map(k => (
        <div key={k.id} className="item">
          <b>{k.front}</b>
          <p>{k.back}</p>
          {k.tags.length > 0 && <p>{k.tags.map(t => '#' + t).join(' ')}</p>}
          <div className="row">
            <button className="link" onClick={() => { setEditCard(k); scrollTo(0, 0) }}>Изменить</button>
            <button className="link" onClick={() => run(() => save('cards',
              { deck_id: k.deck_id, front: k.front, back: k.back, description: k.description, tags: k.tags }))}>Дублировать</button>
            <Confirm label="Удалить" text="Удалить эту карточку?" onYes={() => run(() => remove('cards', k.id))} />
          </div>
        </div>
      ))}
    </>)}
  </>)
}
