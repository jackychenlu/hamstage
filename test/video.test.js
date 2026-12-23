import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NoEncoderError, canExport, draw, exportMp4, mixdown, readScript, stateAt } from '../src/index.js'
import { writeMp4 } from '../src/mp4.js'
import { createCanvas, encoders } from './browser.js'

const skip = spawnSync('ffprobe', ['-version']).status === 0 ? false : 'needs ffmpeg and ffprobe'
const dir = mkdtempSync(join(tmpdir(), 'hamstage-'))
const SCRIPT = 'size 640x360\ncast Ham as ham\nset kitchen\nHam enters at 40%\nwait 0.4s\nsound pop\n& Ham does hop\ncamera on Ham zoom 2 in 0.5s\nHam: Boo!'
const show = readScript(SCRIPT)
const canvas = () => createCanvas(2, 2)

const save = async (name, { blob }) => {
  const file = join(dir, name)
  writeFileSync(file, Buffer.from(await blob.arrayBuffer()))
  return file
}
const probe = (file) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]))
const ffmpeg = (...args) => {
  const r = spawnSync('ffmpeg', ['-v', 'warning', ...args], { maxBuffer: 1e9 })
  assert.equal(r.status, 0, String(r.stderr))
  assert.equal(String(r.stderr), '')
  return r.stdout
}

for (const [video, audio, vCodec, aCodec] of [['h264', 'aac', 'avc1', 'mp4a'], ['vp9', 'opus', 'vp09', 'opus']]) {
  test(`the film has every frame and the sound in time (${video}, ${audio})`, { skip }, async () => {
    encoders((c) => c.startsWith(vCodec) || c.startsWith(aCodec))
    assert.deepEqual(await canExport(show), { video, audio })
    const steps = []
    const film = await exportMp4(SCRIPT, { canvas: canvas(), onProgress: (p) => steps.push(p) })
    assert.deepEqual([film.video, film.audio, film.frames], [video, audio, Math.ceil(show.duration * 30)])
    assert.equal(film.blob.type, 'video/mp4')
    assert.ok(steps.every((p, i) => !i || p >= steps[i - 1]) && steps.at(-1) === 1)
    const file = await save(`${video}.mp4`, film)

    const { streams, format } = probe(file)
    assert.deepEqual(streams.map((s) => s.codec_name), [video, audio])
    assert.deepEqual([streams[0].width, streams[0].height, streams[0].r_frame_rate, +streams[0].nb_frames], [640, 360, '30/1', film.frames])
    assert.ok(Math.abs(format.duration - show.duration) < 0.05)
    ffmpeg('-xerror', '-i', file, '-f', 'null', '-')

    // Frame n of the film is the picture at n/30 s, and not a neighbour of it.
    const size = 640 * 360 * 4
    const raw = ffmpeg('-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-')
    assert.equal(raw.length, film.frames * size)
    const picture = createCanvas(640, 360)
    const difference = (n, m) => {
      draw(picture.getContext('2d'), show, stateAt(show, m / 30))
      const a = picture.getContext('2d').getImageData(0, 0, 640, 360).data
      let sum = 0
      for (let i = 0; i < size; i += 4) sum += Math.abs(a[i] - raw[n * size + i]) + Math.abs(a[i + 1] - raw[n * size + i + 1]) + Math.abs(a[i + 2] - raw[n * size + i + 2])
      return sum / (640 * 360 * 3)
    }
    for (const n of [0, 16, 27, 40, film.frames - 1]) assert.ok(difference(n, n) < 3, `frame ${n}: ${difference(n, n)}`)
    for (const n of [16, 27]) assert.ok(difference(n, n) < Math.min(difference(n, n - 1), difference(n, n + 1)), `frame ${n} is in its place`)

    // The pop starts when the script says, within what an encoder may add at the front.
    const pcm = ffmpeg('-i', file, '-vn', '-f', 'f32le', '-ac', '1', '-ar', '48000', '-')
    const heard = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length))
    const onset = (s) => s.findIndex((v) => Math.abs(v) > 0.05) / 48000
    assert.ok(Math.abs(onset(heard) - onset(mixdown(show))) < 0.05, `${onset(heard)}`)
  })
}

test('other speeds, no sound, and no sound encoder', { skip }, async () => {
  encoders((c) => c.startsWith('avc1'))
  assert.deepEqual(await canExport(show), { video: 'h264', audio: null })
  const film = await exportMp4(show, { canvas: canvas(), fps: 24 })
  const { streams } = probe(await save('silent.mp4', film))
  assert.deepEqual(streams.map((s) => [s.codec_type, s.r_frame_rate]), [['video', '24/1']])
  encoders()
  assert.equal((await exportMp4(show, { canvas: canvas(), muted: true, fps: 60 })).audio, null)
})

test('a browser that cannot is told apart from a script that cannot', async () => {
  encoders(() => false)
  await assert.rejects(exportMp4(show, { canvas: canvas() }), NoEncoderError)
  delete globalThis.VideoEncoder
  delete globalThis.AudioEncoder
  assert.deepEqual(await canExport(), { video: null, audio: null })
  await assert.rejects(exportMp4(show, { canvas: canvas() }), NoEncoderError)
  await assert.rejects(exportMp4('# nothing', { canvas: canvas() }), /Nothing happens/)
  await assert.rejects(exportMp4('boo', { canvas: canvas() }), /Line 1/)
  await assert.rejects(exportMp4(show, { canvas: canvas(), fps: 29.97 }), /fps/)
})

test('stopping stops, and an encoder that breaks is reported', async () => {
  encoders()
  const stop = new AbortController()
  await assert.rejects(exportMp4(show, { canvas: canvas(), signal: stop.signal, onProgress: (p) => p > 0.3 && stop.abort() }), { name: 'AbortError' })
  class Broken {
    static isConfigSupported = async () => ({ supported: true })
    state = 'configured'
    encodeQueueSize = 0
    constructor({ error }) { this.error = error }
    configure() {}
    encode() { this.error(new Error('the chip is on fire')) }
    async flush() {}
    close() { this.state = 'closed' }
  }
  globalThis.VideoEncoder = Broken
  await assert.rejects(exportMp4(show, { canvas: canvas() }), /on fire/)
})

test('frames that arrive out of order are shown in order', { skip }, async () => {
  // Takes a real film with B-frames apart and writes it again with our own boxes.
  ffmpeg('-f', 'lavfi', '-i', 'testsrc=s=128x96:r=30:d=1', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-qp', '18', '-bf', '2', '-x264-params', 'b-adapt=0', join(dir, 'b.mp4'))
  const packets = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_packets', '-show_data', '-of', 'json', join(dir, 'b.mp4')])).packets
  assert.ok(packets.some((p, i) => i && p.pts < packets[i - 1].pts), 'the source has B-frames')
  const bytes = (dump) => Buffer.from(dump.split('\n').map((l) => l.slice(10, 49).replace(/\s/g, '')).join(''), 'hex')
  const extra = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_data', '-of', 'json', join(dir, 'b.mp4')])).streams[0].extradata
  const parts = writeMp4({ video: {
    codec: 'avc1.64000b', width: 128, height: 96, fps: 30, config: { description: bytes(extra) },
    chunks: packets.map((p) => ({ data: new Uint8Array(bytes(p.data)), key: p.flags.startsWith('K'), timestamp: Math.round(p.pts_time * 1e6) })),
  } })
  const file = await save('order.mp4', { blob: new Blob(parts) })
  const pictures = (f) => ffmpeg('-i', f, '-pix_fmt', 'yuv420p', '-f', 'rawvideo', '-')
  assert.equal(pictures(file).length, 30 * 128 * 96 * 1.5)
  assert.ok(pictures(file).equals(pictures(join(dir, 'b.mp4'))))
})
