// What the stage looks like at one moment. The same show and time always give the same answer:
// nothing here remembers the previous frame, reads a clock or rolls a die.
import { letters } from './script.js'


const ease = (p) => p * p * (3 - 2 * p)
const mix = (a, b, p) => a + (b - a) * p
const through = (clip, t) => (clip.end > clip.start ? Math.min(1, (t - clip.start) / (clip.end - clip.start)) : 1)

export function stateAt(show, time) {
  const t = Math.max(0, Math.min(time, show.duration))
  const actors = Object.create(null)
  const moods = Object.create(null) // kept even for an actor who is not on stage
  const state = { time: t, set: 'theatre', dark: 0, shake: 0, line: null, actors, camera: { x: 50, zoom: 1, close: 0 } }

  // Clips are in order of their start, so each one changes what the clips before it left behind.
  // Actors go first, because the camera may be following one.
  for (const clip of show.clips) {
    if (clip.start > t) break
    const p = through(clip, t)
    const a = actors[clip.actor]
    switch (clip.type) {
      case 'set':
        state.set = clip.name
        break
      case 'fade':
        state.dark = mix(state.dark, clip.to, p)
        break
      case 'shake':
        if (p < 1) state.shake = Math.max(state.shake, (1 - p) ** 2)
        break
      case 'move': {
        if (clip.exit && p === 1) {
          delete actors[clip.actor]
          break
        }
        const who = a ?? (actors[clip.actor] = { x: 0, facing: 1, mood: moods[clip.actor] ?? 'calm', walking: false, talking: 0, down: false, gesture: null, progress: 0 })
        who.x = mix(clip.from, clip.to, clip.enter || clip.exit ? p : ease(p))
        who.walking = p < 1
        who.down = false
        if (clip.to !== clip.from) who.facing = clip.to > clip.from ? 1 : -1
        else if (clip.enter) who.facing = clip.to > 50 ? -1 : 1
        break
      }
      case 'gesture':
        if (!a) break
        a.down = clip.gesture === 'faint' && p === 1
        if (clip.gesture === 'turn' && p >= 0.5) a.facing *= -1
        if (p < 1) Object.assign(a, { gesture: clip.gesture, progress: p })
        break
      case 'say': {
        if (clip.mood) moods[clip.actor] = clip.mood
        if (a) a.mood = moods[clip.actor] ?? a.mood
        if (t >= clip.end) break
        const into = t - clip.start
        const shown = clip.typed.filter((at) => at <= into).length
        state.line = { actor: clip.actor, text: clip.text, shown, done: into >= clip.talk, offstage: !a, script: clip.line }
        if (a && into < clip.talk) a.talking = 0.35 + 0.65 * Math.abs(Math.sin(into * 15))
        break
      }
    }
  }
  for (const clip of show.clips) {
    if (clip.start > t) break
    if (clip.type !== 'camera') continue
    const p = ease(through(clip, t))
    const c = state.camera
    // An actor who has left the stage is still followed to the edge, where the picture stops anyway.
    const target = clip.actor ? actors[clip.actor]?.x ?? lastSeen(show, clip.actor, t) : clip.x ?? 50
    c.x = mix(c.x, target, p)
    c.zoom = mix(c.zoom, clip.zoom, p)
    c.close = mix(c.close, clip.zoom > 1 ? 1 : 0, p)
  }
  return state
}

function lastSeen(show, actor, t) {
  let x = 50
  for (const c of show.clips) if (c.type === 'move' && c.actor === actor && c.start <= t) x = c.to
  return Math.max(0, Math.min(100, x))
}

/** Everything that makes a noise, in order. */
export function noises(show) {
  const list = []
  for (const c of show.clips) {
    if (c.type === 'sound') list.push({ time: c.start, name: c.name })
    if (c.type !== 'say') continue
    const chars = letters(c.text)
    let last = -1
    c.typed.forEach((at, i) => {
      if (at - last < 0.085 || !/[\p{L}\p{N}]/u.test(chars[i] ?? '')) return
      last = at
      list.push({ time: c.start + at, voice: show.cast[c.actor], note: (i * 7 + c.text.length) % 5 })
    })
  }
  return list.sort((a, b) => a.time - b.time)
}
