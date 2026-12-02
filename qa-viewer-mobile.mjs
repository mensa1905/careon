import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.BASE || 'http://127.0.0.1:8099/'
const P = process.env.PREFIX || ''
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디').fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: '로그인', exact: true }).first().click()
await page.waitForTimeout(1000)
await page.getByRole('button', { name: /평가 매뉴얼/ }).first().click()
await page.waitForTimeout(900)
await page.getByRole('button', { name: /공단 평가자 열람 모드 시작/ }).click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: /열람 모드 시작/ }).last().click()
await page.waitForTimeout(1200)

const text = await page.locator('body').innerText()
const hits = [...new Set((text.match(/\b\d{1,2}-\d{1,2}(-\d)?\b/g) ?? []))]
console.log('numeric menu-like tokens in viewer:', JSON.stringify(hits))

/* 해시로 빠져나가기 시도 → 되돌아오는지 */
await page.evaluate(() => { location.hash = '#home' })
await page.waitForTimeout(700)
console.log('hash after escape attempt:', await page.evaluate(() => location.hash))

/* 뒤로가기 — 업무 화면이 새지 않는지 */
await page.goBack().catch(() => {})
await page.waitForTimeout(700)
console.log('after back:', await page.evaluate(() => location.hash), '| viewer?', (await page.locator('body').innerText()).includes('공단 평가자 열람'))

await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(500)
await page.screenshot({ path: `screenshots/evalview/${P}14-viewer-390-top.png` })
await page.locator('aside li button').nth(4).click()
await page.waitForTimeout(900)
await page.screenshot({ path: `screenshots/evalview/${P}15-viewer-390-detail.png` })
const vis = await page.evaluate(() => {
  const el = document.getElementById('eval-detail')
  const r = el.getBoundingClientRect()
  return { top: Math.round(r.top), h: Math.round(r.height), scrollY: Math.round(scrollY) }
})
console.log('detail after tap:', JSON.stringify(vis))
console.log('errors', errors.length, errors.slice(0, 3))
await browser.close()
