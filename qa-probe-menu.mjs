import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = 'https://mensa1905.github.io/careon/'
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const p = await (await br.newContext({ viewport: { width: 1440, height: 1150 }, locale: 'ko-KR' })).newPage()
await p.goto(BASE, { waitUntil: 'networkidle' })
await p.getByLabel('아이디', { exact: true }).fill('staff02')
await p.getByLabel('비밀번호').fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).first().click()
await p.waitForTimeout(1200)
const dump = await p.evaluate(() => {
  const nav = document.querySelector('aside nav')
  const kids = [...nav.children].map((d, i) => {
    const h = d.querySelector('button')
    return { i, tag: d.tagName, cls: d.className.slice(0, 60), head: h?.innerText.replace(/\s+/g, ' ').trim().slice(0, 50), btns: d.querySelectorAll('button').length, titles: [...d.querySelectorAll('button[title]')].slice(0, 3).map((b) => b.title.slice(0, 40)) }
  })
  return kids
})
console.log(JSON.stringify(dump, null, 1).slice(0, 4000))
await br.close()
