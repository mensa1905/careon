/**
 * 보고용 추가 캡처 — 라이브 알림센터(요소)·모바일 홈
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/areumdaun-care/'
const OUT = '/workspace/work/areumdaun-care/screenshots/cross-sign'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

for (const [name, vp, mobile] of [['desktop', { width: 1440, height: 1100 }, false], ['mobile', { width: 390, height: 844 }, true]]) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
  const page = await ctx.newPage()
  await page.goto(BASE)
  await page.waitForTimeout(900)
  if (await page.getByLabel('휴대폰 번호').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(1200)
  }
  const center = page.locator('[data-cross-center]').first()
  await center.scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await center.locator('xpath=..').screenshot({ path: `${OUT}/live-${name}-notice-center.png` })
  await page.screenshot({ path: `${OUT}/live-${name}-home.png`, fullPage: false })
  console.log(name, 'ok', await center.getAttribute('data-cross-count'))
  await ctx.close()
}
await browser.close()
