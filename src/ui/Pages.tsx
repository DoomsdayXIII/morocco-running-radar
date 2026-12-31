import { useEffect, useState } from 'react'
import { useStore, allEvents, raceOf, setPrefs, getState, setState, resetAll, getPhoto, putPhoto, photoKeys, clearPhotos } from '../lib/store.ts'
import { achievements, fmtDate, fmtTime, pace, results, stats, todayCasa, category, isPast } from '../lib/logic.ts'
import { supabase, signIn, signOut, sync, enablePush, pushBlocker, currentEmail } from '../lib/cloud.ts'
import type { Prefs, Stage } from '../lib/types.ts'
import { List, STAGES, open, celebrate } from './bits.tsx'
import { Fenn } from './Fenn.tsx'

export function MyRaces() {
  const s = useStore(), events = allEvents(s), today = todayCasa()
  const [tab, setTab] = useState<Stage>('favorited')
  const inTab = (t: Stage) => events.filter(e => {
    const r = raceOf(s, e.id)
    if (t === 'favorited') return r.favorite && r.stage !== 'completed'
    if (t === 'discovering') return r.stage === 'discovering' && !isPast(e, today)
    if (t === 'upcoming') return ['registered', 'upcoming'].includes(r.stage) && !isPast(e, today)
    return r.stage === t
  }).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))
  return <><h1>My Races</h1>
    <div className="quick">{(Object.keys(STAGES) as Stage[]).map(k => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{STAGES[k]} {inTab(k).length}</button>)}</div>
    <List items={inTab(tab)} empty={`Nothing in “${STAGES[tab]}” yet. Change a race’s status from its detail page.`} />
  </>
}

export function Calendar() {
  const s = useStore(), events = allEvents(s), today = todayCasa()
  const [month, setMonth] = useState(today.slice(0, 7)), [day, setDay] = useState('')
  const [y, m] = month.split('-').map(Number)
  const shift = (n: number) => { setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)); setDay('') }
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const items = (d: string) => events.flatMap(e => {
    const out: { id: string; kind: string; text: string }[] = []
    if (e.date && d >= e.date && d <= (e.endDate ?? e.date)) {
      const r = raceOf(s, e.id)
      out.push({ id: e.id, kind: r.stage === 'completed' ? 'done' : r.favorite ? 'fav' : 'race', text: e.name })
    }
    if (e.deadline === d) out.push({ id: e.id, kind: 'dead', text: `Registration deadline: ${e.name}` })
    return out
  })
  const days = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  const shown = (day ? [day] : days).flatMap(d => items(d).map(i => ({ ...i, d })))
  return <><h1>Calendar</h1>
    <div className="row mhead"><button className="btn" aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
      <b>{new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, 1))}</b>
      <button className="btn" aria-label="Next month" onClick={() => shift(1)}>›</button></div>
    <div className="cal">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <small key={i}>{d}</small>)}
      {Array.from({ length: lead }, (_, i) => <span key={'x' + i} />)}
      {days.map(d => <button key={d} className={`${d === today ? 'today' : ''} ${d === day ? 'sel' : ''}`} onClick={() => setDay(d === day ? '' : d)}>{Number(d.slice(8))}<span>{items(d).slice(0, 4).map((i, n) => <i key={n} className={i.kind} />)}</span></button>)}
    </div>
    <p className="legend"><i className="race" />Race <i className="fav" />Favorite <i className="dead" />Deadline <i className="done" />Completed</p>
    {shown.length ? <ul className="card news">{shown.map((i, n) => <li key={n}><button onClick={() => open(i.id)}><i className={`dot ${i.kind}`} />{i.text}<small>{fmtDate(i.d)}</small></button></li>)}</ul> : <p className="empty">Nothing on {day ? fmtDate(day) : 'the radar this month'}.</p>}
  </>
}

export function Achievements() {
  const s = useStore(), races = Object.values(s.races), st = stats(races)
  const history = results(races.filter(r => r.stage === 'completed')).sort((a, b) => b.date.localeCompare(a.date))
  const list = achievements(races)
  return <><h1>Achievements</h1>
    <section className="tiles">{[['Races', st.races], ['km raced', st.km], ['Medals', st.medals], ['5K', st.k5], ['10K', st.k10], ['15K', st.k15], ['Halves', st.half], ['Marathons', st.marathon], ['Trail', st.trail]].map(([k, v]) => <div key={k}><b>{v}</b><span>{k}</span></div>)}</section>
    <h2>Badges ({list.filter(a => a.unlocked).length}/{list.length})</h2>
    <div className="badges">{list.map(a => <button key={a.id} disabled={!a.unlocked} onClick={() => celebrate(a.id === 'marathon' ? 'marathon' : a.id === 'pb' ? 'pb' : 'complete', a.id === 'pb' ? 'NEW PB!' : `${a.title}!`)}><span>{a.unlocked ? (a.id === 'marathon' ? '👑' : '🏅') : '🔒'}</span>{a.title}</button>)}</div>
    <h2>Personal bests</h2>
    {Object.keys(st.bests).length ? <dl className="card">{Object.entries(st.bests).map(([k, r]) => <div className="pair" key={k}><dt>{k}</dt><dd>{fmtTime(r.seconds)} · {pace(r.km, r.seconds)}<small> {r.name}</small></dd></div>)}</dl> : <p className="empty">Your road bests appear after you log a finish.</p>}
    <h2>Race history</h2>
    {history.length ? <ul className="card news">{races.filter(r => r.stage === 'completed' && r.result).sort((a, b) => b.result!.date.localeCompare(a.result!.date)).map(r => <li key={r.eventId}><button onClick={() => open(r.eventId)}>{r.result!.medal ? '🏅 ' : ''}{r.result!.name}<small>{fmtDate(r.result!.date)} · {category(r.result!.km)} · {fmtTime(r.result!.seconds)} · {pace(r.result!.km, r.result!.seconds)}{r.result!.pb ? ' · PB' : ''}</small></button></li>)}</ul>
      : <div className="empty"><Fenn mood="sleep" size={100} /><p>Races count only when you mark them completed.</p></div>}
  </>
}

const toData = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(b) })

export function Settings() {
  const s = useStore(), p = s.prefs
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [who, setWho] = useState<string | null>(null), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { currentEmail().then(setWho).catch(() => {}) }, [])
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg('')
    try { await fn(); setMsg(ok); setWho(await currentEmail()) } catch (e) { setMsg(e instanceof Error ? e.message : 'Something went wrong.') } finally { setBusy(false) }
  }
  const check = (label: string, on: boolean, set: (v: boolean) => void) => <label className="check" key={label}><input type="checkbox" checked={on} onChange={x => set(x.target.checked)} />{label}</label>
  const toggle = <T,>(a: T[], v: T, on: boolean) => on ? [...a, v] : a.filter(x => x !== v)
  async function exportData() {
    const photos: Record<string, string> = {}
    try { for (const k of await photoKeys()) { const b = await getPhoto(String(k)); if (b) photos[String(k)] = await toData(b) } } catch { setMsg('Photos could not be read; exporting the rest.') }
    const { races, prefs, custom } = getState()
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'mrr', races, prefs, custom, photos })], { type: 'application/json' })); a.download = `running-radar-${todayCasa()}.json`; a.click()
  }
  async function importData(f?: File) {
    if (!f) return
    try {
      const d = JSON.parse(await f.text())
      if (d.app !== 'mrr' || typeof d.races !== 'object' || !Array.isArray(d.custom)) throw 0
      setState(st => ({ races: { ...st.races, ...d.races }, custom: d.custom, prefs: { ...st.prefs, ...d.prefs }, prefsAt: new Date().toISOString() }))
      for (const [k, v] of Object.entries(d.photos ?? {})) if (String(v).startsWith('data:')) await putPhoto(k, await (await fetch(String(v))).blob())
      setMsg('Backup restored.')
    } catch { setMsg('That file is not a Running Radar backup.') }
  }
  const blocker = pushBlocker()
  return <><h1>Settings</h1>
    {msg && <p className="banner" role="status">{msg}</p>}
    <section className="card"><h3>Account & sync</h3>
      {!supabase ? <p className="muted">Not connected. Everything works on this device; email, push and automatic discovery need the setup in the README.</p>
        : who ? <><p>Signed in as {who}</p><div className="row"><button className="btn" disabled={busy} onClick={() => run(sync, 'Synced.')}>Sync now</button><button className="btn" onClick={() => run(signOut, 'Signed out.')}>Sign out</button></div></>
        : <><label>Email<input type="email" autoComplete="username" value={email} onChange={x => setEmail(x.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={x => setPassword(x.target.value)} /></label><button className="primary" disabled={busy || !email || !password} onClick={() => run(() => signIn(email, password), 'Signed in and synced.')}>Sign in</button></>}
    </section>
    <section className="card"><h3>Notifications</h3>
      <p className="muted">Alerts warn you about openings, deadlines and changes while the app is closed. A server job checks once a day (08:00 Casablanca).</p>
      <button className="primary" disabled={!!blocker || busy} onClick={() => run(enablePush, 'Push enabled on this device.')}>Enable iPhone notifications</button>
      {blocker && <p className="muted">{blocker}</p>}
      <label>Send email to<input type="email" placeholder="you@gmail.com" value={p.email} onChange={x => setPrefs({ email: x.target.value })} /></label>
      {check('Push', p.push, v => setPrefs({ push: v }))}{check('Email', p.emailOn, v => setPrefs({ emailOn: v }))}
      {check('Weekly radar summary (Monday)', p.weekly, v => setPrefs({ weekly: v }))}{check('Daily alert when something important happens', p.daily, v => setPrefs({ daily: v }))}
      <h4>Notify me about</h4>
      {Object.entries({ new: 'New races', registration: 'Registration changes', date: 'Date or location changes', price: 'Price changes', medal: 'Medal confirmations', cancelled: 'Cancellations', deadline: 'Deadline reminders', event: 'My race reminders' }).map(([k, l]) => check(l, p.kinds[k as keyof Prefs['kinds']], v => setPrefs({ kinds: { ...p.kinds, [k]: v } })))}
      <h4>Before registration closes</h4><div className="inline">{[30, 14, 7, 3, 1].map(n => check(`${n}d`, p.deadlineDays.includes(n), v => setPrefs({ deadlineDays: toggle(p.deadlineDays, n, v) })))}</div>
      <h4>Before my races</h4><div className="inline">{[30, 7, 1].map(n => check(`${n}d`, p.eventDays.includes(n), v => setPrefs({ eventDays: toggle(p.eventDays, n, v) })))}</div>
    </section>
    <section className="card"><h3>Distances & travel</h3>
      <div className="inline">{['5K', '10K', '15K', 'Half', '35K', '40K', 'Marathon', 'Other'].map(d => check(d, p.distances.includes(d), v => setPrefs({ distances: toggle(p.distances, d, v) })))}</div>
      <label>For 5K–15K, suggest races<select value={p.shortMaxKm} onChange={x => setPrefs({ shortMaxKm: Number(x.target.value) })}><option value={30}>In Casablanca only</option><option value={75}>Casablanca and close by (75 km)</option><option value={110}>Within 110 km (default)</option><option value={2000}>Anywhere in Morocco</option></select></label>
      <p className="muted">Half-marathons and marathons are suggested from any city, labelled by travel needed.</p>
      {check('Alert me about trail races too', p.trailAlerts, v => setPrefs({ trailAlerts: v }))}
    </section>
    <section className="card"><h3>Appearance & time</h3>
      <label>Theme<select aria-label="Theme" value={p.theme} onChange={x => setPrefs({ theme: x.target.value as Prefs['theme'] })}><option value="dark">Dark</option><option value="light">Light</option></select></label>
      <p className="muted">Timezone: Africa/Casablanca (GMT).</p>
    </section>
    <section className="card"><h3>Data & privacy</h3>
      <p className="muted">Photos stay on this device only. Export a backup now and then: deleting the app removes local data.</p>
      <button className="btn" onClick={exportData}>Export backup</button>
      <label>Restore backup<input type="file" accept="application/json,.json" onChange={x => importData(x.target.files?.[0])} /></label>
      <button className="link danger" onClick={async () => { if (confirm('Erase races, results and photos on this device?')) { await signOut().catch(() => {}); resetAll(); await clearPhotos().catch(() => {}); setMsg('Local data erased. Delete cloud data in Supabase → Authentication.') } }}>Erase data on this device</button>
    </section>
  </>
}
