import { useEffect, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'
import { CITIES, fmtDate } from '../lib/logic.ts'
import type { RaceEvent } from '../lib/types.ts'
import { open } from './bits.tsx'

export function RaceMap({ events }: { events: RaceEvent[] }) {
  const ref = useRef<HTMLDivElement>(null), [err, setErr] = useState('')
  useEffect(() => {
    let map: any, dead = false
    import('leaflet').then(({ default: L }) => {
      if (dead || !ref.current) return
      map = L.map(ref.current).setView([32.6, -7.4], 6)
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' })
        .on('tileerror', () => setErr('Map tiles could not load. Check your connection.')).addTo(map)
      const byCity = new Map<string, RaceEvent[]>()
      events.forEach(e => CITIES[e.city] && byCity.set(e.city, [...(byCity.get(e.city) ?? []), e]))
      byCity.forEach((list, city) => {
        const box = document.createElement('div')
        const h = document.createElement('b'); h.textContent = city; box.append(h)
        list.forEach(e => { const b = document.createElement('button'); b.className = 'link'; b.textContent = `${e.name} · ${fmtDate(e.date)} · ${e.distances.map(d => d.label).join(', ')} · ${e.type}`; b.onclick = () => open(e.id); box.append(b) })
        const [lat, lng] = CITIES[city]
        L.circleMarker([lat, lng], { radius: 9, color: list.every(e => e.type === 'trail') ? '#35c2a1' : '#ff6b35', fillOpacity: .8 }).bindPopup(box, { maxHeight: 200 }).addTo(map)
      })
    }).catch(() => setErr('The map could not load.'))
    return () => { dead = true; map?.remove() }
  }, [events.map(e => e.id).join()])
  return <><div ref={ref} className="map" />{err && <p className="error">{err}</p>}<p className="muted">Pins mark city centres, not exact start lines.</p></>
}
