import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const server = spawn('python3', ['-m', 'http.server', '8097', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1366, height: 940 } })
await page.addInitScript(() => { window.print = () => {} })
await page.goto('http://127.0.0.1:8097/', { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
const open = async (q) => {
  const s = page.locator('input[placeholder*="메뉴 검색"]:visible')
  await s.first().fill(q)
  await page.waitForTimeout(200)
  await page.locator('nav button:visible').filter({ hasText: new RegExp('^' + q.replace(/-/g, '\\-')) }).first().click()
  await page.waitForTimeout(400)
}

await open('1-5'); await page.screenshot({ path: 'screenshots/24-outing.png' })
await open('2-1-2'); await page.screenshot({ path: 'screenshots/25-vital.png' })
await open('3-2'); await page.screenshot({ path: 'screenshots/26-pressure.png' })
await open('6-3'); await page.screenshot({ path: 'screenshots/27-checklist63.png' })
await open('7-10'); await page.screenshot({ path: 'screenshots/28-calc.png' })

// print previews
const printShot = async (name, fn) => {
  await fn()
  await page.waitForTimeout(500)
  await page.emulateMedia({ media: 'print' })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `screenshots/${name}.png`, fullPage: true })
  await page.emulateMedia({ media: 'screen' })
}
await open('1-1')
await page.getByRole('button', { name: /^표준약관/ }).click()
await page.waitForTimeout(300)
await printShot('30-print-contract', async () => page.getByRole('button', { name: /^출력/ }).first().click())
await open('8-5')
await printShot('31-print-minutes', async () => page.getByRole('button', { name: /3단 공문/ }).first().click())
await open('6-2')
await printShot('32-print-check', async () => page.getByRole('button', { name: /점검표 출력/ }).first().click())
await open('2-1-2')
await printShot('33-print-vital', async () => page.getByRole('button', { name: /바이탈 측정표/ }).first().click())

await browser.close(); server.kill(); process.exit(0)
