/* 8-2·8-4 근무·휴게시간 기준(주간 09:00~18:00 / 조리원 07:00~16:00 / 퐁당당 17h 인정) 검증
 *  · 로컬 빌드(docs)에서 기본 더미·화면 표시·계산을 확인한다.
 *  · BASE=https://mensa1905.github.io/areumdaun-care/ 로 라이브도 같은 확인을 한다.
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const OUT = '/workspace/work/areumdaun-care/screenshots/shift-hours'
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', '8126', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8126/'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

const results = []
const ok = (name, cond, extra = '') => {
  results.push(!!cond)
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: false })
const tag = LIVE ? 'live' : 'local'

async function goMenu(no, label) {
  await page.locator('input[placeholder*="메뉴 검색"]').first().fill(no)
  await page.waitForTimeout(400)
  await page.locator(`nav button[title^="${no} "]`).filter({ hasText: label }).first().click()
  await page.waitForTimeout(900)
}

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(1000)

/* ── ① 8-2 근무일정표 ─────────────────────────────── */
await goMenu('8-2', '근무일정표')
const store = await page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v20')))
ok('저장본 v20', store?.v === 20, `v=${store?.v}`)
ok('퐁당당 직원 메모에 인정 17h', (store?.staff ?? []).filter((s) => s.workType === '퐁당당').every((s) => s.memo.includes('17시간')), store?.staff?.find((s) => s.id === '직4')?.memo?.slice(0, 40))
ok('조리원 메모 07:00~16:00', (store?.staff?.find((s) => s.id === '직7')?.memo ?? '').includes('07:00~16:00'))
ok('범례 24시간 근무(당직 · 17h)', (await page.getByText('24시간 근무(당직 · 17h)').count()) > 0)
ok('푸터 공단인정 ◉ 17h', (await page.getByText('◉ 17h(체류 24h − 휴게 7h)').count()) > 0)
ok('직원 근무기준 안내', (await page.getByText('조리원 주간은 07:00~16:00(휴게 1h, 인정 8h)').count()) > 0)
await shot(`${tag}-82-calendar`)

/* 직원별 보기 — 12월 공단인정시간 */
await page.getByRole('button', { name: '직원별 보기' }).first().click()
await page.waitForTimeout(700)
const staffHours = async (name) => {
  const row = page.locator('table tbody tr', { hasText: name }).first()
  const tds = row.locator('td')
  const n = await tds.count()
  return (await tds.nth(n - 1).textContent())?.trim() ?? ''
}
const h2 = await staffHours('요양보호사2')
const h3 = await staffHours('요양보호사3')
const h4 = await staffHours('요양보호사4')
const h1 = await staffHours('요양보호사1')
const hc = await staffHours('조리원1')
ok('요양보호사2 12월 170h', h2.startsWith('170h'), h2)
ok('요양보호사3 12월 170h', h3.startsWith('170h'), h3)
ok('요양보호사4 12월 187h', h4.startsWith('187h'), h4)
ok('요양보호사1 12월 176h(22일×8h, 25일 휴가)', h1.startsWith('176h'), h1)
ok('조리원1 12월 176h(22일×8h)', hc.startsWith('176h'), hc)
await shot(`${tag}-82-staff`)

/* 달력 → 날짜 상세(12/3: 요양보호사2 당직) */
await page.getByRole('button', { name: '달력으로 보기' }).first().click()
await page.waitForTimeout(600)
await page.locator('button[title="12월 3일 근무 자세히 보기"]').first().click()
await page.waitForTimeout(700)
const modal = page.locator('div.fixed.inset-0.z-50').last()
ok('날짜 상세 열림', ((await modal.textContent()) ?? '').includes('12월 3일 (목) 근무'))
const modalText = ((await modal.textContent()) ?? '').replace(/\s+/g, ' ')
ok('날짜 상세 — 요양보호사2 09:00~익일 09:00', modalText.includes('09:00~익일 09:00'))
ok('날짜 상세 — 요양보호사2 인정 17h', /요양보호사2[\s\S]{0,160}?17h/.test(modalText))
ok('날짜 상세 — 조리원1 07:00~16:00', modalText.includes('07:00~16:00'))
await shot(`${tag}-82-daydetail`)
await page.locator('div.fixed.inset-0.z-50').last().getByRole('button', { name: '닫기' }).first().click()
await page.waitForTimeout(400)

/* ── ② 8-4 출퇴근 및 근무관리 ────────────────────── */
await goMenu('8-4', '출퇴근')
ok('8-4 안내줄 조리원 07:00–16:00', (await page.getByText('조리원 07:00–16:00(휴게 1h)').count()) > 0)
ok('8-4 열 머리 실근무(인정)', (await page.getByText('실근무(인정)').count()) > 0)

/* 조리원1 — 계획 시각 07:00~16:00 */
const monthlyRow = (idx) => page.locator('table').first().locator('tbody tr').nth(idx)
await monthlyRow(6).click()
await page.waitForTimeout(700)
const planTitleOf = async (rowIdx) => {
  const cells = page.locator('table').last().locator('tbody tr')
  return (await cells.nth(rowIdx).locator('td').nth(1).getAttribute('title')) ?? ''
}
const titles = []
for (const i of [0, 1, 2, 3, 4, 5, 6]) titles.push(await planTitleOf(i))
const cookTitle = titles.find((t) => t?.includes('07:00')) ?? ''
ok('8-4 조리원 계획 07:00~16:00 · 휴게 1h · 인정 8h', cookTitle.includes('07:00~16:00') && cookTitle.includes('휴게 1h') && cookTitle.includes('인정 8h'), cookTitle)
const cookPlanCell = await monthlyRow(6).locator('td').nth(1).textContent()
ok('8-4 조리원 월 계획 176h', (cookPlanCell ?? '').includes('176h'), (cookPlanCell ?? '').trim())
await shot(`${tag}-84-cook`)

/* 요양보호사2 — ◉ 계획 17h · 휴게 7h */
await monthlyRow(3).click()
await page.waitForTimeout(700)
const pongTitles = []
for (const i of [0, 1, 2, 3, 4, 5, 6]) pongTitles.push(await planTitleOf(i))
const pongTitle = pongTitles.find((t) => t?.includes('익일')) ?? ''
ok('8-4 퐁당당 계획 09:00~익일 09:00 · 휴게 7h · 인정 17h', pongTitle.includes('09:00~익일 09:00') && pongTitle.includes('휴게 7h(주간 6h·야간 1h)') && pongTitle.includes('인정 17h'), pongTitle)
const pongPlanCell = await monthlyRow(3).locator('td').nth(1).textContent()
ok('8-4 퐁당당 월 계획 170h', (pongPlanCell ?? '').includes('170h'), (pongPlanCell ?? '').trim())
const pongWorkedCell = await monthlyRow(3).locator('td').nth(3).textContent()
await shot(`${tag}-84-pongdang`)

/* 지난달(11월) — 실제 기록에서 체류 24h · 휴게 7h · 인정 17h */
await page.locator('button:has(svg.rotate-180)').first().click()
await page.waitForTimeout(800)
await monthlyRow(3).click()
await page.waitForTimeout(700)
const dayRows = page.locator('table').last().locator('tbody tr')
const cnt = await dayRows.count()
let found = ''
for (let i = 0; i < cnt; i++) {
  const t = ((await dayRows.nth(i).textContent()) ?? '').replace(/\s+/g, ' ')
  if (t.includes('◉')) { found = t; break }
}
ok('11월 일별 상세 체류 24h · 휴게 7h · 인정 17h', found.includes('24h') && found.includes('7h') && found.includes('17h'), found)
await shot(`${tag}-84-nov-detail`)

ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(`\n${results.filter(Boolean).length}/${results.length} PASS · errors=${errors.length}`)
await browser.close()
if (server) server.kill()
