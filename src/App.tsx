import { useEffect, useState } from 'react'
import { useStore, storageError } from './lib/store.ts'
import { supabase, sync } from './lib/cloud.ts'
import { Home } from './ui/Home.tsx'
import { Discover } from './ui/Discover.tsx'
import { MyRaces, Calendar, Achievements, Settings } from './ui/Pages.tsx'
import { Detail } from './ui/Detail.tsx'
import { Fenn, type Mood } from './ui/Fenn.tsx'

const TABS = [['home', '⌂', 'Home', Home], ['discover', '◎', 'Discover', Discover], ['myraces', '♡', 'My Races', MyRaces], ['calendar', '▦', 'Calendar', Calendar], ['awards', '★', 'Awards', Achievements], ['settings', '⚙', 'Settings', Settings]] as const

export function App() {
  const s = useStore()
  const [hash, setHash] = useState(location.hash), [party, setParty] = useState<{ mood: Mood; message: string } | null>(null)
  const [busy, setBusy] = useState(false), [offline, setOffline] = useState('')
  const [tab, id] = hash.slice(1).split('/')
  const Page = (TABS.find(t => t[0] === tab) ?? TABS[0])[3]
  useEffect(() => {
    const onHash = () => setHash(location.hash)
    const onParty = (e: Event) => setParty((e as CustomEvent).detail)
    const refresh = () => { if (!supabase || document.hidden) return; setBusy(true); sync().then(() => setOffline('')).catch(() => setOffline('Could not reach the server. Showing saved data.')).finally(() => setBusy(false)) }
    addEventListener('hashchange', onHash); addEventListener('celebrate', onParty); document.addEventListener('visibilitychange', refresh); refresh()
    return () => { removeEventListener('hashchange', onHash); removeEventListener('celebrate', onParty); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  useEffect(() => { document.documentElement.dataset.theme = s.prefs.theme }, [s.prefs.theme])
  useEffect(() => { if (!id) window.scrollTo(0, 0) }, [tab])
  useEffect(() => { if (party) { const t = setTimeout(() => setParty(null), party.mood === 'happy' ? 1800 : 5000); return () => clearTimeout(t) } }, [party])
  return <>
    <main>
      {busy && <p className="muted">Checking the radar…</p>}
      {(offline || storageError) && <p className="banner warn">{storageError || offline}</p>}
      <Page />
    </main>
    {id && <Detail key={id} id={id} close={() => { location.hash = tab }} />}
    <nav>{TABS.map(([k, icon, label]) => <a key={k} href={`#${k}`} className={(tab || 'home') === k ? 'on' : ''}><span>{icon}</span>{label}</a>)}</nav>
    {party && <button className={`party ${party.mood}`} onClick={() => setParty(null)}><Fenn mood={party.mood} size={party.mood === 'happy' ? 140 : 240} /><b>{party.message}</b></button>}
  </>
}
