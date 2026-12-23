import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SOUNDS, mixdown, readScript, stateAt } from '../src/index.js'
import { noises } from '../src/state.js'

const make = (body) => {
  const show = readScript(`cast Ham as ham\ncast Egg as egg\n${body}`)
  assert.deepEqual(show.errors, [])
  return show
}
const biscuit = readScript(readFileSync(new URL('../examples/biscuit.ham', import.meta.url), 'utf8'))

test('the same time gives the same picture, whatever was looked at before', () => {
  const times = Array.from({ length: 300 }, (_, i) => (i / 299) * biscuit.duration)
  const forwards = times.map((t) => JSON.stringify(stateAt(biscuit, t)))
  const backwards = times.toReversed().map((t) => JSON.stringify(stateAt(biscuit, t))).reverse()
  assert.deepEqual(backwards, forwards)
})

test('nothing jumps: actors and camera move a little per frame, unless the script says so', () => {
  let last = stateAt(biscuit, 0)
  for (let t = 1 / 60; t < biscuit.duration; t += 1 / 60) {
    const now = stateAt(biscuit, t)
    for (const [name, a] of Object.entries(now.actors)) if (last.actors[name]) assert.ok(Math.abs(a.x - last.actors[name].x) < 2, `${name} at ${t}`)
    assert.ok(Math.abs(now.camera.zoom - last.camera.zoom) < 0.15, `zoom at ${t}`)
    last = now
  }
})

test('walking on, across and off', () => {
  const show = make('Ham enters left to 40% in 1s\nHam walks to 80% in 1s\nHam exits left in 1s')
  assert.ok(stateAt(show, 0).actors.Ham.x < 0)
  assert.equal(stateAt(show, 1).actors.Ham.x, 40)
  assert.deepEqual([stateAt(show, 1.5).actors.Ham.x, stateAt(show, 1.5).actors.Ham.facing, stateAt(show, 1.5).actors.Ham.walking], [60, 1, true])
  assert.equal(stateAt(show, 2.5).actors.Ham.facing, -1)
  assert.equal(stateAt(show, 3).actors.Ham, undefined)
})

test('the camera follows an actor who walks, and stays put after they leave', () => {
  const show = make('Ham enters at 30%\ncamera on Ham zoom 2 in 1s\nHam walks to 70% in 2s\nHam exits right in 1s\nwait 1s\ncamera wide in 1s')
  assert.equal(stateAt(show, 1).camera.x, 30)
  assert.equal(stateAt(show, 2).camera.x, stateAt(show, 2).actors.Ham.x)
  assert.equal(stateAt(show, 4.5).camera.x, 100)
  assert.deepEqual(stateAt(show, 6).camera, { x: 50, zoom: 1, close: 0 })
})

test('words appear one by one, stay a while, then go', () => {
  const show = make('Ham enters at 50%\nHam: 👨‍👩‍👧 Hi.')
  const say = show.clips[1]
  assert.equal(stateAt(show, 0).line.shown, 1) // the family is one letter
  assert.equal(stateAt(show, say.talk).line.shown, 5)
  assert.equal(stateAt(show, say.talk).line.done, true)
  assert.equal(stateAt(show, say.talk).actors.Ham.talking, 0)
  assert.equal(stateAt(show, say.end).line, null)
  assert.ok(make('Ham: 你好你好你好你好').clips[0].talk > make('Ham: abababab').clips[0].talk)
})

test('a voice from offstage is marked, and its mood is remembered', () => {
  const show = make('Ham (angry): Hello?\nHam enters at 50%')
  assert.equal(stateAt(show, 0.1).line.offstage, true)
  assert.equal(stateAt(show, show.duration).actors.Ham.mood, 'angry')
})

test('fades, sets, turns and falls last until something changes them', () => {
  const show = make('Ham enters at 20%\nHam does turn\nset space\nfade out 1s\nHam does faint\nwait 1s\nfade in 1s\nHam does hop')
  const at = (type, i = 0) => show.clips.filter((c) => c.type === type)[i]
  assert.equal(stateAt(show, 0).actors.Ham.facing, 1)
  const later = stateAt(show, at('wait').start + 0.5)
  assert.deepEqual([later.set, later.dark, later.actors.Ham.facing, later.actors.Ham.down], ['space', 1, -1, true])
  const end = stateAt(show, show.duration)
  assert.deepEqual([end.dark, end.actors.Ham.down], [0, false])
})

test('the soundtrack is the same every time, never clips and is quiet when nothing happens', () => {
  const a = mixdown(biscuit, 24000)
  assert.deepEqual(a, mixdown(biscuit, 24000))
  assert.equal(a.length, Math.ceil(biscuit.duration * 24000))
  assert.ok(a.every((v) => Math.abs(v) <= 1))
  const quiet = mixdown(make('wait 1s'), 24000)
  assert.ok(quiet.every((v) => v === 0))
})

test('every sound makes a noise, starts on time and ends without a click', () => {
  for (const name of SOUNDS) {
    const show = make(`wait 0.5s\nsound ${name}\nwait 3s`)
    const s = mixdown(show, 48000)
    const first = s.findIndex((v) => Math.abs(v) > 0.001)
    const loudest = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    assert.ok(first >= 24000 && first < 24000 + 4800, `${name} starts at ${first}`)
    assert.ok(loudest > 0.12 && loudest <= 1, `${name} peaks at ${loudest}`)
    const last = s.findLastIndex((v) => v !== 0)
    assert.ok(Math.abs(s[last]) < 0.01, `${name} ends at ${s[last]}`)
  }
})

test('voices only sound while words are being said', () => {
  const show = make('wait 1s\nHam: Hello there, friend.\nwait 1s')
  const say = show.clips[1]
  const list = noises(show)
  assert.ok(list.length > 5)
  assert.ok(list.every((n) => n.time >= say.start && n.time <= say.start + say.talk))
})
