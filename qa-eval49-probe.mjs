import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8403)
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
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1200)
await page.evaluate(() => sessionStorage.setItem('careon-eval-open', '5'))
await page.getByRole('button', { name: /평가 매뉴얼/ }).first().click()
await page.waitForTimeout(1800)
await page.screenshot({ path: '/workspace/downloads/_shot-evalprep5.png' })
const rows = await page.evaluate(() => Array.from(document.querySelectorAll('[data-act-row]')).map((e) => e.dataset.actRow))
console.log('act rows:', rows)
const acts = await page.evaluate(() => Array.from(document.querySelectorAll('[data-act-row]')).map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').slice(0, 70)))
console.log(acts)
await browser.close()
server.close()
