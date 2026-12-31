import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { applyRemote, getState, setState } from './store.ts'
import type { UserRace } from './types.ts'

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
const vapid = import.meta.env.VITE_VAPID_PUBLIC_KEY
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
const check = <T extends { error: any }>(r: T) => { if (r.error) throw new Error(r.error.message); return r }

async function user() { return supabase ? (await supabase.auth.getSession()).data.session?.user ?? null : null }
export const currentEmail = async () => (await user())?.email ?? null
export async function signIn(email: string, password: string) {
  check(await supabase!.auth.signInWithPassword({ email, password })); await sync()
}
export const signOut = async () => { await supabase?.auth.signOut() }

/** Two-way sync; the newest edit of each race wins. Returns false when not connected. */
export async function sync(): Promise<boolean> {
  if (!supabase) return false
  const ev = check(await supabase.from('events').select('data'))
  const ch = check(await supabase.from('event_changes').select('*').order('date', { ascending: false }).limit(100))
  applyRemote(ev.data!.map((r: any) => r.data), ch.data!.map((c: any) => ({ id: c.id, eventId: c.event_id, kind: c.kind, message: c.message, date: c.date })))
  const u = await user()
  if (!u) return false
  const rows = check(await supabase.from('user_races').select('*')).data!
  const merged: Record<string, UserRace> = { ...getState().races }
  const newer = (a: string, b: string) => Date.parse(a || '1970') > Date.parse(b || '1970')
  for (const r of rows as any[]) if (!merged[r.event_id] || newer(r.updated_at, merged[r.event_id].updatedAt))
    merged[r.event_id] = { eventId: r.event_id, favorite: r.favorite, favoritedAt: r.favorited_at ?? undefined, stage: r.stage, notes: r.notes ?? undefined, result: r.result ?? undefined, updatedAt: r.updated_at }
  setState(() => ({ races: merged }))
  const up = Object.values(merged).filter(r => r.updatedAt).map(r => ({
    user_id: u.id, event_id: r.eventId, favorite: r.favorite, favorited_at: r.favoritedAt ?? null,
    stage: r.stage, notes: r.notes ?? null, result: r.result ?? null, updated_at: r.updatedAt,
  }))
  if (up.length) check(await supabase.from('user_races').upsert(up))
  const p = check(await supabase.from('profiles').select('*').maybeSingle()).data as any
  if (p && newer(p.updated_at, getState().prefsAt))
    setState(s => ({ prefs: { ...s.prefs, ...p.settings }, custom: p.custom_events, prefsAt: p.updated_at }))
  else {
    const s = getState()
    check(await supabase.from('profiles').upsert({ user_id: u.id, email: s.prefs.email || u.email, timezone: 'Africa/Casablanca', settings: s.prefs, custom_events: s.custom, updated_at: s.prefsAt || new Date().toISOString() }))
  }
  return true
}

export function pushBlocker(): string | null {
  if (!supabase || !vapid) return 'Push is not configured yet. Follow “Enable push” in the README.'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return 'On iPhone, first add the app to your Home Screen (Safari → Share → Add to Home Screen), then open it from the icon.'
  return null
}
export async function enablePush() {
  const why = pushBlocker(); if (why) throw new Error(why)
  const permission = await Notification.requestPermission() // must run straight from the tap on iOS
  if (permission !== 'granted') throw new Error('Notifications were not allowed. Change this in iPhone Settings → Notifications.')
  const u = await user(); if (!u) throw new Error('Sign in first so the server knows where to send alerts.')
  const reg = await navigator.serviceWorker.ready
  const pad = '='.repeat((4 - vapid.length % 4) % 4)
  const bytes = Uint8Array.from(atob((vapid + pad).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes })
  const j = sub.toJSON()
  check(await supabase!.from('push_subscriptions').upsert({ endpoint: sub.endpoint, user_id: u.id, keys: j.keys }))
}
