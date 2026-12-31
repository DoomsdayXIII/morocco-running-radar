import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import seed from '../src/data/events.json'
import { allowed, candidate, facts, findDates } from '../scripts/parse.ts'
import { plan, pushPayload } from '../scripts/notify-core.ts'
import type { RaceEvent, UserRace } from '../src/lib/types.ts'

describe('discovery parsing', () => {
  it('reads French and numeric dates, rejects impossible ones', () => {
    expect(findDates('Le 10 janvier 2027, puis 21/03/2027 et 31 février 2027')).toEqual(['2027-01-10', '2027-03-21'])
  })
  it('builds only unverified candidates and needs date, city and distance', () => {
    const c = candidate('<h1>10 km de Mohammedia</h1><p>Course le 5 mai 2027. Médaille. 100 DH</p>', 'https://x.ma/evenement/1', '2026-12-31')!
    expect(c).toMatchObject({ date: '2027-05-05', city: 'Mohammedia', medal: 'mentioned', verification: 'unverified', dateUnconfirmed: true })
    expect(candidate('<h1>Gala dinner</h1>', 'https://x.ma/a', '2026-12-31')).toBeNull()
  })
  it('extracts change signals', () => {
    expect(facts('<p>La course est annulée. 150 MAD</p>')).toMatchObject({ cancelled: true, prices: [150] })
  })
  it('honours robots.txt', () => {
    const r = 'User-agent: *\nDisallow: /private\nAllow: /private/ok'
    expect(allowed(r, '/events')).toBe(true); expect(allowed(r, '/private/x')).toBe(false); expect(allowed(r, '/private/ok')).toBe(true)
    expect(allowed('User-agent: *\nDisallow: /', '/a')).toBe(false)
  })
})
describe('notification plan', () => {
  const events = seed as RaceEvent[]
  const races: UserRace[] = [{ eventId: 'casa-downtown-2027', favorite: true, stage: 'favorited', updatedAt: 'x' }]
  it('never repeats what was logged, per channel', () => {
    const first = plan(events, races, [], {}, new Set(), '2026-12-31')
    expect(first.push.length).toBeGreaterThan(0)
    const sent = new Set(first.push.map(n => `push|${n.key}`))
    const second = plan(events, races, [], {}, sent, '2026-12-31')
    expect(second.push).toEqual([]); expect(second.email.length).toBe(first.email.length)
  })
  it('respects disabled channels and adds the Monday summary', () => {
    expect(plan(events, races, [], { push: false }, new Set(), '2027-01-04').push).toEqual([])
    expect(plan(events, races, [], {}, new Set(), '2027-01-04').email.some(n => n.key === 'weekly:2027-01-04')).toBe(true)
  })
  it('bundles several alerts into one push', () => {
    expect(pushPayload([{ key: 'a', title: 't', body: 'x' }, { key: 'b', title: 't', body: 'y' }]).title).toContain('2 updates')
  })
})
describe('database schema (real Postgres, stubbed Supabase auth)', () => {
  it('applies twice, validates rows and isolates users', async () => {
    const db = new PGlite()
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
      grant usage on schema auth to authenticated;`)
    const sql = readFileSync('supabase/schema.sql', 'utf8')
    await db.exec(sql); await db.exec(sql)
    const a = '00000000-0000-0000-0000-00000000000a', b = '00000000-0000-0000-0000-00000000000b'
    await db.query('insert into auth.users values ($1),($2)', [a, b])
    for (const e of seed) await db.query('insert into events(id,data) values ($1,$2)', [e.id, e])
    await expect(db.query(`insert into user_races(user_id,event_id,stage) values ('${a}','x','nonsense')`)).rejects.toThrow()
    await db.exec(`set role authenticated; set app.uid = '${a}'`)
    await db.query(`insert into user_races(user_id,event_id,favorite) values ('${a}','x',true)`)
    await expect(db.query(`insert into user_races(user_id,event_id) values ('${b}','y')`)).rejects.toThrow()
    await expect(db.query(`delete from events`)).rejects.toThrow()
    await db.exec(`set app.uid = '${b}'`)
    expect((await db.query('select * from user_races')).rows).toEqual([])
  }, 30000)
})
