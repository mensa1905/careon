import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const server = spawn('python3', ['-m', 'http.server', '8131', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const OUT = '/workspace/work/areumdaun-care/screenshots/stamp'

for (const [vname, viewport] of [['desktop', { width: 1440, height: 1100 }], ['mobile', { width: 390, height: 844 }]]) {
  const mobile = vname === 'mobile'
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.goto('http://127.0.0.1:8131/', { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  if (await page.getByText('휴대폰 번호로 로그인').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(800)
  }
  if (mobile) { await page.locator('button[title="메뉴 열기"]').first().click(); await page.waitForTimeout(400) }
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
  await page.waitForTimeout(350)
  await page.locator('nav button[title^="2-1 "]:visible').first().click()
  await page.waitForTimeout(900)

  const jumps = await page.locator('[data-jump]').evaluateAll((els) => els.map((e) => e.dataset.jump))
  console.log(vname, 'jump count', jumps.length, jumps.slice(0, 10).join(','))
  const target = page.locator('[data-jump$="|bath"]')
  console.log(vname, 'bath cells', await target.count())
  const el = target.nth(2)
  await el.scrollIntoViewIfNeeded()
  const b = await el.boundingBox()
  if (mobile) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
  await page.waitForTimeout(1000)
  const sel = await page.locator('[role="tab"][aria-selected="true"]').textContent()
  const editing = await page.getByText('수정 중').count()
  console.log(`${vname} 점프 후 선택날짜=${sel?.replace(/\s+/g, ' ').trim()} 수정중=${editing}`)
  await page.screenshot({ path: `${OUT}/jump-${vname}.png` })
  console.log(`${vname} errors`, errors.length, errors.slice(0, 2))
  await ctx.close()
}
await browser.close()
server.kill()
