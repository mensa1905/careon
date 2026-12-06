import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8301)
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(ROOT, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch {
    res.writeHead(404)
    res.end('nf')
  }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const BASE = `http://127.0.0.1:${PORT}/careon/`
const OUT = '/workspace/work/areumdaun-care/shots/msd'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await page.getByLabel('아이디', { exact: true }).fill(process.env.QA_USER ?? 'staff06')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1200)
await page.goto(BASE + '#', { waitUntil: 'networkidle' })
await page.getByPlaceholder(/메뉴 검색/).fill('5-5')
await page.waitForTimeout(300)
await page.locator('nav button').filter({ hasText: /^5-5/ }).first().click()
await page.waitForTimeout(1200)
await page.screenshot({ path: `${OUT}-top.png`, fullPage: false })
/* 2번 질문 아래로 내려 표와 문항 확인 */
await page.getByText('작업부서').scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await page.screenshot({ path: `${OUT}-q.png` })
await page.locator('[data-msd-part-toggle="back"]').first().click()
await page.waitForTimeout(300)
await page.locator('[data-msd-part="back"][data-msd-field="level"][data-msd-opt="중간 통증"]').first().click()
await page.waitForTimeout(200)
await page.locator('[data-msd-part-toggle="back"]').first().scrollIntoViewIfNeeded()
await page.screenshot({ path: `${OUT}-table.png` })
console.log('errors', errors.slice(0, 6))
await browser.close()
server.close()
