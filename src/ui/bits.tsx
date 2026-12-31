import { toggleFavorite, raceOf, useStore } from '../lib/store.ts'
import { MEDAL_LABEL, daysUntil, fmtDate, regStatus, todayCasa, travelKm, travelTier } from '../lib/logic.ts'
import type { RaceEvent, Stage } from '../lib/types.ts'
import type { Mood } from './Fenn.tsx'

export const STAGES: Record<Stage, string> = { discovering: 'Discovering', favorited: 'Favorited', pending: 'Registration Pending', registered: 'Registered', upcoming: 'Upcoming', completed: 'Completed', missed: 'Cancelled / Missed' }
export const celebrate = (mood: Mood, message: string) => window.dispatchEvent(new CustomEvent('celebrate', { detail: { mood, message } }))
export const open = (id: string) => { location.hash = `${location.hash.split('/')[0] || '#home'}/${id}` }
export const external = { target: '_blank', rel: 'noopener noreferrer' }

export function Card({ e }: { e: RaceEvent }) {
  const s = useStore(), r = raceOf(s, e.id), today = todayCasa(), status = regStatus(e, today)
  const km = travelKm(e.city)
  return (
    <article className={`card race ${e.medal === 'confirmed' ? 'medal' : ''}`}>
      <button className="body" onClick={() => open(e.id)}>
        <span className="when">{fmtDate(e.date)}{e.dateUnconfirmed ? ' · needs verification' : ''}</span>
        <strong>{e.name}</strong>
        <span className="muted">{e.city} · {e.distances.map(d => d.label).join(', ')}</span>
        <span className="chips">
          <i className={`chip s-${status.replace(/\s/g, '')}`}>{status}</i>
          <i className={`chip ${e.type}`}>{e.type === 'trail' ? 'Trail' : 'Road'}</i>
          <i className="chip">{travelTier(e.city)}{km !== null && km >= 30 ? ` ~${km} km` : ''}</i>
          {e.medal === 'confirmed' && <i className="chip gold">🏅 Medal confirmed</i>}
          {e.medal === 'mentioned' && <i className="chip">Medal unverified</i>}
          {!!e.conflicts?.length && <i className="chip warn">⚠ Check details</i>}
          {e.deadline && e.deadline >= today && <i className="chip">Closes in {daysUntil(e.deadline, today)}d</i>}
          {r.stage !== 'discovering' && <i className="chip mine">{STAGES[r.stage]}</i>}
        </span>
      </button>
      <button className={`heart ${r.favorite ? 'on' : ''}`} aria-pressed={r.favorite} aria-label={`${r.favorite ? 'Remove' : 'Add'} favorite: ${e.name}`} title={MEDAL_LABEL[e.medal]}
        onClick={() => { if (toggleFavorite(e.id)) celebrate('happy', 'Added to your radar!') }}>{r.favorite ? '♥' : '♡'}</button>
    </article>
  )
}
export const List = ({ items, empty }: { items: RaceEvent[]; empty: string }) =>
  items.length ? <div className="list">{items.map(e => <Card key={e.id} e={e} />)}</div> : <p className="empty">{empty}</p>
