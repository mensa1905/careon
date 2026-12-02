import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const server = spawn('python3', ['-m', 'http.server', '8128', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
await page.goto('http://127.0.0.1:8128/', { waitUntil: 'networkidle' })
await page.waitForTimeout(700)
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(800)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
await page.waitForTimeout(350)
await page.locator('nav button[title^="2-1 "]:visible').first().click()
await page.waitForTimeout(900)

await page.evaluate(() => {
  window.__log = []
  ;['pointerdown', 'click'].forEach((t) => window.addEventListener(t, (e) => {
    const t2 = e.target
    window.__log.push(`${t} target=${t2?.nodeName}.${(t2?.className || '').toString().slice(0, 24)} @${Math.round(e.clientX)},${Math.round(e.clientY)}`)
  }, true))
})

/* 표의 실제 기록칸 (fieldset 안쪽) */
const cell = page.locator('fieldset[data-ro="1"] button.mcell').last()
await cell.scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
const b = await cell.boundingBox()
const probe = await page.evaluate(({ x, y }) => {
  const el = document.elementFromPoint(x, y)
  const gates = Array.from(document.querySelectorAll('fieldset[data-ro="1"]')).map((g) => { const r = g.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}` })
  return { at: el ? el.nodeName + '.' + (el.className || '').toString().slice(0, 30) : 'none', gates }
}, { x: b.x + b.width / 2, y: b.y + b.height / 2 })
console.log('cell box', b, 'elementFromPoint →', probe.at, 'gates', probe.gates)
await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
await page.waitForTimeout(600)
console.log('log:', JSON.stringify(await page.evaluate(() => window.__log), null, 0))
console.log('수정중:', await page.getByText('수정 중').count())
server.kill()
await browser.close()
