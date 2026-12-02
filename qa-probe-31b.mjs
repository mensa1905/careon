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

const row = await p.evaluate(() => {
  for (const tr of document.querySelectorAll('main table tr')) {
    const th = tr.querySelector('th')?.innerText?.trim() ?? ''
    if (th === '목욕') {
      return [...tr.querySelectorAll('td')].map((td) => td.innerText.replace(/\n/g, ' ').trim())
    }
  }
  return null
})
console.log('목욕 ROW:', JSON.stringify(row))

// print
await p.getByRole('button', { name: /주간 기록지/ }).first().click()
await p.waitForTimeout(1500)
const t = await p.evaluate(() => document.querySelector('.print-layer')?.innerText.replace(/\s+/g, ' ') ?? 'NOLAYER')
console.log('PRINT len', t.length)
console.log('PRINT tail:', t.slice(-900))
await br.close()
