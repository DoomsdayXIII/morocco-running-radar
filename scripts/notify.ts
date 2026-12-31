import webpush from 'web-push'
import { admin, env, must, seedEvents } from './db.ts'
import { plan, pushPayload } from './notify-core.ts'
import { todayCasa } from '../src/lib/logic.ts'

const db = admin(), today = todayCasa(), test = process.argv.includes('--test')
await seedEvents(db)
const events = must(await db.from('events').select('data')).map((r: any) => r.data)
const changes = must(await db.from('event_changes').select('*').order('date', { ascending: false }).limit(200))
  .map((c: any) => ({ id: c.id, eventId: c.event_id, kind: c.kind, message: c.message, date: c.date }))
const profiles = must(await db.from('profiles').select('*'))
if (!profiles.length) console.log('No profile yet: sign in once inside the app.')
const pushOn = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY), mailOn = !!process.env.RESEND_API_KEY
if (pushOn) webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'))
console.log(`push ${pushOn ? 'configured' : 'NOT configured'}, email ${mailOn ? 'configured' : 'NOT configured'}`)
let failed = false

for (const p of profiles as any[]) {
  const races = must(await db.from('user_races').select('*').eq('user_id', p.user_id)).map((r: any) => ({ eventId: r.event_id, favorite: r.favorite, stage: r.stage, result: r.result, updatedAt: r.updated_at }))
  const sent = new Set<string>(must(await db.from('notification_log').select('key,channel').eq('user_id', p.user_id)).map((r: any) => `${r.channel}|${r.key}`))
  const todo = test ? { push: [{ key: `test:${Date.now()}`, title: 'Test', body: 'Running Radar push works.' }], email: [{ key: `test:${Date.now()}`, title: 'Test', body: 'Running Radar email works.' }] }
    : plan([...events, ...p.custom_events], races, changes, p.settings, sent, today)
  const log = async (channel: string, keys: string[]) => must(await db.from('notification_log').upsert(keys.map(key => ({ user_id: p.user_id, key, channel }))))

  if (todo.push.length && pushOn) {
    const subs = must(await db.from('push_subscriptions').select('*').eq('user_id', p.user_id))
    let ok = 0
    for (const s of subs as any[]) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(pushPayload(todo.push))); ok++ }
      catch (e: any) {
        if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
        else { console.error('push failed:', e.statusCode, e.body); failed = true }
      }
    }
    if (ok) await log('push', todo.push.map(n => n.key))
    console.log(`push: ${todo.push.length} item(s) to ${ok} device(s)`)
  }
  const to = p.settings?.email || process.env.NOTIFY_EMAIL || p.email
  if (todo.email.length && mailOn && to) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { authorization: `Bearer ${env('RESEND_API_KEY')}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'Running Radar <onboarding@resend.dev>', to: [to],
        subject: todo.email.length === 1 ? `${todo.email[0].title}: ${todo.email[0].body.split('\n')[0]}`.slice(0, 150) : `Running Radar: ${todo.email.length} updates`,
        text: todo.email.map(n => `${n.title.toUpperCase()}\n${n.body}`).join('\n\n') + (process.env.APP_URL ? `\n\nOpen the app: ${process.env.APP_URL}` : ''),
      }),
    })
    if (r.ok) { await log('email', todo.email.map(n => n.key)); console.log(`email: ${todo.email.length} item(s) accepted by Resend`) }
    else { console.error('email failed:', r.status, await r.text()); failed = true }
  }
}
if (failed) process.exit(1)
