import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { spawn } from 'node:child_process'
import fs from 'node:fs'

const PORT = 8181
const ROOT = '/workspace/work/areumdaun-care/tmp/qa1000'
fs.mkdirSync(ROOT, { recursive: true })
try { fs.unlinkSync(`${ROOT}/careon`) } catch {}
fs.symlinkSync('/workspace/work/areumdaun-care/docs', `${ROOT}/careon`)
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 2000))
const BASE = `http://127.0.0.1:${PORT}/careon/`
const OUT = '/workspace/downloads'
const b = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
let lastPage = null
const marks = []
const fails = []
const errors = []
const ok = (n, c, x = '') => {
  marks.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  if (!c) fails.push(n)
}
function track(p) {
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text())
  })
}

async function loginHqPage(p) {
  await p.locator('input[placeholder="hq_admin"]').fill('hq_admin')
  await p.locator('input[type="password"]').last().fill('0000')
  await p.getByRole('button', { name: '본사 로그인' }).click()
  await p.getByRole('heading', { name: '본사 대시보드' }).waitFor({ timeout: 15000 })
  await p.waitForTimeout(900)
}

try {
  /* ────────────────── 데스크톱 1440 ────────────────── */
  {
    const p = await b.newPage({ viewport: { width: 1440, height: 1000 } })
    lastPage = p
    track(p)
    await p.goto(BASE + '#hq', { waitUntil: 'networkidle' })
    await p.waitForTimeout(800)
    await loginHqPage(p)
    await p.waitForTimeout(900)
    ok('본사 로그인', (await p.getByRole('heading', { name: '본사 대시보드' }).count()) > 0)
    ok('대시보드 이상 기관 알림', (await p.locator('text=이상 기관 우선 알림').count()) > 0)
    ok('대시보드 상태 분포', (await p.locator('text=상태 분포').count()) > 0)

    await p.getByRole('button', { name: /회원사 관리/ }).first().click()
    await p.waitForTimeout(900)
    ok('회원사 관리 열림', (await p.getByRole('heading', { name: '회원사 관리' }).count()) > 0)
    ok('기본 목록 6행', (await p.locator('table.grid-table tbody tr').count()) === 6, String(await p.locator('table.grid-table tbody tr').count()))
    await p.screenshot({ path: `${OUT}/careon-hq-members-6.png` })

    /* 1,000곳 시뮬레이션 켜기 */
    await p.locator('[data-bench-toggle]').click()
    await p.waitForTimeout(700)
    ok('시뮬레이션 켜짐 배지', (await p.locator('text=켜짐 · 가상 1,000곳').count()) > 0)
    ok('전체 1,006곳 표시', (await p.locator('text=1,006').count()) > 0)
    ok('페이지당 20 기본', (await p.locator('table.grid-table tbody tr').count()) === 20, String(await p.locator('table.grid-table tbody tr').count()))

    /* 페이지당 50 */
    await p.getByRole('button', { name: '50', exact: true }).click()
    await p.waitForTimeout(400)
    ok('페이지당 50행', (await p.locator('table.grid-table tbody tr').count()) === 50, String(await p.locator('table.grid-table tbody tr').count()))

    /* 기관기호 검색 */
    const search = p.getByLabel('회원사 검색')
    await search.fill('900-00000-0001')
    await p.waitForTimeout(400)
    ok('기관기호 검색 1곳', (await p.locator('table.grid-table tbody tr').count()) === 1, String(await p.locator('table.grid-table tbody tr').count()))

    /* 기관명 검색 */
    await search.fill('서울 강남')
    await p.waitForTimeout(500)
    const regionRows = await p.locator('table.grid-table tbody tr').count()
    ok('기관명 검색 결과', regionRows > 0 && regionRows <= 50, String(regionRows))

    /* 상태 필터 */
    await search.fill('')
    await p.getByRole('button', { name: /^이용정지/ }).first().click()
    await p.waitForTimeout(400)
    const stopRows = await p.locator('table.grid-table tbody tr').count()
    ok('이용정지 필터', stopRows > 0, `rows=${stopRows}`)
    await p.getByRole('button', { name: /^전체/ }).first().click()
    await p.waitForTimeout(300)

    /* 정렬 */
    await p.locator('th', { hasText: '입소/직원' }).first().click()
    await p.waitForTimeout(300)
    ok('정렬 동작', (await p.locator('table.grid-table tbody tr').count()) === 50)

    /* 일괄 선택 → 상태 변경 */
    await p.getByLabel('이 페이지 전체 선택').check()
    await p.waitForTimeout(200)
    ok('50곳 선택 바', (await p.locator('text=선택 50곳').count()) > 0)
    await p.getByRole('button', { name: /^적용$/ }).click()
    await p.waitForTimeout(600)
    ok('일괄 상태 변경 토스트', (await p.locator('text=곳의 상태를 이용정지').count()) > 0)

    /* 일괄 공지 */
    await p.getByRole('button', { name: /공지 발송/ }).click()
    await p.waitForTimeout(300)
    await p.locator('input[placeholder*="12월 정기 점검"]').fill('1,000곳 시뮬레이션 공지')
    await p.locator('textarea').fill('가상 회원사 50곳에 보내는 일괄 공지입니다.')
    await p.getByRole('button', { name: /곳에 발송/ }).click()
    await p.waitForTimeout(600)
    ok('일괄 공지 발송 토스트', (await p.locator('text=50개 회원사에 배포했습니다').count()) > 0)
    await p.screenshot({ path: `${OUT}/careon-hq-1000-list.png` })

    /* 대시보드 알림 → 필터 이동 */
    await p.getByRole('button', { name: /본사 대시보드/ }).first().click()
    await p.waitForTimeout(700)
    await p.locator('button', { hasText: '구독료 미납' }).first().click()
    await p.waitForTimeout(600)
    ok('알림 → 회원사 필터 이동', (await p.getByRole('heading', { name: '회원사 관리' }).count()) > 0)
    ok('미납 필터 적용', (await p.getByRole('button', { name: /⚠ 미납/ }).count()) > 0)

    /* 정산 */
    await p.getByRole('button', { name: /정산 · 세금계산서/ }).first().click()
    await p.waitForTimeout(700)
    ok('정산 화면 전체 기준 KPI', (await p.getByText(/이번 달 청구 \(대상 [\d,]+곳\)/).count()) > 0)
    await p.screenshot({ path: `${OUT}/careon-hq-1000-billing.png` })

    await p.getByRole('button', { name: /^연체/ }).first().click()
    await p.waitForTimeout(400)
    const overRows = await p.locator('table.grid-table tbody tr').count()
    ok('연체 필터', overRows > 0 && overRows <= 20, String(overRows))

    const dl = p.waitForEvent('download', { timeout: 8000 }).catch(() => null)
    await p.getByRole('button', { name: /CSV/ }).first().click()
    const download = await dl
    if (download) {
      await download.saveAs(`${OUT}/careon-hq-1000-billing.csv`)
      ok('CSV 내려받기', fs.statSync(`${OUT}/careon-hq-1000-billing.csv`).size > 100)
    } else ok('CSV 내려받기', false)

    /* 일괄 세금계산서 */
    await p.getByRole('button', { name: /^전체/ }).first().click()
    await p.waitForTimeout(300)
    const invBtn = p.getByRole('button', { name: /계산서 발행 대기 .* 발행/ }).first()
    ok('일괄 발행 버튼', (await invBtn.count()) > 0)
    await invBtn.click()
    await p.waitForTimeout(400)
    ok('일괄 확인 창', (await p.locator('text=세금계산서 일괄 발행 확인').count()) > 0)
    await p.getByRole('button', { name: /세금계산서 일괄 발행 실행/ }).click()
    await p.waitForTimeout(700)
    ok('일괄 발행 완료 토스트', (await p.locator('text=세금계산서 일괄 발행 —').count()) > 0)

    const doc = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
    ok('데스크톱 가로 넘침 없음', doc.w <= doc.c + 2, `${doc.w}/${doc.c}`)
    await p.screenshot({ path: `${OUT}/careon-hq-1000-billing-after.png` })
    await p.close()
  }

  /* ────────────────── 모바일 390 ────────────────── */
  {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
    track(p)
    await p.goto(BASE + '#hq', { waitUntil: 'networkidle' })
    await p.waitForTimeout(800)
    await loginHqPage(p)
    await p.waitForTimeout(900)
    ok('모바일 본사 진입', (await p.getByRole('heading', { name: '본사 대시보드' }).count()) > 0)
    await p.locator('button[title="본사 메뉴"]').click()
    await p.waitForTimeout(400)
    await p.locator('div.fixed.inset-0.z-50 button', { hasText: 'HQ-2' }).first().click()
    await p.waitForTimeout(700)
    ok('모바일 회원사 관리', (await p.getByRole('heading', { name: '회원사 관리' }).count()) > 0)
    await p.locator('[data-bench-toggle]').click()
    await p.waitForTimeout(800)
    ok('모바일 시뮬레이션 켜짐', (await p.locator('text=켜짐 · 가상 1,000곳').count()) > 0)
    const doc = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
    ok('모바일 가로 넘침 없음', doc.w <= doc.c + 2, `${doc.w}/${doc.c}`)
    await p.screenshot({ path: `${OUT}/careon-hq-1000-list-mobile.png` })
    await p.evaluate(() => {
      const el = [...document.querySelectorAll('button')].find((x) => x.title === '다음')
      el?.click()
    })
    await p.waitForTimeout(500)
    ok('모바일 페이지 이동', (await p.locator('text=/전체 1,006건 중/').count()) > 0)
    await p.screenshot({ path: `${OUT}/careon-hq-1000-list-mobile-p2.png` })
    await p.close()
  }
} catch (e) {
  marks.push('CRASH ' + e.message.split('\n')[0])
  if (lastPage) await lastPage.screenshot({ path: '/workspace/downloads/careon-hq-crash.png' }).catch(() => {})
  fails.push('crash')
} finally {
  await b.close().catch(() => {})
  server.kill()
}

console.log(marks.join('\n'))
console.log(`\n${fails.length ? 'FAILED: ' + fails.join(', ') : 'ALL PASS'}  (${marks.length - fails.length}/${marks.length})`)
console.log('console errors:', errors.length, errors.slice(0, 6))
process.exit(fails.length ? 1 : 0)
