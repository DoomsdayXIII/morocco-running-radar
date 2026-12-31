import type { RaceEvent } from './types.ts'
import { addDays } from './logic.ts'
const esc = (s: string) => s.replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n')
const day = (d: string) => d.replace(/-/g, '')
/** All-day calendar entries with built-in alarms: reminders that work with no server. */
export function toICS(e: RaceEvent, today: string): string {
  const item = (kind: string, date: string, end: string, title: string, alarms: number[]) => [
    'BEGIN:VEVENT', `UID:${e.id}-${kind}@running-radar`, `DTSTAMP:${day(today)}T000000Z`,
    `DTSTART;VALUE=DATE:${day(date)}`, `DTEND;VALUE=DATE:${day(addDays(end, 1))}`,
    `SUMMARY:${esc(title)}`, `LOCATION:${esc(e.venue ? `${e.venue}, ${e.city}` : e.city)}`,
    `DESCRIPTION:${esc(e.regUrl ?? e.website ?? 'Check the organizer before travelling.')}`,
    ...alarms.flatMap(n => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:-P${n}D`, 'END:VALARM']),
    'END:VEVENT']
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Morocco Running Radar//EN',
    ...(e.date && e.date >= today ? item('race', e.date, e.endDate ?? e.date, e.name, [7, 1]) : []),
    ...(e.deadline && e.deadline >= today ? item('deadline', e.deadline, e.deadline, `Registration closes: ${e.name}`, [3, 1]) : []),
    'END:VCALENDAR'].join('\r\n')
}
