import sources from './sources.json'
import { admin, must, seedEvents } from './db.ts'
import { allowed, candidate, facts, type Facts } from './parse.ts'
import { isDuplicate, isPast, mergeEvent, todayCasa } from '../src/lib/logic.ts'
import type { Change, RaceEvent } from '../src/lib/types.ts'

const UA = 'MoroccoRunningRadar/1.0 (personal race calendar)'
const robots = new Map<string, string | null>()
async function get(url: string): Promise<string | null> {
  const u = new URL(url)
  if (!robots.has(u.origin)) {
    const r = await fetch(u.origin + '/robots.txt', { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) }).catch(() => null)
    // 404 means no rules; errors or 5xx mean skip the site this time
    robots.set(u.origin, r?.ok ? await r.text() : r && r.status >= 400 && r.status < 500 ? '' : null)
  }
  const rules = robots.get(u.origin)
  if (rules == null || !allowed(rules, u.pathname)) { console.log('skipped (robots or unreachable):', url); return null }
  await new Promise(r => setTimeout(r, 2000)) // be polite
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) })
    if (!r.ok) { console.log(r.status, url); return null }
    return await r.text()
  } catch (e) { console.log('fetch failed:', url, String(e)); return null }
}

const db = admin(), today = todayCasa()
await seedEvents(db)
const events: RaceEvent[] = must(await db.from('events').select('data')).map((r: any) => r.data)
const state = new Map<string, Facts>(must(await db.from('event_sources').select('url,facts')).map((r: any) => [r.url, r.facts]))
const changes: Change[] = [], touched = new Set<string>()
const seen: { url: string; event_id: string | null; facts: Facts | null }[] = []
let reached = 0
const change = (e: RaceEvent, kind: Change['kind'], message: string) =>
  changes.push({ id: `${e.id}:${kind}:${today}:${message}`.slice(0, 200), eventId: e.id, kind, message: `${e.name}: ${message}`, date: today })

// 1. Watch pages of upcoming races
for (const e of events.filter(e => !isPast(e, today))) {
  for (const url of new Set([e.regUrl, e.website, ...e.sources].filter(Boolean) as string[])) {
    const html = await get(url); if (!html) continue
    reached++
    const now = facts(html), old = state.get(url)
    seen.push({ url, event_id: e.id, facts: now })
    if (!old) continue // first visit is the baseline
    const note = (kind: Change['kind'], msg: string) => {
      change(e, kind, msg); touched.add(e.id)
      e.conflicts = [...new Set([...(e.conflicts ?? []), `${today}: ${msg} (${new URL(url).hostname}).`])].slice(-6)
    }
    const added = <T,>(a: T[], b: T[]) => b.filter(x => !a.includes(x))
    if (added(old.dates, now.dates).length) note('date', `a source page now mentions ${added(old.dates, now.dates).join(', ')}; please verify`)
    if (added(old.prices, now.prices).length) note('price', `a source page now mentions ${added(old.prices, now.prices).join(', ')} MAD; please verify`)
    if (!old.cancelled && now.cancelled) note('cancelled', 'a source page mentions cancellation or postponement; please verify')
    if (!old.soldout && now.soldout) { e.regState = 'soldout'; note('registration', 'a source page says sold out') }
    if (!old.open && now.open && e.regState !== 'open') { e.regState = 'open'; note('registration', 'a source page says registration is open') }
    if (!old.medal && now.medal && e.medal !== 'confirmed') { e.medal = 'mentioned'; note('medal', 'a source page now mentions a medal') }
  }
}

// 2. Look for new races on listing pages
for (const s of sources) {
  const html = await get(s.url); if (!html) continue
  reached++
  const links = [...new Set([...html.matchAll(new RegExp(`href=["']([^"']*${s.link})["']`, 'gi'))].map(m => new URL(m[1], s.url).href))]
  console.log(s.url, '→', links.length, 'links')
  for (const url of links.filter(l => !state.has(l) && new URL(l).hostname === new URL(s.url).hostname).slice(0, 15)) {
    const page = await get(url); if (!page) continue
    const c = candidate(page, url, today)
    if (!c) { seen.push({ url, event_id: null, facts: null }); continue }
    const dup = events.find(e => isDuplicate(e, c))
    if (dup) {
      Object.assign(dup, mergeEvent(dup, c)); touched.add(dup.id)
      for (const d of c.distances) if (!dup.distances.some(x => Math.abs(x.km - d.km) < 0.6)) { dup.distances.push(d); change(dup, 'distance', `new distance mentioned: ${d.label}`) }
      seen.push({ url, event_id: dup.id, facts: facts(page) })
    } else {
      events.push(c); touched.add(c.id); change(c, 'new', `new race found, ${c.date} in ${c.city} (unverified)`)
      seen.push({ url, event_id: c.id, facts: facts(page) })
    }
  }
}

if (touched.size) must(await db.from('events').upsert(events.filter(e => touched.has(e.id)).map(e => ({ id: e.id, data: e, updated_at: new Date().toISOString() }))))
if (seen.length) must(await db.from('event_sources').upsert([...new Map(seen.map(x => [x.url, { ...x, checked_at: new Date().toISOString() }])).values()]))
if (changes.length) must(await db.from('event_changes').upsert(changes.map(c => ({ id: c.id, event_id: c.eventId, kind: c.kind, message: c.message, date: c.date })), { onConflict: 'id', ignoreDuplicates: true }))
console.log(`Done: ${reached} pages read, ${touched.size} races updated, ${changes.length} changes.`)
if (!reached) { console.error('No source could be read.'); process.exit(1) }
