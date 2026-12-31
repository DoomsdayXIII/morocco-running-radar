import { createClient } from '@supabase/supabase-js'
import seed from '../src/data/events.json'
export function env(name: string): string {
  const v = process.env[name]
  if (!v) { console.error(`Missing ${name}. See .env.example.`); process.exit(1) }
  return v
}
export const admin = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
export function must<T extends { data: any; error: any }>(r: T): NonNullable<T['data']> {
  if (r.error) throw new Error(r.error.message)
  return r.data
}
/** Insert seed races that are not there yet; never overwrite newer server data. */
export async function seedEvents(db: ReturnType<typeof admin>) {
  must(await db.from('events').upsert(seed.map(e => ({ id: e.id, data: e })), { onConflict: 'id', ignoreDuplicates: true }))
}
