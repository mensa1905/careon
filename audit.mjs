import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE || 'http://127.0.0.1:8099/'
const W = Number(process.env.W || 1366)
const H = Number(process.env.H || 768)
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text())
})
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)

const screens = [
  ['home', '일일 현황판'],
  ['1-1', '1-1 수급자 정보관리'],
  ['1-2', '1-2 전체 기초평가 현황'],
  ['1-3', '1-3 기초평가 관리'],
  ['1-3-1', '급여제공계획'],
  ['1-3-2', '급여제공결과평가'],
  ['1-4', '1-4 상담일지'],
  ['2-1', '2-1 요양급여제공 기록'],
  ['2-2', '2-2 집중배설관찰'],
  ['2-3', '2-3 목욕일정'],
  ['3-1', '3-1 간호급여 제공기록'],
  ['4-1', '4-1 물리'],
  ['4-2', '4-2 물리'],
  ['5-1', '5-1 프로그램 제공기록'],
  ['5-2', '5-2 프로그램 일정관리'],
  ['6-1', '6-1 주간식단표'],
  ['6-2', '6-2 일일점검'],
  ['6-3', '6-3 정기점검'],
  ['6-4', '6-4 시설운영일지'],
  ['8-1', '8-1 직원 정보관리'],
  ['8-2', '8-2 근무일정표'],
  ['8-3', '8-3 '],
  ['8-4', '8-4 '],
  ['8-5', '8-5 '],
  ['8-6', '8-6 교육일지'],
  ['8-7', '8-7 '],
  ['8-8', '8-8 '],
  ['8-9', '8-9 '],
  ['10-4', '10-4 '],
  ['10-7', '10-7 '],
  ['10-10', '10-10 평가항목'],
  ['10-11', '10-11 평가 준비'],
]

async function searchOpen(term) {
  // close any open modal
  await page.keyboard.press('Escape').catch(() => {})
  const input = page.getByPlaceholder(/메뉴 검색/)
  await input.fill('')
  await input.fill(term)
  await page.waitForTimeout(250)
  const btn = page.locator('nav button').filter({ hasText: new RegExp('^' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first()
  if ((await btn.count()) === 0) return false
  await btn.click()
  await page.waitForTimeout(450)
  return true
}

const rows = []
for (const [no, term] of screens) {
  let ok = true
  if (no === 'home') {
    await page.getByRole('button', { name: /일일 현황판/ }).first().click()
    await page.waitForTimeout(450)
  } else {
    ok = await searchOpen(no)
  }
  if (!ok) {
    rows.push({ no, ok: false, reason: 'menu not found' })
    continue
  }
  const info = await page.evaluate(() => {
    const main = document.querySelector('main')
    const h1 = document.querySelector('main h1')?.textContent?.trim() ?? ''
    const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth
    const mainOverflow = main ? main.scrollWidth - main.clientWidth : -1
    const btns = [...document.querySelectorAll('main button')]
    const emptyBtns = btns.filter((b) => !b.textContent.trim() && !b.querySelector('svg') && !b.getAttribute('aria-label') && !b.title).length
    return { h1, docOverflow, mainOverflow, btns: btns.length, emptyBtns }
  })
  await page.screenshot({ path: `/workspace/work/areumdaun-care/shots/a-${no.replace(/\./g, '_')}.png` })
  rows.push({ no, ok: true, ...info })
}
for (const r of rows) console.log(JSON.stringify(r))
console.log('ERRORS', JSON.stringify(errors))
await browser.close()
