import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { GESTURES, LOOKS, MOODS, SETS, SOUNDS, readScript } from '../src/index.js'
import { MESSAGES } from '../src/messages.js'
import { TEXT } from '../page/text.js'

const CAST = 'cast Ham as ham\ncast Egg as egg\n'
const on = (more) => readScript(`${CAST}Ham enters at 20%\nEgg enters at 80%\n${more}`)
/** The single error a script gives, as "line code". */
const wrong = (script, extra) => {
  const { errors } = readScript(script, extra)
  assert.equal(errors.length, 1, JSON.stringify(errors))
  return `${errors[0].line} ${errors[0].code}`
}

test('the examples have no errors', () => {
  for (const f of readdirSync(new URL('../examples/', import.meta.url))) {
    const show = readScript(readFileSync(new URL(`../examples/${f}`, import.meta.url), 'utf8'))
    assert.deepEqual(show.errors, [], f)
    assert.ok(show.duration > 5, f)
  }
})

test('lines follow each other, and & lines start together', () => {
  const { clips, errors } = on('Ham walks to 50% in 2s\n& Egg walks to 60% in 3s\n& camera shake 0.5s\nwait 1s\nHam does hop')
  assert.deepEqual(errors, [])
  assert.deepEqual(clips.slice(2).map((c) => [c.type, c.start, c.end]), [['move', 0, 2], ['move', 0, 3], ['shake', 0, 0.5], ['wait', 3, 4], ['gesture', 4, 4.5]])
})

test('each clip knows its line, also with comments, blank lines and Windows line ends', () => {
  const { clips, errors } = readScript('# a note\r\n\r\ncast Ham as ham\r\nHam enters at 50%\r\n\r\n  Ham: Hi: there # not a note\r\n')
  assert.deepEqual(errors, [])
  assert.deepEqual(clips.map((c) => [c.type, c.line]), [['move', 4], ['say', 6]])
  assert.equal(clips[1].text, 'Hi: there # not a note')
})

test('names may have spaces, any letters and any case, and full-width punctuation works', () => {
  const show = readScript('cast Old Ham as ham\ncast Old as egg\ncast 洋蔥 as onion\nold ham enters at 20%\nOld enters at 40%\n洋蔥 enters at 80%\n洋蔥 （sad）：你好：嗎？')
  assert.deepEqual(show.errors, [])
  assert.deepEqual(show.clips.map((c) => c.actor), ['Old Ham', 'Old', '洋蔥', '洋蔥'])
  assert.equal(show.clips.at(-1).mood, 'sad')
  assert.equal(show.clips.at(-1).text, '你好：嗎？')
})

test('the cast and the size may come last', () => {
  const show = readScript('Ham enters left\nsize 720x1280\ncast Ham as ham')
  assert.deepEqual(show.errors, [])
  assert.deepEqual([show.width, show.height], [720, 1280])
})

test('walking to someone stops beside them, on the near side, at the same distance in any shape', () => {
  const gap = (size) => {
    const { clips, errors } = readScript(`size ${size}\n${CAST}Ham enters at 10%\nEgg enters at 60%\nHam walks to Egg\nEgg exits right\nEgg enters right to Ham`)
    assert.deepEqual(errors, [])
    const units = (percent) => ((percent / 100) * 540 * +size.split('x')[0]) / +size.split('x')[1]
    assert.ok(clips.at(-1).to > clips[2].to)
    return units(60 - clips[2].to)
  }
  assert.ok(Math.abs(gap('1280x720') - 140) < 1e-6)
  assert.ok(Math.abs(gap('1920x1080') - 140) < 1e-6)
})

test('every kind of mistake is reported on its own line', () => {
  const lines = [
    ['Hop!', 'unknownLine'], ['wiat 1s', 'unknownLineHint'], ['Bob: Hello', 'unknownActor'], ['Eg: Hello', 'unknownActorHint'], ['Bob enters left', 'unknownActor'],
    ['Ham flies', 'unknownVerb'], ['set castle', 'unknownSet'], ['sound meow', 'unknownSound'], ['Ham (bored): Hi', 'unknownMood'], ['Ham does dance', 'unknownGesture'],
    ['cast Bob', 'castForm'], ['cast Bob as wizard', 'unknownLook'], ['cast ham as egg', 'castTwice'], ['cast Wait as egg', 'castReserved'],
    ['size 101x100', 'sizeForm'], ['size big', 'sizeForm'], ['Ham walks to 120%', 'position'], ['Ham walks to Ham', 'position'], ['Ham walks to 50% in soon', 'time'],
    ['wait 601', 'time'], ['wait -1s', 'time'], ['Ham enters left', 'onStage'], ['Ham exits up', 'exitForm'], ['Ham walks 50%', 'walkForm'], ['Ham:', 'emptyLine'],
    ['camera up', 'cameraForm'], ['camera on Ham zoom 9', 'zoom'], ['camera on Ham zoom', 'position'], ['fade away', 'fadeForm'], ['cue two words', 'cueForm'], ['wait', 'needsArgument'], ['title', 'needsArgument'],
  ]
  const seen = new Set()
  for (const [line, code] of lines) {
    const { errors } = on(`wait 1s\n${line}\nwait 1s`)
    assert.deepEqual(errors.map((e) => `${e.line} ${e.code}`), [`6 ${code}`], line)
    assert.ok(errors[0].message && !/\{\w\}|undefined/.test(errors[0].message), errors[0].message)
    seen.add(code)
  }
  assert.equal(wrong(`${CAST}Egg walks to 50%`), '3 offStage')
  assert.equal(wrong(`${CAST}camera on Egg`), '3 offStage')
  assert.equal(wrong(`${CAST}Egg flies left`), '3 unknownVerb')
  assert.equal(wrong(`${CAST}Egg enters`), '3 enterForm')
  assert.equal(wrong('& wait 1s'), '1 togetherFirst')
  assert.equal(wrong('title a\ntitle b'), '2 once')
  assert.equal(wrong('size 100x100\nsize 100x100'), '2 once')
  assert.equal(on('Ham: Hi\n& Egg: Hi').errors[0].code, 'clash')
  assert.equal(on('Ham walks to 40%\n& Ham exits left').errors[0].code, 'clash')
  assert.equal(on('camera wide\n& camera on Ham').errors[0].code, 'clash')
  for (const c of ['offStage', 'enterForm', 'togetherFirst', 'once', 'clash']) seen.add(c)
  assert.deepEqual(Object.keys(MESSAGES.en).filter((c) => !seen.has(c)), [], 'messages no test has seen')
})

test('several mistakes are all found, and the good lines still play', () => {
  const show = on('Ham flies\nwait 2s\nset moon\nHam: Hi')
  assert.deepEqual(show.errors.map((e) => e.line), [5, 7])
  assert.deepEqual(show.clips.slice(2).map((c) => [c.type, c.start]), [['wait', 0], ['say', 2]])
})

test('a hint names the word you probably meant', () => {
  assert.match(on('camra wide').errors[0].message, /"camera"/)
  assert.match(on('Hem: Hello').errors[0].message, /"Ham"/)
})

test('both languages have the same messages with the same gaps', () => {
  assert.deepEqual(Object.keys(MESSAGES.zh), Object.keys(MESSAGES.en))
  for (const k of Object.keys(MESSAGES.en)) {
    const gaps = (s) => [...new Set(s.match(/\{\w\}/g))].sort()
    assert.deepEqual(gaps(MESSAGES.zh[k]), gaps(MESSAGES.en[k]), k)
  }
  assert.match(readScript('wiat 1s', { lang: 'zh' }).errors[0].message, /是不是要寫「wait」/)
  assert.deepEqual(Object.keys(TEXT.zh), Object.keys(TEXT.en))
})

test('names a game adds are known, and names of object tricks are not', () => {
  const extra = { looks: ['knight'], sets: ['castle'], sounds: ['roar'] }
  assert.deepEqual(readScript('cast Sir as knight\nset castle\nsound roar\nSir enters left', extra).errors, [])
  assert.equal(wrong('cast Bob as constructor'), '1 unknownLook')
  assert.equal(wrong(`${CAST}Ham enters at 10%\nHam constructor`), '4 unknownVerb')
  assert.equal(wrong(`${CAST}Ham enters at constructor`), '3 position')
  assert.deepEqual(readScript('cast __proto__ as ham\n__proto__ enters left\n__proto__: hi').errors, [])
})

test('the cheat sheet lists everything and every line on it works', () => {
  for (const { rows } of Object.values(TEXT)) {
    const all = rows.map((r) => r.join(' ')).join(' ')
    for (const word of [...LOOKS, ...SETS, ...SOUNDS, ...MOODS, ...Object.keys(GESTURES)]) assert.ok(all.includes(word), word)
    for (const [code] of rows) {
      if (code.startsWith('title')) continue
      const fresh = /^cast|enters/.test(code)
      const { errors } = readScript(`${code.startsWith('cast') ? '' : CAST}${fresh ? '' : 'Ham enters at 20%\nEgg enters at 80%\n'}${code}`)
      assert.deepEqual(errors, [], code)
    }
  }
})
