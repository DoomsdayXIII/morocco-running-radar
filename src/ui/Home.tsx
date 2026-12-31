import { useEffect, useState } from 'react'
import { useStore, allEvents, allChanges, raceOf } from '../lib/store.ts'
import { daysUntil, fmtDate, isPast, isRelevant, stats, todayCasa } from '../lib/logic.ts'
import { Fenn, type Mood } from './Fenn.tsx'
import { List, open } from './bits.tsx'

export function Home() {
  const s = useStore(), today = todayCasa(), events = allEvents(s), st = stats(Object.values(s.races))
  const live = events.filter(e => !isPast(e, today)).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))
  const mine = (id: string) => raceOf(s, id)
  const going = live.filter(e => ['registered', 'upcoming'].includes(mine(e.id).stage))
  const favs = live.filter(e => mine(e.id).favorite)
  const next = going[0] ?? favs[0]
  const closing = live.filter(e => e.deadline && e.deadline >= today && daysUntil(e.deadline, today) <= 14 && !['registered', 'upcoming', 'completed', 'missed'].includes(mine(e.id).stage) && (mine(e.id).favorite || isRelevant(e, s.prefs)))
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))
  const urgent = closing.find(e => (mine(e.id).favorite || mine(e.id).stage === 'pending') && daysUntil(e.deadline!, today) <= 7)
  const base: [Mood, string] = urgent ? ['alert', `Psst! ${urgent.name} closes in ${daysUntil(urgent.deadline!, today)} days.`]
    : going.length ? ['excited', `${daysUntil(going[0].date!, today)} days to ${going[0].name}. We’ve got this!`]
    : favs.length ? ['stretch', 'Stretching while you decide. Found one you like?']
    : ['sleep', 'No races lined up… wake me when you pick one.']
  const [tap, setTap] = useState(false)
  useEffect(() => { if (tap) { const t = setTimeout(() => setTap(false), 1800); return () => clearTimeout(t) } }, [tap])
  const news = allChanges(s).filter(c => daysUntil(c.date, today) >= -14 && events.some(e => e.id === c.eventId)).slice(0, 6)
  const fresh = live.filter(e => daysUntil(e.discovered, today) >= -14 && isRelevant(e, s.prefs))
  return <>
    <header><p className="muted">{fmtDate(today, true)}</p><h1>Salam, runner</h1></header>
    <section className="card buddy">
      <button aria-label="Say hi to Fenn" onClick={() => setTap(true)}><Fenn mood={tap ? 'happy' : base[0]} size={150} /></button>
      <p className="bubble"><b>Fenn</b><br />{tap ? 'Hi! Ears up, shoes on.' : base[1]}</p>
    </section>
    <section className="tiles">
      {[['Races', st.races], ['km raced', st.km], ['Medals', st.medals], ['Halves', st.half], ['Marathons', st.marathon], ['PBs', Object.keys(st.bests).length]].map(([k, v]) => <div key={k}><b>{v}</b><span>{k}</span></div>)}
    </section>
    <h2>Next up</h2>
    {next ? <button className="card next" onClick={() => open(next.id)}><b>{next.date ? daysUntil(next.date, today) : '?'}</b><span>days<br /><strong>{next.name}</strong><br />{fmtDate(next.date)} · {next.city}</span></button>
      : <p className="empty">Tap ♡ on a race to see your countdown here.</p>}
    <h2>Deadlines within 14 days</h2><List items={closing} empty="No relevant deadlines in the next two weeks." />
    <h2>Favorites</h2><List items={favs} empty="No favorites yet." />
    <h2>What’s New</h2>
    {news.length ? <ul className="card news">{news.map(c => <li key={c.id}><button onClick={() => open(c.eventId)}>{c.message}<small>{fmtDate(c.date)}</small></button></li>)}</ul> : <p className="empty">Nothing new in the last two weeks.</p>}
    <h2>Newly discovered</h2><List items={fresh.slice(0, 4)} empty="Nothing newly discovered." />
  </>
}
