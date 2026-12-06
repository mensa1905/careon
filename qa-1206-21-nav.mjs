import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8931/careon/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(25000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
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
const targets = ['홈', '요양급여제공 기록', '간호급여제공기록', '근무일정표', '전자결재', '직원 정보']
for (const t of targets) {
  let btn = page.locator('aside button').filter({ hasText: t }).first()
  if (!(await btn.count())) {
    const groups = page.locator('aside button').filter({ hasText: /요양급여 기록|간호급여 기록|직원관리|기초설정/ })
    const n = await groups.count()
    for (let i = 0; i < n; i++) {
      await groups.nth(i).click()
      await page.waitForTimeout(400)
      if ((await page.locator('aside button').filter({ hasText: t }).count()) > 0) break
    }
    btn = page.locator('aside button').filter({ hasText: t }).first()
  }
  if (!(await btn.count())) {
    console.log('SKIP', t)
    continue
  }
  await btn.click()
  await page.waitForTimeout(1800)
  const title = await page.locator('h1').first().innerText().catch(() => '')
  console.log(`OK ${t} → ${title.replace(/\s+/g, ' ')}`)
}
console.log('errors:', errors.length ? errors.join(' | ') : 'none')
await browser.close()
