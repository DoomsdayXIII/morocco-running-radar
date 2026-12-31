import { useSyncExternalStore } from 'react'
import seed from '../data/events.json'
import seedChanges from '../data/changes.json'
import { defaultPrefs, type Change, type Prefs, type RaceEvent, type UserRace } from './types.ts'
import { diffEvent, isDuplicate, todayCasa } from './logic.ts'

export interface State {
  races: Record<string, UserRace>; prefs: Prefs; custom: RaceEvent[]
  remote: RaceEvent[]; changes: Change[]; prefsAt: string
}
const KEY = 'mrr-v1'
const empty = (): State => ({ races: {}, prefs: defaultPrefs, custom: [], remote: [], changes: [], prefsAt: '' })
export let storageError = ''
function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return empty()
    const s = JSON.parse(raw)
    return { ...empty(), ...s, prefs: { ...defaultPrefs, ...s.prefs, kinds: { ...defaultPrefs.kinds, ...s.prefs?.kinds } } }
  } catch { storageError = 'Saved data could not be read.'; return empty() }
}
let state = load()
const subs = new Set<() => void>()
export const getState = () => state
export function setState(fn: (s: State) => Partial<State>) {
  state = { ...state, ...fn(state) }
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageError = '' }
  catch { storageError = 'This device could not save your changes. Export your data from Settings.' }
  subs.forEach(f => f())
}
export const useStore = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), getState)

/** Seed + server catalogue (server wins by id) + your manual imports. */
export function allEvents(s: State): RaceEvent[] {
  const map = new Map<string, RaceEvent>((seed as RaceEvent[]).map(e => [e.id, e]))
  for (const e of s.remote) map.set(e.id, e)
  for (const e of s.custom) map.set(e.id, e)
  return [...map.values()]
}
export function allChanges(s: State): Change[] {
  const map = new Map([...(seedChanges as Change[]), ...s.changes].map(c => [c.id, c]))
  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date))
}
export function applyRemote(remote: RaceEvent[], changes: Change[]) {
  setState(s => {
    const before = new Map(allEvents(s).map(e => [e.id, e])), today = todayCasa()
    const local = remote.flatMap(e => before.has(e.id) ? diffEvent(before.get(e.id)!, e, today) : [])
    const reported = new Set(changes.map(c => c.eventId)) // the server’s wording wins over a local diff
    const merged = new Map([...s.changes, ...local.filter(c => !reported.has(c.eventId)), ...changes].map(c => [c.id, c]))
    return { remote, changes: [...merged.values()].slice(-200) }
  })
}
export function raceOf(s: State, id: string): UserRace {
  return s.races[id] ?? { eventId: id, favorite: false, stage: 'discovering', updatedAt: '' }
}
export function updateRace(id: string, patch: Partial<UserRace>) {
  setState(s => ({ races: { ...s.races, [id]: { ...raceOf(s, id), ...patch, updatedAt: new Date().toISOString() } } }))
}
export function toggleFavorite(id: string): boolean {
  const r = raceOf(state, id), favorite = !r.favorite
  const stage = favorite && r.stage === 'discovering' ? 'favorited' : !favorite && r.stage === 'favorited' ? 'discovering' : r.stage
  updateRace(id, { favorite, stage, favoritedAt: favorite ? new Date().toISOString() : undefined })
  return favorite
}
export const setPrefs = (p: Partial<Prefs>) => setState(s => ({ prefs: { ...s.prefs, ...p }, prefsAt: new Date().toISOString() }))
export function addCustom(e: RaceEvent): string | null {
  const dup = allEvents(state).find(x => isDuplicate(x, e))
  if (dup) return `This looks like “${dup.name}”, which is already listed.`
  setState(s => ({ custom: [...s.custom, e], prefsAt: new Date().toISOString() }))
  return null
}
export function resetAll() { try { localStorage.removeItem(KEY) } catch {} state = empty(); subs.forEach(f => f()) }

/* ---------- photos: IndexedDB, stays on this device ---------- */
function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('mrr-photos', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('p')
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((ok, no) => {
    const t = d.transaction('p', mode), req = fn(t.objectStore('p'))
    t.oncomplete = () => ok(req.result); t.onerror = t.onabort = () => no(t.error)
  })
}
export const putPhoto = (k: string, v: Blob) => tx('readwrite', s => s.put(v, k))
export const getPhoto = (k: string) => tx<Blob | undefined>('readonly', s => s.get(k))
export const delPhoto = (k: string) => tx('readwrite', s => s.delete(k))
export const clearPhotos = () => tx('readwrite', s => s.clear())
export const photoKeys = () => tx('readonly', s => s.getAllKeys())
