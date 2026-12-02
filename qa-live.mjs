import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'https://mensa1905.github.io/careon/'
const OUT = '/workspace/work/areumdaun-care/screenshots/nurse-reorg/live'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1400)
const t = await page.locator('body').innerText()
const checks = [
  ['4.조리실 관리 기록', t.includes('조리실 관리 기록')],
  ['3.간호급여 기록', t.includes('간호급여 기록')],
  ['9.본인 부담금관리', t.includes('본인 부담금관리')],
]
for (const [n, c] of checks) console.log(`${c ? 'PASS' : 'FAIL'} ${n}`)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('간호통합사정')
await page.waitForTimeout(300)
await page.locator('nav button:visible').filter({ hasText: '간호통합사정' }).first().click()
await page.waitForTimeout(900)
const b2 = await page.locator('main').innerText()
console.log(b2.includes('Braden Scale') || b2.includes('낙상위험') ? 'PASS 3-4 원본 서식' : 'FAIL 3-4')
await page.screenshot({ path: `${OUT}/live-3-4.png` })
console.log('콘솔 오류:', errors.length ? errors.join(' | ') : '0건')
await browser.close()
