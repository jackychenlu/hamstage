import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM, VirtualConsole } from 'jsdom'
import { makePage } from '../build.mjs'
import { nameOf } from '../page/art.js'
import { clock, createCanvas, encoders } from './browser.js'
import { loadImage } from '@napi-rs/canvas'

const html = await makePage()

function open({ lang = 'en-US', kept = {}, codecs = () => true } = {}) {
  const errors = []
  const quiet = new VirtualConsole()
  quiet.on('jsdomError', (e) => errors.push(e))
  const saved = []
  let run
  const { window } = new JSDOM(html, {
    url: 'https://example.test/', runScripts: 'dangerously', virtualConsole: quiet,
    beforeParse(w) {
      run = clock(w)
      Object.defineProperty(w.navigator, 'language', { value: lang })
      for (const [k, v] of Object.entries(kept)) w.localStorage.setItem(`hamstage ${k}`, v)
      w.HTMLCanvasElement.prototype.getContext = function () {
        this.real ??= createCanvas(this.width, this.height)
        if (this.real.width !== this.width || this.real.height !== this.height) Object.assign(this.real, { width: this.width, height: this.height })
        return this.real.getContext('2d')
      }
      w.HTMLCanvasElement.prototype.toDataURL = function () { return this.real.toDataURL('image/png') }
      w.createImageBitmap = async (blob, { resizeWidth, resizeHeight } = {}) => {
        const image = await loadImage(Buffer.from(await new Promise((done) => {
          const reader = new w.FileReader()
          reader.onload = () => done(reader.result)
          reader.readAsArrayBuffer(blob)
        })))
        const canvas = createCanvas(resizeWidth ?? image.width, resizeHeight ?? image.height)
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
        return canvas
      }
      encoders(codecs, w)
      w.OffscreenCanvas = function (width, height) { return createCanvas(width, height) }
      w.URL.createObjectURL = (blob) => (saved.push(blob), `blob:${saved.length}`)
      w.URL.revokeObjectURL = () => {}
      w.HTMLAnchorElement.prototype.click = function () { saved.name = this.download }
    },
  })
  const $ = (id) => window.document.getElementById(id)
  const page = { window, $, errors, saved, run, text: (id) => $(id).textContent }
  page.type = async (script, cursor = script.length) => {
    $('script').value = script
    $('script').setSelectionRange(cursor, cursor)
    $('script').dispatchEvent(new window.Event('input'))
    await new Promise((r) => setTimeout(r, 160))
  }
  page.until = async (id, pattern) => {
    for (let i = 0; i < 400 && !pattern.test($(id).textContent); i++) await new Promise((r) => setTimeout(r, 25))
    assert.match($(id).textContent, pattern)
  }
  return page
}
const time = (page) => Number(page.$('seek').value)

test('opens with a scene on screen, in the visitor\'s language', async () => {
  for (const [lang, play, line] of [['en-US', 'Play', /biscuit/], ['zh-TW', '播放', /月球/]]) {
    const page = open({ lang })
    assert.equal(page.text('play'), play)
    assert.match(page.$('script').value, line)
    assert.ok(time(page) > 0)
    assert.equal(page.$('errors').children.length, 0)
    assert.ok(page.$('lanes').querySelectorAll('button').length > 8)
    page.$('lang').click()
    assert.notEqual(page.text('play'), play)
    assert.deepEqual(page.errors, [])
  }
})

test('plays, pauses and shows where it is', () => {
  const page = open()
  page.$('seek').value = 0
  page.$('seek').dispatchEvent(new page.window.Event('input'))
  page.$('play').click()
  assert.equal(page.text('play'), 'Pause')
  page.run(1.5)
  assert.ok(Math.abs(time(page) - 1.5) < 0.05)
  assert.match(page.text('clock'), /^1\.5 \//)
  page.$('stage').click()
  assert.equal(page.text('play'), 'Play')
  page.$('play').click()
  page.run(60)
  assert.equal(page.text('play'), 'Play')
  assert.deepEqual(page.errors, [])
})

test('a mistake is marked on its line while the rest still plays, and goes away once fixed', async () => {
  const page = open()
  await page.type('cast Ham as ham\nHam enters at 50%\nHam flies\nHam: Hi')
  assert.deepEqual([...page.$('gutter').querySelectorAll('.bad')].map((d) => d.textContent), ['3'])
  assert.match(page.text('errors'), /^Line 3.*flies/)
  page.$('export').click()
  assert.match(page.text('film'), /Fix the marked lines/)
  page.$('errors').querySelector('button').click()
  const box = page.$('script')
  assert.equal(box.value.slice(box.selectionStart, box.selectionEnd), 'Ham flies')
  await page.type('cast Ham as ham\nHam enters at 50%\nHam does hop\nHam: Hi')
  assert.equal(page.$('errors').children.length, 0)
  assert.equal(page.$('gutter').querySelectorAll('.bad').length, 0)
})

test('putting the cursor on a line shows that line', async () => {
  const page = open()
  const script = 'cast Ham as ham\nHam enters at 50%\nwait 3s\nHam: Hi\nwait 2s'
  await page.type(script)
  page.$('script').setSelectionRange(script.indexOf('Hi'), script.indexOf('Hi'))
  page.$('script').dispatchEvent(new page.window.Event('click'))
  assert.ok(time(page) > 3 && time(page) < 3.3)
  const wait = [...page.$('lanes').querySelectorAll('button')].filter((b) => b.textContent === 'wait')
  wait[1].click()
  assert.ok(time(page) > 4)
})

test('what someone types is shown as text, never run', async () => {
  const page = open()
  await page.type('title <img src=x onerror=boom()>\ncast <b>x</b> as ham\n<b>x</b>: <script>boom()</script>\n<i>bad</i> thing')
  assert.equal(page.window.document.querySelectorAll('#lanes b, #lanes script, #lanes img, #errors i').length, 0)
  assert.match(page.text('errors'), /<i>bad<\/i>/)
  assert.deepEqual(page.errors, [])
})

test('the script is kept, and an example asks before replacing it', async () => {
  const mine = 'cast Me as egg\nMe enters at 50%\nMe: Mine'
  const page = open({ kept: { script: mine, lang: 'en' } })
  assert.equal(page.$('script').value, mine)
  const choose = (k) => {
    page.$('examples').value = k
    page.$('examples').dispatchEvent(new page.window.Event('change'))
  }
  choose('moon')
  assert.equal(page.$('script').value, mine)
  page.$('film').querySelectorAll('button')[1].click()
  assert.equal(page.$('script').value, mine)
  choose('moon')
  page.$('film').querySelectorAll('button')[0].click()
  assert.match(page.$('script').value, /月球/)
  choose('start') // an untouched example goes without asking
  assert.match(page.$('script').value, /picnic/)
  assert.match(page.window.localStorage.getItem('hamstage script'), /picnic/)
})

test('exports a film named after the scene, and can be stopped', async () => {
  const page = open()
  await page.type('title My / scene\nsize 320x180\ncast Ham as ham\nHam enters at 50%\nHam: Hi')
  page.$('export').click()
  assert.equal(page.text('export'), 'Stop export')
  await page.until('film', /ready/)
  assert.deepEqual([page.saved.name, page.saved.at(-1).type], ['My-scene.mp4', 'video/mp4'])
  assert.ok(page.saved.at(-1).size > 5000)
  assert.equal(page.text('export'), 'Export MP4')
  page.$('export').click()
  page.$('export').click()
  await page.until('film', /stopped/)
  assert.deepEqual(page.errors, [])
})

/** A picture file of one color. */
function painted(page, name, color, width = 100, height = 200) {
  const canvas = createCanvas(width, height)
  const c = canvas.getContext('2d')
  c.fillStyle = color
  c.fillRect(0, 0, width, height)
  return new page.window.File([canvas.toBuffer('image/png')], name, { type: 'image/png' })
}
async function give(page, id, ...files) {
  Object.defineProperty(page.$(id), 'files', { value: files, configurable: true })
  page.$(id).dispatchEvent(new page.window.Event('change'))
  await new Promise((r) => setTimeout(r, 150))
}
const pixel = (page, x, y) => [...page.$('stage').real.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3)

test('your own pictures play, survive a reload, and can be taken away', async () => {
  const script = 'size 320x180\ncast Rex as my-knight\nset castle\nRex enters at 50%\nwait 2s'
  const page = open()
  await page.type(script)
  assert.equal(page.$('errors').children.length, 2)
  await give(page, 'looks', painted(page, 'My Knight.PNG', '#ff0000'))
  assert.match(page.text('artNote'), /cast Rex as my-knight/)
  await give(page, 'sets', painted(page, 'castle.png', '#0000ff', 4000, 2250))
  assert.equal(page.$('errors').children.length, 0)
  const looks = (p) => { p.$('seek').value = 1; p.$('seek').dispatchEvent(new p.window.Event('input')); return [pixel(p, 160, 130), pixel(p, 20, 20)] }
  assert.deepEqual(looks(page), [[255, 0, 0], [0, 0, 255]])
  await give(page, 'looks', new page.window.File(['no'], 'notes.txt'))
  assert.match(page.text('artNote'), /notes\.txt is not a picture/)

  const art = page.window.localStorage.getItem('hamstage art')
  assert.equal(JSON.parse(art).length, 2)
  const later = open({ kept: { script, art } })
  await new Promise((r) => setTimeout(r, 200))
  assert.equal(later.$('errors').children.length, 0)
  assert.deepEqual(looks(later), [[255, 0, 0], [0, 0, 255]])
  const early = open({ kept: { script, art } }) // adds one before the old ones are back
  await give(early, 'looks', painted(early, 'late.png', '#00ff00'))
  await new Promise((r) => setTimeout(r, 200))
  assert.deepEqual(JSON.parse(early.window.localStorage.getItem('hamstage art')).map((k) => k.name).sort(), ['castle', 'late', 'my-knight'])
  later.$('art').querySelector('button').click()
  assert.match(later.text('errors'), /my-knight/)
  assert.equal(JSON.parse(later.window.localStorage.getItem('hamstage art')).length, 1)
  assert.deepEqual([...page.errors, ...later.errors], [])

  for (const bad of ['{', '5', '[{"kind":"__proto__","name":"x"}]', '[{"kind":"looks","name":"x","data":"data:image/png;base64,AAAA"}]']) {
    const broken = open({ kept: { art: bad } })
    await new Promise((r) => setTimeout(r, 30))
    assert.equal(broken.$('art').children.length, 0)
    assert.deepEqual(broken.errors, [])
  }
})

test('the film uses your own pictures too', async () => {
  const page = open()
  await give(page, 'looks', painted(page, 'rex.png', '#ff0000'))
  await page.type('size 320x180\ncast Rex as rex\nRex enters at 50%\nwait 0.5s')
  page.$('export').click()
  await page.until('film', /ready/)
  assert.deepEqual(page.errors, [])
})

test('file names become words a script can use', () => {
  assert.deepEqual(['knight.PNG', 'My Castle (2).png', '小騎士 v2.webp', '!!.png', 'a.b.png'].map(nameOf), ['knight', 'my-castle-2', '小騎士-v2', 'picture', 'a-b'])
})

test('a browser without the encoders says what will happen', async () => {
  await open({ codecs: () => false }).until('film', /can't make a film/)
  await open({ codecs: (c) => c.startsWith('vp09') }).until('film', /VP9.*silent/)
  const page = open({ lang: 'zh-TW', codecs: () => false })
  await page.until('film', /做不出這個尺寸/)
  assert.equal(page.$('export').disabled, true)
  assert.equal(page.$('play').disabled, false)
})

test('the page asks for nothing from the network', () => {
  assert.doesNotMatch(html, /(src|href)="?https?:|@import|fetch\(|XMLHttpRequest/)
})
