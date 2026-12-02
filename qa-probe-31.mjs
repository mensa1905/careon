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
// 목욕 row in weekly table
const info = await p.evaluate(() => {
  const out = { bathRow: [], bathCard: '', headers: [] }
  for (const tr of document.querySelectorAll('main table tr')) {
    const th = tr.querySelector('th')?.innerText?.trim() ?? ''
    if (th === '목욕' || th.startsWith('목욕')) out.bathRow.push([th, ...[...tr.querySelectorAll('td')].map((td) => td.innerText.trim())])
  }
  const main2 = document.querySelector('main')
  const idx = main2.innerText.indexOf('목욕 제공 기록')
  out.bathCard = main2.innerText.slice(idx, idx + 900)
  out.headers = [...document.querySelectorAll('main table')].slice(0, 2).map((t) => t.innerText.split('\n').slice(0, 4).join(' / '))
  return out
})
console.log(JSON.stringify(info, null, 1).slice(0, 4000))
await br.close()
