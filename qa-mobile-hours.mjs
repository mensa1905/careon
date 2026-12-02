/* 모바일 390px — 8-2·8-4 근무·휴게시간 표기 확인 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE ?? 'https://mensa1905.github.io/areumdaun-care/'
const OUT = '/workspace/work/areumdaun-care/screenshots/shift-hours'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(1000)
const go = async (no, label) => {
  if (await page.getByTitle('메뉴 열기').isVisible().catch(() => false)) {
    await page.getByTitle('메뉴 열기').click()
    await page.waitForTimeout(500)
  }
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
  await page.waitForTimeout(400)
  await page.locator(`nav button[title^="${no} "]:visible`).filter({ hasText: label }).first().click()
  await page.waitForTimeout(900)
}
await go('8-2', '근무일정표')
await page.screenshot({ path: `${OUT}/mobile-82.png` })
await go('8-4', '출퇴근')
await page.screenshot({ path: `${OUT}/mobile-84.png` })
const txt = (await page.locator('body').innerText()) ?? ''
console.log('8-4 안내줄(조리원 07:00~16:00):', txt.includes('조리원 07:00–16:00'))
console.log('errors', errors.length, errors.slice(0, 2))
await browser.close()
