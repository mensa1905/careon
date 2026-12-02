import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE || 'http://127.0.0.1:8099/'
const OUT = '/workspace/work/areumdaun-care/screenshots'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.addInitScript(() => localStorage.clear())
const resp = await page.goto(BASE, { waitUntil: 'networkidle' })
console.log('HTTP', resp.status(), await page.title())
await page.waitForTimeout(1200)
const go = async (no) => {
  await page.getByPlaceholder(/메뉴 검색/).fill(no)
  await page.waitForTimeout(300)
  await page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
  await page.waitForTimeout(700)
}
const ov = async (label) => {
  const r = await page.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
  console.log(`${r.d > r.w + 1 ? 'OVERFLOW' : 'ok'} ${label} ${r.d}/${r.w}`)
}

await go('2-1')
console.log('heading', (await page.locator('h1').first().textContent())?.trim())
console.log('roster strip', (await page.locator('text=8-2 연동').count()))
console.log('day chips', await page.locator('thead span[title]').count())
await page.screenshot({ path: `${OUT}/90-s1-care-roster.png` })
// enter edit mode
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(500)
const btn = page.getByRole('button', { name: /당일 근무자 자동 매칭/ })
console.log('automatch btn', await btn.count())
await btn.click()
await page.waitForTimeout(700)
console.log('toast', (await page.locator('.fixed').first().textContent().catch(() => ''))?.slice(0, 60))
await page.screenshot({ path: `${OUT}/91-s1-care-automatch.png` })
console.log('writer selects', await page.locator('select[title]').count())
await ov('2-1')

await go('10-12')
console.log('sign heading', (await page.locator('h1').first().textContent())?.trim())
console.log('linked rows', await page.locator('text=문서별 서명 연동 현황').count())
await page.screenshot({ path: `${OUT}/92-s1-sign-linked.png` })
await ov('10-12')

await go('8-5')
await page.locator('tbody tr').first().getByRole('button', { name: /조회/ }).click()
await page.waitForTimeout(600)
console.log('minutes sig panel', await page.locator('text=참석자 서명').count())
await page.screenshot({ path: `${OUT}/93-s1-minutes-sign.png` })
await page.getByRole('button', { name: /^닫기$/ }).click()

await go('8-6')
await page.locator('tbody tr').first().getByRole('button', { name: /조회/ }).click()
await page.waitForTimeout(600)
console.log('edu sig chips', await page.locator('text=전자서명').count())
await page.screenshot({ path: `${OUT}/94-s1-edu-sign.png` })
await page.getByRole('button', { name: /^취소$/ }).click()

// 1-1 계약서 서명 증빙
await go('1-1')
console.log('contract sig proof', await page.locator('text=서명 전').count(), await page.locator('text=전자서명').count())
await page.screenshot({ path: `${OUT}/95-s1-contract-sign.png` })
await ov('1-1')

console.log('console errors', errors.length, errors.slice(0, 4))
await browser.close()
