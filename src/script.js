// Turns a script into a show: a flat list of clips, each with a start and an end in seconds.
import { say } from './messages.js'

export const LOOKS = ['ham', 'egg', 'toast', 'pickle', 'onion', 'cheese']
export const SETS = ['theatre', 'kitchen', 'forest', 'space']
export const SOUNDS = ['boom', 'ding', 'pop', 'whoosh', 'drumroll', 'womp']
export const MOODS = ['calm', 'happy', 'sad', 'angry', 'shocked']
export const GESTURES = { hop: 0.5, nod: 0.6, shake: 0.6, spin: 0.7, turn: 0.25, faint: 0.8 }

const COMMANDS = ['title', 'size', 'cast', 'set', 'camera', 'sound', 'wait', 'fade', 'cue']
const VERBS = { __proto__: null, enter: 'enter', enters: 'enter', exit: 'exit', exits: 'exit', walk: 'walk', walks: 'walk', do: 'do', does: 'do' }
const PLACES = { __proto__: null, left: 25, center: 50, centre: 50, right: 75 }
// In stage units. The stage is 540 units high and an actor is about 110 wide.
const WALK_SPEED = 270 // per second
const BESIDE = 140 // how far from another actor "walks to Egg" stops
const OFF = 100 // how far past the edge an actor waits before entering
const TAIL = 0.5

class Problem extends Error {
  constructor(code, args) {
    super(code)
    this.code = code
    this.args = args
  }
}
const fail = (code, a, b) => {
  throw new Problem(code, { a, b })
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
export const letters = (text) => Array.from(segmenter.segment(text), (s) => s.segment)
const WIDE = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/

/** When each letter of a line appears, in seconds from the start of the line. */
function typing(text) {
  let t = 0
  return letters(text).map((c) => {
    const at = t
    t += WIDE.test(c) ? 0.1 : 0.042
    if (/[.!?。！？…]/.test(c)) t += 0.22
    else if (/[,;:，、；：]/.test(c)) t += 0.1
    return Math.round(at * 1000) / 1000
  })
}

/** How many letters to add, drop, change or swap to get from one word to the other. */
function distance(a, b) {
  const d = [Array.from({ length: b.length + 1 }, (_, i) => i)]
  for (let i = 1; i <= a.length; i++) {
    d[i] = [i]
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}
function closest(word, options) {
  const w = word.toLowerCase()
  const best = options.map((o) => [distance(w, o.toLowerCase()), o]).sort((x, y) => x[0] - y[0])[0]
  return best && best[0] <= Math.max(1, Math.floor(w.length / 3)) ? best[1] : undefined
}

function seconds(word) {
  const m = /^(\d+(?:\.\d+)?|\.\d+)(ms|s)?$/i.exec(word)
  const t = m && Number(m[1]) / (m[2]?.toLowerCase() === 'ms' ? 1000 : 1)
  return m && t <= 600 ? t : fail('time', word)
}
/** Takes "in 2s" off the end of a line. */
function takeTime(rest) {
  const m = /^(.*?)(?:^|\s+)in\s+(\S+)$/i.exec(rest)
  return m ? [m[1], seconds(m[2])] : [rest, undefined]
}
const pick = (word, options, code) => {
  const found = options.find((o) => o.toLowerCase() === word.toLowerCase())
  return found ?? fail(code, word, options.join(', '))
}

/**
 * Reads a script. Always returns a show; `errors` says what is wrong, line by line, and lines with errors are left out.
 * `extra` names the looks, sets and sounds your game adds: { looks: ['knight'], sets: ['castle'], sounds: ['roar'], lang: 'en' }
 */
export function readScript(text, extra = {}) {
  const looks = [...LOOKS, ...(extra.looks ?? [])]
  const sets = [...SETS, ...(extra.sets ?? [])]
  const sounds = [...SOUNDS, ...(extra.sounds ?? [])]
  const show = { title: '', width: 1280, height: 720, cast: Object.create(null), clips: [], duration: 0, errors: [] }
  const names = new Map() // lower case name -> name as written in the cast
  const seen = new Set()
  const lines = String(text).split(/\r\n?|\n/).map((raw, i) => ({ text: raw.trim(), line: i + 1 })).filter((l) => l.text && !l.text.startsWith('#'))

  const guard = (line, work) => {
    try {
      work()
    } catch (e) {
      if (!(e instanceof Problem)) throw e
      show.errors.push({ line, code: e.code, args: e.args, message: say(e.code, e.args, extra.lang) })
    }
  }

  // The size and the cast are read first, so they may stand anywhere in the script.
  for (const { text, line } of lines) {
    if (/^size(\s|$)/i.test(text)) {
      guard(line, () => {
        if (seen.has('size')) fail('once', 'size')
        const m = /^size\s+(\d+)\s*[x×*]\s*(\d+)$/i.exec(text)
        const ok = (n) => n % 2 === 0 && n >= 64 && n <= 3840
        if (!m || !ok(+m[1]) || !ok(+m[2])) fail('sizeForm')
        show.width = +m[1]
        show.height = +m[2]
        seen.add('size')
      })
    }
    if (!/^cast(\s|$)/i.test(text)) continue
    guard(line, () => {
      const m = /^cast\s+(.+?)\s+as\s+(\S+)$/i.exec(text)
      if (!m || /[:：&()（）]/.test(m[1])) fail('castForm')
      const [, name, look] = m
      if (COMMANDS.includes(name.toLowerCase().split(/\s/)[0])) fail('castReserved', name)
      if (names.has(name.toLowerCase())) fail('castTwice', name)
      names.set(name.toLowerCase(), name)
      show.cast[name] = LOOKS[0]
      show.cast[name] = pick(look, looks, 'unknownLook')
    })
  }
  const percent = (100 * show.height) / (540 * show.width) // one stage unit, as a share of the width
  const off = OFF * percent
  const besides = Math.min(45, BESIDE * percent)
  const byLength = [...names.keys()].sort((a, b) => b.length - a.length)

  const x = Object.create(null) // where each actor on stage will be once the lines so far are done
  let groupStart = 0
  let groupEnd = 0
  let started = false
  let busy = new Set()

  /** Works out one line, then puts it on the timeline only if nothing was wrong with it. */
  function add(line, together, plan) {
    if (together && !started) fail('togetherFirst')
    const { clip, key, after } = plan
    if (together && key && busy.has(key)) fail('clash', clip.type === 'camera' ? 'camera' : clip.actor ?? key)
    if (!together) {
      groupStart = groupEnd
      busy = new Set()
    }
    if (key) busy.add(key)
    const length = clip.length ?? 0
    delete clip.length
    clip.start = groupStart
    clip.end = groupStart + length
    clip.line = line
    groupEnd = Math.max(groupEnd, clip.end)
    started = true
    show.clips.push(clip)
    after?.()
  }

  const place = (word, mover) => {
    const w = word.toLowerCase()
    if (w in PLACES) return PLACES[w]
    const m = /^(\d+(?:\.\d+)?)%$/.exec(w)
    if (m && m[1] <= 100) return Number(m[1])
    const other = names.get(w)
    if (!other || other === mover) fail('position', word)
    if (!(other in x)) fail('offStage', other)
    if (!mover) return x[other]
    const from = x[mover] ?? 50
    const side = from <= x[other] ? -1 : 1
    const beside = x[other] + side * besides
    return beside < 4 || beside > 96 ? x[other] - side * besides : beside
  }

  function moves(name, verb, rest) {
    const [words, time] = takeTime(rest)
    const on = name in x
    const travel = (from, to) => time ?? Math.max(0.3, Math.round((Math.abs(to - from) / percent / WALK_SPEED) * 100) / 100)
    if (verb === 'do') {
      if (!on) fail('offStage', name)
      if (!words) fail('needsArgument', `${name} does`)
      const gesture = pick(words, Object.keys(GESTURES), 'unknownGesture')
      return { clip: { type: 'gesture', actor: name, gesture, length: time ?? GESTURES[gesture] }, key: `gesture:${name}` }
    }
    if (verb === 'walk') {
      const m = /^to\s+(.+)$/i.exec(words)
      if (!m) fail('walkForm', name)
      if (!on) fail('offStage', name)
      const from = x[name]
      const to = place(m[1], name)
      return { clip: { type: 'move', actor: name, from, to, length: travel(from, to) }, key: `move:${name}`, after: () => (x[name] = to) }
    }
    if (verb === 'exit') {
      const m = /^(left|right)?$/i.exec(words)
      if (!m) fail('exitForm', name)
      if (!on) fail('offStage', name)
      const from = x[name]
      const side = m[1]?.toLowerCase() ?? (from < 50 ? 'left' : 'right')
      const to = side === 'left' ? -off : 100 + off
      return { clip: { type: 'move', actor: name, from, to, exit: true, length: travel(from, to) }, key: `move:${name}`, after: () => delete x[name] }
    }
    const at = /^at\s+(.+)$/i.exec(words)
    const m = /^(?:from\s+)?(left|right)(?:\s+to\s+(.+))?$/i.exec(words)
    if (!at && !m) fail('enterForm', name)
    if (on) fail('onStage', name)
    if (at) {
      const to = place(at[1], name)
      return { clip: { type: 'move', actor: name, from: to, to, enter: true, length: 0 }, key: `move:${name}`, after: () => (x[name] = to) }
    }
    const side = m[1].toLowerCase()
    const from = side === 'left' ? -off : 100 + off
    x[name] = from // so that "to Egg" stops on the side the actor comes from
    let to
    try {
      to = place(m[2] ?? side, name)
    } finally {
      delete x[name]
    }
    return { clip: { type: 'move', actor: name, from, to, enter: true, length: travel(from, to) }, key: `move:${name}`, after: () => (x[name] = to) }
  }

  function camera(rest) {
    if (/^shake\b/i.test(rest)) {
      const time = rest.slice(5).trim().replace(/^in\s+/i, '')
      return { clip: { type: 'shake', length: time ? seconds(time) : 0.4 }, key: 'camera shake' }
    }
    const [words, time = 1] = takeTime(rest)
    if (/^wide$/i.test(words)) return { clip: { type: 'camera', zoom: 1, length: time }, key: 'camera' }
    const m = /^on\s+(.+?)(?:\s+zoom\s+(\S+))?$/i.exec(words)
    if (!m) fail('cameraForm')
    const zoom = m[2] === undefined ? 1.8 : Number(m[2])
    if (!(zoom >= 1 && zoom <= 4)) fail('zoom', m[2])
    const actor = names.get(m[1].toLowerCase())
    if (actor && !(actor in x)) fail('offStage', actor)
    return { clip: { type: 'camera', zoom, ...(actor ? { actor } : { x: place(m[1]) }), length: time }, key: 'camera' }
  }

  function command(word, rest) {
    switch (word) {
      case 'camera':
        return camera(rest)
      case 'set':
        return { clip: { type: 'set', name: rest ? pick(rest, sets, 'unknownSet') : fail('needsArgument', 'set') }, key: 'set' }
      case 'sound':
        return { clip: { type: 'sound', name: rest ? pick(rest, sounds, 'unknownSound') : fail('needsArgument', 'sound') } }
      case 'wait':
        return { clip: { type: 'wait', length: rest ? seconds(rest) : fail('needsArgument', 'wait') } }
      case 'cue':
        return { clip: { type: 'cue', name: /^\S+$/.test(rest) ? rest : fail('cueForm') } }
      case 'fade': {
        const m = /^(in|out)(?:\s+(?:in\s+)?(\S+))?$/i.exec(rest)
        if (!m) fail('fadeForm')
        return { clip: { type: 'fade', to: m[1].toLowerCase() === 'out' ? 1 : 0, length: m[2] ? seconds(m[2]) : 1 }, key: 'fade' }
      }
    }
  }

  for (const { text, line } of lines) {
    guard(line, () => {
      const together = text.startsWith('&')
      const body = together ? text.slice(1).trim() : text
      const [first, ...others] = body.split(/\s+/)
      const word = first.toLowerCase()

      const speech = /^([^:：]*?)\s*(?:[(（]([^)）:：]*)[)）])?\s*[:：]\s*(.*)$/.exec(body)
      const speaker = speech && names.get(speech[1].toLowerCase())
      if (speaker) {
        const [, , mood, words] = speech
        const clip = { type: 'say', actor: speaker, text: words || fail('emptyLine', speaker) }
        if (mood !== undefined) clip.mood = pick(mood.trim(), MOODS, 'unknownMood')
        clip.typed = typing(words)
        clip.talk = Math.round((clip.typed.at(-1) + 0.05) * 1000) / 1000
        clip.length = Math.round((clip.talk + 0.9 + Math.min(1.2, clip.talk * 0.2)) * 1000) / 1000
        return add(line, together, { clip, key: 'say' })
      }

      const actor = byLength.find((n) => body.toLowerCase().startsWith(`${n} `))
      if (actor) {
        const name = names.get(actor)
        const [verb, ...rest] = body.slice(actor.length).trim().split(/\s+/)
        const known = VERBS[verb.toLowerCase()] ?? fail('unknownVerb', name, verb)
        return add(line, together, moves(name, known, rest.join(' ')))
      }

      if (COMMANDS.includes(word)) {
        const rest = body.slice(first.length).trim()
        if (word === 'cast' || word === 'size') return
        if (word === 'title') {
          if (seen.has(word)) fail('once', word)
          show.title = rest || fail('needsArgument', word)
          return void seen.add(word)
        }
        return add(line, together, command(word, rest))
      }

      const stranger = speech ? speech[1] : others[0]?.toLowerCase() in VERBS ? first : undefined
      if (stranger) {
        const hint = closest(stranger, [...names.values()])
        fail(hint ? 'unknownActorHint' : 'unknownActor', stranger, hint)
      }
      const hint = closest(word, [...COMMANDS, ...names.values()])
      fail(hint ? 'unknownLineHint' : 'unknownLine', first, hint)
    })
  }

  show.errors.sort((a, b) => a.line - b.line)
  show.duration = started ? Math.round((groupEnd + TAIL) * 1000) / 1000 : 0
  return show
}
