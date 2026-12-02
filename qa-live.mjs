import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/areumdaun-care/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const resp = await page.goto(BASE, { waitUntil: 'networkidle' })
console.log('HTTP', resp.status(), 'title', await page.title())
await page.waitForTimeout(900)
const go = async (no) => {
  await page.getByPlaceholder(/메뉴 검색/).fill(no)
  await page.waitForTimeout(250)
  await page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
  await page.waitForTimeout(600)
}
const ov = async (label) => {
  const r = await page.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
  console.log(`${r.d > r.w + 1 ? 'OVERFLOW' : 'ok'} ${label} ${r.d}/${r.w}`)
  return r.d > r.w + 1
}
let bad = 0
for (const [no, name] of [['1-13', '입·퇴소 및 계약종료 관리'], ['6-5', '고충처리·노인인권·학대예방'], ['6-6', '재해재난·비상연락망'], ['8-3', '연간 일정계획']]) {
  await go(no)
  const h = (await page.locator('h1').first().textContent())?.trim()
  console.log(no, h === name ? 'heading ok' : `heading MISMATCH ${h}`)
  bad += (await ov(no)) ? 1 : 0
}
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/81-live-annual.png' })

// 5-1 3단 미리보기
await go('5-1')
await page.getByRole('button', { name: /계획→수행→평가 3단 문서/ }).click()
await page.waitForTimeout(700)
console.log('5-1 doc tabs:', await page.locator('button', { hasText: /(운영 계획서|수행일지|결과평가서)/ }).count())
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/82-live-program.png' })
await page.getByRole('button', { name: /^닫기$/ }).click()

// 10-11 패널 + 칩 이동
await go('10-11')
await page.locator('button', { hasText: /^부족/ }).first().click()
await page.waitForTimeout(1200)
console.log('panel progress cards:', await page.locator('[id^="eval-card-"]').count())
const chips = page.locator('[id^="eval-card-"] button').filter({ hasText: /^어\d/ })
console.log('resident chips:', await chips.count())
const t = (await chips.first().textContent())?.trim() ?? ''
await chips.first().click()
await page.waitForTimeout(700)
console.log('chip', t, '→', (await page.locator('h1').first().textContent())?.trim())
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/83-live-manual-jump.png' })
await go('10-11')
await page.locator('button', { hasText: /^부족/ }).first().click()
await page.waitForTimeout(1100)
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/84-live-manual-panel.png' })
console.log('desktop overflow total:', bad)

// mobile
const mob = await browser.newContext({ viewport: { width: 390, height: 844 } })
const mp = await mob.newPage()
mp.on('pageerror', (e) => errors.push('MOBILE ' + e.message))
await mp.goto(BASE, { waitUntil: 'networkidle' })
await mp.waitForTimeout(800)
const mgo = async (no) => {
  await mp.getByRole('button', { name: /메뉴 열기/ }).click()
  await mp.waitForTimeout(250)
  await mp.locator('input[placeholder*="메뉴 검색"]:visible').fill(no)
  await mp.waitForTimeout(250)
  await mp.locator('nav button:visible').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
  await mp.waitForTimeout(500)
}
for (const no of ['1-13', '6-5', '6-6', '8-3', '10-11']) {
  await mgo(no)
  const r = await mp.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
  console.log(`${r.d > r.w + 1 ? 'MOBILE OVERFLOW' : 'ok mobile'} ${no} ${r.d}/${r.w}`)
  if (r.d > r.w + 1) bad += 1
}
await mp.getByRole('button', { name: /메뉴 열기/ }).click()
await mp.waitForTimeout(200)
await mp.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/85-live-mobile.png' })
console.log('console errors:', errors.length, errors.slice(0, 5))
console.log('BAD', bad)
await browser.close()
