// Every sound is worked out from arithmetic, so there are no audio files and no recordings by anyone.
import { noises } from './state.js'

const TAU = Math.PI * 2

/** The same "random" noise every time. */
function hiss(seed) {
  let s = seed
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0
    return s / 2147483648
  }
}

function make(rate, length, fn) {
  const out = new Float32Array(Math.round(rate * length))
  for (let i = 0; i < out.length; i++) out[i] = fn(i / rate)
  // A short fade at the very end, so nothing stops with a click.
  const tail = Math.min(out.length, Math.round(rate * 0.01))
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail
  return out
}

const RECIPES = {
  boom(rate) {
    const n = hiss(3)
    let low = 0
    return make(rate, 1.1, (t) => {
      low += (n() - low) * 0.06
      return (Math.sin(TAU * (38 * t + 9 * (1 - Math.exp(-t * 14)))) * 0.75 + low * 1.5) * Math.exp(-t * 4.2)
    })
  },
  ding: (rate) => make(rate, 1.2, (t) => (Math.sin(TAU * 1320 * t) + 0.45 * Math.sin(TAU * 2640 * t) * Math.exp(-t * 6) + 0.25 * Math.sin(TAU * 3970 * t) * Math.exp(-t * 11)) * 0.32 * Math.exp(-t * 4)),
  pop: (rate) => make(rate, 0.16, (t) => Math.sin(TAU * (300 * t + 2600 * t * t)) * 0.6 * Math.exp(-t * 22)),
  whoosh(rate) {
    const n = hiss(11)
    let a = 0
    let b = 0
    return make(rate, 0.6, (t) => {
      const p = t / 0.6
      const open = 0.03 + 0.3 * Math.sin(p * Math.PI) ** 2
      a += (n() - a) * open
      b += (a - b) * 0.02
      return (a - b) * 0.95 * Math.sin(p * Math.PI) ** 1.5
    })
  },
  drumroll(rate) {
    const n = hiss(23)
    let low = 0
    return make(rate, 1.6, (t) => {
      const hit = (t * 24) % 1
      low += (n() - low) * 0.35
      return (low * 0.9 + Math.sin(TAU * 170 * t) * 0.25) * Math.exp(-hit * 5) * (0.2 + 0.5 * (t / 1.6) ** 2)
    })
  },
  womp(rate) {
    // Three falling notes, the last one sagging.
    let phase = 0
    return make(rate, 1.5, (t) => {
      const i = t < 0.32 ? 0 : t < 0.64 ? 1 : 2
      const into = t - i * 0.32
      const f = [233, 208, 185][i] * (i === 2 ? 1 - 0.18 * into + 0.012 * Math.sin(TAU * 6 * into) : 1)
      phase += f / rate
      const wave = Math.sin(TAU * phase) + 0.5 * Math.sin(TAU * 2 * phase) + 0.33 * Math.sin(TAU * 3 * phase) + 0.2 * Math.sin(TAU * 4 * phase)
      return wave * 0.24 * Math.min(1, into * 40) * (i === 2 ? Math.exp(-into * 2.6) : Math.max(0, 1 - into * 2.6))
    })
  },
}

// Each look mumbles at its own pitch.
const PITCH = { ham: 150, egg: 330, toast: 220, pickle: 185, onion: 270, cheese: 400 }
function mumble(rate, look, note) {
  const f = (PITCH[look] ?? 120 + ([...String(look)].reduce((s, c) => s + c.codePointAt(0), 0) % 12) * 20) * 2 ** ([0, 2, 4, 7, 5][note] / 12)
  return make(rate, 0.075, (t) => {
    const w = Math.sin(TAU * f * t)
    return (w + 0.35 * Math.sin(TAU * f * 2 * t + 1)) * 0.2 * Math.min(1, t * 200) * Math.exp(-t * 26)
  })
}

const kept = new Map()
/** The samples for one noise, as mono audio at the given rate. Your own sounds are functions of the rate that return samples. */
export function samples(noise, rate, own = {}) {
  if (noise.name && own[noise.name]) return own[noise.name](rate)
  const key = `${rate} ${noise.name ?? `${noise.voice} ${noise.note}`}`
  if (!kept.has(key)) kept.set(key, noise.name ? RECIPES[noise.name](rate) : mumble(rate, noise.voice, noise.note))
  return kept.get(key)
}

/** The whole soundtrack as mono samples. */
export function mixdown(show, rate = 48000, own = {}) {
  const out = new Float32Array(Math.ceil(show.duration * rate))
  for (const noise of noises(show)) {
    const add = samples(noise, rate, own)
    const at = Math.round(noise.time * rate)
    for (let i = 0; i < add.length && at + i < out.length; i++) out[at + i] += add[i]
  }
  // Loud moments are rounded off instead of clipped.
  for (let i = 0; i < out.length; i++) if (Math.abs(out[i]) > 0.7) out[i] = Math.sign(out[i]) * (0.7 + 0.3 * Math.tanh((Math.abs(out[i]) - 0.7) / 0.3))
  return out
}
