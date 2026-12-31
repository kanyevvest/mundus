import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { Data, streak } from './data'

const day = (ago: number) => { const d = new Date(); d.setDate(d.getDate() - ago); return d.toLocaleDateString('sv') }

export default function Stats({ data }: { data: Data }) {
  const map = new Map(data.days.map(d => [d.activity_date, d]))
  const count = (date: string) => map.get(date)?.reviewed_cards ?? 0
  const last = (n: number) => Array.from({ length: n }, (_, i) => day(n - 1 - i))
  const sum = (dates: string[]) => dates.reduce((a, d) => a + count(d), 0)
  const total = data.days.reduce((a, d) => a + d.reviewed_cards, 0)
  const dates = [...map.keys()].sort()
  const span = dates[0] ? Math.round((Date.parse(day(0)) - Date.parse(dates[0])) / 864e5) + 1 : 1
  let best = 0, run = 0, prev = 0
  for (const d of dates) {
    run = Date.parse(d) - prev === 864e5 ? run + 1 : 1
    prev = Date.parse(d)
    best = Math.max(best, run)
  }
  // календарь: полные недели, первый ряд — понедельник
  const cells = last(26 * 7 + (new Date().getDay() + 6) % 7 + 1)
  const rows: [string, number][] = [
    ['Всего карточек', data.cards.length], ['Всего ответов', total],
    ['Изучено новых', data.days.reduce((a, d) => a + d.new_cards, 0)], ['Сегодня', count(day(0))],
    ['За 7 дней', sum(last(7))], ['За 30 дней', sum(last(30))],
    ['В среднем за день', Math.round(total / span)], ['Серия дней', streak(data.days)], ['Лучшая серия', best],
  ]
  return (<>
    <h1>Статистика</h1>
    <div className="stats">{rows.map(([label, v]) => <div key={label} className="item"><b>{v}</b><p>{label}</p></div>)}</div>
    <h2>Последние 30 дней</h2>
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={last(30).map(d => ({ date: d.slice(8) + '.' + d.slice(5, 7), 'Ответы': count(d) }))}>
        <XAxis dataKey="date" stroke="#555" fontSize={12} tickLine={false} />
        <Tooltip cursor={false} contentStyle={{ background: '#111', border: '1px solid #1a1a1a' }} />
        <Bar dataKey="Ответы" fill="#2563eb" radius={3} />
      </BarChart>
    </ResponsiveContainer>
    <h2>Активность за полгода</h2>
    <div className="heat">
      {cells.map(d => <i key={d} title={`${d}: ${count(d)}`} style={count(d) ? { background: '#2563eb', opacity: Math.min(1, 0.35 + count(d) / 50) } : undefined} />)}
    </div>
  </>)
}
