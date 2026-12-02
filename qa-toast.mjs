import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const server = spawn('python3', ['-m', 'http.server', '8140', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const page = await ctx.newPage()
await page.goto('http://127.0.0.1:8140/', { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
if (await page.getByText('휴대폰 번호로 로그인').count()) {
  await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
  await page.getByRole('button', { name: '로그인' }).click()
  await page.waitForTimeout(900)
}
await page.locator('button[title="메뉴 열기"]').first().click(); await page.waitForTimeout(300)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
await page.waitForTimeout(300)
await page.locator('nav button[title^="2-1 "]:visible').first().click()
await page.waitForTimeout(900)
const chip = page.getByRole('radiogroup', { name: '섭취량' }).getByRole('radio').nth(1)
await chip.scrollIntoViewIfNeeded()
await chip.tap()
await page.waitForTimeout(600)
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/stamp/toast-check.png' })
const toast = await page.evaluate(() => {
  const el = [...document.querySelectorAll('div')].find((d) => d.className.toString().includes('bottom-6'))
  if (!el) return null
  const cs = getComputedStyle(el.firstElementChild ?? el)
  return { text: el.innerText.trim(), bg: cs.backgroundColor, color: cs.color }
})
console.log(JSON.stringify(toast))
await browser.close(); server.kill()
