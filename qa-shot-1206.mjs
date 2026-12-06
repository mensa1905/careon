import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8214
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
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', deviceScaleFactor: 2 })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)

await page.goto(BASE, { waitUntil: 'networkidle' })
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff01')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1600)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) {
    await ack.first().click()
    await page.waitForTimeout(400)
  }
}
await page.waitForTimeout(1000)
await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
await page.waitForTimeout(1200)
const row = page.locator('button[aria-expanded]').filter({ hasText: '운영규정' }).first()
if ((await row.getAttribute('aria-expanded')) !== 'true') {
  await row.click()
  await page.waitForTimeout(600)
}
const formRow = page.locator('[data-form-row="901"]').first()
await formRow.waitFor({ state: 'visible' })
await formRow.locator('button').filter({ hasText: /수정|작성/ }).first().click()
await page.waitForTimeout(900)
const modal = page.locator('div.fixed.inset-0.z-50').last()
await modal.locator('[data-attach-input="plan"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/운영위원회 회의록.hwp'])
await page.waitForTimeout(600)
const ck = modal.locator('[data-check-card]')
await ck.scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await ck.screenshot({ path: '/workspace/downloads/careon-901-v2-checklist.png' })
await modal.locator('[data-attach-slot="result"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(200)
await modal.locator('[data-attach-box="eval"]').screenshot({ path: '/workspace/browser/careon-901-v2-attach-zoom.png' })
await browser.close()
server.close()
console.log('ok')
