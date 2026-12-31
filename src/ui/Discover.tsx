import { useState, type FormEvent } from 'react'
import { useStore, allEvents, addCustom } from '../lib/store.ts'
import { CITIES, addDays, category, isPast, regStatus, todayCasa, travelKm } from '../lib/logic.ts'
import type { RaceEvent } from '../lib/types.ts'
import { List } from './bits.tsx'
import { RaceMap } from './RaceMap.tsx'

const blank = { dist: '', city: '', region: '', status: '', price: '', from: '', to: '', travel: '', medal: false, deadline: false, q: '' }
function monthRange(today: string, start: number, n: number): [string, string] {
  const [y, m] = today.split('-').map(Number)
  const at = (off: number, day: number) => new Date(Date.UTC(y, m - 1 + off, day)).toISOString().slice(0, 10)
  const from = start === 0 ? today : at(start, 1)
  return [from, at(start + n, 0)]
}
const fees = (e: RaceEvent) => [e.fee, ...e.distances.map(d => d.fee)].filter((x): x is number => x != null)

function Import({ done }: { done: () => void }) {
  const [err, setErr] = useState('')
  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const g = (k: string) => String(new FormData(ev.currentTarget).get(k) ?? '').trim()
    const km = g('km').split(/[\s;/]+/).filter(Boolean).map(x => Number(x.replace(',', '.'))), url = g('url'), today = todayCasa()
    if (!g('name') || !g('date') || !g('city')) return setErr('Name, date and city are required.')
    if (!km.length || km.some(n => !(n > 0 && n < 500))) return setErr('Distances must be numbers, e.g. 10 21.1')
    if (url && !/^https?:\/\/\S+\.\S+/.test(url)) return setErr('The link must start with https://')
    const fee = g('fee') ? Number(g('fee')) : undefined
    if (fee !== undefined && !(fee >= 0)) return setErr('The fee must be a number.')
    const msg = addCustom({
      id: `my-${Date.now()}`, name: g('name'), date: g('date'), city: g('city'), type: g('type') as 'road' | 'trail', terrain: g('type') === 'trail' ? 'Not confirmed' : undefined,
      distances: km.map(n => ({ km: n, label: `${n} km` })), fee, deadline: g('deadline') || undefined, medal: 'none',
      website: url || undefined, sources: url ? [url] : [], verification: 'unverified', discovered: today, custom: true,
    })
    msg ? setErr(msg) : done()
  }
  return <form className="card" onSubmit={submit} noValidate>
    <h3>Import a race you found</h3>
    <label>Name<input name="name" /></label>
    <div className="row"><label>Date<input name="date" type="date" /></label><label>Deadline<input name="deadline" type="date" /></label></div>
    <label>City<input name="city" list="cities" /></label><datalist id="cities">{Object.keys(CITIES).map(c => <option key={c}>{c}</option>)}</datalist>
    <div className="row"><label>Distances (km)<input name="km" placeholder="10 21.1" /></label><label>Fee (MAD)<input name="fee" inputMode="numeric" /></label></div>
    <label>Surface<select name="type"><option value="road">Road</option><option value="trail">Trail</option></select></label>
    <label>Link<input name="url" type="url" placeholder="https://" /></label>
    <button className="primary">Add race</button>{err && <p className="error">{err}</p>}
  </form>
}

export function Discover() {
  const s = useStore(), today = todayCasa()
  const [f, setF] = useState(blank), [sort, setSort] = useState('date'), [more, setMore] = useState(false), [map, setMap] = useState(false), [adding, setAdding] = useState(false), [past, setPast] = useState(false)
  const events = allEvents(s)
  const up = (p: Partial<typeof blank>) => setF({ ...f, ...p })
  const list = events.filter(e => {
    const km = travelKm(e.city), end = e.endDate ?? e.date
    return (past || !isPast(e, today))
      && (!f.q || `${e.name} ${e.city}`.toLowerCase().includes(f.q.toLowerCase()))
      && (!f.dist || e.distances.some(d => category(d.km) === f.dist))
      && (!f.city || e.city === f.city) && (!f.region || CITIES[e.city]?.[2] === f.region)
      && (!f.status || regStatus(e, today) === f.status || (f.status === 'open' && /Open$|Closing Soon/.test(regStatus(e, today)) && regStatus(e, today) !== 'Registration Not Yet Open'))
      && (!f.price || fees(e).some(x => x <= Number(f.price)))
      && (!f.from || (!!end && end >= f.from)) && (!f.to || (!!e.date && e.date <= f.to))
      && (!f.travel || (km !== null && km <= Number(f.travel)))
      && (!f.medal || e.medal === 'confirmed')
      && (!f.deadline || (!!e.deadline && e.deadline >= today && e.deadline <= addDays(today, 30)))
  }).sort((a, b) => {
    const k: Record<string, (e: RaceEvent) => number | string> = {
      date: e => e.date ?? '9', deadline: e => e.deadline && e.deadline >= today ? e.deadline : '9',
      price: e => Math.min(1e9, ...fees(e)), near: e => travelKm(e.city) ?? 1e9,
      long: e => -Math.max(...e.distances.map(d => d.km)), new: e => -Date.parse(e.discovered),
    }
    const x = k[sort](a), y = k[sort](b)
    return x < y ? -1 : x > y ? 1 : (a.date ?? '9').localeCompare(b.date ?? '9')
  })
  const quick: [string, Partial<typeof blank>][] = [
    ...([['This month', 0, 1], ['Next month', 1, 1], ['Next 3 months', 0, 3], ['Next 6 months', 0, 6]] as const).map(([l, a, n]) => { const [from, to] = monthRange(today, a, n); return [l, { from, to }] as [string, Partial<typeof blank>] }),
    ['This year', { from: today, to: today.slice(0, 4) + '-12-31' }], ['2027', { from: '2027-01-01', to: '2027-12-31' }],
    ['Half-marathons', { dist: 'Half' }], ['Marathons', { dist: 'Marathon' }], ['Casablanca only', { city: 'Casablanca' }], ['Medal confirmed', { medal: true }], ['Registration open now', { status: 'open' }],
  ]
  const active = (p: Partial<typeof blank>) => Object.entries(p).every(([k, v]) => (f as any)[k] === v)
  const sel = (label: string, key: keyof typeof blank, opts: [string, string][]) =>
    <label>{label}<select aria-label={label} value={f[key] as string} onChange={x => up({ [key]: x.target.value })}><option value="">Any</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
  const same = (a: string[]) => [...new Set(a)].sort().map(x => [x, x] as [string, string])
  return <>
    <h1>Discover</h1>
    <input type="search" aria-label="Search races" placeholder="Search race or city" value={f.q} onChange={x => up({ q: x.target.value })} />
    <div className="quick">{quick.map(([l, p]) => <button key={l} className={active(p) ? 'on' : ''} onClick={() => up(active(p) ? Object.fromEntries(Object.keys(p).map(k => [k, (blank as any)[k]])) : p)}>{l}</button>)}</div>
    <div className="row">
      <button className="btn" onClick={() => setMore(!more)}>Filters</button>
      <button className="btn" onClick={() => setF(blank)}>Clear</button>
      <button className="btn" onClick={() => setMap(!map)}>{map ? 'Hide map' : 'Map'}</button>
      <button className="btn" onClick={() => setAdding(!adding)}>＋ Import</button>
    </div>
    <label>Sort by<select value={sort} onChange={x => setSort(x.target.value)}>
      <option value="date">Soonest race</option><option value="deadline">Soonest registration deadline</option><option value="price">Lowest price</option><option value="near">Closest location</option><option value="long">Longest distance</option><option value="new">Recently discovered</option></select></label>
    {more && <div className="card grid">
      {sel('Distance', 'dist', ['5K', '10K', '15K', 'Half', '35K', '40K', 'Marathon', 'Other'].map(x => [x, x]))}
      {sel('City', 'city', same(events.map(e => e.city)))}
      {sel('Region', 'region', same(events.map(e => CITIES[e.city]?.[2]).filter(Boolean) as string[]))}
      {sel('Status', 'status', [['open', 'Open (any)'], ...same(events.map(e => regStatus(e, today)))])}
      {sel('Max price', 'price', ['100', '150', '200', '300'].map(x => [x, x + ' MAD']))}
      {sel('Travel distance', 'travel', [['30', 'Under 30 km'], ['120', 'Under 120 km'], ['300', 'Under 300 km']])}
      <label>From<input type="date" value={f.from} onChange={x => up({ from: x.target.value })} /></label>
      <label>To<input type="date" value={f.to} onChange={x => up({ to: x.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={f.deadline} onChange={x => up({ deadline: x.target.checked })} />Deadline within 30 days</label>
      <label className="check"><input type="checkbox" checked={past} onChange={x => setPast(x.target.checked)} />Show past races</label>
    </div>}
    {adding && <Import done={() => setAdding(false)} />}
    {map && <RaceMap events={list} />}
    <h2>Road races ({list.filter(e => e.type === 'road').length})</h2>
    <List items={list.filter(e => e.type === 'road')} empty={f.dist === '35K' || f.dist === '40K' ? `No verified ${f.dist} road race has been found yet.` : 'No road races match these filters.'} />
    <h2 className="trailhead">TRAIL / OFF-ROAD — LOWER PRIORITY</h2>
    <List items={list.filter(e => e.type === 'trail')} empty="No trail races match these filters." />
  </>
}
