import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'http://127.0.0.1:8099/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
const go = async (no) => {
  await page.getByPlaceholder(/메뉴 검색/).fill(no)
  await page.waitForTimeout(250)
  await page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
  await page.waitForTimeout(600)
}
const shot = async (name) => {
  await page.waitForTimeout(400)
  await page.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/${name}.png` })
}

await go('1-13'); await shot('74-admission')
await go('6-5'); await shot('75-rights')
await go('6-6'); await shot('76-disaster-log')
await page.locator('main button').filter({ hasText: '비상연락망' }).first().click()
await page.waitForTimeout(500)
console.log('tab active:', await page.locator('main button.tab-active').first().textContent())
await shot('77-disaster-contact')
await go('8-3'); await shot('78-annual')

await go('5-1')
await page.getByRole('button', { name: /계획→수행→평가 3단 문서/ }).click()
await page.waitForTimeout(700)
await page.locator('.doc-preview-wrap').waitFor()
const tabs = page.locator('button', { hasText: /(운영 계획서|수행일지|결과평가서)/ })
console.log('program doc tabs:', await tabs.count())
await page.getByRole('button', { name: /결과평가서/ }).click()
await page.waitForTimeout(500)
await shot('79-program-eval')
await page.getByRole('button', { name: /^닫기$/ }).click()

await go('10-11')
await page.locator('button', { hasText: /^부족/ }).first().click()
await page.waitForTimeout(1400)
await shot('80-manual-panel')
const panelCards = await page.locator('[id^="eval-card-"]').count()
console.log('panel cards:', panelCards)
// 접기
await page.getByRole('button', { name: '접기 ×' }).click()
await page.waitForTimeout(300)
console.log('panel closed:', (await page.getByRole('button', { name: '접기 ×' }).count()) === 0)
console.log('errors:', errors.length, errors.slice(0, 3))
await browser.close()
