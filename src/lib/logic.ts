import type { Change, Prefs, RaceEvent, Result, UserRace } from './types.ts'

/* ---------- dates: all race dates are plain YYYY-MM-DD calendar days ---------- */
/** Today in Africa/Casablanca. Morocco returned to GMT on 2026-09-20; devices with old
 *  time-zone data would still add an hour, so UTC is used from that date on. */
export function todayCasa(now = new Date()): string {
  if (now.getTime() >= Date.UTC(2026, 8, 20, 1)) return now.toISOString().slice(0, 10)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(now)
}
const utc = (d: string) => Date.parse(d + 'T00:00:00Z')
export const daysUntil = (d: string, today: string) => Math.round((utc(d) - utc(today)) / 86400000)
export const addDays = (d: string, n: number) => new Date(utc(d) + n * 86400000).toISOString().slice(0, 10)
export const fmtDate = (d?: string | null, long = false) => d
  ? new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short', year: 'numeric' }).format(utc(d))
  : 'Not confirmed'
export const eventEnd = (e: RaceEvent) => e.endDate ?? e.date
export const isPast = (e: RaceEvent, today: string) => !!eventEnd(e) && eventEnd(e)! < today

/* ---------- distance and travel ---------- */
export function category(km: number): string {
  const near = (t: number, tol = 0.6) => Math.abs(km - t) <= tol
  if (near(5)) return '5K'; if (near(10)) return '10K'; if (near(15)) return '15K'
  if (near(21.1, 1.2)) return 'Half'; if (near(35, 1)) return '35K'; if (near(40, 1)) return '40K'
  if (near(42.2, 0.4)) return 'Marathon'
  return 'Other'
}
export const CITIES: Record<string, [number, number, string]> = {
  Casablanca: [33.5731, -7.5898, 'Casablanca-Settat'], Mohammedia: [33.686, -7.383, 'Casablanca-Settat'],
  'El Jadida': [33.2316, -8.5007, 'Casablanca-Settat'], Settat: [33.001, -7.6166, 'Casablanca-Settat'],
  Tamesna: [33.827, -6.987, 'Rabat-Salé-Kénitra'], Rabat: [34.0209, -6.8416, 'Rabat-Salé-Kénitra'],
  Kenitra: [34.261, -6.5802, 'Rabat-Salé-Kénitra'], Marrakech: [31.6295, -7.9811, 'Marrakech-Safi'],
  'Lalla Takerkoust': [31.362, -8.132, 'Marrakech-Safi'], Amizmiz: [31.217, -8.249, 'Marrakech-Safi'],
  Essaouira: [31.5085, -9.7595, 'Marrakech-Safi'], Agadir: [30.4278, -9.5981, 'Souss-Massa'],
  Fez: [34.0181, -5.0078, 'Fès-Meknès'], Meknes: [33.8935, -5.5473, 'Fès-Meknès'],
  Tangier: [35.7595, -5.834, 'Tanger-Tétouan-Al Hoceïma'], Chefchaouen: [35.1688, -5.2636, 'Tanger-Tétouan-Al Hoceïma'],
  Ouarzazate: [30.9189, -6.8934, 'Drâa-Tafilalet'], Oujda: [34.6814, -1.9086, 'Oriental'],
  'Beni Mellal': [32.3373, -6.3498, 'Béni Mellal-Khénifra'], Dakhla: [23.6848, -15.958, 'Dakhla-Oued Ed-Dahab'],
  Laayoune: [27.1253, -13.1625, 'Laâyoune-Sakia El Hamra'],
}
/** Straight-line km from central Casablanca. Null when the city is unknown. */
export function travelKm(city: string): number | null {
  const c = CITIES[city]; if (!c) return null
  const r = Math.PI / 180, [a, b] = CITIES.Casablanca, [x, y] = c
  const h = Math.sin((x - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(x * r) * Math.sin((y - b) * r / 2) ** 2
  return Math.round(12742 * Math.asin(Math.sqrt(h)))
}
export function travelTier(city: string): string {
  const d = travelKm(city)
  return d === null ? 'Travel unknown' : d < 30 ? 'Local' : d < 120 ? 'Nearby' : d < 300 ? 'Requires travel' : 'Long-distance trip'
}
export function isRelevant(e: RaceEvent, p: Prefs): boolean {
  if (e.type === 'trail' && !p.trailAlerts) return false
  const d = travelKm(e.city)
  return e.distances.some(x => {
    const c = category(x.km)
    if (!p.distances.includes(c)) return false
    if (x.km <= 16) return d === null || d <= p.shortMaxKm
    return true
  })
}

/* ---------- registration status ---------- */
export type RegStatus = 'Registration Open' | 'Registration Closing Soon' | 'Registration Not Yet Open' | 'Coming Soon' |
  'Registration Closed' | 'Sold Out' | 'Date Unconfirmed' | 'Cancelled' | 'Status Not Confirmed'
export function regStatus(e: RaceEvent, today: string): RegStatus {
  if (e.cancelled) return 'Cancelled'
  if (e.regState === 'soldout') return 'Sold Out'
  if (e.regState === 'closed' || isPast(e, today) || (e.deadline && e.deadline < today)) return 'Registration Closed'
  if (e.regOpens && e.regOpens > today) return 'Registration Not Yet Open'
  if (e.regState === 'open') return e.deadline && daysUntil(e.deadline, today) <= 7 ? 'Registration Closing Soon' : 'Registration Open'
  if (e.dateUnconfirmed) return 'Date Unconfirmed'
  if (e.regState === 'coming') return 'Coming Soon'
  return 'Status Not Confirmed'
}
export const MEDAL_LABEL = {
  confirmed: 'Confirmed finisher medal', mentioned: 'Medal mentioned, not independently verified',
  unconfirmed: 'Medal not confirmed', none: 'No medal information available',
} as const

/* ---------- results, stats, achievements ---------- */
export function parseTime(s: string): number | null {
  const m = s.trim().match(/^(?:(\d{1,3}):)?(\d{1,2}):(\d{2})$/)
  if (!m) return null
  const [h, mi, se] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])]
  if (se > 59 || (m[1] !== undefined && mi > 59)) return null
  const t = h * 3600 + mi * 60 + se
  return t > 0 ? t : null
}
export const fmtTime = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`
}
export const pace = (km: number, seconds: number) => km > 0 && seconds > 0 ? `${fmtTime(Math.round(seconds / km))}/km` : '—'
export function isPersonalBest(r: Pick<Result, 'km' | 'seconds' | 'type'>, previous: Result[]): boolean {
  const c = category(r.km)
  if (r.type === 'trail' || c === 'Other') return false
  const same = previous.filter(p => p.type === 'road' && category(p.km) === c)
  return same.length > 0 && same.every(p => r.seconds < p.seconds)
}
export const results = (races: UserRace[]) => races.filter(r => r.stage === 'completed' && r.result).map(r => r.result!)
export function stats(races: UserRace[]) {
  const done = results(races), count = (c: string) => done.filter(r => category(r.km) === c).length
  const bests: Record<string, Result> = {}
  for (const r of done) {
    const c = category(r.km)
    if (r.type === 'road' && c !== 'Other' && (!bests[c] || r.seconds < bests[c].seconds)) bests[c] = r
  }
  return {
    races: done.length, km: Math.round(done.reduce((a, r) => a + r.km, 0) * 10) / 10,
    medals: done.filter(r => r.medal).length, half: count('Half'), marathon: count('Marathon'),
    k5: count('5K'), k10: count('10K'), k15: count('15K'), trail: done.filter(r => r.type === 'trail').length, bests,
  }
}
export function achievements(races: UserRace[]) {
  const s = stats(races)
  const list: [string, string, boolean][] = [
    ['first', 'First Race', s.races >= 1], ['5k', 'First 5K', s.k5 >= 1], ['10k', 'First 10K', s.k10 >= 1],
    ['half', 'First Half-Marathon', s.half >= 1], ['marathon', 'First Marathon', s.marathon >= 1],
    ['100km', '100 km Raced', s.km >= 100], ['250km', '250 km Raced', s.km >= 250], ['500km', '500 km Raced', s.km >= 500],
    ['10r', '10 Races Completed', s.races >= 10], ['25r', '25 Races Completed', s.races >= 25],
    ['pb', 'New Personal Record', results(races).some(r => r.pb)],
  ]
  return list.map(([id, title, unlocked]) => ({ id, title, unlocked }))
}

/* ---------- duplicates and changes ---------- */
const STOP = new Set(['de', 'du', 'la', 'le', 'les', 'the', 'of', 'edition', 'eme', 'ere', 'international', 'internationale', 'race', 'course', 'casablanca', 'maroc', 'morocco'])
export const tokens = (s: string) => new Set(s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\b\d+\s*(eme|ème|th|rd|nd|st|e)\b/g, ' ').replace(/(\d+)\s*km?\b/g, '$1k').split(/[^a-z0-9]+/)
  .filter(t => t && !STOP.has(t) && !/^(19|20)\d\d$/.test(t)))
export function isDuplicate(a: RaceEvent, b: RaceEvent): boolean {
  if (a.sources.some(u => b.sources.includes(u)) || (a.regUrl && a.regUrl === b.regUrl)) return true
  if (a.city !== b.city || a.type !== b.type) return false
  if (a.date && b.date && Math.abs(daysUntil(a.date, b.date)) > 45) return false
  const x = tokens(a.name), y = tokens(b.name)
  const common = [...x].filter(t => y.has(t)).length
  return common > 0 && common / Math.min(x.size, y.size) >= 0.6
}
/** Merge a new sighting into an existing event without overwriting known facts. */
export function mergeEvent(old: RaceEvent, inc: RaceEvent): RaceEvent {
  const out: RaceEvent = { ...old, sources: [...new Set([...old.sources, ...inc.sources])] }
  const conflicts = new Set(old.conflicts ?? [])
  if (old.date && inc.date && old.date !== inc.date) conflicts.add(`Another source gives the date as ${inc.date}.`)
  if (old.fee && inc.fee && old.fee !== inc.fee) conflicts.add(`Another source gives the fee as ${inc.fee} MAD.`)
  for (const k of ['date', 'fee', 'deadline', 'venue', 'regUrl', 'website', 'organizer'] as const)
    if (out[k] == null && inc[k] != null) (out as any)[k] = inc[k]
  if (conflicts.size) out.conflicts = [...conflicts]
  return out
}
export function diffEvent(a: RaceEvent, b: RaceEvent, today: string): Change[] {
  const out: Change[] = []
  const add = (kind: Change['kind'], message: string) =>
    out.push({ id: `${b.id}:${kind}:${message}`.slice(0, 200), eventId: b.id, kind, message: `${b.name}: ${message}`, date: today })
  if (a.date !== b.date) add('date', `date changed to ${fmtDate(b.date)}`)
  if (a.city !== b.city || a.venue !== b.venue) add('date', `location changed to ${b.venue ?? b.city}`)
  if (a.fee !== b.fee && b.fee) add('price', `fee is now ${b.fee} MAD`)
  if (a.deadline !== b.deadline && b.deadline) add('registration', `deadline is now ${fmtDate(b.deadline)}`)
  if (a.regState !== 'open' && b.regState === 'open') add('registration', 'registration has opened')
  if (a.medal !== 'confirmed' && b.medal === 'confirmed') add('medal', 'finisher medal confirmed')
  if (!a.cancelled && b.cancelled) add('cancelled', 'cancelled or postponed')
  if (b.distances.some(d => !a.distances.some(x => x.km === d.km))) add('distance', 'new distance announced')
  return out
}

/* ---------- reminders ---------- */
export interface Note { key: string; eventId?: string; title: string; body: string }
export function dueNotifications(events: RaceEvent[], races: UserRace[], changes: Change[], prefs: Prefs, today: string): Note[] {
  const mine = new Map(races.map(r => [r.eventId, r])), out: Note[] = []
  for (const e of events) {
    const u = mine.get(e.id), fav = !!u?.favorite, going = u?.stage === 'registered' || u?.stage === 'upcoming'
    if (u?.stage === 'completed' || u?.stage === 'missed') continue
    if (prefs.kinds.deadline && !going && e.deadline && !e.cancelled) {
      const left = daysUntil(e.deadline, today)
      const offsets = fav || u?.stage === 'pending' ? prefs.deadlineDays : isRelevant(e, prefs) ? prefs.deadlineDays.filter(d => d === 3) : []
      const due = offsets.filter(d => d >= left).sort((a, b) => a - b)[0]
      if (left >= 0 && due !== undefined) out.push({
        key: `deadline:${e.id}:${e.deadline}:${due}`, eventId: e.id, title: 'Registration deadline',
        body: `${e.name}: ${left === 0 ? 'closes today' : `${left} day${left > 1 ? 's' : ''} left`} (${fmtDate(e.deadline)})`,
      })
    }
    if (prefs.kinds.event && (fav || going) && e.date && !e.cancelled) {
      const left = daysUntil(e.date, today)
      const due = prefs.eventDays.filter(d => d >= left).sort((a, b) => a - b)[0]
      if (left >= 0 && due !== undefined) out.push({
        key: `event:${e.id}:${e.date}:${due}`, eventId: e.id, title: 'Race coming up',
        body: `${e.name} is ${left === 0 ? 'today' : `in ${left} day${left > 1 ? 's' : ''}`}`,
      })
    }
  }
  for (const c of changes) {
    const e = events.find(x => x.id === c.eventId)
    if (!e || daysUntil(c.date, today) < -7 || isPast(e, today)) continue
    const tracked = !!mine.get(e.id)?.favorite || ['pending', 'registered', 'upcoming'].includes(mine.get(e.id)?.stage ?? '')
    const kind = c.kind === 'distance' || c.kind === 'change' ? 'date' : c.kind
    if (prefs.kinds[kind] && (tracked || isRelevant(e, prefs)))
      out.push({ key: `change:${c.id}`, eventId: e.id, title: c.kind === 'new' ? 'New race' : 'Race update', body: c.message })
  }
  return out
}
export function weeklySummary(events: RaceEvent[], races: UserRace[], changes: Change[], prefs: Prefs, today: string): string[] {
  const favs = new Set(races.filter(r => r.favorite).map(r => r.eventId))
  const live = events.filter(e => !isPast(e, today) && (favs.has(e.id) || isRelevant(e, prefs)))
  return [
    ...changes.filter(c => daysUntil(c.date, today) >= -7 && live.some(e => e.id === c.eventId)).map(c => c.message),
    ...live.filter(e => e.deadline && e.deadline >= today && daysUntil(e.deadline, today) <= 14)
      .map(e => `Deadline ${fmtDate(e.deadline)}: ${e.name}`),
    ...live.filter(e => favs.has(e.id) && e.date).map(e => `Favorite: ${e.name}, ${fmtDate(e.date)} (${daysUntil(e.date!, today)} days)`),
  ]
}
