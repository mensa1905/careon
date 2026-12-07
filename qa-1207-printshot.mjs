import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const LIBDIR = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu'
process.env.LD_LIBRARY_PATH = [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8434
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }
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
const FILES = '/workspace/work/areumdaun-care/tmp/qa-files'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'], env: { ...process.env } })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
await page.getByLabel('아이디', { exact: true }).fill('staff01')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1800)
const ack = page.getByRole('button', { name: /^확인$/ })
if (await ack.count()) await ack.first().click()
await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
await page.waitForTimeout(1500)
const row = page.locator('button[aria-expanded]').filter({ hasText: /^\s*1\b/ }).first()
if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click()
await page.waitForTimeout(600)
const panel = page.locator('[data-panel-item="1"]')
await panel.locator('[data-form-row="901"] button').filter({ hasText: /수정|작성/ }).first().click()
await page.waitForTimeout(900)
const modal = page.locator('.fixed.inset-0').last()
await modal.locator('input[data-attach-input="plan"]').setInputFiles(`${FILES}/계획공문.pdf`)
await page.waitForTimeout(1200)
await modal.locator('input[data-attach-input="result"]').setInputFiles(`${FILES}/결과공문.pdf`)
await page.waitForTimeout(1800)
await modal.locator('input[data-attach-input="report"]').setInputFiles(`${FILES}/운영규정.hwpx`)
await page.waitForTimeout(1800)
await modal.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(1400)
await panel.locator('[data-form-row="901"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(1000)
await page.waitForTimeout(7000)
await page.getByRole('button', { name: /^출력$/ }).last().click()
await page.waitForTimeout(3500)
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(1200)
const secs = await page.evaluate(() => [...document.querySelectorAll('.print-layer [data-print-section]')].map((e) => e.getAttribute('data-print-section')))
console.log('print sections', secs)
await page.screenshot({ path: '/workspace/downloads/careon-result-print-1.png' })
const h = await page.evaluate(() => document.body.scrollHeight)
await page.evaluate(() => window.scrollTo(0, 1100))
await page.waitForTimeout(500)
await page.screenshot({ path: '/workspace/downloads/careon-result-print-2.png' })
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight - 1200))
await page.waitForTimeout(500)
await page.screenshot({ path: '/workspace/downloads/careon-result-print-3.png' })
console.log('height', h)
await browser.close()
server.close()
