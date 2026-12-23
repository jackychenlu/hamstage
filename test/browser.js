// Stand-ins for the parts of a browser that Node lacks. The canvas and the encoders are real ones (Skia and FFmpeg);
// only the clock and the loudspeaker are made up, so that a test can move time by hand.
import { createCanvas } from '@napi-rs/canvas'
import * as codecs from '@napi-rs/webcodecs'

export { createCanvas }

export function clock(target = globalThis) {
  let waiting = new Map()
  let id = 0
  let now = 1000
  target.requestAnimationFrame = (f) => (waiting.set(++id, f), id)
  target.cancelAnimationFrame = (n) => waiting.delete(n)
  /** Runs frames for this many seconds. */
  return (seconds, fps = 60) => {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      now += 1000 / fps
      const due = waiting
      waiting = new Map()
      for (const f of due.values()) f(now)
    }
  }
}

export function speaker() {
  const played = []
  return {
    played, sampleRate: 8000, destination: {}, closed: false,
    resume() {},
    close() { this.closed = true },
    createBuffer: (channels, length) => ({ length, copyToChannel(data) { this.data = data } }),
    createBufferSource: () => ({ connect() {}, start() { played.push(this.buffer) } }),
  }
}

/** Installs the encoders, only those whose codec name passes the test. */
export function encoders(allowed = () => true, target = globalThis) {
  const only = (E) => class extends E {
    static async isConfigSupported(config) {
      return allowed(config.codec) ? E.isConfigSupported(config) : { supported: false, config }
    }
  }
  Object.assign(target, { VideoEncoder: only(codecs.VideoEncoder), AudioEncoder: only(codecs.AudioEncoder), VideoFrame: codecs.VideoFrame, AudioData: codecs.AudioData })
}
