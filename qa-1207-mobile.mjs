import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 모바일(390·360) — 필수 확인사항 강조 · 감점 통합 · [결과 보기] 미리보기 */
const LIBDIR = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu'
process.env.LD_LIBRARY_PATH = [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8433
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
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'], env: { ...process.env } })

for (const [w, h] of [[390, 844], [360, 780]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const login = page.getByLabel('아이디', { exact: true })
  if (await login.count()) {
    await login.fill('staff01')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1600)
    const ack = page.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) await ack.first().click()
  }
  await page.waitForTimeout(600)
  const opener = page.locator('header button[title*="메뉴"]').first()
  if (await opener.count()) {
    await opener.click()
    await page.waitForTimeout(700)
  }
  await page.locator('aside').last().locator('button').filter({ hasText: '평가 매뉴얼' }).first().click()
  await page.waitForTimeout(1300)
  const row = page.locator('button[aria-expanded]').filter({ hasText: /^\s*1\b/ }).first()
  if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click()
  await page.waitForTimeout(600)
  const panel = page.locator('[data-panel-item="1"]')
  ok(`${w} 필수 확인사항` , (await panel.locator('[data-required-checks="1"]').count()) === 1)
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  ok(`${w} 가로 넘침 없음(지표 패널)`, over <= 1, `over=${over}`)
  await panel.locator('[data-required-checks="1"]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `/workspace/downloads/careon-checks-mobile-${w}.png` })
  await panel.locator('[data-form-row="901"] button').filter({ hasText: '결과 보기' }).first().click()
  await page.waitForTimeout(900)
  const rv = page.locator('[data-result-view="901"]')
  ok(`${w} 결과 보기 열림`, (await rv.count()) === 1)
  const over2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  ok(`${w} 가로 넘침 없음(결과 보기)`, over2 <= 1, `over=${over2}`)
  await page.waitForTimeout(3000)
  await page.screenshot({ path: `/workspace/downloads/careon-result-mobile-${w}.png` })
  ok(`${w} 콘솔 오류 없음`, errors.length === 0, errors.slice(0, 2).join(' | '))
  await ctx.close()
}
console.log(`\n== ${pass} PASS / ${fail} FAIL ==`)
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
