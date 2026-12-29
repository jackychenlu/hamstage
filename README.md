<div align="center">

<h1>hamstage 🎭</h1>

<p align="center">
  <img src="https://img.shields.io/badge/dependencies-none-e8a1a8?style=for-the-badge" alt="dependencies: none">
  <img src="https://img.shields.io/badge/exports-MP4-f2b632?style=for-the-badge" alt="exports: MP4">
  <img src="https://img.shields.io/badge/node-22%2B-339933?style=for-the-badge" alt="node: 22+">
  <img src="https://img.shields.io/badge/license-MIT-234238?style=for-the-badge" alt="license: MIT">
</p>

<h3>English | <a href="README.zh-TW.md">繁體中文</a></h3>

Write a cutscene as <b>plain text</b>. Watch it while you type. Play it in your web game, or export an MP4.

<br>

![A script on the left, and the scene it makes on the right](docs/hamstage.gif)

</div>

```
cast Ham as ham
cast Egg as egg

set kitchen
Ham enters left to 30%
Ham (happy): One biscuit left.
Egg enters right to 72%
& camera on Egg zoom 1.6
Egg (angry): I am looking.
```

It has no dependencies, no audio files and no images. The actors, sets and sounds are all drawn and worked out in code.

## Features 🎯

- [x] **One line, one thing that happens.** Put `&` in front to start it together with the line above
- [x] **Six actors, four sets, six sounds** built in, or bring your own by name
- [x] **Moods, moves and camera:** angry, faint, zoom, shake, fade
- [x] **Cues** tell your game that a moment has come, even when the player skips
- [x] **Mistakes are marked on their line**, with a hint, and the rest still plays
- [x] **MP4 export in the browser**, frame by frame, with nothing uploaded
- [x] **Any language** in names and words

## The editor 📺

![The editor: the script with the current line marked, the scene, and a timeline for each actor, the camera and the stage](docs/editor.png)

The highlighted line is the moment you see. Below the picture, each actor, the camera and the stage have a row of their own, so you can see what overlaps.

## Requirements 📦

| | Needed for |
| :-- | :-- |
| Node 22 or newer | The editor and the tests |
| A browser with WebCodecs | Exporting a film. [This table](#export-a-film-) says which |
| `ffmpeg` and `ffprobe` | Only for the film tests |

## Quick start 🚀

```shell
git clone https://github.com/jackychenlu/hamstage.git
cd hamstage
npm install
npm run dev
```

Then open http://localhost:8080. `npm run build` makes `dist/index.html`, the whole editor in one file.

Put the cursor on a line to see that moment. A line with a mistake is marked, with a hint about what you may have meant, and the rest still plays.

**Add an actor picture** and **Add a set picture** put your own art in the preview and in the film. `My Knight.png` becomes `cast Rex as my-knight`. Draw actors facing right, on a see-through background. The pictures stay in that browser and are not part of the saved script; in your game you pass them in by the same names, as shown [below](#play-it-in-your-game-).

## What you can write ✍️

Lines happen one after another. Put `&` in front to start a line together with the one above.

| Line | What it does |
| :-- | :-- |
| `cast Ham as ham` | Gives an actor a name and a look: ham, egg, toast, pickle, onion, cheese |
| `set kitchen` | Changes the set: theatre, kitchen, forest, space |
| `Ham enters left to 30%` | Walks on. `Ham enters at 50%` is simply there |
| `Ham walks to Egg in 2s` | Walks. Places are left, center, right, 0% to 100%, or another actor |
| `Ham exits right` | Walks off |
| `Ham (angry): Give it back!` | Speaks. Moods: calm, happy, sad, angry, shocked |
| `Ham does hop` | Moves: hop, nod, shake, spin, turn, faint |
| `camera on Ham zoom 2 in 1s` | Moves in and follows. Also `camera wide` and `camera shake 0.5s` |
| `sound boom` | Sounds: boom, ding, pop, whoosh, drumroll, womp |
| `fade out 1s` | Also `fade in` |
| `wait 1.5s` | Holds |
| `cue open-door` | Tells your game that this moment has come |

`title My scene` names the scene, `size 720x1280` sets its shape, and a line that starts with `#` is a note. Names and words can be in any language.

## How it works 🧭

```mermaid
flowchart LR
    A["Script<br>plain text"] --> B["Show<br>who does what, when"]
    B --> C["stateAt(show, 12.5)<br>everything at that second"]
    C --> D["draw()<br>one picture"]
    D --> E["Editor preview"]
    D --> F["Player in your game"]
    D --> G["MP4, frame by frame"]
    B -. "cue open-door" .-> H["Your game's code"]
```

The picture depends only on the script and the time. That is why you can jump to any line, and why the film shows exactly what the preview did.

## Play it in your game 🎮

Copy `src` into your project.

```js
import { Player } from './hamstage/src/index.js'

const scene = new Player(canvas, script, {
  click: true,                    // wait after each line
  onCue: (name) => { if (name === 'open-door') door.open() },
})
canvas.onclick = () => scene.next()
skipButton.onclick = () => scene.skip()

await scene.play()                // resolves when the scene ends or is skipped
scene.destroy()
```

Skipping still sends every cue that was to come, so the door opens either way.

Use your own art and sound by name. A look or a set is an image, or a function that draws; a sound is a function that returns samples.

```js
new Player(canvas, 'cast Rex as knight\nset castle\nRex enters left\nsound roar', {
  looks: { knight: knightImage },
  sets: { castle: (ctx, width, height, time) => { /* draw it */ } },
  sounds: { roar: (rate) => new Float32Array(rate) },
})
```

Other options are `muted`, `audio` (your own AudioContext), `resize: false`, `bubbles: false` with `onFrame` to show the words yourself, and `onEnd`. A script with mistakes throws a `ScriptError` that lists every line.

The picture depends only on the script and the time, so `stateAt(show, 12.5)` and `draw(ctx, show, state)` also work without a player.

## Export a film 🎬

Use the button in the editor, or:

```js
import { exportMp4 } from './hamstage/src/index.js'
const { blob, video, audio } = await exportMp4(script, { fps: 30 })
```

Films are made frame by frame in the browser with WebCodecs, and nothing is uploaded. The page has to be on https, on localhost or opened from disk.

| Browser | Picture | Sound |
| :-- | :-- | :-- |
| Chrome and Edge, 94 or newer | H.264 | AAC on Windows, Mac and phones; Opus on Linux |
| Safari 26 or newer | H.264 | AAC |
| Safari 16.4 to 18 | H.264 | None, the film is silent |
| Firefox 130 or newer, on a computer | H.264 | Opus |
| Firefox on Android, and anything older | No film. Playing still works | |

This is what [MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection) and [Can I use](https://caniuse.com/webcodecs) said in December 2026. A particular device can differ, so the editor asks the browser and tells you before you start. Without H.264 the MP4 holds VP9 instead, which plays in browsers and VLC but not in QuickTime or some editors. Opus sound in an MP4 is also refused by some older players.

The whole film is kept in memory while it is made, so very long ones may not fit.

## What was checked, and what wasn't ✅

| Part | Checked | Not checked |
| :-- | :-- | :-- |
| Scripts | Every error message, on the right line | |
| Playing | The same picture for the same time in any order, cues, clicks, skipping, frame rates | |
| Films | Real H.264, VP9, AAC and Opus encoders in Node. FFmpeg decodes the MP4, frames match the scene and sound is within 0.05 s | Exporting in a real Chrome, Edge, Safari or Firefox |
| Editor | Used by a script in jsdom, your own pictures included. It opens and draws in headless Chromium 158 on Linux, where the picture above was taken | Other browsers, and phones |
| Look and feel | Pictures of scenes were looked at | No person has tried the visuals, sound or feel by hand |

`npm test` runs all of it. The film tests are skipped without `ffmpeg` and `ffprobe`.

## Questions 🤔

### ❓ The film has no sound

Your browser can't make the sound track. The table under [Export a film](#export-a-film-) lists what each one can do, and the editor says so before you start.

### ❓ Can the player choose between two answers?

No. hamstage is 2D, plays in a straight line and stays small. Use Ink or Yarn Spinner for choices and branches, and play a scene from here at the moments that need one.

### ❓ My picture does not show up in the game

Pictures that you add in the editor stay in that browser. In the game, pass them in under the same name with `looks` or `sets`.

## License 📝

MIT, see [LICENSE](LICENSE).
