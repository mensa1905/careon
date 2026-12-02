/* 다른 화면 회귀 확인 — 대표 화면 몇 개를 열어 콘솔 오류·가로 넘침만 본다 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const LIVE = process.env.BASE
const server = LIVE ? null : spawn('python3', ['-m', 'http.server', '8138', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8138/'
const tag = LIVE ? 'live' : 'local'
const MENUS = ['1-1', '1-3', '1-4', '2-1', '2-1-1', '2-3', '2-4', '3-1', '3-2', '3-9', '4-1', '6-4', '8-1', '8-2', '10-11']
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
let bad = 0
for (const [vname, vp] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: vname === 'mobile', hasTouch: vname === 'mobile', deviceScaleFactor: vname === 'mobile' ? 2 : 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  if (await page.getByLabel('아이디', { exact: true }).count()) {
    await page.getByLabel('아이디', { exact: true }).fill('staff02')
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(900)
  }
  for (const no of MENUS) {
    if (vname === 'mobile') {
      const backdrop = page.locator('div.fixed.inset-0.z-50').first()
      if (await backdrop.count()) {
        await backdrop.click({ position: { x: 370, y: 500 } }).catch(() => {})
        await page.waitForTimeout(250)
      }
      await page.locator('button[title="메뉴 열기"]:visible').first().click()
      await page.waitForTimeout(300)
    }
    await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
    await page.waitForTimeout(250)
    const btn = page.locator(`nav:visible button[title^="${no} "]`).first()
    if (!(await btn.count())) { console.log(`SKIP ${vname} ${no}`); continue }
    await btn.click()
    await page.waitForTimeout(700)
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const h1 = await page.locator('h1').first().textContent().catch(() => '')
    const ok = over <= 1 && errors.length === 0
    if (!ok) bad++
    console.log(`${ok ? 'PASS' : 'FAIL'} [${tag}] ${vname} ${no} ${h1?.trim().slice(0, 20)} 넘침=${over} 오류=${errors.length}`)
  }
  await ctx.close()
}
await browser.close()
if (server) server.kill()
console.log(bad ? `${bad} 문제` : '모두 통과')
