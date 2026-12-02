/** 작성자 칸 확대 컷 — 보고용 (BASE=https://... 이면 라이브, 없으면 로컬 docs/ 서버) */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const PORT = 8139
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? `http://127.0.0.1:${PORT}/`
const tag = LIVE ? 'live' : 'local'
const OUT = '/workspace/work/areumdaun-care/screenshots/writer'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

for (const [vname, viewport, mobile] of [
  ['desktop', { width: 1440, height: 1100 }, false],
  ['mobile', { width: 390, height: 844 }, true],
]) {
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  if (await page.getByText('휴대폰 번호로 로그인').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(900)
  }
  if (mobile) {
    await page.locator('button[title="메뉴 열기"]').first().click()
    await page.waitForTimeout(400)
  }
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
  await page.waitForTimeout(350)
  await page.locator('nav button[title^="2-1 "]:visible').first().click()
  await page.waitForTimeout(1000)
  const grp = page.getByRole('radiogroup', { name: /^신체활동 지원 작성자/ }).first()
  const cell = grp.locator('xpath=..')
  await cell.scrollIntoViewIfNeeded()
  await page.mouse.move(2, 2)
  await page.waitForTimeout(250)
  await cell.screenshot({ path: `${OUT}/zoom-${tag}-${vname}-writer-cell-view.png` })
  /* 수정 모드에서 [전체] 펼친 모습 */
  await page.getByRole('button', { name: /^수정$/ }).first().click().catch(() => {})
  await page.waitForTimeout(500)
  const allBtn = cell.getByRole('button', { name: /작성자 전체 보기/ })
  if (await allBtn.count()) {
    mobile ? await allBtn.tap() : await allBtn.click()
    await page.waitForTimeout(400)
    await page.mouse.move(2, 2)
    await page.waitForTimeout(250)
    await cell.screenshot({ path: `${OUT}/zoom-${tag}-${vname}-writer-cell-all.png` })
  }
  /* 작성자 줄 전체(4개 영역) 컷 */
  const rows = page.locator('tr', { has: page.getByRole('radiogroup', { name: /^신체활동 지원 작성자/ }) }).first()
  await rows.scrollIntoViewIfNeeded()
  await page.mouse.move(2, 2)
  await page.waitForTimeout(250)
  await rows.screenshot({ path: `${OUT}/zoom-${tag}-${vname}-writer-row.png` }).catch(() => {})
  await ctx.close()
}
if (server) server.kill()
await browser.close()
console.log('done')
