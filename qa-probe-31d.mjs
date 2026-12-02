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
  const cells = [...document.querySelectorAll('main td.n-svc')]
  const hit = cells.filter((c) => c.innerText.trim().startsWith('목욕'))
  if (!hit.length) return { labels: cells.map((c) => c.innerText.trim()).slice(0, 40) }
  const td = hit[0]
  const tds = [...td.parentElement.children]
  const i = tds.indexOf(td)
  return {
    label: td.innerText.trim(),
    days: tds.slice(i + 1, i + 8).map((x) => ({
      txt: x.innerText.replace(/\n/g, ' ').trim(),
      btn: [...x.querySelectorAll('button')].map((b) => `${b.innerText.trim()}:${b.getAttribute('aria-pressed') ?? b.className.includes('published') ? 'on' : 'off'}`),
    })),
  }
})
console.log(JSON.stringify(r, null, 1).slice(0, 3000))
await br.close()
