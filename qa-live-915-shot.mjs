import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

/* 라이브 4번 직원교육(915) — 3단 첨부 + 확인 사항이 한 장에 보이도록 */
const BASE = 'https://mensa1905.github.io/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1120 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(25000)
await page.goto(BASE, { waitUntil: 'networkidle' })
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff01')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1800)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) await ack.first().click()
}
await page.waitForTimeout(1200)
await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
await page.waitForTimeout(1400)
const row = page.locator('button[aria-expanded]').filter({ hasText: '직원교육' }).first()
if ((await row.getAttribute('aria-expanded')) !== 'true') { await row.click(); await page.waitForTimeout(700) }
const fr = page.locator('[data-form-row="915"]').first()
await fr.getByRole('button').filter({ hasText: /수정|작성/ }).first().click()
await page.waitForTimeout(1000)
const modal = page.locator('div.fixed.inset-0.z-50').last()
const box = modal.locator('[data-attach-box="eval"]')
await modal.locator('input[data-attach-input="plan"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/운영위원회 회의록.hwp'])
await page.waitForTimeout(500)
await modal.locator('input[data-attach-input="result"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/2026_평가자료.pdf'])
await page.waitForTimeout(500)
await modal.locator('input[data-attach-input="report"]').setInputFiles(['/workspace/work/areumdaun-care/qa/fixtures/회의사진.png'])
await page.waitForTimeout(800)
/* 확인 몇 개를 눌러 두어 체크 상태가 보이게 */
for (const k of ['chk1', 'chk2', 'chk3', 'chk4', 'chk5', 'chk6', 'chk7', 'chk8', 'chk9', 'chk10', 'chk11', 'chk12', 'chk13', 'chkRule', 'chkNew7', 'chkGuide']) {
  await modal.locator(`[data-field-row="${k}"] button[aria-pressed]`).first().click()
  await page.waitForTimeout(30)
}
await page.waitForTimeout(300)
await modal.locator('div.overflow-y-auto').last().evaluate((el) => { el.scrollTop = 0 })
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/downloads/careon-eval4-checklist.png', fullPage: false })
await page.screenshot({ path: '/workspace/downloads/careon-eval4-checklist-live.png', fullPage: false })
await modal.locator('div.overflow-y-auto').last().evaluate((el) => { el.scrollTop = el.scrollHeight })
await page.waitForTimeout(300)
await page.screenshot({ path: '/workspace/downloads/careon-eval4-checklist-checkitems.png', fullPage: false })
await browser.close()
