import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8931/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1500, height: 3200 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(30000)
await page.goto(BASE, { waitUntil: 'networkidle' })
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff01')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(2200)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) { await ack.first().click(); await page.waitForTimeout(400) }
}
const menu = page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).first()
if (!(await menu.count())) {
  const group = page.locator('aside button').filter({ hasText: '요양급여 기록' }).first()
  if (await group.count()) { await group.click(); await page.waitForTimeout(700) }
}
await page.locator('aside button').filter({ hasText: '요양급여제공 기록' }).first().click()
await page.waitForTimeout(2500)
/* 알림(toast)이 사라질 때까지 기다린다 */
await page.waitForTimeout(4500)
/* 화면용 캡처에서만 고정 머리글을 풀어 표 전체를 한 장에 담는다(실제 화면은 그대로 고정) */
await page.addStyleTag({ content: '.care-matrix thead th, .care-matrix .c-sec, .care-matrix .c-svc { position: static !important; }' })
const box = await page.locator('table.care-matrix').boundingBox()
console.log('box', JSON.stringify(box))
await page.locator('table.care-matrix').screenshot({ path: '/workspace/downloads/careon-2-1-sign-positions.png' })
/* 보조: 건강 영역만 확대 */
const hb = await page.locator('tr[data-writer-row="health"]').boundingBox()
await page.screenshot({ path: '/workspace/downloads/careon-2-1-health-row.png', clip: { x: Math.max(0, hb.x - 6), y: Math.max(0, hb.y - 150), width: Math.min(1480, hb.width + 12), height: hb.height + 160 } })
await browser.close()
console.log('done')
