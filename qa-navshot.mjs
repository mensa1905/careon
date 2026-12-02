import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'http://127.0.0.1:8099/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1100 } })
const page = await ctx.newPage()
const errs = []
page.on('pageerror', (e) => errs.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디').fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: '로그인', exact: true }).first().click()
await page.waitForTimeout(1000)
const nav = page.locator('nav')
for (const [g, n] of [['2요양', '02'], ['5프로그램', '05'], ['8직원', '08'], ['10부가', '10']]) {
  await nav.locator('button').filter({ hasText: new RegExp('^' + g) }).first().click()
  await page.waitForTimeout(400)
  await nav.screenshot({ path: `screenshots/menu/${n}-nav.png` })
}
// 전체 메뉴 화면
await page.getByPlaceholder(/메뉴 검색/).fill('-')
await page.waitForTimeout(400)
await nav.screenshot({ path: 'screenshots/menu/00-nav-all.png' })
console.log('errors', errs.length)
await browser.close()
