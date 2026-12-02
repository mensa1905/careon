import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE ?? 'http://127.0.0.1:8099/'
const targets = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
for (const label of targets) {
  const search = page.getByPlaceholder(/메뉴 검색/)
  await search.fill(label)
  await page.waitForTimeout(320)
  const btns = page.locator('nav button')
  const texts = await btns.allInnerTexts()
  const idx = texts.findIndex((t) => t.replace(/\s+/g, ' ').trim().includes(label))
  if (idx < 0) { console.log('NOTFOUND', label); continue }
  await btns.nth(idx).click()
  await page.waitForTimeout(700)
  const info = await page.evaluate(() => ({ h1: document.querySelector('main h1')?.innerText, len: document.querySelector('main')?.innerText.length }))
  console.log(label, '→', info.h1, info.len)
  await page.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/audit-${label.replace(/[^0-9a-zA-Z가-힣]+/g, '_').slice(0, 24)}.png` })
}
console.log('errors', errors.length)
await browser.close()
