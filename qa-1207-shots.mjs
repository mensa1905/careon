import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2026-12-07 — 평가 서류 표준화 개편 스크린샷(깨끗한 새 브라우저 상태에서) */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8451)
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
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
process.env.LD_LIBRARY_PATH = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu:' + (process.env.LD_LIBRARY_PATH || '')
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'], env: { ...process.env } })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const FILES = '/workspace/work/areumdaun-care/tmp/qa-files'
await page.goto(`http://127.0.0.1:${PORT}/careon/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff02')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1600)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) {
    await ack.first().click()
    await page.waitForTimeout(400)
  }
}
await page.waitForTimeout(900)
await page.getByRole('button', { name: /평가 서류/ }).first().click()
await page.waitForTimeout(1300)
const row3 = page.locator('button[aria-expanded]').filter({ hasText: /^\s*3\b/ }).first()
await row3.click()
await page.waitForTimeout(600)
await page.locator('body').evaluate(() => window.scrollTo(0, 0))
await page.screenshot({ path: '/workspace/downloads/careon-eval-all-standard-list.png' })

const panel = page.locator('[data-panel-item="3"]')
await panel.locator('[data-form-row="8"] button').filter({ hasText: /수정|작성/ }).first().click()
await page.waitForTimeout(900)
const m = page.locator('.fixed.inset-0').last()
for (const [slot, file] of [
  ['plan', '계획공문.pdf'],
  ['result', '결과공문.pdf'],
  ['report', '운영규정.hwpx'],
]) {
  await m.locator(`input[data-attach-input="${slot}"]`).first().setInputFiles(`${FILES}/${file}`)
  await page.waitForTimeout(1200)
}
await page.screenshot({ path: '/workspace/downloads/careon-eval-all-standard-write.png' })
await m.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(1200)
await panel.locator('[data-form-row="8"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(3000)
await page.screenshot({ path: '/workspace/downloads/careon-eval-all-standard-result.png' })
const rv = page.locator('[data-result-view="8"]')
await rv.locator('[data-result-section="check"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(700)
await page.screenshot({ path: '/workspace/downloads/careon-eval-all-standard-result-check.png' })
console.log('chips', (await rv.locator('div').first().innerText()).replace(/\n/g, ' '))
console.log('ok')
await browser.close()
server.close()
