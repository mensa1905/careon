import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const server = spawn('python3', ['-m', 'http.server', '8139', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const mobile = true
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const page = await ctx.newPage()
await page.goto('http://127.0.0.1:8139/', { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
if (await page.getByText('휴대폰 번호로 로그인').count()) {
  await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
  await page.getByRole('button', { name: '로그인' }).click()
  await page.waitForTimeout(900)
}
await page.locator('button[title="메뉴 열기"]').first().click(); await page.waitForTimeout(300)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('1-1')
await page.waitForTimeout(300)
await page.locator('nav button[title^="1-1 "]:visible').first().click()
await page.waitForTimeout(900)
const info = await page.evaluate(() => {
  const out = []
  document.querySelectorAll('div,section').forEach((el) => {
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    if (cs.position === 'fixed' || cs.position === 'absolute') {
      out.push({ cls: el.className.toString().slice(0, 80), pos: cs.position, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), left: Math.round(r.left), bg: cs.backgroundColor, z: cs.zIndex })
    }
  })
  return out
})
console.log(JSON.stringify(info, null, 1).slice(0, 2500))
await browser.close(); server.kill()
