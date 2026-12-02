/* 8-1 근무시간 기준 칸·6-4 근무 현황 인정시간 표시 확인 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const LIVE = process.env.BASE
const server = LIVE ? null : spawn('python3', ['-m', 'http.server', '8131', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8131/'
const tag = LIVE ? 'live' : 'local'
const OUT = '/workspace/work/areumdaun-care/screenshots/shift-hours'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 980 } })).newPage()
const errs = []
page.on('pageerror', (e) => errs.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
const ok = (n, c, x = '') => console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(1000)
const go = async (no, label) => {
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
  await page.waitForTimeout(400)
  await page.locator(`nav button[title^="${no} "]:visible`).filter({ hasText: label }).first().click()
  await page.waitForTimeout(900)
}
await go('8-1', '직원')
/* 조리원1 선택 */
await page.locator('button', { hasText: '조리원1' }).first().click()
await page.waitForTimeout(600)
const t81 = ((await page.locator('body').innerText()) ?? '').replace(/\s+/g, ' ')
ok('8-1 조리원 근무시간 기준 07:00~16:00', t81.includes('07:00~16:00') && t81.includes('인정 8h'))
await page.screenshot({ path: `${OUT}/${tag}-81-cook-hours.png` })
/* 요양보호사2 */
await page.locator('button', { hasText: '요양보호사2' }).first().click()
await page.waitForTimeout(600)
const t82 = ((await page.locator('body').innerText()) ?? '').replace(/\s+/g, ' ')
ok('8-1 퐁당당 근무시간 기준 17h', t82.includes('휴게 7h(주간 6h·야간 1h) · 인정 17h'))
await page.screenshot({ path: `${OUT}/${tag}-81-pong-hours.png` })
/* 6-4 */
await go('6-4', '시설운영')
const t64 = ((await page.locator('body').innerText()) ?? '').replace(/\s+/g, ' ')
ok('6-4 근무 현황에 인정 시간', t64.includes('인정 17h') || t64.includes('인정 8h'))
await page.screenshot({ path: `${OUT}/${tag}-64-work.png` })
ok('콘솔 오류 0건', errs.length === 0, errs.slice(0, 2).join(' | '))
await browser.close()
if (server) server.kill()
