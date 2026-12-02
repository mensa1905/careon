import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/areumdaun-care/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

const run = async (w, h) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } })
  const p = await ctx.newPage()
  const errs = []
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
  p.on('pageerror', (e) => errs.push('PE ' + e.message))
  await p.goto(BASE, { waitUntil: 'networkidle' })
  await p.waitForTimeout(700)
  const open = async (no) => {
    if (w < 1024) {
      await p.getByRole('button', { name: /메뉴 열기/ }).click()
      await p.waitForTimeout(200)
      await p.locator('input[placeholder*="메뉴 검색"]:visible').fill(no)
      await p.waitForTimeout(200)
      await p.locator('nav button:visible').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
    } else {
      await p.getByPlaceholder(/메뉴 검색/).fill(no)
      await p.waitForTimeout(200)
      await p.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
    }
    await p.waitForTimeout(500)
  }
  await open('10-11')
  await p.locator('button', { hasText: /^부족/ }).first().click()
  await p.waitForTimeout(1000)
  const r = await p.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
  console.log(`${w}x${h} panel: ${r.d > r.w + 1 ? 'OVERFLOW' : 'ok'} ${r.d}/${r.w} errors=${errs.length}`)
  await p.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/86-panel-${w}.png` })
  await ctx.close()
  return errs.length
}
await run(1280, 900)
await run(1366, 900)
await run(390, 844)

// 1-13 퇴소 → 홈 입소 인원 연동
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push(e.message))
await p.goto(BASE, { waitUntil: 'networkidle' })
await p.waitForTimeout(700)
const headerBefore = await p.locator('header').innerText()
console.log('header before:', headerBefore.match(/입소\s*\d+명/)?.[0])
await p.getByPlaceholder(/메뉴 검색/).fill('1-13')
await p.waitForTimeout(200)
await p.locator('nav button').filter({ hasText: /^1-13/ }).first().click()
await p.waitForTimeout(500)
await p.getByRole('button', { name: /입·퇴소 처리/ }).click()
await p.waitForTimeout(300)
// 수급자 선택: 어2
await p.locator('.fixed select').first().selectOption('어2')
await p.waitForTimeout(200)
// 구분: 퇴소
const sels = p.locator('.fixed select')
await sels.nth(1).selectOption('퇴소')
await p.waitForTimeout(200)
await p.getByRole('button', { name: /^저장$/ }).last().click()
await p.waitForTimeout(600)
const headerAfter = await p.locator('header').innerText()
console.log('header after:', headerAfter.match(/입소\s*\d+명/)?.[0])
console.log('flash:', (await p.locator('body').innerText()).includes('퇴소 처리했습니다'))
await p.getByRole('button', { name: /아름다운요양원 홈으로/ }).click()
await p.waitForTimeout(800)
await p.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/87-live-home-after-discharge.png' })
console.log('errors:', errs.length)
await browser.close()
