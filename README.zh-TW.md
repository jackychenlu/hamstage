# hamstage

[English](README.md)

用純文字寫過場動畫，邊寫邊看。可以放進網頁遊戲播放，也可以匯出 MP4。

![左邊是劇本，右邊是它演出來的樣子](docs/hamstage.gif)

```
cast 火腿 as ham
cast 雞蛋 as egg

set kitchen
火腿 enters left to 30%
火腿 (happy)：只剩一塊餅乾了。
雞蛋 enters right to 72%
& camera on 雞蛋 zoom 1.6
雞蛋 (angry)：我在看。
```

沒有相依套件，沒有音檔，也沒有圖檔。演員、布景和音效全都是用程式畫出來、算出來的。

## 打開編輯器

需要 Node 22 以上。

```
npm install
npm run dev
```

接著打開 http://localhost:8080。`npm run build` 會產生 `dist/index.html`，整個編輯器就這一個檔案。

游標放在哪一行，畫面就跳到那一刻。寫錯的那行會標紅，並猜你想寫什麼，其他行照樣能播。

**加演員圖片**和**加布景圖片**可以把你自己的圖放進預覽和影片。`My Knight.png` 會變成 `cast 小騎士 as my-knight`。演員請畫成面向右邊、背景透明。圖片只留在那個瀏覽器裡，不會存進劇本檔；放進遊戲時，用同樣的名字傳進去，寫法在[下面](#放進你的遊戲)。

## 可以寫什麼

每一行會依序發生。在前面加 `&`，就會和上一行同時開始。指令用英文，名字和台詞可以用任何語言。

| 寫法 | 作用 |
| :-- | :-- |
| `cast 火腿 as ham` | 給演員名字和造型：ham、egg、toast、pickle、onion、cheese |
| `set kitchen` | 換布景：theatre、kitchen、forest、space |
| `火腿 enters left to 30%` | 走上台。`火腿 enters at 50%` 是直接出現 |
| `火腿 walks to 雞蛋 in 2s` | 走路。位置可以是 left、center、right、0% 到 100%，或另一位演員 |
| `火腿 exits right` | 走下台 |
| `火腿 (angry)：還給我！` | 說話。心情有 calm、happy、sad、angry、shocked |
| `火腿 does hop` | 動作有 hop、nod、shake、spin、turn、faint |
| `camera on 火腿 zoom 2 in 1s` | 鏡頭靠近並跟著走。另外有 `camera wide` 和 `camera shake 0.5s` |
| `sound boom` | 音效有 boom、ding、pop、whoosh、drumroll、womp |
| `fade out 1s` | 畫面變暗，`fade in` 變亮 |
| `wait 1.5s` | 停一下 |
| `cue open-door` | 通知你的遊戲：演到這裡了 |

`title 標題` 幫這場戲取名，`size 720x1280` 決定畫面大小，`#` 開頭的行是筆記。

## 放進你的遊戲

把 `src` 複製到你的專案。

```js
import { Player } from './hamstage/src/index.js'

const scene = new Player(canvas, script, {
  click: true,                    // 每句台詞說完會等玩家
  onCue: (name) => { if (name === 'open-door') door.open() },
})
canvas.onclick = () => scene.next()
skipButton.onclick = () => scene.skip()

await scene.play()                // 演完或跳過時才會往下走
scene.destroy()
```

跳過時，還沒發出的 cue 會全部補發，所以門一定會開。

也可以用自己的美術和聲音，照名字對應。造型和布景可以是圖片或畫圖的函式，聲音是回傳取樣值的函式。

```js
new Player(canvas, 'cast Rex as knight\nset castle\nRex enters left\nsound roar', {
  looks: { knight: knightImage },
  sets: { castle: (ctx, width, height, time) => { /* 在這裡畫 */ } },
  sounds: { roar: (rate) => new Float32Array(rate) },
})
```

其他選項有 `muted`、`audio`（用你自己的 AudioContext）、`resize: false`、`onEnd`，以及 `bubbles: false` 搭配 `onFrame`，讓你自己顯示台詞。劇本有錯時會丟出 `ScriptError`，列出每一行的問題。

畫面只由劇本和時間決定，所以不用播放器也能直接用 `stateAt(show, 12.5)` 和 `draw(ctx, show, state)`。

## 匯出影片

按編輯器裡的按鈕，或是：

```js
import { exportMp4 } from './hamstage/src/index.js'
const { blob, video, audio } = await exportMp4(script, { fps: 30 })
```

影片由瀏覽器的 WebCodecs 一格一格做出來，不會上傳任何東西。頁面必須用 https、localhost，或直接從電腦裡的檔案開啟。

| 瀏覽器 | 畫面 | 聲音 |
| :-- | :-- | :-- |
| Chrome 和 Edge 94 以上 | H.264 | Windows、Mac 和手機是 AAC，Linux 是 Opus |
| Safari 26 以上 | H.264 | AAC |
| Safari 16.4 到 18 | H.264 | 沒有，影片是無聲的 |
| 電腦版 Firefox 130 以上 | H.264 | Opus |
| Android 版 Firefox，以及更舊的瀏覽器 | 做不出影片，播放不受影響 | |

這是 [MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection) 和 [Can I use](https://caniuse.com/webcodecs) 在 2026 年 12 月的說法。每台裝置可能不同，所以編輯器會先問瀏覽器，在開始前告訴你結果。沒有 H.264 時，MP4 裡會改用 VP9，瀏覽器和 VLC 能播，QuickTime 和部分剪輯軟體不行。MP4 裡的 Opus 聲音，有些舊播放器也不支援。

製作時整部影片都放在記憶體裡，太長的可能放不下。

## 驗證過什麼，還沒驗證什麼

| 部分 | 驗證過 | 還沒驗證 |
| :-- | :-- | :-- |
| 劇本 | 每一種錯誤訊息，而且行號正確 | |
| 播放 | 不管先看哪一刻，同一時間的畫面都相同；也測過 cue、點擊、跳過和不同的更新率 | |
| 影片 | 在 Node 用真正的 H.264、VP9、AAC、Opus 編碼器。FFmpeg 能解開 MP4，畫面和場景相符，聲音誤差在 0.05 秒內 | 在真的 Chrome、Edge、Safari 或 Firefox 裡匯出 |
| 編輯器 | 用程式在 jsdom 裡操作過，包括加自己的圖片 | 在真的瀏覽器裡的版面，電腦和手機都沒有 |
| 畫面和手感 | 看過場景的截圖 | 還沒有真人親手試過畫面、聲音和手感 |

`npm test` 會全部跑一遍。沒有 `ffmpeg` 和 `ffprobe` 時，會跳過影片的部分。

## 它不是什麼

它只做 2D，只會從頭演到尾，而且會保持小巧。沒有選項，也沒有分支。需要的話請用 Ink 或 Yarn Spinner，再在適合的時刻播放這裡的場景。

採用 MIT 授權。
