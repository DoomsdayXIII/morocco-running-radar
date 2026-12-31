import { useEffect, useState, type FormEvent } from 'react'
import { useStore, raceOf, updateRace, putPhoto, getPhoto, delPhoto, allEvents, setState } from '../lib/store.ts'
import { MEDAL_LABEL, fmtDate, fmtTime, isPersonalBest, pace, parseTime, regStatus, results, todayCasa, travelKm, travelTier, category, daysUntil } from '../lib/logic.ts'
import { toICS } from '../lib/ics.ts'
import type { RaceEvent, Stage } from '../lib/types.ts'
import { STAGES, celebrate, external } from './bits.tsx'

const NC = 'Not confirmed'
function download(name: string, text: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
function Photo({ id, label }: { id: string; label: string }) {
  const [src, setSrc] = useState(''), [err, setErr] = useState(''), [v, setV] = useState(0)
  useEffect(() => {
    let url = '', live = true
    getPhoto(id).then(b => { if (live) { url = b ? URL.createObjectURL(b) : ''; setSrc(url) } }).catch(() => setErr('Photos are unavailable in this browser mode.'))
    return () => { live = false; URL.revokeObjectURL(url) }
  }, [id, v])
  return <div className="photo">
    <label>{label}<input type="file" accept={label === 'Certificate' ? 'image/*,application/pdf' : 'image/*'} onChange={async ev => {
      const f = ev.target.files?.[0]; if (!f) return
      if (f.size > 8e6) return setErr('Choose a file under 8 MB.')
      try { await putPhoto(id, f); setErr(''); setV(v + 1) } catch { setErr('Could not save the file.') }
    }} /></label>
    {src && <><a href={src} {...external}><img src={src} alt={label} onError={e => (e.currentTarget.alt = 'Open file')} /></a>
      <button className="link" onClick={() => delPhoto(id).then(() => setV(v + 1))}>Remove</button></>}
    {err && <p className="error">{err}</p>}
  </div>
}

function Finish({ e }: { e: RaceEvent }) {
  const s = useStore(), r = raceOf(s, e.id), old = r.result, today = todayCasa()
  const [km, setKm] = useState(String(old?.km ?? e.distances[0]?.km ?? ''))
  const [time, setTime] = useState(old ? fmtTime(old.seconds) : '')
  const [date, setDate] = useState(old?.date ?? (e.date && e.date <= today ? e.date : today))
  const [notes, setNotes] = useState(old?.notes ?? '')
  const [medal, setMedal] = useState(old?.medal ?? false)
  const [pb, setPb] = useState<boolean | null>(old ? old.pb : null)
  const [msg, setMsg] = useState('')
  const sec = parseTime(time), dist = Number(km.replace(',', '.'))
  const others = results(Object.values(s.races).filter(x => x.eventId !== e.id))
  const autoPb = !!sec && isPersonalBest({ km: dist, seconds: sec, type: e.type }, others)
  function save(ev: FormEvent) {
    ev.preventDefault()
    if (!(dist > 0 && dist < 500)) return setMsg('Enter a distance in km, for example 10 or 21.0975.')
    if (!sec) return setMsg('Enter the time as mm:ss or h:mm:ss.')
    if (!date || date > today) return setMsg('The completion date cannot be in the future.')
    const isPb = pb ?? autoPb
    updateRace(e.id, { stage: 'completed', result: { km: dist, seconds: sec, date, notes, medal, pb: isPb, type: e.type, name: e.name } })
    setMsg('Saved to your race history.')
    if (isPb) celebrate('pb', 'NEW PB! 🎉')
    else if (category(dist) === 'Marathon' && e.type === 'road') celebrate('marathon', 'MARATHONER! 42.195 km conquered. Fenn is in awe.')
    else celebrate('complete', 'Finish line! That one counts.')
  }
  return <form className="card" onSubmit={save} noValidate>
    <h3>{old && r.stage === 'completed' ? 'Your result' : 'Mark as completed'}</h3>
    <div className="row"><label>Distance (km)<input inputMode="decimal" value={km} onChange={x => setKm(x.target.value)} /></label>
      <label>Finish time<input placeholder="55:30" value={time} onChange={x => setTime(x.target.value)} /></label></div>
    <p className="muted">Average pace: {sec ? pace(dist, sec) : '—'}</p>
    <label>Date completed<input type="date" max={today} value={date} onChange={x => setDate(x.target.value)} /></label>
    <label className="check"><input type="checkbox" checked={pb ?? autoPb} onChange={x => setPb(x.target.checked)} />Personal record</label>
    <label className="check"><input type="checkbox" checked={medal} onChange={x => setMedal(x.target.checked)} />I received a medal</label>
    <label>Notes<textarea value={notes} onChange={x => setNotes(x.target.value)} /></label>
    <button className="primary">Save completed race</button>
    {msg && <p role="status">{msg}</p>}
    <Photo id={`${e.id}:medal`} label="Medal photo" /><Photo id={`${e.id}:bib`} label="Bib photo" /><Photo id={`${e.id}:cert`} label="Certificate" />
  </form>
}

export function Detail({ id, close }: { id: string; close: () => void }) {
  const s = useStore(), e = allEvents(s).find(x => x.id === id), today = todayCasa()
  const [finishing, setFinishing] = useState(false)
  if (!e) return <div className="sheet"><button onClick={close}>‹ Back</button><p className="empty">This race is no longer in the list.</p></div>
  const r = raceOf(s, id), km = travelKm(e.city), q = encodeURIComponent(`${e.venue ?? ''} ${e.city} Morocco`.trim())
  const row = (k: string, v?: string | null) => <><dt>{k}</dt><dd>{v || NC}</dd></>
  function setStage(stage: Stage) {
    if (stage === 'completed') return setFinishing(true)
    setFinishing(false)
    updateRace(id, { stage, favorite: stage === 'favorited' ? true : r.favorite })
    if (stage === 'registered') celebrate('registered', 'Bib secured. Let’s train!')
  }
  return <div className="sheet" role="dialog" aria-label={e.name}>
    <button className="back" onClick={close}>‹ Back</button>
    <h2>{e.name}</h2>
    {e.type === 'trail' && <p className="banner">TRAIL / OFF-ROAD — LOWER PRIORITY<br /><small>{e.terrain}</small></p>}
    {!!e.conflicts?.length && <div className="banner warn"><b>Needs verification</b><ul>{e.conflicts.map(c => <li key={c}>{c}</li>)}</ul></div>}
    {e.regUrl && <a className="primary" href={e.regUrl} {...external}>{regStatus(e, today).startsWith('Registration Closed') ? 'Registration page (closed)' : 'Open registration page'}</a>}
    <label>My status<select aria-label="My status" value={finishing ? 'completed' : r.stage} onChange={x => setStage(x.target.value as Stage)}>
      {Object.entries(STAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <dl className="card">
      {row('Date', e.date ? `${fmtDate(e.date, true)}${e.endDate ? ` to ${fmtDate(e.endDate, true)}` : ''}` : null)}
      {e.date && e.date >= today && row('Countdown', `${daysUntil(e.date, today)} days`)}
      {row('City', `${e.city} · ${travelTier(e.city)}${km !== null && km >= 30 ? ` (~${km} km straight line)` : ''}`)}
      {row('Venue / start', e.venue)}
      {row('Surface', e.type === 'trail' ? `Trail: ${e.terrain}` : 'Road')}
      <dt>Distances</dt><dd>{e.distances.map(d => <div key={d.label + d.km}><b>{d.label}</b> · start {d.start ?? NC}{d.date ? ` · ${fmtDate(d.date)}` : ''}{d.fee ? ` · ${d.fee} MAD` : ''}{d.age ? ` · ${d.age}` : ''}{e.type === 'trail' ? ` · D+ ${d.gain != null ? d.gain + ' m' : NC}` : ''}</div>)}</dd>
      {row('Registration status', regStatus(e, today))}
      {row('Opens', e.regOpens && fmtDate(e.regOpens))}
      {row('Deadline', e.deadline && fmtDate(e.deadline))}
      {row('Fee', [e.fee ? `${e.fee} MAD` : e.distances.some(d => d.fee) ? 'See distances' : '', e.feeNote].filter(Boolean).join('. '))}
      {row('Age', e.age ?? (e.distances.some(d => d.age) ? 'See distances' : ''))}
      {row('Eligibility', e.eligibility)}
      {row('Finisher medal', `${MEDAL_LABEL[e.medal]}${e.medalNote ? `. ${e.medalNote}` : ''}`)}
      {row('Organizer', e.organizer)}
      <dt>Website</dt><dd>{e.website ? <a href={e.website} {...external}>{new URL(e.website).hostname}</a> : NC}</dd>
      <dt>Sources</dt><dd>{e.sources.length ? e.sources.map(u => <div key={u}><a href={u} {...external}>{u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 45)}</a></div>) : 'Added by you'}</dd>
      {row('Last verified', e.verified ? `${fmtDate(e.verified)}${e.verification === 'partial' ? ' (some fields only)' : ''}` : 'Not yet rechecked')}
    </dl>
    <div className="row">
      <a className="btn" href={`https://maps.apple.com/?q=${q}`} {...external}>Apple Maps</a>
      <a className="btn" href={`https://www.google.com/maps/search/?api=1&query=${q}`} {...external}>Google Maps</a>
      <button className="btn" disabled={!e.date || e.date < today} onClick={() => download(`${e.id}.ics`, toICS(e, today), 'text/calendar')}>Add to Calendar</button>
    </div>
    {(finishing || r.stage === 'completed') && <Finish key={id} e={e} />}
    {e.custom && <button className="link danger" onClick={() => { if (confirm('Delete this imported race?')) { setState(st => ({ custom: st.custom.filter(c => c.id !== id), races: Object.fromEntries(Object.entries(st.races).filter(([k]) => k !== id)), prefsAt: new Date().toISOString() })); close() } }}>Delete imported race</button>}
  </div>
}
