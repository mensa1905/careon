import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 근골격계 증상조사표 '정식 양식' 캡처 — 인쇄 서식 2쪽을 위아래로 이어 한 장으로 저장 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8405)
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
const page = await browser.newPage({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 2 })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
await page.getByLabel('아이디', { exact: true }).fill('staff06')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1400)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('5-5')
await page.waitForTimeout(350)
await page.locator('nav:visible button').filter({ hasText: '5-5' }).first().click()
await page.waitForTimeout(1200)

await page.getByLabel('직장경력 년', { exact: true }).fill('3')
await page.getByLabel('직장경력 개월', { exact: true }).fill('2')
await page.getByLabel('1일 근무시간', { exact: true }).fill('9')
await page.locator('[data-msd-question="1"] button').nth(1).click()
await page.locator('[data-msd-question="2"] button').nth(3).click()
await page.locator('[data-msd-question="3"] button').nth(1).click()
await page.locator('[data-msd-question="5"] button').nth(2).click()
await page.locator('[data-msd-any="yes"]').first().scrollIntoViewIfNeeded()
await page.locator('[data-msd-any="yes"]').first().click()
await page.waitForTimeout(300)
for (const [part, field, opt] of [
  ['back', 'period', '1~6개월 미만'],
  ['back', 'level', '중간 통증'],
  ['back', 'freq', '1달에 1번'],
  ['back', 'lastWeek', '예'],
  ['back', 'action', '병원·한의원 치료'],
  ['shoulder', 'side', '오른쪽'],
  ['shoulder', 'level', '약한 통증'],
  ['wrist', 'side', '양쪽 모두'],
]) {
  const el = page.locator(`[data-msd-part="${part}"][data-msd-field="${field}"][data-msd-opt="${opt}"]`).first()
  await el.scrollIntoViewIfNeeded()
  await el.click()
}
await page.waitForTimeout(300)
await page.getByRole('button', { name: /^조사표 인쇄$/ }).first().click()
await page.waitForTimeout(1500)
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(500)
const pages = page.locator('.print-layer .print-page')
const n = await pages.count()
console.log('pages', n)
for (let i = 0; i < n; i++) await pages.nth(i).screenshot({ path: `/workspace/downloads/_msd-page${i + 1}.png` })
await browser.close()
server.close()
