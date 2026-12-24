import { Player, canExport, draw, exportMp4, readScript, stateAt } from '../src/index.js'
import { Art } from './art.js'
import { TEXT } from './text.js'
import start from '../examples/start.ham'
import biscuit from '../examples/biscuit.ham'
import moon from '../examples/moon.ham'

const EXAMPLES = { biscuit, moon, start }
const $ = (id) => document.getElementById(id)
const store = {
  get: (k) => { try { return localStorage.getItem(`hamstage ${k}`) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(`hamstage ${k}`, v); return true } catch { return false /* private window, or no room */ } },
}

let lang = store.get('lang') ?? (navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en')
let show
let job // the export that is running
let t = TEXT[lang]
const box = $('script')
box.value = store.get('script') ?? (lang === 'zh' ? moon : biscuit)

const art = new Art(store)
const read = () => readScript(box.value, { lang, looks: art.names('looks'), sets: art.names('sets') })
show = read()
const player = new Player($('stage'), show, {
  get click() { return $('click').checked },
  looks: art.looks,
  sets: art.sets,
  onFrame: follow,
  onEnd: () => controls(),
})

// ---- Script ----

function check() {
  show = read()
  store.set('script', box.value)
  player.setShow(show)
  const bad = new Set(show.errors.map((e) => e.line))
  $('gutter').replaceChildren(...box.value.split('\n').map((_, i) => {
    const d = document.createElement('div')
    d.textContent = i + 1
    if (bad.has(i + 1)) d.className = 'bad'
    return d
  }))
  $('errors').replaceChildren(...show.errors.map((e) => {
    const li = document.createElement('li')
    const b = document.createElement('button')
    const where = document.createElement('b')
    where.textContent = lang === 'zh' ? `第 ${e.line} 行` : `Line ${e.line}`
    b.append(where, e.message)
    b.onclick = () => select(e.line)
    li.append(b)
    return li
  }))
  $('seek').max = show.duration
  lanes()
  controls()
  scroll()
  ability()
}

function select(line) {
  const lines = box.value.split('\n')
  const at = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0)
  box.focus()
  box.setSelectionRange(at, at + lines[line - 1].length)
  box.scrollTop = Math.max(0, (line - 6) * 24)
}
const lineHere = () => box.value.slice(0, box.selectionStart).split('\n').length

/** Shows the most telling moment of a line: words fully said, a walk half done. */
function preview(line) {
  const clip = show.clips.find((c) => c.line === line)
  if (!clip || player.playing) return
  const at = { say: clip.start + clip.talk, move: (clip.start + clip.end) / 2, gesture: (clip.start + clip.end) / 2, camera: clip.end, fade: (clip.start + clip.end) / 2, shake: clip.start + 0.05 }[clip.type] ?? clip.start
  player.seek(at)
  controls()
}

function scroll() {
  $('gutter').scrollTop = box.scrollTop
  mark()
}
let current
function mark() {
  $('now').style.opacity = current ? 0.75 : 0
  if (current) $('now').style.top = `${12 + (current - 1) * 24 - box.scrollTop}px`
}

let typing
box.addEventListener('input', () => {
  player.pause()
  clearTimeout(typing)
  typing = setTimeout(() => {
    check()
    preview(lineHere())
  }, 120)
})
box.addEventListener('scroll', scroll)
box.addEventListener('click', () => preview(lineHere()))
box.addEventListener('keyup', (e) => /^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key) && preview(lineHere()))

// ---- Playing ----

function follow(state) {
  // The first frame is drawn while the player is still being made.
  $('seek').value = state.time
  $('clock').textContent = `${state.time.toFixed(1)} / ${show.duration.toFixed(1)} s`
  let line
  for (const c of show.clips) if (c.start <= state.time && (state.time < c.end || (c.start === state.time && c.end === c.start))) line = c.line
  current = line
  mark()
}
function controls() {
  $('play').textContent = player.playing ? t.pause : t.play
  $('play').disabled = !show.duration
}
function toggle() {
  if (!show.duration) return
  player.playing ? player.pause() : player.play()
  controls()
}
$('play').onclick = toggle
$('stage').onclick = () => (player.playing && $('click').checked ? player.next() : toggle())
$('sound').onchange = () => (player.muted = !$('sound').checked)
$('seek').oninput = () => {
  player.seek(Number($('seek').value))
  controls()
}

function lanes() {
  const rows = [...Object.keys(show.cast).map((name) => [name, (c) => c.actor === name && c.type !== 'camera']),
    [t.camera, (c) => c.type === 'camera' || c.type === 'shake'], [t.other_lane, (c) => !c.actor && c.type !== 'camera' && c.type !== 'shake']]
  $('lanes').replaceChildren(...(show.duration ? rows : []).map(([name, mine]) => {
    const row = document.createElement('div')
    row.className = 'row'
    const label = document.createElement('span')
    label.textContent = name
    const lane = document.createElement('div')
    lane.className = 'lane'
    for (const c of show.clips.filter(mine)) {
      const b = document.createElement('button')
      b.className = c.type === 'say' ? 'say' : c.type === 'camera' || c.type === 'shake' ? 'camera' : c.actor ? '' : 'other'
      b.style.left = `${(c.start / show.duration) * 100}%`
      b.style.width = `${(Math.max(c.end - c.start, 0) / show.duration) * 100}%`
      const words = c.text ?? c.gesture ?? c.name ?? { move: c.enter ? 'enters' : c.exit ? 'exits' : 'walks', camera: c.actor ?? (c.zoom === 1 ? 'wide' : 'zoom'), shake: 'shake', wait: 'wait', fade: 'fade' }[c.type]
      b.textContent = words
      b.title = `${c.line}: ${words}`
      b.onclick = () => {
        player.pause()
        select(c.line)
        preview(c.line)
      }
      lane.append(b)
    }
    row.append(label, lane)
    return row
  }))
}

// ---- Files ----

function saveFile(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  return a.href
}
const fileName = () => (show.title || 'scene').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60)

let able
let asked = ''
async function ability() {
  const size = `${show.width}x${show.height}`
  if (asked !== size) {
    asked = size
    able = undefined
    const answer = await canExport(show)
    if (asked !== size) return
    able = answer
  }
  if (!job && able) message(able.video === null ? t.none : [able.video === 'vp9' && t.vp9, able.audio === null && t.silent].filter(Boolean).join(' '))
  $('export').disabled = !job && able?.video === null
}
const message = (...parts) => $('film').replaceChildren(...parts)

let film
$('export').onclick = async () => {
  if (job) return job.abort()
  if (show.errors.length) return message(t.fix)
  if (!show.duration) return message(t.empty)
  player.pause()
  controls()
  job = new AbortController()
  $('export').textContent = t.cancel
  try {
    const name = `${fileName()}.mp4`
    const { blob } = await exportMp4(show, { looks: art.looks, sets: art.sets, signal: job.signal, onProgress: (p) => message(t.making(Math.floor(p * 100))) })
    if (film) URL.revokeObjectURL(film)
    film = saveFile(blob, name)
    const again = document.createElement('a')
    again.href = film
    again.download = name
    again.textContent = t.download
    message(t.ready((blob.size / 1e6).toFixed(1)), again)
  } catch (e) {
    message(job.signal.aborted ? t.stopped : t.failed(e.message))
  }
  job = undefined
  $('export').textContent = t.export
}
$('save').onclick = () => setTimeout(URL.revokeObjectURL, 10000, saveFile(new Blob([box.value], { type: 'text/plain' }), `${fileName()}.ham`))

function replace(text) {
  const put = () => {
    player.pause()
    box.value = text
    check()
    player.seek(0)
    box.scrollTop = 0
    controls()
    ability()
  }
  if (!box.value.trim() || Object.values(EXAMPLES).includes(box.value)) return put()
  const yes = Object.assign(document.createElement('button'), { textContent: t.yes, onclick: () => (message(), put()) })
  const no = Object.assign(document.createElement('button'), { textContent: t.no, onclick: () => message() })
  message(t.replace, ' ', yes, ' ', no)
  yes.focus()
}
$('examples').onchange = () => {
  replace(EXAMPLES[$('examples').value])
  $('examples').value = ''
}
$('open').onchange = async () => {
  const [file] = $('open').files
  $('open').value = ''
  if (file) replace(await file.text())
}

// ---- Your own pictures ----

function pictures() {
  $('art').replaceChildren(...['looks', 'sets'].flatMap((kind) => art.names(kind).map((name) => {
    const b = Object.assign(document.createElement('button'), { textContent: `${kind === 'looks' ? `cast … as ${name}` : `set ${name}`} ×`, title: t.remove(name) })
    b.setAttribute('aria-label', t.remove(name))
    b.onclick = () => {
      art.remove(kind, name)
      $('artNote').textContent = ''
      pictures()
      again()
    }
    return b
  })))
}
/** Reads the script again and keeps the moment on screen. */
function again() {
  const { time } = player
  check()
  player.seek(time)
  controls()
}
for (const kind of ['looks', 'sets']) {
  $(kind).onchange = async () => {
    const files = [...$(kind).files]
    $(kind).value = ''
    for (const file of files) {
      try {
        const { name, kept } = await art.add(kind, file)
        $('artNote').textContent = (kind === 'looks' ? t.addedLook : t.addedSet)(name) + (kept ? '' : ` ${t.notKept}`)
      } catch {
        $('artNote').textContent = t.notPicture(file.name)
      }
    }
    pictures()
    again()
  }
}

// ---- Words on the page ----

function words() {
  t = TEXT[lang]
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en'
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t[el.dataset.t]
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t[el.dataset.label])
  if (job) $('export').textContent = t.cancel
  $('lang').textContent = t.other
  $('examples').replaceChildren(new Option(t.examples, ''), ...Object.keys(EXAMPLES).map((k) => new Option(t[k], k)))
  $('sheet').replaceChildren(...t.rows.map(([code, about]) => {
    const div = document.createElement('div')
    div.append(Object.assign(document.createElement('dt'), { textContent: code }), Object.assign(document.createElement('dd'), { textContent: about }))
    return div
  }))
}
$('lang').onclick = () => {
  lang = lang === 'zh' ? 'en' : 'zh'
  store.set('lang', lang)
  words()
  pictures()
  check()
}

{
  const logo = readScript('cast Ham as ham\nsize 180x180\nHam enters at 50%\ncamera on Ham zoom 3 in 0s')
  draw($('logo').getContext('2d'), logo, stateAt(logo, 0.2), { sets: { theatre: () => {} } })
}
words()
check()
// Opens on a moment with something in it, not on an empty stage.
function opening() {
  const line = show.clips.find((c) => c.type === 'say')
  if (line) player.seek(line.start + line.talk)
}
opening()
// Pictures from last time take a moment to read. Until then, lines that use them are marked.
const untouched = box.value
art.restore().then((n) => {
  if (!n) return
  pictures()
  again()
  if (box.value === untouched && !player.playing) opening()
})
