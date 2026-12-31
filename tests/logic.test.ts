import { describe, expect, it } from 'vitest'
import seed from '../src/data/events.json'
import * as L from '../src/lib/logic.ts'
import { toICS } from '../src/lib/ics.ts'
import { defaultPrefs, type RaceEvent, type UserRace } from '../src/lib/types.ts'
const events = seed as RaceEvent[]
const get = (id: string) => events.find(e => e.id === id)!
const fav = (id: string): UserRace => ({ eventId: id, favorite: true, stage: 'favorited', updatedAt: 'x' })
const done = (km: number, seconds: number, extra = {}): UserRace => ({ eventId: `${km}-${seconds}`, favorite: false, stage: 'completed', updatedAt: 'x', result: { km, seconds, date: '2026-01-01', pb: false, medal: true, notes: '', type: 'road', name: 'r', ...extra } })

describe('dates and timezone', () => {
  it('uses GMT after Morocco’s September 2026 change, whatever the device tz data says', () => {
    expect(L.todayCasa(new Date('2026-12-31T23:30:00Z'))).toBe('2026-12-31')
    expect(L.todayCasa(new Date('2027-01-01T00:00:00Z'))).toBe('2027-01-01')
  })
  it('counts calendar days and never shifts the day', () => {
    expect(L.daysUntil('2027-01-03', '2026-12-31')).toBe(3)
    expect(L.addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(L.fmtDate('2027-01-10', true)).toContain('Sunday')
    expect(L.fmtDate(undefined)).toBe('Not confirmed')
  })
})
describe('pace, times, stats', () => {
  it('parses times and rejects bad input', () => {
    expect(L.parseTime('55:00')).toBe(3300); expect(L.parseTime('1:45:30')).toBe(6330)
    for (const bad of ['', 'abc', '10:75', '1:75:00', '0:00', '-5:00']) expect(L.parseTime(bad)).toBeNull()
  })
  it('computes pace', () => { expect(L.pace(10, 3300)).toBe('5:30/km'); expect(L.pace(0, 100)).toBe('—') })
  it('counts only completed races and unlocks achievements from them', () => {
    const races = [done(10, 3300), done(21.0975, 7000), fav('rabat-marathon-2027')]
    expect(L.stats(races)).toMatchObject({ races: 2, km: 31.1, half: 1, marathon: 0, medals: 2 })
    const got = L.achievements(races).filter(a => a.unlocked).map(a => a.id)
    expect(got).toEqual(['first', '10k', 'half'])
    expect(L.achievements([]).some(a => a.unlocked)).toBe(false)
  })
  it('flags a PB only when it beats an earlier road race of that distance', () => {
    const prev = L.results([done(10, 3300)])
    expect(L.isPersonalBest({ km: 10, seconds: 3200, type: 'road' }, prev)).toBe(true)
    expect(L.isPersonalBest({ km: 10, seconds: 3400, type: 'road' }, prev)).toBe(false)
    expect(L.isPersonalBest({ km: 10, seconds: 3000, type: 'trail' }, prev)).toBe(false)
    expect(L.isPersonalBest({ km: 5, seconds: 1000, type: 'road' }, prev)).toBe(false)
  })
})
describe('status, travel, seed data', () => {
  it('derives registration status without guessing', () => {
    expect(L.regStatus(get('casa-downtown-2027'), '2026-12-31')).toBe('Registration Closing Soon')
    expect(L.regStatus(get('casa-downtown-2027'), '2027-01-07')).toBe('Registration Closed')
    expect(L.regStatus(get('hay-mohammadi-10k-2027'), '2026-12-31')).toBe('Status Not Confirmed')
    expect(L.regStatus({ ...get('casa-downtown-2027'), cancelled: true }, '2026-12-31')).toBe('Cancelled')
  })
  it('keeps distant short races out of suggestions, and trail opt-in', () => {
    const short = { ...get('hay-mohammadi-10k-2027'), city: 'Marrakech' }
    expect(L.isRelevant(short, defaultPrefs)).toBe(false)
    expect(L.isRelevant(get('marrakech-marathon-2027'), defaultPrefs)).toBe(true)
    expect(L.isRelevant(get('amizmiz-2027'), defaultPrefs)).toBe(false)
    expect(L.travelTier('Casablanca')).toBe('Local'); expect(L.travelTier('Rabat')).toBe('Nearby')
    expect(L.travelTier('Marrakech')).toBe('Requires travel'); expect(L.travelTier('Nowhere')).toBe('Travel unknown')
  })
  it('seed records have unique ids, sources and no false medal claims', () => {
    expect(new Set(events.map(e => e.id)).size).toBe(events.length)
    expect(events.every(e => e.sources.length && e.distances.length)).toBe(true)
    expect(events.filter(e => e.medal === 'confirmed').map(e => e.id)).toEqual(['casa-downtown-2027'])
    for (const a of events) for (const b of events) if (a !== b) expect(L.isDuplicate(a, b), `${a.id}/${b.id}`).toBe(false)
  })
  it('spots duplicates and keeps conflicting facts visible', () => {
    const a = get('hay-mohammadi-10k-2027')
    const b = { ...a, id: 'z', name: '10 km Hay Mohammadi', date: '2027-01-04', regUrl: undefined, sources: ['https://other'] }
    expect(L.isDuplicate(a, b)).toBe(true)
    const m = L.mergeEvent(a, b)
    expect(m.date).toBe(a.date); expect(m.conflicts?.[0]).toContain('2027-01-04'); expect(m.sources).toContain('https://other')
  })
})
describe('reminders', () => {
  const run = (today: string, races = [fav('casa-downtown-2027')]) => L.dueNotifications([get('casa-downtown-2027')], races, [], defaultPrefs, today)
  it('sends only the nearest offset, never after the deadline', () => {
    expect(run('2026-12-31').map(n => n.key)).toEqual(['deadline:casa-downtown-2027:2027-01-06:7', 'event:casa-downtown-2027:2027-01-10:30'])
    expect(run('2027-01-07').some(n => n.key.startsWith('deadline'))).toBe(false)
    expect(run('2027-01-11')).toEqual([])
  })
  it('stops deadline reminders once registered', () => {
    expect(run('2026-12-31', [{ ...fav('casa-downtown-2027'), stage: 'registered' }]).some(n => n.key.startsWith('deadline'))).toBe(false)
  })
  it('builds calendar files with alarms', () => {
    const ics = toICS(get('casa-downtown-2027'), '2026-12-31')
    expect(ics).toContain('DTSTART;VALUE=DATE:20270110'); expect(ics).toContain('TRIGGER:-P7D'); expect(ics).toContain('Registration closes')
  })
})
