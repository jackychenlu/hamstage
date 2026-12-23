// Plays a show on a canvas in real time.
import { readScript } from './script.js'
import { noises, stateAt } from './state.js'
import { draw } from './draw.js'
import { samples } from './sound.js'

export class ScriptError extends Error {
  constructor(errors) {
    super(errors.map((e) => `Line ${e.line}: ${e.message}`).join('\n'))
    this.name = 'ScriptError'
    this.errors = errors
  }
}

/** Reads a script for playing. Throws a ScriptError that lists every line with a problem. */
export function load(script, { looks = {}, sets = {}, sounds = {} } = {}) {
  if (typeof script !== 'string') return script
  const show = readScript(script, { looks: Object.keys(looks), sets: Object.keys(sets), sounds: Object.keys(sounds) })
  if (show.errors.length) throw new ScriptError(show.errors)
  return show
}

export class Player {
  /**
   * options:
   *   click    true waits at the end of each line until you call next()
   *   muted    true plays without sound
   *   audio    an AudioContext to share with your game
   *   resize   false keeps the canvas the size you gave it
   *   bubbles  false leaves the words to you; read them from onFrame
   *   looks, sets, sounds   your own art and sounds, by name
   *   onCue(name), onFrame(state), onEnd()
   */
  constructor(canvas, script, options = {}) {
    this.options = options
    this.canvas = canvas
    this.time = 0
    this.playing = false
    this.ended = false
    this.waiting = false
    this.idle = 0 // time spent waiting for a click, so the actors keep breathing
    this.muted = !!options.muted
    this.tick = this.tick.bind(this)
    this.setShow(load(script, options))
  }

  /** Swaps in another show and keeps the time. */
  setShow(show) {
    this.show = show
    this.noises = noises(show)
    this.cues = show.clips.filter((c) => c.type === 'cue')
    this.lines = show.clips.filter((c) => c.type === 'say')
    if (this.options.resize !== false && (this.canvas.width !== show.width || this.canvas.height !== show.height)) {
      this.canvas.width = show.width
      this.canvas.height = show.height
    }
    this.seek(Math.min(this.time, show.duration))
  }

  /** Starts or continues. The promise resolves when the show ends or is skipped. */
  play() {
    if (this.ended) this.seek(0)
    this.finished ??= new Promise((resolve) => (this.finish = resolve))
    if (!this.playing) {
      this.playing = true
      this.last = undefined
      if (!this.muted) this.audio?.resume?.()
      this.frame = requestAnimationFrame(this.tick)
    }
    return this.finished
  }

  pause() {
    this.playing = false
    cancelAnimationFrame(this.frame)
  }

  /** Jumps to a time. Cues that are jumped over are not sent. */
  seek(time) {
    this.time = Math.max(0, Math.min(time, this.show.duration))
    // Noises and cues at exactly this time are still to come.
    this.done = this.time - 1e-9
    this.waiting = false
    this.ended = false
    this.paint()
  }

  /** For a click or a key: shows the rest of the line, or goes on to the next one. */
  next() {
    const line = this.lineAt(this.time)
    if (!line) return
    const typed = line.start + line.talk
    if (this.time < typed) this.goOn(typed, true)
    else {
      this.waiting = false
      this.goOn(line.end, true)
    }
    this.paint()
  }

  /** Ends the show now. Every cue still to come is sent first, so your game never misses one. */
  skip() {
    this.goOn(this.show.duration, true)
    this.end()
  }

  destroy() {
    this.pause()
    if (this.ownAudio) this.audio.close()
    this.audio = null
    this.muted = true
  }

  lineAt(t) {
    return this.lines.find((c) => c.start <= t && t < c.end)
  }

  get audio() {
    if (this.context === undefined) {
      const Context = globalThis.AudioContext
      this.context = this.options.audio ?? (Context ? new Context() : null)
      this.ownAudio = !this.options.audio && !!this.context
    }
    return this.context
  }
  set audio(value) {
    this.context = value
  }

  tick(now) {
    if (!this.playing) return
    // A tab in the background gets no frames. Coming back continues from the same place instead of jumping.
    const step = this.last === undefined ? 0 : Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    if (this.waiting) this.idle += step
    else {
      const line = this.options.click && this.lineAt(this.time)
      // Waits just before the end of the line, while its words are still showing.
      const stop = line ? line.end - 0.001 : Infinity
      this.waiting = this.time + step >= stop
      this.goOn(this.waiting ? Math.max(this.time, stop) : this.time + step)
    }
    this.paint()
    if (this.time >= this.show.duration) return this.end()
    if (this.playing) this.frame = requestAnimationFrame(this.tick)
  }

  /** Moves time forward and sends whatever happens on the way. */
  goOn(to, quiet = false) {
    const from = this.done
    this.time = Math.min(to, this.show.duration)
    this.done = this.time
    const passed = (at) => at > from && at <= this.time
    if (!quiet && !this.muted && this.audio) for (const n of this.noises) if (passed(n.time)) this.sound(n)
    for (const cue of this.cues) if (passed(cue.start)) this.options.onCue?.(cue.name)
  }

  sound(noise) {
    const { audio } = this
    const data = samples(noise, audio.sampleRate, this.options.sounds)
    const buffer = audio.createBuffer(1, data.length, audio.sampleRate)
    buffer.copyToChannel(data, 0)
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.connect(audio.destination)
    source.start()
  }

  paint() {
    const state = stateAt(this.show, this.time)
    state.beat = this.time + this.idle
    draw(this.canvas.getContext('2d'), this.show, state, this.options)
    this.options.onFrame?.(state)
  }

  end() {
    this.pause()
    if (this.ended) return
    this.time = this.show.duration
    this.ended = true
    this.waiting = false
    this.paint()
    const finish = this.finish
    this.finished = this.finish = undefined
    this.options.onEnd?.()
    finish?.()
  }
}
