import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'https://mensa1905.github.io/areumdaun-care/'
const OUT = '/workspace/work/areumdaun-care/screenshots'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
})
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const resp = await page.goto(BASE, { waitUntil: 'networkidle' })
console.log('HTTP', resp.status())
await page.waitForTimeout(1500)
await page.getByTitle('메뉴 열기').click()
await page.waitForTimeout(400)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
await page.waitForTimeout(300)
await page.locator('nav button:visible').filter({ hasText: /^2\.1|^2-1/ }).first().click()
await page.waitForTimeout(900)
console.log('heading:', (await page.locator('h1').first().textContent())?.trim())
const m = await page.evaluate(() => {
  const t = document.querySelector('table')
  const f = t.closest('fieldset')
  const ths = [...t.querySelectorAll('thead th')]
  return {
    tableW: Math.round(t.getBoundingClientRect().width),
    scrollerW: f.clientWidth,
    headerWidths: ths.map((th) => Math.round(th.getBoundingClientRect().width)),
    headerText: ths.map((th) => th.innerText.replace(/\s+/g, ' ').trim()),
  }
})
console.log(JSON.stringify(m))
await page.evaluate(() => document.querySelector('table').scrollIntoView({ block: 'start' }))
await page.waitForTimeout(400)
await page.screenshot({ path: `${OUT}/live-mobile-21-390-first.png` })
await page.evaluate(() => {
  const f = document.querySelector('table').closest('fieldset')
  f.scrollLeft = f.scrollWidth
})
await page.waitForTimeout(400)
await page.screenshot({ path: `${OUT}/live-mobile-21-390-scrolled.png` })
console.log('errors:', errors.length ? errors.slice(0, 3) : 'none')
await browser.close()
