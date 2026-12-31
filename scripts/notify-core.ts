import { daysUntil, dueNotifications, weeklySummary, type Note } from '../src/lib/logic.ts'
import { defaultPrefs, type Change, type Prefs, type RaceEvent, type UserRace } from '../src/lib/types.ts'

export interface Plan { push: Note[]; email: Note[] }
/** What to send this run, per channel, skipping anything already logged. */
export function plan(events: RaceEvent[], races: UserRace[], changes: Change[], settings: Partial<Prefs>, sent: Set<string>, today: string): Plan {
  const prefs: Prefs = { ...defaultPrefs, ...settings, kinds: { ...defaultPrefs.kinds, ...settings.kinds } }
  let notes = dueNotifications(events, races, changes, prefs, today)
  if (!prefs.daily) notes = notes.filter(n => !n.key.startsWith('change:'))
  const monday = new Date(today + 'T00:00:00Z').getUTCDay() === 1
  if (prefs.weekly && monday) {
    const lines = weeklySummary(events, races, changes, prefs, today)
    if (lines.length) notes.push({ key: `weekly:${today}`, title: 'Weekly race radar', body: lines.join('\n') })
  }
  const fresh = (ch: string) => notes.filter(n => !sent.has(`${ch}|${n.key}`))
  return { push: prefs.push ? fresh('push') : [], email: prefs.emailOn ? fresh('email') : [] }
}
export function pushPayload(notes: Note[]) {
  return notes.length === 1
    ? { title: notes[0].title, body: notes[0].body.slice(0, 240), url: notes[0].eventId ? `./#home/${notes[0].eventId}` : './' }
    : { title: `Running Radar: ${notes.length} updates`, body: notes.map(n => n.body.split('\n')[0]).join(' · ').slice(0, 240), url: './' }
}
