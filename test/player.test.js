import test from 'node:test'
import assert from 'node:assert/strict'
import { Player, ScriptError, draw, readScript, stateAt } from '../src/index.js'
import { clock, createCanvas, speaker } from './browser.js'

const SCRIPT = 'cast Ham as ham\nHam enters at 50%\ncue start\nHam: Hello.\nsound pop\ncue middle\nHam: Goodbye, everybody.\ncue end'
const setup = (options = {}, script = SCRIPT) => {
  const run = clock()
  const audio = speaker()
  const cues = []
  const player = new Player(createCanvas(10, 10), script, { audio, onCue: (n) => cues.push(n), ...options })
  return { run, audio, cues, player }
}
const pixels = (canvas) => Buffer.from(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data)

test('plays from start to end in real time, with each cue once and in order', async () => {
  const { run, player, cues, audio } = setup()
  const { duration } = player.show
  let ended = false
  const finished = player.play().then(() => (ended = true))
  run(1)
  assert.ok(Math.abs(player.time - 1) < 0.02)
  assert.deepEqual(cues, ['start'])
  run(duration)
  await finished
  assert.ok(ended && player.ended && !player.playing)
  assert.deepEqual(cues, ['start', 'middle', 'end'])
  assert.ok(audio.played.length > 3)
})

test('plays the same at any frame rate, and does not leap after a pause in frames', () => {
  for (const fps of [20, 60, 144]) {
    const { run, player } = setup()
    player.play()
    run(2, fps)
    assert.ok(Math.abs(player.time - 2) < 0.06, `${fps}: ${player.time}`)
  }
  const { run, player } = setup()
  player.play()
  run(1)
  run(5, 0.2) // one frame after five seconds in the background
  assert.ok(player.time < 1.2)
})

test('pausing keeps the place, and playing goes on without repeating a cue', () => {
  const { run, player, cues } = setup()
  player.play()
  run(0.5)
  player.pause()
  const { time } = player
  run(3)
  assert.equal(player.time, time)
  player.play()
  run(0.5)
  assert.ok(player.time > time)
  assert.deepEqual(cues, ['start'])
})

test('in click mode every line waits, and the actors keep breathing', () => {
  const { run, player, cues } = setup({ click: true })
  player.play()
  run(30)
  assert.equal(player.waiting, true)
  assert.deepEqual(cues, ['start'])
  const before = pixels(player.canvas)
  run(0.5)
  assert.notDeepEqual(pixels(player.canvas), before)
  player.next()
  run(0.2)
  assert.deepEqual(cues, ['start', 'middle'])
  // A click while the words are coming shows the rest; the next click goes on.
  const line = player.lineAt(player.time)
  player.next()
  assert.ok(Math.abs(player.time - line.start - line.talk) < 1e-9)
  player.next()
  run(1)
  assert.deepEqual([player.ended, cues.at(-1)], [true, 'end'])
})

test('skipping sends every cue still to come, makes no noise and finishes', async () => {
  const { run, player, cues, audio } = setup()
  const finished = player.play()
  run(0.1)
  const heard = audio.played.length
  player.skip()
  await finished
  assert.deepEqual(cues, ['start', 'middle', 'end'])
  assert.equal(audio.played.length, heard)
  player.skip()
  assert.equal(cues.length, 3)
})

test('after the end, play starts over', () => {
  const { run, player, cues } = setup()
  player.play()
  player.skip()
  player.play()
  run(0.5)
  assert.ok(player.time < 1 && player.playing)
  assert.deepEqual(cues, ['start', 'middle', 'end', 'start'])
})

test('muted plays no sound, and a shared AudioContext is left open', () => {
  const { run, player, audio } = setup({ muted: true })
  player.play()
  run(3)
  assert.equal(audio.played.length, 0)
  player.destroy()
  assert.equal(audio.closed, false)
})

test('a script with mistakes is refused with every line named', () => {
  assert.throws(() => setup({}, 'cast Ham as ham\nHam flies\nboo'), (e) => e instanceof ScriptError && e.errors.length === 2 && /Line 2: [\s\S]*Line 3: /.test(e.message))
})

test('your own looks, sets and sounds are used', () => {
  const calls = []
  const { run, player, audio } = setup({
    looks: { knight: (ctx, pose) => calls.push(['knight', pose.name, pose.mood]) },
    sets: { castle: (ctx, w, h) => calls.push(['castle', w, h]) },
    sounds: { roar: (rate) => new Float32Array(rate / 100).fill(0.1) },
  }, 'cast Sir Ham as knight\nset castle\nSir Ham enters at 50%\nSir Ham (happy): Ho.\nsound roar\nwait 1s')
  player.play()
  run(6)
  assert.ok(calls.some((c) => c.join() === 'knight,Sir Ham,happy'))
  assert.ok(calls.some((c) => c.join() === 'castle,960,540'))
  assert.ok(audio.played.some((b) => b.length === 80))
})

test('an image works as a look and as a set', () => {
  const red = createCanvas(20, 40)
  red.getContext('2d').fillStyle = '#ff0000'
  red.getContext('2d').fillRect(0, 0, 20, 40)
  const blue = createCanvas(50, 10)
  blue.getContext('2d').fillStyle = '#0000ff'
  blue.getContext('2d').fillRect(0, 0, 50, 10)
  const { player } = setup({ looks: { box: red }, sets: { sky: blue } }, 'cast Box as box\nset sky\nBox enters at 50%\nwait 1s')
  const at = (x, y) => [...player.canvas.getContext('2d').getImageData(x, y, 1, 1).data.slice(0, 3)]
  assert.deepEqual(at(640, 520), [255, 0, 0])
  assert.deepEqual(at(20, 700), [0, 0, 255])
})

test('every look, mood, move and set draws, in wide, tall and tiny pictures', async () => {
  const { GESTURES, LOOKS, MOODS, SETS } = await import('../src/index.js')
  for (const size of ['1280x720', '360x640', '64x64']) {
    const shots = new Set()
    let count = 0
    for (const [i, look] of LOOKS.entries()) {
      const show = readScript(`size ${size}\ncast A as ${look}\nset ${SETS[i % SETS.length]}\nA enters at 50%\n${MOODS.map((m) => `A (${m}): Words 文字 ${'long'.repeat(20)}`).join('\n')}\n${Object.keys(GESTURES).map((g) => `A does ${g}`).join('\n')}`)
      assert.deepEqual(show.errors, [])
      const canvas = createCanvas(show.width, show.height)
      for (const c of show.clips.slice(2)) {
        draw(canvas.getContext('2d'), show, stateAt(show, c.start + (c.end - c.start) * 0.4))
        shots.add(pixels(canvas).toString('latin1'))
        count++
      }
    }
    assert.equal(shots.size, count, `${size}: every moment looks different`)
  }
})

test('a frame depends only on the script and the time', () => {
  const show = readScript(SCRIPT)
  const shot = (canvas, t) => {
    draw(canvas.getContext('2d'), show, stateAt(show, t))
    return pixels(canvas)
  }
  const used = createCanvas(640, 360)
  shot(used, 2.5)
  shot(used, 0.3)
  assert.deepEqual(shot(used, 1.2), shot(createCanvas(640, 360), 1.2))
})

test('the edge of the set never shows, even close up at the side or in a shake', () => {
  const show = readScript('cast A as egg\nA enters at 0%\ncamera on A zoom 4 in 0.5s\n& camera shake 1s\nwait 0.2s')
  const canvas = createCanvas(320, 180)
  for (let t = 0; t < show.duration; t += 0.02) {
    canvas.getContext('2d').clearRect(0, 0, 320, 180)
    draw(canvas.getContext('2d'), show, stateAt(show, t))
    const p = pixels(canvas)
    for (const i of [0, 319, 179 * 320, 180 * 320 - 1]) assert.equal(p[i * 4 + 3], 255, `corner ${i} at ${t}`)
  }
})
