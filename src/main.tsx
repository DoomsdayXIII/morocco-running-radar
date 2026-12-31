import { createRoot } from 'react-dom/client'
import { Component, type ReactNode } from 'react'
import { App } from './App.tsx'
import './style.css'
class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() { return this.state.bad ? <main><h1>Something broke</h1><p>Your saved races are safe.</p><button className="primary" onClick={() => { location.hash = ''; location.reload() }}>Reload</button></main> : this.props.children }
}
createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>)
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {})
