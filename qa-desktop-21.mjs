import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const OUT = '/workspace/work/areumdaun-care/screenshots'
const TAG = process.argv[2] ?? 'before'
const W = Number(process.argv[3] ?? 1440)
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.json': 'application/json',
}
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0])
  if (p === '/' || p.endsWith('/')) p += 'index.html'
  const file = path.join(ROOT, p)
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end('nf'); return }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: W, height: 900 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' })
await page.waitForTimeout(1200)
await page.getByPlaceholder(/메뉴 검색/).first().fill('2-1')
await page.waitForTimeout(300)
await page.locator('nav button:visible').filter({ hasText: /^2\.1|^2-1/ }).first().click()
await page.waitForTimeout(900)
const m = await page.evaluate(() => {
  const t = document.querySelector('table')
  const ths = [...t.querySelectorAll('thead th')]
  return {
    tableW: Math.round(t.getBoundingClientRect().width),
    headerWidths: ths.map((th) => Math.round(th.getBoundingClientRect().width)),
    cellsPerRow: [...t.querySelectorAll('tbody tr')].slice(0, 20).map((tr) => tr.children.length),
  }
})
console.log(JSON.stringify(m))
await page.evaluate(() => document.querySelector('table').scrollIntoView({ block: 'start' }))
await page.waitForTimeout(300)
await page.screenshot({ path: `${OUT}/${TAG}-desktop-21-${W}.png`, fullPage: false })
await page.screenshot({ path: `${OUT}/${TAG}-desktop-21-${W}-tablefull.png`, fullPage: true })
await browser.close()
server.close()
