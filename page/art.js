// Pictures the writer adds in the editor. They stay in this browser and are used by name, like the built-in ones.
const LONGEST = { looks: 1024, sets: 1920 } // pixels; enough for a close-up, and small enough to keep

/** knight.PNG becomes "knight", "My Castle (2).png" becomes "my-castle-2": one word that can be written in a script. */
export function nameOf(file) {
  return file.replace(/\.[^.]+$/, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'picture'
}

export class Art {
  constructor(store) {
    this.store = store
    this.looks = Object.create(null)
    this.sets = Object.create(null)
    this.kept = [] // { kind, name, data }, what is written to the browser's storage
  }

  names(kind) { return Object.keys(this[kind]) }

  /** Adds a picture file. Resolves to { name, kept }; kept is false when the browser had no room to remember it. */
  async add(kind, file) {
    await this.ready // or the pictures from last time would be missing from the list that is written
    const full = await createImageBitmap(file)
    const scale = Math.min(1, LONGEST[kind] / Math.max(full.width, full.height))
    const size = [full.width, full.height].map((n) => Math.max(1, Math.round(n * scale)))
    const picture = scale === 1 ? full : await createImageBitmap(file, { resizeWidth: size[0], resizeHeight: size[1], resizeQuality: 'high' })
    const canvas = Object.assign(document.createElement('canvas'), { width: size[0], height: size[1] })
    canvas.getContext('2d').drawImage(picture, 0, 0)
    const name = nameOf(file.name)
    this[kind][name] = picture
    this.kept = this.kept.filter((k) => k.kind !== kind || k.name !== name)
    const before = this.kept
    this.kept = [...before, { kind, name, data: canvas.toDataURL('image/webp', 0.9) }]
    const kept = this.save()
    if (!kept) this.kept = before
    return { name, kept }
  }

  remove(kind, name) {
    delete this[kind][name]
    this.kept = this.kept.filter((k) => k.kind !== kind || k.name !== name)
    this.save()
  }

  save() { return this.store.set('art', JSON.stringify(this.kept)) }

  /** Brings back what was kept. Something unreadable is left out. */
  restore() { return (this.ready = this.#read()) }
  async #read() {
    let all = []
    try { all = JSON.parse(this.store.get('art') ?? '[]') } catch { /* not ours, or cut short */ }
    for (const { kind, name, data } of Array.isArray(all) ? all : []) {
      if (!Object.hasOwn(LONGEST, kind) || typeof name !== 'string' || nameOf(name) !== name) continue
      try {
        const [head, body] = data.split(',')
        const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
        this[kind][name] = await createImageBitmap(new Blob([bytes], { type: /^data:([^;]+)/.exec(head)[1] }))
        this.kept.push({ kind, name, data })
      } catch { /* a picture this browser can't read any more */ }
    }
    return this.kept.length
  }
}
