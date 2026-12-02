import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE || 'http://127.0.0.1:5199/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1100 } })).newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디').fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: '로그인', exact: true }).first().click()
await page.waitForTimeout(1500)
await page.getByPlaceholder(/메뉴 검색/).fill('10-5')
await page.waitForTimeout(400)
await page.locator('button').filter({ hasText: /^\s*10-5/ }).first().click()
await page.waitForTimeout(1000)
await page.screenshot({ path: 'screenshots/final/10-5-tier-sign-button.png' })

// 계획 공문에 담당자·원장 서명
await page.getByRole('button', { name: /결재·서명/ }).first().click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: '서명하기' }).first().click()
await page.waitForTimeout(700)
await page.getByRole('button', { name: '서명하기' }).first().click()
await page.waitForTimeout(700)
await page.screenshot({ path: 'screenshots/final/10-5-tier-sign-modal.png' })
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
const tabText = await page.locator('body').innerText()
console.log('signed summary:', /담당자 .*원장\/시설장/.test(tabText) ? 'ok' : 'check', tabText.match(/결재·서명\s*\d\/2/)?.[0])

// 결과보고서 탭은 미서명 → 0/2 여야 한다
await page.getByRole('button', { name: /② 결과보고서/ }).first().click()
await page.waitForTimeout(300)
console.log('report tab badge:', (await page.locator('body').innerText()).match(/결재·서명\s*(\d)\/2/)?.[1])

// 계획 공문 출력 → 결재란에 서명
await page.getByRole('button', { name: /① 계획 공문/ }).first().click()
await page.waitForTimeout(200)
await page.getByRole('button', { name: /이 장 출력/ }).first().click()
await page.waitForTimeout(700)
const printInfo = await page.evaluate(() => {
  const layer = document.querySelector('.print-layer')
  return { imgs: layer?.querySelectorAll('img').length ?? 0, text: layer?.textContent?.slice(0, 200) ?? '' }
})
console.log('print', printInfo)
await page.screenshot({ path: 'screenshots/final/10-5-tier-sign-print.png' })

// 모바일 390
const m = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage()
await m.goto(BASE, { waitUntil: 'networkidle' })
await m.getByLabel('아이디').fill('staff02')
await m.getByLabel('비밀번호').fill('0000')
await m.getByRole('button', { name: '로그인', exact: true }).first().click()
await m.waitForTimeout(1500)
await m.getByTitle('메뉴 열기').click()
await m.waitForTimeout(400)
await m.getByPlaceholder(/메뉴 검색/).last().fill('10-5')
await m.waitForTimeout(400)
await m.locator('nav').last().locator('button').filter({ hasText: /^\s*10-5/ }).first().click()
await m.waitForTimeout(900)
const ov = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
console.log('mobile overflow', ov)
await m.screenshot({ path: 'screenshots/final/m-10-5-tier.png', fullPage: true })
console.log('errors', errors.slice(0, 4))
await browser.close()
