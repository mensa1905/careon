/* 8-2 퐁당당 순환 = 24시간 근무(◉) 1일 → 휴무(―) 2일(48시간 휴무) 검증
 *  · 로컬 빌드(docs) 에서 기본 더미·마이그레이션·화면 표시를 확인한다.
 *  · BASE=https://mensa1905.github.io/areumdaun-care/ 로 라이브도 같은 확인을 한다.
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'

const LIVE = process.env.BASE
const OUT = '/workspace/work/areumdaun-care/screenshots/pongdang'
const server = LIVE
  ? null
  : spawn('python3', ['-m', 'http.server', '8124', '--bind', '127.0.0.1', '--directory', '/workspace/work/areumdaun-care/docs'], { stdio: 'ignore' })
if (server) await new Promise((r) => setTimeout(r, 1200))
const BASE = LIVE ?? 'http://127.0.0.1:8124/'

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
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

async function goMenu(no, label) {
  await page.locator('input[placeholder*="메뉴 검색"]').first().fill(no)
  await page.waitForTimeout(400)
  await page.locator(`nav button[title^="${no} "]`).filter({ hasText: label }).first().click()
  await page.waitForTimeout(900)
}
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v19')))
const dec = (y, m) => {
  const last = new Date(y, m, 0).getDate()
  return Array.from({ length: last }, (_, i) => `${y}-${String(m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`)
}

/* ── ① 기본 더미(localStorage 비움) ───────────────────────── */
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.clear())
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
await page.getByRole('button', { name: '로그인' }).click()
await page.waitForTimeout(900)
await goMenu('8-2', '근무일정표')

const labels = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v19'))
  return { v: s.v, staff: s.staff.map((x) => `${x.name}/${x.workType}`) }
})
ok('저장본 v19', labels.v === 19, `v=${labels.v}`)
ok('직원 7명 근무형태', labels.staff.length === 7 && labels.staff.includes('요양보호사2/퐁당당'), labels.staff.join(', '))
ok('범례 24시간 근무 표시', (await page.getByText('24시간 근무(당직)').count()) > 0)

/* 12월 달력 — 요양보호사2·3·4 칩 */
const days = dec(2026, 12)
const readChips = async (name) =>
  page.evaluate((n) => {
    const out = {}
    document.querySelectorAll('button[title]').forEach((b) => {
      const t = b.title
      if (!t.startsWith(n + ' · ')) return
      const m = /(\d+)월 (\d+)일 근무 자세히 보기/.test(t)
      const cell = b.closest('td')
      const dayBtn = cell?.querySelector('button[title*="근무 자세히 보기"]')
      const dm = dayBtn?.getAttribute('title')?.match(/(\d+)월 (\d+)일/)
      if (!dm) return
      out[`12-${dm[2].padStart(2, '0')}`] = b.textContent.trim().slice(0, 1)
    })
    return out
  }, name)

let pong = {}
for (const n of ['요양보호사2', '요양보호사3', '요양보호사4']) pong[n] = await readChips(n)
const symOf = (n, d) => pong[n]?.[`12-${String(d).padStart(2, '0')}`]

const perStaff = {}
for (const n of Object.keys(pong)) {
  const vals = days.map((_, i) => symOf(n, i + 1) ?? '―')
  const work = vals.filter((v) => v === '◉').length
  const off = vals.filter((v) => v === '―').length
  // 연속 휴무 2일(48시간) 구조인지: 근무일 사이 간격이 정확히 3일
  const workIdx = vals.map((v, i) => (v === '◉' ? i : -1)).filter((i) => i >= 0)
  const gaps = workIdx.slice(1).map((v, i) => v - workIdx[i])
  perStaff[n] = { work, off, gaps: [...new Set(gaps)], first: vals[0], val: vals.join('') }
  ok(`${n} 12월 ${work}일 근무 · ${off}일 휴무 · 간격 ${[...new Set(gaps)].join('/')}`, work >= 10 && off >= 20 && gaps.every((g) => g === 3), perStaff[n].val)
}

/* 매일 정확히 한 명만 24시간 근무인지 */
const exactlyOne = days.every((_, i) => ['요양보호사2', '요양보호사3', '요양보호사4'].filter((n) => symOf(n, i + 1) === '◉').length === 1)
ok('12월 매일 퐁당당 1명이 24시간 근무', exactlyOne)

/* 11월(지난달)도 같은 규칙인지 */
const chevrons = page.locator('button.grid.h-7.w-7')
await chevrons.nth(0).click()
await page.waitForTimeout(800)
const monthLabel = await page.locator('span.num').first().textContent()
const novChips = await page.evaluate(() => {
  const out = {}
  document.querySelectorAll('button[title]').forEach((b) => {
    const t = b.title
    if (!t.startsWith('요양보호사')) return
    const dm = b.closest('td')?.querySelector('button[title*="근무 자세히 보기"]')?.getAttribute('title')?.match(/(\d+)월 (\d+)일/)
    if (!dm) return
    out[dm[2].padStart(2, '0')] = out[dm[2].padStart(2, '0')] ?? 0
    if (b.textContent.trim().startsWith('◉')) out[dm[2].padStart(2, '0')] += 1
  })
  return out
})
const novDays = Object.keys(novChips).length
ok(`11월 달력 이동(${monthLabel?.trim()}) · 매일 퐁당당 1명 근무`, novDays >= 28 && Object.values(novChips).every((v) => v === 1), `${novDays}일 확인`)

/* 다시 12월로 */
await chevrons.nth(1).click()
await page.waitForTimeout(800)

/* 12월 요양보호사1·조리원1 주간 근무 */
const decState = await state()
const oCount = days.filter((d) => decState.shifts['직3'][d] === '○').length
const cook = days.filter((d) => decState.shifts['직7'][d] === '○').length
ok('요양보호사1 12월 주간(○)', oCount === 22, `○ ${oCount}일`)
ok('조리원1 12월 주간(○)', cook === 22, `○ ${cook}일`)
ok('요양보호사2 12월 공단인정시간 24h 기준', 24 * days.filter((d) => decState.shifts['직4'][d] === '◉').length >= 200, `${days.filter((d) => decState.shifts['직4'][d] === '◉').length}일 × 24h = ${24 * days.filter((d) => decState.shifts['직4'][d] === '◉').length}h`)

/* 일괄등록 패턴 문구 */
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: /일괄등록/ }).first().click()
await page.waitForTimeout(500)
ok('일괄등록에 퐁당당 3일 순환(24시간 근무→휴무→휴무) 있음', (await page.getByText('퐁당당 3일 순환 (24시간 근무 → 휴무 → 휴무)').count()) > 0)
await shot('01-apply-pattern')
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
await page.locator('button:visible').filter({ hasText: /^취소$/ }).first().click()
await page.waitForTimeout(600)

await shot('02-8-2-december')
/* 직원별 보기 — 공단인정시간이 24시간 기준으로 합계되는지 */
await page.getByRole('button', { name: '직원별 보기' }).first().click()
await page.waitForTimeout(700)
const rowHours = await page.locator('table tbody tr', { hasText: '요양보호사2' }).first().locator('td').last().textContent()
const work2 = days.filter((d) => decState.shifts['직4'][d] === '◉').length
ok('직원별 보기 공단인정시간 = 근무일수×24h', (rowHours ?? '').includes(`${work2 * 24}h`), `화면 ${rowHours?.trim()} / 계산 ${work2 * 24}h`)
await shot('03-8-2-staff-view')

/* ── ② v18 저장본 마이그레이션 (기본 더미 → 새 패턴 / 편집본은 보존) ── */
const legacy = (idx, day) => {
  const phase = (day - 1) % 3
  return phase === idx ? '●' : phase === (idx + 2) % 3 ? '◐' : '―'
}
async function seedV18(editedStaff) {
  await page.evaluate(
    ({ editedStaff }) => {
      const cur = JSON.parse(localStorage.getItem('areumdaun-care-v19'))
      const shifts = JSON.parse(JSON.stringify(cur.shifts))
      const ids = { 직4: 0, 직5: 1, 직6: 2 }
      const legacy = (idx, day) => {
        const phase = (day - 1) % 3
        return phase === idx ? '●' : phase === (idx + 2) % 3 ? '◐' : '―'
      }
      Object.entries(ids).forEach(([id, idx]) => {
        const map = {}
        ;[11, 12].forEach((m) => {
          const last = new Date(2026, m, 0).getDate()
          for (let d = 1; d <= last; d++) map[`2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`] = legacy(idx, d)
        })
        if (id === editedStaff) map['2026-12-05'] = '○' // 현장에서 한 칸 고친 흔적
        shifts[id] = map
      })
      localStorage.removeItem('areumdaun-care-v19')
      localStorage.setItem('areumdaun-care-v18', JSON.stringify({ ...cur, v: 18, shifts }))
    },
    { editedStaff },
  )
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  if (await page.getByText('휴대폰 번호로 로그인').count()) {
    await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await page.getByRole('button', { name: '로그인' }).click()
    await page.waitForTimeout(800)
  }
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v19')))
  return s
}

let m = await seedV18(null)
const migWork = (id) => ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((d) => m.shifts[id][d]).join('')
ok('v18→v19: 손대지 않은 기본 더미가 ◉/―/― 로 전환', !migWork('직4').includes('●') && !migWork('직4').includes('◐') && migWork('직4').split('◉').length === 2, `직4 ${migWork('직4')} · 직5 ${migWork('직5')} · 직6 ${migWork('직6')}`)
ok('v18→v19: 저장본 v19로 올라감', (await page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v19')).v)) === 19)

m = await seedV18('직5')
ok('v18→v19: 현장에서 고친 직원(요양보호사3)의 근무표는 보존', m.shifts['직5']['2026-12-05'] === '○' && migWork('직5').includes('●'), `직5 12/5=${m.shifts['직5']['2026-12-05']}`)
ok('v18→v19: 나머지 기본 더미는 새 패턴', !migWork('직4').includes('●'))

ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(`\n${results.filter(Boolean).length}/${results.length} PASS · 스크린샷 ${OUT}`)
if (server) server.kill()
await browser.close()
