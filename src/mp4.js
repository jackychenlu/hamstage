// Writes an MP4 file from encoded video and audio. Just the boxes a player needs, with the index in front.

const text = new TextEncoder()
const u8 = (...v) => Uint8Array.from(v)
const u16 = (...v) => Uint8Array.from(v.flatMap((n) => [(n >> 8) & 255, n & 255]))
const u32 = (...v) => {
  const out = new DataView(new ArrayBuffer(v.length * 4))
  v.forEach((n, i) => out.setUint32(i * 4, n < 0 ? n + 2 ** 32 : n))
  return new Uint8Array(out.buffer)
}
const join = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}
const box = (type, ...parts) => {
  const body = join(parts)
  return join([u32(body.length + 8), text.encode(type), body])
}
const full = (type, version, flags, ...parts) => box(type, u32(version * 2 ** 24 + flags), ...parts)

/** [5, 5, 5, 6] becomes [[3, 5], [1, 6]] */
function runs(values) {
  const out = []
  for (const v of values) {
    if (out.length && out.at(-1)[1] === v) out.at(-1)[0]++
    else out.push([1, v])
  }
  return out
}
const pairs = (values) => {
  const r = runs(values)
  return [u32(r.length), u32(...r.flat())]
}

const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)
const bytes = (data) => (ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data))

function colour(space) {
  const primaries = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 }[space?.primaries]
  const transfer = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13, pq: 16, hlg: 18 }[space?.transfer]
  const matrix = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 }[space?.matrix]
  // The picture is always stored as YUV, whatever the canvas was, so an "rgb" answer describes something else.
  if (matrix === 0 || primaries === undefined || transfer === undefined || matrix === undefined) return []
  return [box('colr', text.encode('nclx'), u16(primaries, transfer, matrix), u8(space.fullRange ? 128 : 0))]
}

function videoEntry({ codec, width, height, config }) {
  let type
  let setup
  if (codec.startsWith('avc1')) {
    if (!config?.description) throw new Error('The H.264 encoder gave no setup data')
    type = 'avc1'
    setup = box('avcC', bytes(config.description))
  } else if (codec.startsWith('vp09')) {
    // vp09.profile.level.depth: 4:2:0 with the colour described in colr, or left open.
    const [, profile, level, depth] = codec.split('.').map(Number)
    type = 'vp09'
    setup = full('vpcC', 1, 0, u8(profile, level, (depth << 4) | (1 << 1), 2, 2, 2), u16(0))
  } else throw new Error(`Cannot put ${codec} in an MP4`)
  const name = new Uint8Array(32)
  return box(type, u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), name, u16(24, 0xffff), setup, ...colour(config?.colorSpace))
}

function audioEntry({ codec, rate, channels, config }) {
  const head = [u32(0), u16(0, 1), u32(0, 0), u16(channels, 16, 0, 0), u32(rate * 65536)]
  if (codec === 'opus') {
    // The setup data is an OggS "OpusHead"; MP4 wants the same facts in the other byte order.
    const d = config?.description && bytes(config.description)
    const view = d?.length >= 19 && new DataView(d.buffer, d.byteOffset, d.byteLength)
    const skip = view ? view.getUint16(10, true) : 312
    return box('Opus', ...head, box('dOps', u8(0, channels), u16(skip), u32(48000), u16(0), u8(0)))
  }
  if (!config?.description) throw new Error('The AAC encoder gave no setup data')
  const asc = bytes(config.description)
  const tag = (id, ...parts) => {
    const body = join(parts)
    return join([u8(id, body.length), body])
  }
  const es = tag(3, u16(1), u8(0), tag(4, u8(0x40, 0x15, 0, 0, 0), u32(0, 0), tag(5, asc)), tag(6, u8(2)))
  return box('mp4a', ...head, full('esds', 0, 0, es))
}

/** How many samples at the start of the audio are only the encoder warming up. */
function warmUp({ codec, config }) {
  // An AAC encoder doesn't say, so its sound comes up to 0.05 s late.
  if (codec !== 'opus') return 0
  const d = config?.description && bytes(config.description)
  return d?.length >= 19 ? d[10] | (d[11] << 8) : 312
}

/**
 * video: { codec, width, height, fps, config, chunks }
 * audio: { codec, rate, channels, config, chunks, length }, or nothing for a silent film. length is in samples.
 * A chunk is { data, key, timestamp, duration }, times in microseconds, in the order the encoder gave them.
 */
export function writeMp4({ video, audio }) {
  const tracks = []
  {
    const scale = 90000
    const step = scale / video.fps
    const shown = video.chunks.map((c) => Math.round((c.timestamp * video.fps) / 1e6) * step)
    // Encoders may send frames in another order than they are shown. The difference is written down for each frame.
    const offsets = shown.map((pts, i) => pts - i * step)
    tracks.push({
      id: 1, scale, chunks: video.chunks, times: video.chunks.map((_, i) => i / video.fps), steps: video.chunks.map(() => step), length: step * video.chunks.length, start: 0,
      head: [u16(0, 0), MATRIX, u32(video.width * 65536, video.height * 65536)],
      kind: 'vide', name: 'video', about: full('vmhd', 0, 1, u16(0, 0, 0, 0)), entry: videoEntry(video),
      more: [
        ...(offsets.some(Boolean) ? [full('ctts', 1, 0, ...pairs(offsets))] : []),
        ...(video.chunks.every((c) => c.key) ? [] : [full('stss', 0, 0, u32(video.chunks.filter((c) => c.key).length), u32(...video.chunks.flatMap((c, i) => (c.key ? [i + 1] : []))))]),
      ],
    })
  }
  if (audio?.chunks.length) {
    const frame = audio.codec === 'opus' ? 960 : 1024
    const steps = audio.chunks.map((c) => Math.round(((c.duration ?? 0) * audio.rate) / 1e6) || frame)
    let sum = 0
    const times = steps.map((s) => (sum += s) / audio.rate - s / audio.rate)
    const start = warmUp(audio)
    tracks.push({
      id: 2, scale: audio.rate, chunks: audio.chunks, times, steps, start, length: Math.min(audio.length ?? sum, sum - start),
      head: [u16(0x100, 0), MATRIX, u32(0, 0)],
      kind: 'soun', name: 'audio', about: full('smhd', 0, 0, u16(0, 0)), entry: audioEntry(audio), more: [],
    })
  }

  // Half a second of pictures, then half a second of sound, so a player never has to jump far.
  const pieces = []
  for (const t of tracks) {
    t.sizes = t.chunks.map((c) => c.data.length)
    t.groups = []
    t.chunks.forEach((c, i) => {
      const slot = Math.floor(t.times[i] * 2)
      if (t.groups.at(-1)?.slot !== slot) {
        const group = { slot, count: 0, size: 0, data: [], track: t.id }
        t.groups.push(group)
        pieces.push(group)
      }
      const g = t.groups.at(-1)
      g.count++
      g.size += c.data.length
      g.data.push(c.data)
    })
  }
  pieces.sort((a, b) => a.slot - b.slot || a.track - b.track)

  const total = Math.max(...tracks.map((t) => Math.round((t.length / t.scale) * 1000)))
  const index = (from) => {
    let at = from
    for (const p of pieces) {
      p.at = at
      at += p.size
    }
    return box('moov',
      full('mvhd', 0, 0, u32(0, 0, 1000, total, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, tracks.length + 1)),
      ...tracks.map((t) => {
        const lengths = Math.round((t.length / t.scale) * 1000)
        const groups = runs(t.groups.map((g) => g.count))
        let first = 1
        const table = groups.flatMap(([n, count]) => {
          const row = [first, count, 1]
          first += n
          return row
        })
        return box('trak',
          full('tkhd', 0, 3, u32(0, 0, t.id, 0, lengths, 0, 0), u16(0, 0), ...t.head),
          box('edts', full('elst', 0, 0, u32(1, lengths, t.start), u16(1, 0))),
          box('mdia',
            full('mdhd', 0, 0, u32(0, 0, t.scale, t.steps.reduce((a, b) => a + b, 0)), u16(0x55c4, 0)),
            full('hdlr', 0, 0, u32(0), text.encode(t.kind), u32(0, 0, 0), text.encode(`${t.name}\0`)),
            box('minf', t.about, box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
              box('stbl',
                full('stsd', 0, 0, u32(1), t.entry),
                full('stts', 0, 0, ...pairs(t.steps)),
                ...t.more,
                full('stsc', 0, 0, u32(groups.length), u32(...table)),
                full('stsz', 0, 0, u32(0, t.sizes.length), u32(...t.sizes)),
                full('stco', 0, 0, u32(t.groups.length), u32(...t.groups.map((g) => g.at)))))))
      }))
  }
  const brand = video.codec.startsWith('avc1') ? 'avc1' : 'iso6'
  const front = box('ftyp', text.encode('isom'), u32(0x200), text.encode(`isomiso2${brand}mp41`))
  // The index is the same size wherever the data starts, so it is built twice: once to measure it.
  const start = front.length + index(0).length + 8
  const size = pieces.reduce((n, p) => n + p.size, 0)
  if (start + size > 2 ** 32 - 1) throw new Error('This film is over 4 GB. Export it in parts.')
  return [front, index(start), u32(size + 8), text.encode('mdat'), ...pieces.flatMap((p) => p.data)]
}
