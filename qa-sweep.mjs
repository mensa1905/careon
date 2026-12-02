import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8811/'
const D = process.env.QA_SHOTS || '/workspace/work/areumdaun-care/screenshots/multi-role'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errs = []
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
await page.getByLabel('휴대폰 번호').fill('010-0000-0002')
await page.getByRole('button', { name: '로그인', exact: true }).click()
await page.waitForTimeout(800)
const go = async (no) => {
  await page.getByPlaceholder(/메뉴 검색/).fill(no)
  await page.waitForTimeout(220)
  await page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
  await page.waitForTimeout(650)
}
let bad = 0
for (const no of ['8-4', '8-8', '2-1', '1-1', '1-3', '5-1', '6-4', '8-5', '1-13', '8-2']) {
  await go(no)
  const r = await page.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
  const overflow = r.d > r.w + 2
  if (overflow) bad++
  console.log(no, overflow ? `OVERFLOW ${r.d}/${r.w}` : `ok ${r.d}/${r.w}`)
  await page.screenshot({ path: `${D}/sweep-${no}.png` })
}
// 8-4 직원 선택 카드에서 직책 긴 이름 확인
await go('8-4')
await page.waitForTimeout(300)
// 8-2 날짜 상세(모달)
await go('8-2')
await page.locator('text=달력으로 보기').click().catch(() => {})
await page.waitForTimeout(500)
const cell = page.locator('button', { hasText: /^\d+$/ }).first()
await page.screenshot({ path: `${D}/sweep-8-2-calendar.png` })
console.log('오버플로 화면:', bad, '| 콘솔 오류:', errs.length, errs.slice(0, 3))
await browser.close()
