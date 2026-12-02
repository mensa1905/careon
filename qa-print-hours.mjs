import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const LIVE = process.env.BASE
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', '8129', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? BASE
const tag = LIVE ? 'live' : 'local'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage()
const errs = []
page.on('pageerror', (e) => errs.push(e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(800)
await page.locator('input[placeholder*="메뉴 검색"]').first().fill('8-2')
await page.waitForTimeout(400)
await page.locator('nav button[title^="8-2 "]').first().click()
await page.waitForTimeout(900)
await page.getByRole('button', { name: '월간 출력' }).first().click()
await page.waitForTimeout(1200)
const body = (await page.locator('.print-layer').innerText()) ?? ''
console.log('print title', body.includes('근 무 편 성 표'))
console.log('17h legend', body.includes('인정 17h'))
console.log('170시간', body.includes('170시간'), '187시간', body.includes('187시간'))
console.log('조리원 안내', body.includes('조리원 주간은 07:00~16:00'))
console.log('errors', errs)
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(500)
await page.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/shift-hours/${tag}-82-print.png` })
await browser.close()
if (server) server.kill()
