/* 가로 버튼으로 바뀐 주요 화면 스크린샷 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const LIVE = process.env.BASE
const server = LIVE ? null : spawn('python3', ['-m', 'http.server', '8135', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8135/'
const OUT = '/workspace/work/areumdaun-care/screenshots/inline-all'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

const SHOTS = [
  ['desktop', { width: 1440, height: 1000 }, '1-1', /수정|작성하기/, '11-basic'],
  ['desktop', { width: 1440, height: 1000 }, '1-7', /수정|작성하기/, '12-annual'],
  ['desktop', { width: 1440, height: 1000 }, '1-3', null, '13-assess'],
  ['desktop', { width: 1440, height: 1000 }, '1-5', /신규작성|새 기록|작성/, '14-outing'],
  ['desktop', { width: 1440, height: 1000 }, '6-6', /신규작성|새 기록|작성/, '15-disaster'],
  ['desktop', { width: 1440, height: 1000 }, '1-13', /신규작성|새 기록|작성/, '16-admit'],
  ['desktop', { width: 1440, height: 1000 }, '8-4', /수정|작성하기/, '17-attendance'],
  ['desktop', { width: 1440, height: 1000 }, '1-2', null, '18-assesssum'],
  ['desktop', { width: 1440, height: 1000 }, '3-2', /수정|작성하기/, '19-pressure'],
  ['desktop', { width: 1440, height: 1000 }, '1-3', null, '20-result-jump'],
  ['mobile', { width: 390, height: 844 }, '1-7', /수정|작성하기/, '21-annual-m'],
  ['mobile', { width: 390, height: 844 }, '1-4', /신규작성|작성/, '22-counsel-m'],
  ['mobile', { width: 390, height: 844 }, '8-4', /수정|작성하기/, '23-attendance-m'],
]
for (const [vname, viewport, no, btn, name] of SHOTS) {
  const ctx = await browser.newContext({ viewport, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: vname === 'mobile' ? 2 : 1 })
  const page = await ctx.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  if (await page.getByText('휴대폰 번호로 로그인').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(900)
  }
  if (vname === 'mobile') {
    const opener = page.locator('button[title="메뉴 열기"]:visible')
    if (await opener.count()) { await opener.first().click(); await page.waitForTimeout(300) }
  }
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
  await page.waitForTimeout(350)
  await page.locator(`nav:visible button[title^="${no} "]`).first().click()
  await page.waitForTimeout(800)
  if (btn) {
    const b = page.getByRole('button', { name: btn }).first()
    if (await b.count()) { await b.click(); await page.waitForTimeout(700) }
  }
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false })
  await ctx.close()
}
await browser.close()
if (server) server.kill()
console.log('shots done')
