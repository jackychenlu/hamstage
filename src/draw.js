// Draws one moment on a 2D canvas. The stage is always 540 units high; its width follows the shape of the canvas.
import { letters } from './script.js'

const H = 540
const FLOOR = 446
const INK = '#2b1a1f'
const FONT = '"Trebuchet MS", "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", "Noto Sans CJK TC", "WenQuanYi Zen Hei", sans-serif'

const ellipse = (c, x, y, rx, ry, turn = 0) => {
  c.beginPath()
  c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2)
}
const inked = (c, fill, width = 5) => {
  c.fillStyle = fill
  c.strokeStyle = INK
  c.lineWidth = width
  c.lineJoin = c.lineCap = 'round'
  c.fill()
  c.stroke()
}
const line = (c, width, colour, ...points) => {
  c.beginPath()
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.strokeStyle = colour
  c.lineWidth = width
  c.lineJoin = c.lineCap = 'round'
  c.stroke()
}

// ---- The actors. Feet at 0,0, about 150 tall, looking right. Each returns where its face goes. ----

const bodies = {
  ham(c) {
    ellipse(c, 0, -146, 9, 9)
    inked(c, '#fff4e2')
    line(c, 21, INK, [0, -122], [0, -140])
    line(c, 12, '#fff4e2', [0, -120], [0, -141])
    c.beginPath()
    c.moveTo(-15, -122)
    c.bezierCurveTo(-34, -106, -58, -88, -56, -58)
    c.bezierCurveTo(-54, -26, -28, -20, 0, -20)
    c.bezierCurveTo(28, -20, 54, -26, 56, -58)
    c.bezierCurveTo(58, -88, 34, -106, 15, -122)
    c.closePath()
    inked(c, '#ef8f97')
    line(c, 7, '#ffd2cf', [-40, -78], [-45, -58], [-39, -40])
    return [6, -74, 1]
  },
  egg(c) {
    c.beginPath()
    c.moveTo(0, -138)
    c.bezierCurveTo(32, -138, 48, -92, 48, -66)
    c.bezierCurveTo(48, -36, 28, -20, 0, -20)
    c.bezierCurveTo(-28, -20, -48, -36, -48, -66)
    c.bezierCurveTo(-48, -92, -32, -138, 0, -138)
    inked(c, '#fff3d6')
    line(c, 7, '#ffffff', [-27, -96], [-34, -72])
    return [6, -76, 1]
  },
  toast(c) {
    c.beginPath()
    c.moveTo(-42, -22)
    c.lineTo(-42, -86)
    c.bezierCurveTo(-66, -100, -52, -134, -22, -132)
    c.lineTo(22, -132)
    c.bezierCurveTo(52, -134, 66, -100, 42, -86)
    c.lineTo(42, -22)
    c.closePath()
    inked(c, '#b8692e')
    c.beginPath()
    c.moveTo(-31, -32)
    c.lineTo(-31, -90)
    c.bezierCurveTo(-48, -102, -38, -122, -20, -121)
    c.lineTo(20, -121)
    c.bezierCurveTo(38, -122, 48, -102, 31, -90)
    c.lineTo(31, -32)
    c.closePath()
    c.fillStyle = '#f6cf85'
    c.fill()
    return [5, -80, 0.95]
  },
  pickle(c) {
    c.beginPath()
    c.moveTo(-32, -52)
    c.bezierCurveTo(-36, -100, -34, -156, 4, -156)
    c.bezierCurveTo(38, -154, 32, -100, 32, -52)
    c.bezierCurveTo(32, -26, 18, -20, 0, -20)
    c.bezierCurveTo(-18, -20, -32, -26, -32, -52)
    inked(c, '#6f9e3a')
    for (const [x, y] of [[-19, -128], [-21, -60], [2, -140], [20, -46], [-8, -38], [20, -124]]) {
      ellipse(c, x, y, 3.4, 4.4)
      c.fillStyle = '#b5d36b'
      c.fill()
    }
    return [6, -92, 0.86]
  },
  onion(c) {
    for (const [x, y] of [[-14, -160], [2, -168], [17, -157]]) line(c, 13, INK, [0, -122], [x, y])
    for (const [x, y] of [[-14, -160], [2, -168], [17, -157]]) line(c, 6, '#8dbb4c', [0, -120], [x, y])
    c.beginPath()
    c.moveTo(0, -132)
    c.bezierCurveTo(14, -110, 56, -104, 56, -64)
    c.bezierCurveTo(56, -34, 28, -20, 0, -20)
    c.bezierCurveTo(-28, -20, -56, -34, -56, -64)
    c.bezierCurveTo(-56, -104, -14, -110, 0, -132)
    inked(c, '#a45a98')
    c.beginPath()
    c.moveTo(-10, -112)
    c.bezierCurveTo(-48, -92, -48, -48, -24, -29)
    c.moveTo(12, -110)
    c.bezierCurveTo(50, -92, 50, -46, 26, -29)
    c.strokeStyle = '#cf93c2'
    c.lineWidth = 4
    c.stroke()
    return [5, -72, 0.95]
  },
  cheese(c) {
    c.beginPath()
    c.moveTo(-56, -22)
    c.lineTo(-56, -78)
    c.lineTo(48, -128)
    c.lineTo(56, -84)
    c.lineTo(56, -22)
    c.closePath()
    inked(c, '#f7c53b')
    line(c, 4, '#d99a1c', [-52, -77], [53, -83])
    for (const [x, y, r] of [[-40, -38, 8], [38, -34, 6], [28, -100, 6]]) {
      ellipse(c, x, y, r, r * 0.85)
      c.fillStyle = '#d99a1c'
      c.fill()
    }
    return [4, -58, 0.86]
  },
}

function face(c, pose) {
  const { mood, talking, time } = pose
  const blink = !pose.down && mood !== 'shocked' && (time + pose.index * 1.37) % 3.3 < 0.11
  for (const x of [-15, 15]) {
    if (pose.down) {
      line(c, 4, INK, [x - 6, -6], [x + 6, 6])
      line(c, 4, INK, [x + 6, -6], [x - 6, 6])
    } else if (blink) line(c, 4, INK, [x - 7, 1], [x + 7, 1])
    else {
      const r = mood === 'shocked' ? 12 : 9.5
      ellipse(c, x, 0, r, r * 1.15)
      inked(c, '#ffffff', 3)
      ellipse(c, x + 3, 1, mood === 'shocked' ? 3 : 4.6, mood === 'shocked' ? 3 : 5.4)
      c.fillStyle = INK
      c.fill()
    }
    const s = Math.sign(x)
    const brow = { calm: [-17, -17], happy: [-20, -19], sad: [-23, -14], angry: [-9, -20], shocked: [-25, -25] }[mood]
    line(c, 4.5, INK, [x - s * 9, brow[0]], [x + s * 9, brow[1]])
  }
  const open = talking * 13
  c.beginPath()
  if (open > 1 || mood === 'shocked') c.ellipse(3, 25, mood === 'shocked' ? 7 : 11, Math.max(open, mood === 'shocked' ? 9 : 2), 0, 0, Math.PI * 2)
  if (open > 1 || mood === 'shocked') return inked(c, '#7d1f35', 3.5)
  const bend = { calm: 4, happy: 13, sad: -10, angry: -6 }[mood]
  c.moveTo(-9, 24 - bend / 3)
  c.quadraticCurveTo(3, 24 + bend, 15, 24 - bend / 3)
  c.strokeStyle = INK
  c.lineWidth = 4
  c.stroke()
}

function limbs(c, pose, back) {
  const swing = pose.walking ? Math.sin(pose.time * 11) : 0
  const side = back ? -1 : 1
  const foot = side * 17 + swing * side * 17
  const lift = pose.walking ? Math.max(0, Math.cos(pose.time * 11) * side) * 11 : 0
  line(c, 8, INK, [side * 15, -26], [foot, -7 - lift])
  ellipse(c, foot + 5, -5 - lift, 12, 6.5)
  c.fillStyle = INK
  c.fill()
}
function arms(c, pose) {
  const swing = pose.walking ? Math.sin(pose.time * 11) * 14 : 0
  const up = pose.mood === 'shocked' || (pose.mood === 'happy' && pose.talking) ? 46 : pose.talking * 12
  const out = pose.mood === 'angry' ? 10 : 20
  for (const s of [-1, 1]) line(c, 7, INK, [s * 46, -62], [s * (52 + out * 0.5), -48 - up * 0.4], [s * (46 + out) + swing, -32 - up])
}

function actor(c, look, pose, own) {
  const { gesture, progress: p } = pose
  const arc = Math.sin(p * Math.PI)
  c.save()
  const hop = gesture === 'hop' ? arc * 62 : pose.walking ? Math.abs(Math.sin(pose.time * 11)) * 5 : 0
  ellipse(c, 0, 2, 50 - hop * 0.35, 9 - hop * 0.05)
  c.fillStyle = 'rgba(20, 10, 20, .28)'
  c.fill()
  c.translate(gesture === 'shake' ? Math.sin(p * Math.PI * 8) * 9 * (1 - p) : 0, -hop)
  if (gesture === 'spin') c.scale(Math.cos(p * Math.PI * 4) || 0.01, 1)
  if (gesture === 'turn') c.scale(Math.abs(Math.cos(p * Math.PI)) || 0.01, 1)
  c.scale(pose.facing, 1)
  const fall = pose.down ? 1 : gesture === 'faint' ? Math.min(1, p * 1.25) ** 3 : 0
  if (fall) {
    c.translate(fall * 72, -fall * 46)
    c.rotate((-Math.PI / 2) * fall)
  } else if (gesture === 'nod') c.rotate(Math.sin(p * Math.PI * 4) ** 2 * 0.16)
  const breath = pose.down ? 0 : Math.sin(pose.time * 2.6 + pose.index * 1.9) * 0.012 + pose.talking * 0.03
  c.scale(1 - breath, 1 + breath)

  if (typeof own === 'function') own(c, pose)
  else if (own) {
    const h = 150
    const w = (h * own.width) / own.height
    c.drawImage(own, -w / 2, -h, w, h)
  } else {
    limbs(c, pose, true)
    limbs(c, pose, false)
    arms(c, pose)
    const [x, y, size] = bodies[look](c)
    c.translate(x, y)
    c.scale(size, size)
    face(c, pose)
  }
  c.restore()
}

// ---- The sets ----

const box = (c, x, y, w, h, colour) => {
  c.fillStyle = colour
  c.fillRect(x, y, w, h)
}
const sets = {
  theatre(c, W) {
    box(c, 0, 0, W, H, '#7c1730')
    const folds = Math.round(W / 60)
    for (let i = 0; i < folds; i++) {
      box(c, (i * W) / folds, 0, W / folds / 2.4, 400, '#651026')
      box(c, ((i + 0.72) * W) / folds, 0, 6, 400, '#95233f')
    }
    box(c, 0, 390, W, 12, '#e3b04b')
    box(c, 0, 402, W, H, '#9a5f38')
    for (let y = 424, gap = 18; y < H; y += gap, gap += 7) box(c, 0, y, W, 3, '#7c4727')
    for (let i = 0; i < folds; i++) {
      c.beginPath()
      c.arc(((i + 0.5) * W) / folds, 40, W / folds / 2, 0, Math.PI)
      c.fillStyle = '#a82c49'
      c.fill()
      box(c, (i * W) / folds, 0, W / folds + 1, 41, '#a82c49')
    }
  },
  kitchen(c, W) {
    box(c, 0, 0, W, H, '#8fc3bd')
    for (let x = 0; x < W; x += 60) box(c, x, 0, 3, 400, '#7fb5af')
    for (let y = 40; y < 400; y += 60) box(c, 0, y, W, 3, '#7fb5af')
    const w = W * 0.62
    box(c, w - 8, 72, 196, 156, INK)
    box(c, w, 80, 180, 140, '#ffe9a8')
    ellipse(c, w + 128, 122, 24, 24)
    c.fillStyle = '#fff8dd'
    c.fill()
    box(c, w + 86, 80, 7, 140, INK)
    box(c, w, 148, 180, 7, INK)
    box(c, 0, 286, W * 0.46, 116, '#d9694f')
    box(c, 0, 272, W * 0.46 + 14, 18, '#fbe7c8')
    for (const p of [0.04, 0.19, 0.34]) {
      box(c, W * p, 306, W * 0.11, 82, '#c25740')
      box(c, W * (p + 0.092), 336, 7, 22, '#fbe7c8')
    }
    box(c, W * 0.1, 232, 62, 40, '#40595b')
    box(c, W * 0.1 + 62, 242, 26, 8, '#40595b')
    box(c, 0, 400, W, H, '#f3dcb7')
    for (let i = -8; i < 18; i++) {
      c.beginPath()
      c.moveTo(W / 2 + (i - 5) * 70, 400)
      c.lineTo(W / 2 + (i - 5) * 128, H)
      c.strokeStyle = '#dcc096'
      c.lineWidth = 3
      c.stroke()
    }
    box(c, 0, 440, W, 3, '#dcc096')
    box(c, 0, 494, W, 3, '#dcc096')
  },
  forest(c, W) {
    box(c, 0, 0, W, H, '#24485a')
    ellipse(c, W * 0.8, 96, 44, 44)
    c.fillStyle = '#f7ecc4'
    c.fill()
    for (const [colour, count, top, half, seed] of [['#1d5757', 9, 120, 80, 0.3], ['#174444', 7, 60, 100, 0.8]]) {
      for (let i = 0; i <= count; i++) {
        const x = ((i + seed * Math.sin(i * 9 + seed)) * W) / count
        const y = top + 50 * Math.sin(i * 5.3 + seed * 7)
        c.fillStyle = colour
        c.fillRect(x - 9, 300, 18, 110)
        for (const s of [0, 80, 160]) {
          c.beginPath()
          c.moveTo(x, y + s)
          c.lineTo(x + half * (0.6 + s / 300), y + s + 120)
          c.lineTo(x - half * (0.6 + s / 300), y + s + 120)
          c.fill()
        }
      }
    }
    box(c, 0, 400, W, H, '#5d8b45')
    box(c, 0, 400, W, 8, '#7bab56')
    for (let i = 0; i < W / 34; i++) {
      const x = i * 34 + 12 * Math.sin(i * 4)
      const y = 478 + 40 * Math.sin(i * 2.7)
      line(c, 4, '#7bab56', [x - 6, y - 10], [x, y], [x + 6, y - 11])
    }
  },
  space(c, W, _, t) {
    box(c, 0, 0, W, H, '#161533')
    for (let i = 0; i < 70; i++) {
      const x = ((Math.sin(i * 127.1) * 43758.5) % 1 + 1) % 1
      const y = ((Math.sin(i * 311.7) * 24634.6) % 1 + 1) % 1
      ellipse(c, x * W, y * 390, 1.4 + (i % 3), 1.4 + (i % 3))
      c.fillStyle = `rgba(255, 246, 214, ${(0.6 + 0.35 * Math.sin(t * 2 + i)).toFixed(3)})`
      c.fill()
    }
    ellipse(c, W * 0.2, 130, 62, 62)
    c.fillStyle = '#df7c52'
    c.fill()
    ellipse(c, W * 0.2, 130, 104, 17, -0.3)
    c.strokeStyle = '#f5cf8e'
    c.lineWidth = 9
    c.stroke()
    c.beginPath()
    c.arc(W * 0.2, 130, 62, Math.PI - 0.3, Math.PI * 2 - 0.3)
    c.fillStyle = '#df7c52'
    c.fill()
    box(c, 0, 400, W, H, '#8c88a8')
    box(c, 0, 400, W, 7, '#b4b0cb')
    for (const [x, y, r] of [[0.12, 488, 44], [0.4, 512, 28], [0.66, 474, 34], [0.9, 506, 52]]) {
      ellipse(c, W * x, y, r, r * 0.27)
      c.fillStyle = '#716d8e'
      c.fill()
    }
  },
}

// ---- What is being said ----

function wrap(c, text, width) {
  // Words stay whole; Chinese, Japanese and Korean may break anywhere except before punctuation.
  const parts = []
  for (const g of letters(text)) {
    const last = parts.at(-1)
    const wide = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff]/.test(g) && !/[、。」』】〉》]/.test(g)
    if (last === undefined || wide || last.endsWith(' ') || (last.wide && !/[^\p{L}\p{N}]/u.test(g))) parts.push(g)
    else parts[parts.length - 1] += g
  }
  const lines = ['']
  for (const part of parts) {
    const now = lines.at(-1)
    if (now && c.measureText((now + part).trimEnd()).width > width) lines.push('')
    // One word longer than the bubble has to be cut.
    for (const g of c.measureText(part).width > width ? letters(part) : [part]) {
      if (lines.at(-1) && c.measureText((lines.at(-1) + g).trimEnd()).width > width) lines.push('')
      lines[lines.length - 1] += g
    }
  }
  return lines
}

function bubble(c, W, say, head) {
  let size = 25
  let lines
  do {
    size--
    c.font = `600 ${size}px ${FONT}`
    lines = wrap(c, say.text, Math.min(W - 80, 400))
  } while (lines.length * size * 1.35 > 135 && size > 12)
  const step = size * 1.35
  const w = Math.max(56, ...lines.map((l) => c.measureText(l.trimEnd()).width)) + 40
  const h = lines.length * step + 26
  const pointing = head && head.y - 22 - h >= 8 && head.x > 0 && head.x < W
  const middle = pointing ? head.x : W / 2
  const x = Math.max(14, Math.min(W - 14 - w, middle - w / 2))
  const y = pointing ? head.y - 22 - h : H - h - 22

  c.beginPath()
  c.roundRect(x, y, w, h, 20)
  inked(c, '#fffdf6', 4)
  if (pointing) {
    const tail = Math.max(x + 30, Math.min(x + w - 30, head.x))
    c.beginPath()
    c.moveTo(tail - 12, y + h - 2)
    c.lineTo(Math.max(x + 8, Math.min(x + w - 8, head.x)), y + h + 17)
    c.lineTo(tail + 12, y + h - 2)
    c.fillStyle = '#fffdf6'
    c.fill()
    c.strokeStyle = INK
    c.lineWidth = 4
    c.stroke()
  } else {
    c.font = `700 17px ${FONT}`
    const tag = c.measureText(say.actor).width + 24
    c.beginPath()
    c.roundRect(x + 16, y - 17, tag, 28, 9)
    inked(c, '#f2b632', 3.5)
    c.fillStyle = INK
    c.textBaseline = 'middle'
    c.textAlign = 'left'
    c.fillText(say.actor, x + 28, y - 2)
    c.font = `600 ${size}px ${FONT}`
  }
  c.fillStyle = INK
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  let left = say.shown
  lines.forEach((l, i) => {
    const part = letters(l).slice(0, Math.max(0, left))
    left -= letters(l).length
    if (part.length) c.fillText(part.join('').trimEnd(), x + 20, y + 14 + step * (i + 0.5))
  })
}

/**
 * Draws a state on a 2D context.
 * looks and sets add your own art by name: an image, or a function that draws.
 * A look is called as (ctx, pose) with its feet at 0,0 and about 150 units to fill upward; a set as (ctx, width, 540, time).
 */
export function draw(ctx, show, state, { looks = {}, sets: ownSets = {}, bubbles = true } = {}) {
  const { width, height } = ctx.canvas
  const scale = height / H
  const W = width / scale
  const { camera } = state
  const time = state.beat ?? state.time
  ctx.setTransform(scale, 0, 0, scale, 0, 0)

  // The camera never looks past the edge of the set.
  const { zoom } = camera
  const clamp = (v, size) => Math.max(size / 2 / zoom, Math.min(size - size / 2 / zoom, v))
  const cx = clamp((camera.x / 100) * W, W)
  const cy = clamp(H / 2 + (FLOOR - 105 - H / 2) * camera.close, H)
  const jx = state.shake * Math.sin(time * 71) * 13
  const jy = state.shake * Math.sin(time * 89 + 1) * 10

  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, W, H)
  ctx.clip()
  // A shake would show the edge of the picture, so the set is drawn a little larger while it lasts.
  const grow = 1 + state.shake * 0.05
  ctx.translate(W / 2 + jx, H / 2 + jy)
  ctx.scale(zoom * grow, zoom * grow)
  ctx.translate(-cx, -cy)

  ctx.save()
  const own = ownSets[state.set]
  if (typeof own === 'function') own(ctx, W, H, time)
  else if (own) {
    const s = Math.max(W / own.width, H / own.height)
    ctx.drawImage(own, (W - own.width * s) / 2, (H - own.height * s) / 2, own.width * s, own.height * s)
  } else sets[state.set](ctx, W, H, time)
  ctx.restore()

  const names = Object.keys(show.cast)
  // Whoever is speaking stands in front.
  const order = Object.keys(state.actors).sort((a, b) => (a === state.line?.actor) - (b === state.line?.actor) || names.indexOf(a) - names.indexOf(b))
  for (const name of order) {
    const a = state.actors[name]
    ctx.save()
    ctx.translate((a.x / 100) * W, FLOOR)
    actor(ctx, show.cast[name], { ...a, name, time, index: names.indexOf(name) }, looks[show.cast[name]])
    ctx.restore()
  }
  ctx.restore()

  if (state.dark > 0) {
    ctx.fillStyle = `rgba(12, 6, 10, ${state.dark})`
    ctx.fillRect(0, 0, W, H)
  }
  if (bubbles && state.line) {
    const a = state.actors[state.line.actor]
    const head = a && { x: W / 2 + ((a.x / 100) * W - cx) * zoom, y: H / 2 + (FLOOR - (a.down ? 90 : 165) - cy) * zoom }
    bubble(ctx, W, state.line, head)
  }
}
