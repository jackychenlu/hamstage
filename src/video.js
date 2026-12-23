// Turns a show into an MP4, frame by frame, with the encoders that are built into the browser (WebCodecs).
import { stateAt } from './state.js'
import { draw } from './draw.js'
import { mixdown } from './sound.js'
import { load } from './player.js'
import { writeMp4 } from './mp4.js'

const RATE = 48000

export class NoEncoderError extends Error {
  constructor() {
    super('This browser has no video encoder for this size. Try a current Chrome, Edge, Safari or Firefox on a computer, over https or on localhost.')
    this.name = 'NoEncoderError'
  }
}

function choices(width, height, fps, bitrate) {
  // H.264 levels by picture size and speed, so a phone knows whether it can play the film.
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16)
  const level = [[1620, 40500, 30], [3600, 108000, 31], [5120, 216000, 32], [8192, 245760, 40], [8704, 522240, 42], [22080, 589824, 50], [36864, 983040, 51], [36864, 2073600, 52]]
    .find(([size, speed]) => blocks <= size && blocks * fps <= speed)?.[2]
  const h264 = level ? ['6400', '4d00', '42e0'].map((p) => `avc1.${p}${level.toString(16).padStart(2, '0')}`) : []
  const vp9 = blocks * fps <= 108000 ? 31 : blocks * fps <= 245760 ? 41 : 52
  const base = { width, height, bitrate, framerate: fps }
  return [...h264.map((codec) => ({ ...base, codec, avc: { format: 'avc' } })), { ...base, codec: `vp09.00.${vp9}.08` }]
}

async function firstSupported(Encoder, configs) {
  for (const config of configs) {
    try {
      if ((await Encoder.isConfigSupported(config)).supported) return config
    } catch {
      // Not even understood by this browser, so not supported.
    }
  }
}

/** What this browser can make: { video: 'h264' | 'vp9' | null, audio: 'aac' | 'opus' | null } */
export async function canExport({ width = 1280, height = 720, fps = 30 } = {}) {
  const { video, audio } = await setup(width, height, fps, 6e6)
  return { video: video ? (video.codec.startsWith('avc1') ? 'h264' : 'vp9') : null, audio: audio ? (audio.codec === 'opus' ? 'opus' : 'aac') : null }
}
async function setup(width, height, fps, bitrate) {
  const { VideoEncoder, AudioEncoder } = globalThis
  const sound = { sampleRate: RATE, numberOfChannels: 1, bitrate: 96000 }
  return {
    video: VideoEncoder && (await firstSupported(VideoEncoder, choices(width, height, fps, bitrate))),
    audio: AudioEncoder && (await firstSupported(AudioEncoder, [{ ...sound, codec: 'mp4a.40.2' }, { ...sound, codec: 'opus' }])),
  }
}

/** Runs one encoder. feed(encoder, breathe) hands it everything; breathe() waits while it is behind. */
async function encode(Encoder, config, feed) {
  const chunks = []
  let decoder
  let broken
  const encoder = new Encoder({
    output(chunk, meta) {
      const data = new Uint8Array(chunk.byteLength)
      chunk.copyTo(data)
      chunks.push({ data, key: chunk.type === 'key', timestamp: chunk.timestamp, duration: chunk.duration })
      if (meta?.decoderConfig) decoder ??= meta.decoderConfig
    },
    error: (e) => (broken = e),
  })
  try {
    encoder.configure(config)
    await feed(encoder, async () => {
      do {
        await new Promise((r) => setTimeout(r))
        if (broken) throw broken
      } while (encoder.encodeQueueSize > 6)
    })
    await encoder.flush()
    if (broken) throw broken
    return { codec: config.codec, chunks, config: decoder }
  } catch (e) {
    throw broken ?? e
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}

/**
 * Makes a film. Resolves to { blob, video, audio, frames }.
 * options: fps (24, 25, 30, 50 or 60), bitrate, muted, onProgress(0 to 1), signal, canvas, and the looks, sets and sounds you play it with.
 */
export async function exportMp4(script, options = {}) {
  const show = load(script, options)
  const { fps = 30, onProgress, signal } = options
  if (![24, 25, 30, 50, 60].includes(fps)) throw new RangeError('fps must be 24, 25, 30, 50 or 60')
  if (!show.duration) throw new RangeError('Nothing happens in this script yet')
  const { width, height } = show
  const bitrate = options.bitrate ?? Math.round(Math.max(1e6, width * height * fps * 0.12))
  const configs = await setup(width, height, fps, bitrate)
  if (!configs.video) throw new NoEncoderError()

  const canvas = options.canvas ?? new OffscreenCanvas(width, height)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const frames = Math.ceil(show.duration * fps)
  const film = await encode(VideoEncoder, configs.video, async (encoder, breathe) => {
    for (let i = 0; i < frames; i++) {
      signal?.throwIfAborted()
      draw(ctx, show, stateAt(show, i / fps), options)
      const at = (n) => Math.round((n * 1e6) / fps)
      const frame = new VideoFrame(canvas, { timestamp: at(i), duration: at(i + 1) - at(i) })
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 })
      frame.close()
      await breathe()
      onProgress?.(((i + 1) / frames) * 0.95)
    }
  })

  let track
  if (configs.audio && !options.muted) {
    const samples = mixdown(show, RATE, options.sounds)
    const sound = await encode(AudioEncoder, configs.audio, async (encoder, breathe) => {
      for (let at = 0; at < samples.length; at += RATE) {
        signal?.throwIfAborted()
        const data = samples.slice(at, at + RATE)
        const piece = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: data.length, numberOfChannels: 1, timestamp: Math.round((at / RATE) * 1e6), data })
        encoder.encode(piece)
        piece.close()
        await breathe()
      }
    })
    track = { ...sound, rate: RATE, channels: sound.config?.numberOfChannels ?? 1, length: samples.length }
  }
  const parts = writeMp4({ video: { ...film, width, height, fps }, audio: track })
  onProgress?.(1)
  return {
    blob: new Blob(parts, { type: 'video/mp4' }),
    video: film.codec.startsWith('avc1') ? 'h264' : 'vp9',
    audio: track ? (track.codec === 'opus' ? 'opus' : 'aac') : null,
    frames,
  }
}
