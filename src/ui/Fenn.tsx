import { useEffect, useRef } from 'react'

export type Mood = 'sleep' | 'stretch' | 'excited' | 'alert' | 'happy' | 'registered' | 'complete' | 'marathon' | 'pb'

/** Muscular, angry black alpha wolf drawn pixel by pixel on a 40×40 grid. */
export function draw(c: CanvasRenderingContext2D, mood: Mood, t: number) {
  const px = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col
    c.fillRect(Math.round(x), Math.round(y), w, h)
  }
  c.clearRect(0, 0, 40, 40)

  const party = mood === 'complete' || mood === 'marathon' || mood === 'pb'
  const f = Math.floor(t / 160) % 4
  const breath = Math.floor(t / 450) % 2
  const roar = party || mood === 'registered' || mood === 'alert'

  const shakeX = mood === 'alert' ? (f % 2 === 0 ? -1 : 1) : 0
  const jump = party ? [0, -2, -3, -1][f] : mood === 'excited' ? [0, -1, 0, -1][f] : 0
  const sway = mood === 'stretch' ? [0, 1, 0, -1][Math.floor(t / 500) % 4] : 0

  // Dark wolf palette: obsidian fur, charcoal muscles, grey highlights, blood-red accents
  const FUR = '#121318'      // deep black fur
  const DARK = '#08090c'     // outline/shadow
  const MID = '#262933'      // muscular chest/shoulder highlight
  const HI = '#424756'       // sharp fur highlights
  const RED = '#d91e2a'      // blood red
  const GLOW = '#ff2e3d'     // glowing eye/sparks
  const SCAR = '#8c1d24'     // scarred eye slash
  const WHITE = '#f0f2f5'    // fangs & claws
  const STEEL = '#9aa1ad'    // bib / accents
  const GOLD = '#ffb830'     // marathon trophy/crown accents

  // Ground shadow
  px(6, 37, 28, 2, 'rgba(0,0,0,.65)')

  const x = 10 + sway + shakeX
  const y = 6 + jump + (mood === 'sleep' ? 1 : 0)

  // Subtle crimson aura behind wolf on intense states
  if (party || mood === 'alert' || mood === 'pb') {
    c.fillStyle = 'rgba(217, 30, 42, 0.14)'
    c.fillRect(x - 3, y + 2, 26, 28)
  }

  // Broad muscular shoulders & torso
  px(x + 1, y + 16 + breath, 18, 12, FUR)
  px(x - 1, y + 18 + breath, 22, 9, DARK)
  px(x + 2, y + 17 + breath, 16, 10, FUR)
  // Chest muscle & shoulder highlights
  px(x + 3, y + 18 + breath, 5, 5, MID)
  px(x + 12, y + 18 + breath, 5, 5, MID)
  px(x + 8, y + 19 + breath, 4, 6, MID)
  px(x + 4, y + 18 + breath, 3, 2, HI)
  px(x + 13, y + 18 + breath, 3, 2, HI)
  // Jagged neck ruff fur
  px(x + 1, y + 15 + breath, 4, 3, MID)
  px(x + 15, y + 15 + breath, 4, 3, MID)
  px(x + 6, y + 15 + breath, 8, 2, HI)

  // Powerful legs & planted stance
  px(x + 2, y + 27, 5, 9, DARK)
  px(x + 3, y + 27, 4, 8, FUR)
  px(x + 3, y + 28, 2, 5, MID)
  px(x + 13, y + 27, 5, 9, DARK)
  px(x + 14, y + 27, 4, 8, FUR)
  px(x + 15, y + 28, 2, 5, MID)
  // Claws
  px(x + 2, y + 35, 1, 2, WHITE); px(x + 4, y + 35, 1, 2, WHITE); px(x + 6, y + 35, 1, 2, WHITE)
  px(x + 13, y + 35, 1, 2, WHITE); px(x + 15, y + 35, 1, 2, WHITE); px(x + 17, y + 35, 1, 2, WHITE)

  // Sharp, pointed alpha ears
  const headY = y + (mood === 'complete' || mood === 'marathon' ? -2 : 0) + (mood === 'sleep' ? breath : 0)
  // Left ear
  px(x + 1, headY - 1, 4, 6, DARK)
  px(x + 2, headY, 3, 5, FUR)
  px(x + 2, headY + 1, 1, 3, RED)
  // Right ear
  px(x + 15, headY - 1, 4, 6, DARK)
  px(x + 15, headY, 3, 5, FUR)
  px(x + 17, headY + 1, 1, 3, RED)

  // Wolf head silhouette
  px(x + 2, headY + 4, 16, 12, DARK)
  px(x + 3, headY + 5, 14, 10, FUR)
  // Cheekbone fur spikes
  px(x + 0, headY + 10, 3, 2, FUR); px(x + 1, headY + 12, 3, 2, MID)
  px(x + 17, headY + 10, 3, 2, FUR); px(x + 16, headY + 12, 3, 2, MID)
  // Forehead highlight & brow ridge
  px(x + 5, headY + 5, 10, 2, MID)
  px(x + 4, headY + 7, 12, 1, HI)

  // RIGHT EYE (Viewer's left): VISIBLY SCARRED EYE
  px(x + 5, headY + 9, 4, 2, DARK)
  px(x + 6, headY + 9, 2, 1, '#3a1a1d')
  // Diagonal crimson scar across eye
  px(x + 4, headY + 7, 1, 1, SCAR)
  px(x + 5, headY + 8, 1, 1, SCAR)
  px(x + 6, headY + 9, 1, 2, RED)
  px(x + 7, headY + 10, 1, 2, SCAR)
  px(x + 8, headY + 12, 1, 1, SCAR)

  // LEFT EYE (Viewer's right): GLOWING BLOOD-RED EYE
  px(x + 11, headY + 8, 5, 3, DARK)
  px(x + 12, headY + 9, 3, 2, RED)
  px(x + 13, headY + 9, 2, 1, GLOW)
  // Angry angled brow over glowing eye
  px(x + 11, headY + 7, 2, 1, DARK)
  px(x + 13, headY + 8, 3, 1, DARK)
  // Eye flare on alert / pb / marathon
  if (mood === 'alert' || mood === 'pb' || mood === 'marathon') {
    px(x + 14, headY + 9, 4, 1, GLOW)
    px(x + 15, headY + 8, 2, 1, RED)
  }

  // Snout & nose
  px(x + 7, headY + 11, 6, 4, MID)
  px(x + 8, headY + 11, 4, 2, DARK) // black wolf nose

  // Aggressive mouth / bared fangs
  if (roar || mood === 'happy') {
    // Open snarling/barking/howling jaws
    px(x + 6, headY + 13, 8, 4, DARK)
    px(x + 7, headY + 14, 6, 2, RED) // inside maw
    // Upper sharp fangs
    px(x + 6, headY + 13, 1, 2, WHITE)
    px(x + 8, headY + 13, 1, 1, WHITE)
    px(x + 11, headY + 13, 1, 1, WHITE)
    px(x + 13, headY + 13, 1, 2, WHITE)
    // Lower fangs
    px(x + 7, headY + 15, 1, 2, WHITE)
    px(x + 12, headY + 15, 1, 2, WHITE)
  } else {
    // Tight angry grimace with exposed teeth
    px(x + 6, headY + 13, 8, 2, DARK)
    px(x + 6, headY + 13, 1, 2, WHITE)
    px(x + 8, headY + 13, 1, 1, WHITE)
    px(x + 11, headY + 13, 1, 1, WHITE)
    px(x + 13, headY + 13, 1, 2, WHITE)
  }

  // Helper: sharp red spark
  const spark = (sx: number, sy: number, col = GLOW) => {
    px(sx + 1, sy, 1, 3, col)
    px(sx, sy + 1, 3, 1, col)
  }

  // Helper: angular red X emblem
  const redX = (xx: number, xy: number) => {
    for (let i = 0; i < 5; i++) {
      px(xx + i, xy + i, 1, 1, RED)
      px(xx + 4 - i, xy + i, 1, 1, RED)
    }
  }

  // Mood-specific overlays & celebrations
  if (mood === 'registered') {
    // Aggressive race bib strapped to chest
    px(x + 5, y + 20 + breath, 10, 6, WHITE)
    px(x + 5, y + 20 + breath, 10, 1, RED)
    px(x + 7, y + 22 + breath, 2, 3, DARK)
    px(x + 11, y + 22 + breath, 2, 3, DARK)
    spark(33, 5 + f)
  }

  if (mood === 'happy') {
    // Race favorited: red sparks & sharp X glint
    spark(3, 6 + f)
    spark(33, 8 - f)
    redX(32, 2)
  }

  if (party) {
    // Earned crimson/gold medal on chest
    px(x + 7, y + 17 + breath, 1, 4, RED)
    px(x + 12, y + 17 + breath, 1, 4, RED)
    px(x + 7, y + 21 + breath, 6, 5, mood === 'marathon' ? GOLD : STEEL)
    px(x + 9, y + 22 + breath, 2, 3, RED)

    // Red sparks & falling dark/crimson confetti
    const n = mood === 'marathon' ? 36 : 18
    const cols = [RED, GLOW, WHITE, GOLD, HI]
    for (let i = 0; i < n; i++) {
      const cx = (i * 19 + f * 2) % 40
      const cy = (i * 13 + t / 65) % 40
      px(cx, cy, 1, i % 2 ? 2 : 1, cols[i % cols.length])
    }
  }

  if (mood === 'marathon') {
    // Bold 42K / crown emblem above wolf
    px(1, 2, 10, 7, DARK)
    px(2, 3, 8, 5, GOLD)
    px(3, 4, 1, 3, DARK); px(4, 5, 1, 1, DARK); px(5, 4, 1, 3, DARK)
    px(7, 4, 2, 1, DARK); px(8, 5, 1, 2, DARK)
  }

  if (mood === 'pb') {
    // Intense crimson flash sparks
    spark(2, 4 + f, WHITE)
    spark(34, 4 - f, GLOW)
    spark(3, 24 - f, RED)
    spark(35, 22 + f, WHITE)
  }

  if (mood === 'alert') {
    // Deadline warning exclamation
    if (f < 3) {
      px(34, 2, 3, 8, GLOW)
      px(34, 12, 3, 3, GLOW)
      spark(2, 5 + f)
    }
  }

  if (mood === 'sleep') {
    // Idle growl / breathing embers
    if (breath === 1) spark(32, 14, RED)
  }
}

export function Fenn({ mood, size = 160 }: { mood: Mood; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current?.getContext('2d')
    if (!c) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(c, mood, 360)
      return
    }
    draw(c, mood, performance.now())
    const id = setInterval(() => {
      if (!document.hidden) draw(c, mood, performance.now())
    }, 90)
    return () => clearInterval(id)
  }, [mood])
  return (
    <canvas
      ref={ref}
      width={40}
      height={40}
      data-mood={mood}
      role="img"
      aria-label={`Alpha Black Wolf is ${mood}`}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
    />
  )
}