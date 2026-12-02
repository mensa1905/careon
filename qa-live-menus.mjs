import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE ?? 'https://mensa1905.github.io/areumdaun-care/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
const targets = process.argv.slice(2)
for (const label of targets) {
  const s = page.getByPlaceholder(/메뉴 검색/)
  await s.fill(label)
  await page.waitForTimeout(340)
  const btns = page.locator('nav button')
  const t = await btns.allInnerTexts()
  const i = t.findIndex((x) => x.replace(/\s+/g, ' ').includes(label))
  if (i < 0) { console.log('NOTFOUND', label); continue }
  await btns.nth(i).click()
  await page.waitForTimeout(650)
  const info = await page.evaluate(() => {
    const m = document.querySelector('main')
    const txt = m?.innerText.replace(/\s+/g, ' ') ?? ''
    return {
      h1: document.querySelector('main h1')?.innerText,
      rows: document.querySelectorAll('main tbody tr').length,
      empty: /등록된 기록이 없습니다|데이터가 없습니다|기록이 없습니다|내용이 없습니다/.test(txt),
      len: txt.length,
    }
  })
  console.log(`${label} → ${info.h1} | rows=${info.rows} | empty=${info.empty} | len=${info.len}`)
  await page.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/live-${label.replace(/[^0-9a-zA-Z가-힣]+/g, '_').slice(0, 20)}.png` })
}
console.log('console errors', errors.length, errors.slice(0, 4))
await browser.close()
