// Puts the editor into one file, dist/index.html. With --serve it also shows it at http://localhost:8080.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'

export async function makePage() {
  const { outputFiles } = await build({
    entryPoints: [new URL('page/page.js', import.meta.url).pathname],
    bundle: true, format: 'iife', target: 'es2022', charset: 'utf8', write: false, loader: { '.ham': 'text' },
  })
  const script = outputFiles[0].text.replaceAll('</script', '<\\/script')
  return readFileSync(new URL('page/index.html', import.meta.url), 'utf8').replace('<!-- script -->', () => `<script>\n${script}</script>`)
}

if (process.argv[1] === import.meta.filename) {
  const html = await makePage()
  mkdirSync('dist', { recursive: true })
  writeFileSync('dist/index.html', html)
  console.log(`dist/index.html, ${Math.round(html.length / 1024)} KB`)
  if (process.argv.includes('--serve')) {
    createServer(async (_, res) => res.setHeader('content-type', 'text/html; charset=utf-8').end(await makePage())).listen(8080, () => console.log('http://localhost:8080'))
  }
}
