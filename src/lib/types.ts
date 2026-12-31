export type Medal = 'confirmed' | 'mentioned' | 'unconfirmed' | 'none'
export interface Distance { km: number; label: string; date?: string; start?: string; fee?: number; gain?: number; age?: string }
export interface RaceEvent {
  id: string; name: string; date: string | null; endDate?: string; city: string; venue?: string
  type: 'road' | 'trail'; terrain?: string; distances: Distance[]
  fee?: number; feeNote?: string; regOpens?: string; deadline?: string
  regState?: 'open' | 'coming' | 'closed' | 'soldout'; cancelled?: boolean
  age?: string; eligibility?: string; medal: Medal; medalNote?: string
  regUrl?: string; website?: string; organizer?: string
  sources: string[]; verified?: string; verification: 'checked' | 'partial' | 'unverified'
  conflicts?: string[]; dateUnconfirmed?: boolean; discovered: string; custom?: boolean
}
export type Stage = 'discovering' | 'favorited' | 'pending' | 'registered' | 'upcoming' | 'completed' | 'missed'
export interface Result { km: number; seconds: number; date: string; pb: boolean; medal: boolean; notes: string; type: 'road' | 'trail'; name: string }
export interface UserRace { eventId: string; favorite: boolean; favoritedAt?: string; stage: Stage; notes?: string; result?: Result; updatedAt: string }
export interface Change { id: string; eventId: string; kind: 'new' | 'registration' | 'date' | 'price' | 'medal' | 'cancelled' | 'distance' | 'change'; message: string; date: string }
export interface Prefs {
  theme: 'dark' | 'light'; email: string
  push: boolean; emailOn: boolean; weekly: boolean; daily: boolean
  deadlineDays: number[]; eventDays: number[]
  kinds: Record<'new'|'registration'|'date'|'price'|'medal'|'cancelled'|'deadline'|'event', boolean>
  distances: string[]; shortMaxKm: number; trailAlerts: boolean
}
export const defaultPrefs: Prefs = {
  theme: 'dark', email: '', push: true, emailOn: true, weekly: true, daily: true,
  deadlineDays: [30, 14, 7, 3, 1], eventDays: [30, 7, 1],
  kinds: { new: true, registration: true, date: true, price: true, medal: true, cancelled: true, deadline: true, event: true },
  distances: ['5K', '10K', '15K', 'Half', '35K', '40K', 'Marathon', 'Other'], shortMaxKm: 110, trailAlerts: false,
}
