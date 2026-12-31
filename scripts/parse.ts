import { CITIES } from '../src/lib/logic.ts'
import type { RaceEvent } from '../src/lib/types.ts'

const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre']
const EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const textOf = (html: string) => html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;/g, '’').replace(/\s+/g, ' ').trim()

export function findDates(text: string): string[] {
  const t = plain(text), out = new Set<string>()
  const add = (y: number, m: number, d: number) => {
    const x = new Date(Date.UTC(y, m, d))
    if (x.getUTCMonth() === m && x.getUTCDate() === d) out.add(x.toISOString().slice(0, 10))
  }
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:er)?\\s+(${[...MONTHS, ...EN].join('|')})\\s+(20\\d\\d)`, 'g')))
    add(+m[3], (MONTHS.indexOf(m[2]) + 1 || EN.indexOf(m[2]) + 1) - 1, +m[1])
  for (const m of t.matchAll(/\b(\d{2})\/(\d{2})\/(20\d\d)\b/g)) add(+m[3], +m[2] - 1, +m[1])
  return [...out].sort()
}
export interface Facts { dates: string[]; prices: number[]; cancelled: boolean; soldout: boolean; medal: boolean; open: boolean }
export function facts(html: string): Facts {
  const t = plain(textOf(html))
  return {
    dates: findDates(t),
    prices: [...new Set([...t.matchAll(/\b(\d{2,4})(?:[.,]00)?\s*(?:mad|dhs?)\b/g)].map(m => +m[1]))].sort((a, b) => a - b),
    cancelled: /(course|evenement|edition|marathon) (est |a ete )?(annulee?|reportee?)\b/.test(t),
    soldout: /\b(sold out|dossards epuises|inscriptions? completes?)\b/.test(t),
    medal: /\b(medaille|finisher medal)/.test(t),
    open: /\binscriptions? (sont )?ouvertes?\b/.test(t),
  }
}
function jsonLdEvent(html: string): any {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1]), items = [j].flat().flatMap((x: any) => x?.['@graph'] ?? [x])
      const hit = items.find((x: any) => /Event/.test(String(x?.['@type'])) && x.startDate)
      if (hit) return hit
    } catch { /* malformed block: ignore */ }
  }
}
/** Build an unverified candidate from a race page, or null if essentials are missing. */
export function candidate(html: string, url: string, today: string): RaceEvent | null {
  const ld = jsonLdEvent(html)
  const title = textOf(ld?.name ?? html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '')
  const text = textOf(html), head = plain(`${title} ${text.slice(0, 4000)}`)
  const date = ld ? String(ld.startDate).slice(0, 10) : findDates(text).find(d => d >= today)
  const place = plain(`${title} ${JSON.stringify(ld?.location ?? '')}`)
  const city = Object.keys(CITIES).find(c => place.includes(plain(c))) ?? Object.keys(CITIES).find(c => head.includes(plain(c)))
  const km = new Set<number>()
  for (const m of head.matchAll(/\b(\d{1,3}(?:[.,]\d{1,4})?)\s*(?:km|k)\b/g)) { const n = +m[1].replace(',', '.'); if (n >= 3 && n <= 170) km.add(n) }
  if (/semi[- ]marathon|half[- ]marathon/.test(head)) km.add(21.0975)
  if (/(?<!semi[- ])(?<!half[- ])\bmarathon\b/.test(plain(title))) km.add(42.195)
  if (!title || !date || !/^\d{4}-\d\d-\d\d$/.test(date) || date < today || !city || !km.size) return null
  if (!/course|run|marathon|trail|10 ?km/.test(head)) return null
  const trail = /\btrail\b|sentier|montagne/.test(plain(title))
  const slug = plain(title).replace(/[^a-z0-9]+/g, '-').slice(0, 50)
  return {
    id: `auto-${slug}-${date}`, name: title.slice(0, 120), date, city, type: trail ? 'trail' : 'road', terrain: trail ? 'Not confirmed' : undefined,
    distances: [...km].sort((a, b) => a - b).map(n => ({ km: n, label: `${n} km` })),
    medal: facts(html).medal ? 'mentioned' : 'none', sources: [url], regUrl: /inscription|evenement|register/.test(url) ? url : undefined,
    website: url, verification: 'unverified', discovered: today, dateUnconfirmed: true,
    conflicts: ['Found automatically. Check every detail on the source page.'],
  }
}
export function allowed(robots: string, path: string): boolean {
  let applies = false, lastWasAgent = false, best = { len: -1, ok: true }
  for (const line of robots.split('\n')) {
    const m = line.replace(/#.*/, '').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i)
    if (!m) continue
    const k = m[1].toLowerCase(), v = m[2]
    if (k === 'user-agent') { applies = (lastWasAgent && applies) || v === '*'; lastWasAgent = true; continue }
    lastWasAgent = false
    if (!applies || !v) continue
    const re = new RegExp('^' + v.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'))
    if (re.test(path) && (v.length > best.len || (v.length === best.len && k === 'allow'))) best = { len: v.length, ok: k === 'allow' }
  }
  return best.ok
}
