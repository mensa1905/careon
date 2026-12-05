/* 2026-12-05 고도화 회귀 — 901·915 확정, 930·932 원본 점검표, 931·933 첨부 게시판,
 *  11번 훈련일지 사진 칸, 18번 인권교육일지(935), 모바일 390 넘침
 * 실행: QA_PORT=8137 node qa-dec05-upgrade.mjs */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || `http://127.0.0.1:${process.env.QA_PORT || '8137'}/careon/`
const SHOT = '/workspace/work/areumdaun-care/screenshots/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errs = []
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
p.on('pageerror', (e) => errs.push('PE ' + e.message))
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
}
const over = async () => p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth))
const body = () => p.locator('body').innerText()

await p.goto(BASE, { waitUntil: 'networkidle' })
await p.waitForTimeout(500)
await p.locator('input').first().fill('staff01')
await p.locator('input[type="password"]').first().fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).click()
await p.waitForTimeout(900)
await p.locator('header button').filter({ hasText: '평가 매뉴얼' }).first().click()
await p.waitForTimeout(900)

const ensurePanel = async (no, re) => {
  if (await p.locator(`[data-panel-item="${no}"]`).count()) return
  await p.locator('button').filter({ hasText: re }).first().click()
  await p.waitForTimeout(500)
}
const closeModal = async () => {
  await p.keyboard.press('Escape')
  await p.waitForTimeout(400)
}

/* ── 1) 901 ── */
await ensurePanel(1, /^1\s*운영규정/)
const row1 = p.locator('[data-panel-item="1"] [data-form-row="901"]').first()
check('901 서류 줄 있음', (await row1.count()) > 0)
await row1.locator('button').filter({ hasText: /작성|수정/ }).first().click()
await p.waitForTimeout(800)
const t901 = await body()
check('901 11개 항목 ① 조직·인사·급여·회계·물품', t901.includes('조직·인사·급여·회계·물품'))
check('901 ⑪ 운영위원회(마지막)', t901.includes('⑪') && t901.includes('운영위원회의 설치·운영'))
check('901 [확인 필요] 사라짐', !t901.includes('확인 필요'))
check('901 항목마다 근거 조문', t901.includes('별표5'))
check('901 사진 칸 없음(사진 불필요 서식)', (await p.locator('[data-photo-field]').count()) === 0)
await p.screenshot({ path: SHOT + 'dec05-901.png' })
await closeModal()

/* ── 2) 915 ── */
await ensurePanel(4, /^4\s*직원교육/)
const t4 = await body()
check('915 13개 항목(개인정보보호지침)', t4.includes('개인정보보호지침'))
check('915 [확인 필요] 사라짐', !t4.includes('[확인 필요]'))

/* ── 3) 12번 시설안전 ── */
await ensurePanel(12, /^12\s*시설안전/)
check('12번 시설안전 카드(12-1·12-2·12-3)', (await p.locator('[data-facility-safety]').count()) === 1)

const row930 = p.locator('[data-act-row="월간"]').filter({ hasText: '소방설비·소화기 점검표' }).first()
await row930.locator('button').filter({ hasText: /작성|수정/ }).first().click()
await p.waitForTimeout(800)
check('930 점검표 2개 표', (await p.locator('[data-check-table]').count()) === 2)
check('930 원본 주요설비(소화설비)', (await body()).includes('소화설비'))
const firstOpt = p.locator('[data-check-table="0"] button').filter({ hasText: '이상없음' }).first()
await firstOpt.click()
await p.waitForTimeout(200)
check('930 [이상없음] 눌러 선택됨', ((await firstOpt.getAttribute('class')) || '').includes('bg-brand-600'))
check('930 증빙 사진 칸', (await p.locator('[data-photo-field]').count()) >= 1)
check('930 작성 창 가로 넘침 0', (await over()) === 0, `${await over()}px`)
await p.screenshot({ path: SHOT + 'dec05-930.png' })
await closeModal()

const row932 = p.locator('[data-act-row="월간"]').filter({ hasText: '전기·가스 설비 자체 점검표' }).first()
await row932.locator('button').filter({ hasText: /작성|수정/ }).first().click()
await p.waitForTimeout(800)
const t932 = await body()
check('932 가스 안전 자체 점검표', t932.includes('가스 안전 자체 점검표'))
check('932 전기 안전 자체 점검표', t932.includes('전기 안전 자체 점검표'))
check('932 [양호] 선택지', (await p.locator('[data-check-table] button').filter({ hasText: '양호' }).count()) > 5)
check('932 가스 10줄·전기 16줄', (await p.locator('[data-check-table="0"] tbody tr').count()) === 10 && (await p.locator('[data-check-table="1"] tbody tr').count()) === 16)
check('932 작성 창 가로 넘침 0', (await over()) === 0)
await p.screenshot({ path: SHOT + 'dec05-932.png' })
await closeModal()

const row931 = p.locator('[data-act-row="연간"]').first()
await row931.locator('button').filter({ hasText: /작성|수정/ }).first().click()
await p.waitForTimeout(700)
const t931 = await body()
check('931 첨부 게시판 안내', t931.includes('첨부가 본체인 서식'))
check('931 입력 칸 최소(점검업체·간단 비고)', t931.includes('점검업체') && t931.includes('간단 비고'))
check('931 3칸 첨부 + 증빙 사진', (await p.locator('[data-attach-slot]').count()) === 3 && (await p.locator('[data-photo-field]').count()) >= 1)
await closeModal()

/* 933 */
const legalRow = p.locator('[data-act-row="법정"]').first()
await legalRow.locator('button').filter({ hasText: /작성|수정/ }).first().click()
await p.waitForTimeout(700)
const t933 = await body()
check('933 첨부 게시판 안내', t933.includes('첨부가 본체인 서식'))
check('933 간단 비고·점검 종류', t933.includes('간단 비고') && t933.includes('점검 종류'))
check('933 옛 입력칸(부적합 내용·조치 결과) 없음', !t933.includes('부적합 내용') && !t933.includes('조치 결과'))
await p.screenshot({ path: SHOT + 'dec05-933.png' })
await closeModal()

/* ── 4) 11번 재난 — 훈련 사진 ── */
await ensurePanel(11, /^11\s*재난/)
const row929 = p.locator('[data-act-row="②"]').first()
check('929 훈련 일지 줄', (await row929.count()) === 1)
await row929.locator('button').filter({ hasText: /작성|수정/ }).first().click()
await p.waitForTimeout(800)
check('929 전용 사진 칸', (await p.locator('[data-photo-field]').count()) >= 1, `${await p.locator('[data-photo-field]').count()}개`)
check('929 증빙 사진 안내', (await body()).includes('증빙 사진'))
await p.screenshot({ path: SHOT + 'dec05-929.png' })
await closeModal()

/* ── 5) 18번 인권교육일지 ── */
await ensurePanel(18, /^18\s*노인인권보호/)
const t18 = await body()
check('18번에 인권 교육일지(935) 하나', t18.includes('노인인권·노인학대 예방 교육일지'))
const row50 = p.locator('[data-panel-item="18"] [data-form-row="50"]').first()
check('18번에 50 교육관리일지 없음', (await row50.count()) === 0)
const row935 = p.locator('[data-panel-item="18"] [data-form-row="935"]').first()
if (await row935.count()) {
  await row935.locator('button').filter({ hasText: /작성|수정/ }).first().click()
  await p.waitForTimeout(700)
  const t = await body()
  check('935 분기·강사소속·교육방법 칸', t.includes('분기') && t.includes('강사 소속') && t.includes('교육방법'))
  check('935 증빙 사진 칸', (await p.locator('[data-photo-field]').count()) >= 1)
  check('935 가로 넘침 0', (await over()) === 0)
  await p.screenshot({ path: SHOT + 'dec05-935.png' })
  await closeModal()
} else check('935 서류 줄', false)

/* ── 6) 모바일 390 — 930 작성 창(같은 화면 상태에서 폭만 줄인다) ── */
await p.setViewportSize({ width: 390, height: 844 })
await p.waitForTimeout(500)
const mover = await over()
check('모바일 390 · 930 작성 창 가로 넘침 0', mover === 0, `${mover}px`)
await p.screenshot({ path: SHOT + 'dec05-930-mobile.png' })
await p.setViewportSize({ width: 1440, height: 900 })

console.log('\n콘솔 오류', errs.length)
errs.slice(0, 8).forEach((e) => console.log('  !', String(e).slice(0, 200)))
const fail = results.filter((r) => !r.ok)
console.log(`\n결과 ${results.length - fail.length}/${results.length} 통과`)
await browser.close()
process.exit(fail.length || errs.length ? 1 : 0)
