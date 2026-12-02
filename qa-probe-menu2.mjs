import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/careon/'
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const p = await (await br.newContext({ viewport: { width: 1440, height: 1400 }, locale: 'ko-KR' })).newPage()
await p.goto(BASE, { waitUntil: 'networkidle' })
await p.getByLabel('아이디', { exact: true }).fill('staff02')
await p.getByLabel('비밀번호').fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).first().click()
await p.waitForTimeout(1200)
for (const t of ['2.요양급여 기록', '12.기타']) {
  await p.locator(`aside nav button[title="${t}"]`).first().click()
  await p.waitForTimeout(700)
}
const r = await p.evaluate(() => {
  const nav = document.querySelector('aside nav')
  const res = {}
  for (const d of nav.children) {
    const h = d.querySelector('button')?.title?.trim() ?? ''
    const items = [...d.querySelectorAll('button[title]')].map((b) => b.title.trim()).filter((x) => x !== h)
    if (h === '2.요양급여 기록' || h === '12.기타') res[h] = items
  }
  return res
})
console.log(JSON.stringify(r, null, 1))
await p.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/live-31/01b-menu-expanded.png' })
await br.close()
