import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const PORT = 8177
const BASE = `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(`${ROOT}/docs`, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch {
    res.writeHead(404)
    res.end('nf')
  }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1240, height: 1600 }, locale: 'ko-KR' })
const page = await ctx.newPage()
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1200)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('10-1')
await page.waitForTimeout(300)
await page.locator('nav button:visible').filter({ hasText: '시설정보설정' }).first().click()
await page.waitForTimeout(600)
await page.getByRole('button', { name: /3장 일괄 출력/ }).first().click()
await page.waitForTimeout(500)
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(300)
const layer = page.locator('.print-layer')
await layer.screenshot({ path: 'screenshots/tierdocs/05-print-3pages-10-1.png' })
const txt = await layer.innerText()
console.log('print pages:', await page.locator('.print-layer .print-page').count())
console.log(txt.slice(0, 400).replace(/\n+/g, ' / '))
await browser.close()
server.close()
