import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const PORT = 8188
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
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const page = await ctx.newPage()
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1200)

const go = async (q, label) => {
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(q)
  await page.waitForTimeout(300)
  await page.locator('nav button:visible').filter({ hasText: label }).first().click()
  await page.waitForTimeout(600)
}
await go('8-9', '질향상노력')
await page.screenshot({ path: 'screenshots/tierdocs/06-qi-8-9-1440.png' })
await go('10-5', '운영관리')
await page.screenshot({ path: 'screenshots/tierdocs/07-staff-rights-10-5-1440.png' })
await go('4-4', '조리실 관리일지')
await page.getByRole('button', { name: '펼치기' }).first().click()
await page.waitForTimeout(300)
await page.screenshot({ path: 'screenshots/tierdocs/08-kitchen-4-4-1440.png' })
console.log('shots done')
await browser.close()
server.close()
