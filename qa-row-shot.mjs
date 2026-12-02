import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const LIVE = process.env.BASE
const server = LIVE ? null : spawn('python3', ['-m', 'http.server', '8135', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8135/'
const OUT = '/workspace/work/areumdaun-care/screenshots/inline'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await ctx.newPage()
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
if (await page.getByText('휴대폰 번호로 로그인').count()) {
  await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
  await page.getByRole('button', { name: '로그인' }).click()
  await page.waitForTimeout(900)
}
const go = async (no) => {
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
  await page.waitForTimeout(350)
  await page.locator(`nav button[title^="${no} "]:visible`).first().click()
  await page.waitForTimeout(900)
}
await go('2-1')
const meal = page.locator('table.care-matrix tbody tr').filter({ hasText: '식사 종류' }).first()
await meal.scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
await meal.screenshot({ path: `${OUT}/row-2-1-meal.png` })
const walk = page.locator('table.care-matrix tbody tr').filter({ hasText: '산책(외출) 동행' }).first()
await walk.screenshot({ path: `${OUT}/row-2-1-walk.png` })
/* 식사 줄의 실제 버튼 배치 값 */
const info = await meal.evaluate((tr) => {
  const tds = [...tr.querySelectorAll('td.c-day')].slice(0, 2)
  return tds.map((td) => {
    const groups = [...td.querySelectorAll('[role=radiogroup]')].map((g) => ({
      label: g.getAttribute('aria-label'),
      h: Math.round(g.getBoundingClientRect().height),
      w: Math.round(g.getBoundingClientRect().width),
      rows: new Set([...g.children].map((b) => Math.round(b.getBoundingClientRect().top))).size,
    }))
    return { h: Math.round(td.getBoundingClientRect().height), w: Math.round(td.getBoundingClientRect().width), groups }
  })
})
console.log(JSON.stringify(info, null, 1))
const err = await page.locator('button[role=radio]').first().evaluate((b) => {
  const s = getComputedStyle(b)
  return { h: Math.round(b.getBoundingClientRect().height), font: s.fontSize }
})
console.log('chip', JSON.stringify(err))
await go('3-1')
const wound = page.locator('table.nurse-matrix tbody tr').filter({ hasText: '외상 처치 방법' }).first()
await wound.scrollIntoViewIfNeeded()
await wound.screenshot({ path: `${OUT}/row-3-1-wound.png` })
await browser.close()
if (server) server.kill()
