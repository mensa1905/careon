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
const dump = await p.evaluate(() => {
  const tabs = [...document.querySelectorAll('main table')]
  const res = []
  tabs.forEach((t, i) => {
    const ths = [...t.querySelectorAll('th')].map((x) => x.innerText.replace(/\n/g, ' ').trim())
    res.push({ i, ths: ths.slice(0, 40), head: t.innerText.split('\n').slice(0, 3) })
  })
  return res
})
console.log(JSON.stringify(dump, null, 1).slice(0, 5000))
await br.close()
