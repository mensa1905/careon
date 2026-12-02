import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const PORT = 8158
const ROOT = '/workspace/work/areumdaun-care'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(`${ROOT}/docs`, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch { res.writeHead(404); res.end('nf') }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const p = await (await br.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'ko-KR' })).newPage()
await p.goto(`http://127.0.0.1:${PORT}/careon/`, { waitUntil: 'networkidle' })
await p.getByLabel('아이디', { exact: true }).fill('staff02')
await p.getByLabel('비밀번호').fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).first().click()
await p.waitForTimeout(900)
await p.locator('aside nav button[title^="1."]').first().click()
await p.waitForTimeout(300)
await p.locator('aside nav button[title^="1-1 "]').first().click()
await p.waitForTimeout(800)
await p.getByRole('button', { name: /개인 편철 일괄 출력/ }).first().click()
await p.waitForTimeout(900)
const tabs = await p.evaluate(() =>
  [...document.querySelectorAll('button')]
    .map((b) => b.innerText.replace(/\s+/g, ' ').trim())
    .filter((t) => /^\d+단/.test(t))
    .map((t) => t.replace(/^\d+단\s*/, '')),
)
const out = []
for (let i = 0; i < tabs.length; i++) {
  await p.getByRole('button', { name: new RegExp(`^${i + 1}단`) }).first().click()
  await p.waitForTimeout(450)
  const h = await p.evaluate(() => {
    const el = document.querySelector('.doc-preview-paper .print-page')
    const cls = el?.className ?? ''
    return { h: Math.round(el?.offsetHeight ?? 0), wide: cls.includes('print-wide') }
  })
  const limit = h.wide ? 720 : 1000
  out.push(`${h.h <= limit ? 'OK ' : 'OVER'} ${String(h.h).padStart(4)}px ${h.wide ? '가로' : '세로'} — ${tabs[i]}`)
}
console.log(out.join('\n'))
await br.close()
server.close()
