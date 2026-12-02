import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/careon/'
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const p = await (await br.newContext({ viewport: { width: 1440, height: 1150 }, locale: 'ko-KR' })).newPage()
await p.goto(BASE, { waitUntil: 'networkidle' })
await p.getByLabel('아이디', { exact: true }).fill('staff02')
await p.getByLabel('비밀번호').fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).first().click()
await p.waitForTimeout(1200)
const s = p.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
await s.fill('2-1'); await p.waitForTimeout(400)
await p.locator('aside nav button[title^="2-1 "]').first().click()
await p.waitForTimeout(1500)
const r = await p.evaluate(() => {
  const t = document.querySelector('main table')
  return [...t.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.innerText.replace(/\n/g, ' ').trim()).slice(0, 2).join(' || '))
})
console.log(r.join('\n'))
// also list radio groups in main with 목욕 여부
const g = await p.evaluate(() => [...document.querySelectorAll('[role=radiogroup]')].filter((x) => (x.getAttribute('aria-label') ?? '').includes('목욕 여부')).map((x) => ({ label: x.getAttribute('aria-label'), on: [...x.querySelectorAll('button')].filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.innerText.trim()) })))
console.log('RADIO 목욕 여부:', JSON.stringify(g))
await br.close()
