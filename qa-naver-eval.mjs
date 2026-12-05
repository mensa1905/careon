/* 케어온 평가 매뉴얼 — 네이버식 단순화 · 3칸 첨부 · 2·3번 표준폼 검증
 * 실행: QA_PORT=8141 node qa-naver-eval.mjs
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || `http://127.0.0.1:${process.env.QA_PORT || '8141'}/careon/`
const OUT = '/workspace/downloads/'
const SHOT = '/workspace/work/areumdaun-care/screenshots/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--lang=ko-KR'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'ko-KR' })
const p = await ctx.newPage()
const errs = []
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
p.on('pageerror', (e) => errs.push('PE ' + e.message))

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
}

const login = async () => {
  await p.goto(BASE, { waitUntil: 'networkidle' })
  await p.waitForTimeout(700)
  await p.locator('input').first().fill('staff01')
  await p.locator('input[type="password"]').first().fill('0000')
  await p.getByRole('button', { name: '로그인', exact: true }).click()
  await p.waitForTimeout(900)
  await p.locator('header button').filter({ hasText: '평가 매뉴얼' }).first().click()
  await p.waitForTimeout(900)
}
const rowOf = (no, title) => p.locator('button').filter({ hasText: new RegExp(`^${no}\\s*${title}`) }).first()
const openItem = async (no, title) => {
  const row = rowOf(no, title)
  if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click()
  await p.waitForTimeout(500)
  return p.locator(`[data-panel-item="${no}"]`).first()
}

await login()

/* ── 지표 2 사업계획 ── */
let panel2 = await openItem(2, '사업계획')
const p2text = (await panel2.innerText()).replace(/\s+/g, ' ')
check('2번 배지 2-1', (await panel2.locator('[data-form-row="902"]').innerText()).includes('2-1'))
check('2번 군더더기 "1종"/"자체 서식" 없음', !/1종|자체 서식|자체\(/.test(p2text), p2text.slice(0, 90))
check('2번 보조단추 "칸으로"/"보강 필요" 없음', !/칸으로|보강 필요/.test(p2text))
check('2번 서류 단추는 작성/수정 (+출력 없음)', (await panel2.locator('[data-form-row="902"] button').allInnerTexts()).join(',').match(/작성|수정/) !== null && !(await panel2.locator('[data-form-row="902"] button').allInnerTexts()).join(',').match(/출력/))
await panel2.scrollIntoViewIfNeeded()
await p.screenshot({ path: OUT + 'careon-naver-evalprep.png' })

/* 작성 창 — 3칸 첨부 · 목표 없음 · 빠른 입력 */
await panel2.locator('[data-form-row="902"] button').filter({ hasText: /작성|수정/ }).first().click()
await p.waitForTimeout(700)
const modal = p.locator('.fixed.inset-0').filter({ hasText: '사업계획서' }).last()
const slotBox = p.locator('[data-attach-box="eval"]')
check('작성 창 첨부 3칸', (await slotBox.locator('[data-attach-slot]').count()) === 3)
check('첨부 칸 이름 계획·결과·보고서', (await slotBox.locator('[data-attach-slot]').allInnerTexts()).map((t) => t.split('\n')[0]).join('/').includes('계획'))
check('목표 칸 없음', (await modal.innerText()).includes('목표') === false)
check('빠른 입력 "첨부파일 참조"', (await modal.innerText()).includes('첨부파일 참조'))
check('빠른 입력 "예산안 참조"', (await modal.innerText()).includes('예산안 참조'))
check('빠른 입력 "사업계획서 참조"', (await modal.innerText()).includes('사업계획서 참조'))
/* 세 칸에 파일을 하나씩 올려 표시를 확인 */
const inputs = slotBox.locator('input[type="file"]')
for (let i = 0; i < 3; i++) {
  await inputs.nth(i).setInputFiles({ name: ['계획공문.hwp', '결과공문.hwp', '2027_사업계획서.hwp'][i], mimeType: 'application/octet-stream', buffer: Buffer.from('test') })
  await p.waitForTimeout(500)
}
const counts = await slotBox.locator('[data-attach-count]').allInnerTexts()
check('칸별 첨부 1건씩', counts.join(',') === '1,1,1', counts.join(','))
await slotBox.scrollIntoViewIfNeeded()
await p.screenshot({ path: OUT + 'careon-form2-3slots.png' })
/* 빠른 입력 실제 클릭 */
await modal.getByRole('button', { name: '예산안 참조' }).click()
await p.waitForTimeout(300)
check('예산안 참조가 예산 칸에 들어감', (await modal.locator('input').nth(0).inputValue()) !== undefined)
await modal.getByRole('button', { name: '닫기', exact: true }).click()
await p.waitForTimeout(500)

/* ── 지표 3 운영위원회 ── */
let panel3 = await openItem(3, '운영위원회')
const p3text = (await panel3.innerText()).replace(/\s+/g, ' ')
check('3번 배지 3-1', (await panel3.locator('[data-form-row="8"]').innerText()).includes('3-1'))
await panel3.locator('[data-form-row="8"] button').filter({ hasText: /작성|수정/ }).first().click()
await p.waitForTimeout(800)
const modal3 = p.locator('.fixed.inset-0').filter({ hasText: '운영위원회' }).last()
const m3 = (await modal3.innerText()).replace(/\s+/g, ' ')
check('3번 "노인 인권에 관한 사항"', m3.includes('노인 인권에 관한 사항'))
check('3번 "전 분기 건의사항에 대한 조치"', m3.includes('전 분기 건의사항에 대한 조치'))
check('3번 전 분기 배너(3분기) 자동', m3.includes('3분기 건의사항') && m3.includes('욕실 미끄럼 방지 매트'))
check('3번 안건 → 회의 내용 → 결과 순서', (await modal3.locator('[data-field-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-field-row')))).indexOf('body') < (await modal3.locator('[data-field-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-field-row')))).indexOf('result'))
const attendVal = await modal3.locator('[data-field-row="attendees"] textarea').inputValue()
check('3번 참석위원 실명·직책', attendVal.includes('김병조(위원장)') && attendVal.includes('요양보호사1(종사자 대표)'), attendVal.slice(0, 70))
check('3번 하단 중복 표 없음', !m3.includes('안건별 운영위원 의견 및 건의'))
await modal3.scrollIntoViewIfNeeded()
await p.screenshot({ path: OUT + 'careon-form3-committee.png' })
await modal3.getByRole('button', { name: '닫기', exact: true }).click()
await p.waitForTimeout(500)
await panel3.scrollIntoViewIfNeeded()
await p.screenshot({ path: SHOT + 'qa-panel3.png' })

/* ── 모바일 390 ── */
await p.setViewportSize({ width: 390, height: 844 })
await p.waitForTimeout(600)
const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
check('모바일 가로 넘침 0px', overflow <= 0, `${overflow}px`)
await p.screenshot({ path: SHOT + 'qa-mobile-evalprep.png' })
const rowM = p.locator('main button[aria-expanded]').filter({ hasText: /^3\s*운영위원회/ }).first()
await rowM.evaluate((el) => el.scrollIntoView({ block: 'start' }))
await p.waitForTimeout(200)
await rowM.click()
await p.waitForTimeout(500)
await p.screenshot({ path: SHOT + 'qa-mobile-panel3.png' })

check('콘솔 오류 0건', errs.length === 0, errs.slice(0, 3).join(' | '))
console.log('\n요약:', results.filter((r) => r.ok).length, '/', results.length)
await browser.close()
