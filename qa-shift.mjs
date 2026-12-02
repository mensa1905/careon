import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
const server = spawn('python3', ['-m', 'http.server', '8123', '--bind', '127.0.0.1', '--directory', '/workspace/work/ar82/docs'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 1200))
const BASE = process.env.BASE || 'http://127.0.0.1:8123/'
const OUT = '/workspace/work/ar82/screenshots'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 980 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.addInitScript(() => localStorage.clear())
const resp = await page.goto(BASE, { waitUntil: 'networkidle' })
console.log('HTTP', resp.status())
await page.waitForTimeout(1200)
const go = async (no) => {
  await page.getByPlaceholder(/메뉴 검색/).fill(no)
  await page.waitForTimeout(300)
  await page.locator('nav button').filter({ hasText: new RegExp('^' + no.replace(/\./g, '\\.')) }).first().click()
  await page.waitForTimeout(800)
}
const ov = async (label) => {
  const r = await page.evaluate(() => ({ d: document.documentElement.scrollWidth, w: innerWidth }))
  console.log(`${r.d > r.w + 1 ? 'OVERFLOW' : 'ok'} ${label} ${r.d}/${r.w}`)
}
const activeTab = async () => {
  const cal = await page.getByRole('button', { name: '달력으로 보기' }).first().getAttribute('class')
  const st = await page.getByRole('button', { name: '직원별 보기' }).first().getAttribute('class')
  return `${cal?.includes('tab-active') ? 'CAL' : ''}${st?.includes('tab-active') ? 'STAFF' : ''}`
}
const dayCell = (d) => page.locator('td', { has: page.locator(`button[title="11월 ${d}일 근무 자세히 보기"]`) })
const cellChip = (d, staff) => dayCell(d).locator(`button[title^="${staff} · "]`)

await go('8-2')
console.log('heading', (await page.locator('h1').first().textContent())?.trim())
console.log('default view', await activeTab())
console.log('calendar day cells', await page.locator('table tbody td button[title*="일 근무 자세히 보기"]').count())
console.log('chips', await page.locator('table tbody td button[title*="누르면"]').count())
console.log('summary', (await page.locator('text=총 공단인정').first().locator('..').textContent())?.replace(/\s+/g, ' ').trim())
const body = await page.evaluate(() => document.body.innerText)
console.log('leak check 14157000167', body.includes('14157000167'), 'leak 이상훈', body.includes('이상훈'))
await page.screenshot({ path: `${OUT}/82-1-calendar.png` })
await ov('8-2 calendar')

// 조회 모드에서는 칸을 눌러도 값이 바뀌지 않는다
const before = await cellChip(2, '직1').textContent()
await cellChip(2, '직1').click()
await page.waitForTimeout(300)
const afterView = await cellChip(2, '직1').textContent()
console.log('view-mode chip unchanged', before, '->', afterView, before === afterView)
console.log('view-mode chip opens day detail', await page.locator('div.fixed.inset-0.z-50').count())
await page.screenshot({ path: `${OUT}/82-3-view-day-detail.png` })
await page.getByRole('button', { name: /^닫기$/ }).last().click()
await page.waitForTimeout(400)

// 수정 모드 — 달력에서 바로 찍기
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(500)
console.log('edit mode banner', await page.locator('text=수정 중').count())
await page.screenshot({ path: `${OUT}/82-2-calendar-edit.png` })
const c1 = await cellChip(2, '직1').textContent()
await cellChip(2, '직1').click()
await page.waitForTimeout(300)
const c2 = await cellChip(2, '직1').textContent()
console.log('calendar cycle', c1, '->', c2)

// 날짜 상세 모달
await page.locator('button[title="11월 5일 근무 자세히 보기"]').first().click()
await page.waitForTimeout(500)
console.log('day modal', (await page.locator('div.fixed.inset-0.z-50').last().innerText()).replace(/\s+/g,' ').slice(0, 120))
await page.screenshot({ path: `${OUT}/82-4-day-detail.png` })
// 모달에서 직2 를 주간(○)으로 지정
const row = page.locator('tbody tr', { hasText: '직2' }).last()
await row.locator('button[title="주간"]').click()
await page.waitForTimeout(300)
await page.screenshot({ path: `${OUT}/82-5-day-detail-picked.png` })
await page.getByRole('button', { name: /^확인$/ }).click()
await page.waitForTimeout(400)
console.log('chip on day5 직2(주간) shown', await cellChip(5, '직2').count(), (await cellChip(5, '직2').textContent()))
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(500)

// 직원별 보기 — 같은 데이터인지 확인
await page.getByRole('button', { name: '직원별 보기' }).first().click()
await page.waitForTimeout(500)
console.log('staff view', await activeTab())
const staffRow = page.locator('table tbody tr', { hasText: '직2' }).first()
const cells = staffRow.locator('td button')
console.log('직2 day5 cell', (await cells.nth(5).textContent())?.trim())
await page.screenshot({ path: `${OUT}/82-6-staff.png` })
await ov('8-2 staff')

// 직원별 보기에서 수정 → 달력 반영
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(400)
await cells.nth(5).click()
await page.waitForTimeout(300)
const after = (await cells.nth(5).textContent())?.trim()
console.log('staff cycle day5 직2 ->', after, 'expected ●')
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: '달력으로 보기' }).first().click()
await page.waitForTimeout(400)
console.log('calendar reflects staff edit (직2 day5)', await cellChip(5, '직2').count(), (await cellChip(5, '직2').textContent()))
await page.screenshot({ path: `${OUT}/82-7-calendar-after-staff-edit.png` })

// 인쇄 레이어
await page.getByRole('button', { name: /월간 출력/ }).first().click()
await page.waitForTimeout(600)
const printTxt = await page.evaluate(() => document.querySelector('.print-layer')?.textContent ?? '')
console.log('print calendar has title', printTxt.includes('근 무 편 성 표'), 'legend', printTxt.includes('야간(17:00~09:00'), 'table', printTxt.includes('공단인정시간'))
await page.evaluate(() => document.querySelector('.print-layer')?.scrollIntoView())
await page.waitForTimeout(200)

// 직원별 보기 인쇄
await page.getByRole('button', { name: '직원별 보기' }).first().click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: /월간 출력/ }).first().click()
await page.waitForTimeout(600)
const printTxt2 = await page.evaluate(() => document.querySelector('.print-layer')?.textContent ?? '')
console.log('print staff grid', printTxt2.includes('연번'), printTxt2.includes('근무형태'), printTxt2.includes('판정'))

// 모바일 폭
await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(500)
await page.screenshot({ path: `${OUT}/82-8-mobile-calendar.png` })
const mobile = await page.evaluate(() => {
  const c = document.querySelector('.overflow-x-auto')
  return { doc: document.documentElement.scrollWidth, win: innerWidth, inner: c ? c.scrollWidth : 0 }
})
console.log('mobile', JSON.stringify(mobile))
await page.getByRole('button', { name: '달력으로 보기' }).first().click()
await page.waitForTimeout(400)
await page.screenshot({ path: `${OUT}/82-9-mobile-calendar2.png` })

console.log('console errors', errors.length, errors.slice(0, 4))
await browser.close()
server.kill()
