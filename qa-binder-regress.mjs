import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

/* 개인 편철 추가·대분류 이름 변경 뒤 회귀 확인 — 주요 화면이 그대로 열리고 오류가 없는지 */
const BASE = process.env.BASE ?? 'https://mensa1905.github.io/areumdaun-care/'
const OUT = '/workspace/work/areumdaun-care/screenshots/binder'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
await page.getByText('직원 목록에서 선택 (시제품용)').first().click()
await page.waitForTimeout(300)
await page.locator('button', { hasText: /김병조/ }).first().click()
await page.waitForTimeout(900)

const screens = [
  ['1-0', '수급자 개인 편철'],
  ['1-1', '수급자 정보관리'],
  ['1-3', '기초평가'],
  ['1-3-1', '급여제공계획'],
  ['1-3-2', '급여제공결과평가'],
  ['1-4', '상담일지'],
  ['1-5', '외출'],
  ['1-6', '가정통신문'],
  ['1-7', '연간'],
  ['2-1', '요양급여제공'],
  ['3-1', '간호급여'],
  ['4-1', '물리'],
  ['5-1', '프로그램'],
  ['6-1', '주간식단표'],
  ['8-11', '권한'],
  ['10-10', '평가항목'],
  ['10-11', '평가 매뉴얼'],
]

const rows = []
for (const [no, expect] of screens) {
  await page.keyboard.press('Escape').catch(() => {})
  const input = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await input.fill(no)
  await page.waitForTimeout(300)
  const btn = page.locator('nav button:visible').filter({ hasText: new RegExp(`^${no.replace(/-/g, '\\-')}`) }).first()
  if (!(await btn.count())) { rows.push({ no, ok: false, why: 'menu not found' }); continue }
  await btn.click()
  await page.waitForTimeout(700)
  const h1 = (await page.locator('main h1').first().innerText()).trim()
  const len = (await page.locator('main').innerText()).length
  rows.push({ no, h1, ok: h1.includes(expect) || len > 300, len })
}

/* 8-11 권한 설정에 새 문서 행이 있는지 */
await page.locator('aside input[placeholder*="메뉴 검색"]:visible').first().fill('8-11')
await page.waitForTimeout(300)
await page.locator('nav button:visible').filter({ hasText: /8-11/ }).first().click()
await page.waitForTimeout(800)
const permHasBinder = (await page.locator('main').innerText()).includes('수급자 개인 편철')
await page.screenshot({ path: `${OUT}/15-desktop-1440-perm-binder.png` })

/* 1-1 상단 [개인 편철 열기] 버튼 */
await page.locator('aside input[placeholder*="메뉴 검색"]:visible').first().fill('1-1')
await page.waitForTimeout(300)
await page.locator('nav button:visible').filter({ hasText: /^1-1\b/ }).first().click()
await page.waitForTimeout(700)
const basicBinderBtn = await page.locator('main button', { hasText: /개인 편철 열기/ }).count()
await page.screenshot({ path: `${OUT}/16-desktop-1440-basic-entry.png` })

console.log(JSON.stringify({ rows, permHasBinder, basicBinderBtn, errors: errors.slice(0, 5) }, null, 1))
await browser.close()
