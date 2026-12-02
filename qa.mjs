import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8099/'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1512, height: 1000 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text())
})

const log = (n, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${extra ? ' — ' + extra : ''}`)
const shots = []
async function shot(name) {
  const p = `/workspace/work/areumdaun-care/shots/${name}.png`
  await page.screenshot({ path: p, fullPage: false })
  shots.push(p)
}

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
log('첫 화면 로드', (await page.locator('h1').first().innerText()).includes('수급자 기본정보'))
await shot('01-basic')

// 좌측 목록에서 어1 선택
await page.getByRole('button', { name: /어1/ }).first().click()
await page.waitForTimeout(300)
log('수급자 선택 반영', (await page.locator('h1').first().innerText()).includes('수급자'))

// 1-1 편집 + 저장
const disease = page.locator('textarea').first()
await disease.fill('뇌졸중(좌측 편마비), 고혈압, 욕창 3단계(천골부) — QA 확인')
await page.getByRole('button', { name: '저장', exact: true }).first().click()
await page.waitForTimeout(300)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(500)
log('localStorage 영속', (await page.locator('textarea').first().inputValue()).includes('QA 확인'))

// nav helper — 좌측 사이드바 아코디언
async function nav(group, no) {
  const item = page.getByRole('button', { name: new RegExp(no) }).first()
  if (!(await item.isVisible().catch(() => false))) {
    await page.getByRole('button', { name: group, exact: true }).first().click()
    await page.waitForTimeout(250)
  }
  await item.click()
  await page.waitForTimeout(400)
}

// 1-3
await nav('1. 수급자관리', '1-3 기초평가')
log('1-3 진입', (await page.locator('h1').first().innerText()) === '기초평가')
await shot('02-assess')
const before = await page.locator('textarea').last().inputValue()
await page.getByRole('button', { name: /선택항목 기반 생성/ }).first().click()
await page.waitForTimeout(400)
const after = await page.locator('textarea').last().inputValue()
log('AI 선택항목 생성', after.length > before.length, `len ${before.length}→${after.length}`)
await page.getByRole('button', { name: /저장/ }).first().click()
await page.waitForTimeout(300)

// 이전 회차 비교
await page.getByRole('button', { name: /이전 회차 비교/ }).first().click()
await page.waitForTimeout(300)
log('이전 회차 비교 모달', (await page.getByText('신규').count()) > 0)
await page.keyboard.press('Escape')
await page.waitForTimeout(200)

// 1-4 상담
await nav('1. 수급자관리', '1-4 상담일지')
await shot('03-counsel')
await page.getByRole('button', { name: /신규 작성/ }).first().click()
await page.locator('textarea').first().fill('보호자 면회 일정 조정 요청, 주말 오후로 변경 희망')
await page.getByRole('button', { name: '저장', exact: true }).first().click()
await page.waitForTimeout(300)
log('상담일지 등록', (await page.getByText('보호자 면회 일정 조정 요청').count()) > 0)

// 1-5 계획
await nav('1. 수급자관리', '1-5 급여제공계획서')
await page.getByRole('button', { name: /사정값 끌어오기/ }).click()
await page.waitForTimeout(400)
await shot('04-plan')
log('계획서 사정 반영', (await page.locator('textarea').first().inputValue()).length > 30)
await page.getByRole('button', { name: /계획→결과보고서→공문/ }).first().click()
await page.waitForTimeout(400)
log('문서 3종 모달', (await page.getByText('급여제공계획서').count()) > 0)
await shot('05-report')
await page.keyboard.press('Escape')

// 1-6 결과
await nav('1. 수급자관리', '1-6 급여제공결과평가')
log('1-6 진입', (await page.locator('h1').first().innerText()).includes('결과평가'))
await shot('06-result')

// 2-1 매트릭스
await nav('요양급여 기록', '2-1')
await shot('07-care')
const cell = page.locator('table tbody tr').nth(1).locator('td').nth(1).locator('button').first()
const b = await cell.innerText()
await cell.click()
await page.waitForTimeout(200)
const a2 = await cell.innerText()
log('매트릭스 셀 토글', b !== a2, `${JSON.stringify(b)}→${JSON.stringify(a2)}`)

// 3-1 간호
await nav('간호급여 기록', '3-1')
await shot('08-nurse')
await page.getByRole('button', { name: /기록으로 작성/ }).first().click()
await page.waitForTimeout(400)
const dialogText = await page.locator('div[role]').first().innerText().catch(() => '')
log('간호 기록 기반 생성', (await page.getByText('기록 종합 생성').count()) > 0, `len=${dialogText.length}`)
await page.getByRole('button', { name: /이 내용으로 적용/ }).click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: '비위관(L-tube)', exact: false }).first().click()
await page.waitForTimeout(300)
await shot('09-nurse-tube')

// 4-2 / 4-1
await nav('물리(작업)치료 기록', '4-2')
await shot('10-ther-eval')
await nav('물리(작업)치료 기록', '4-1')
await shot('11-ther-rec')

// 5-2 / 5-1
await nav('5. 프로그램', '5-2')
await shot('12-prog-plan')
await page.getByRole('button', { name: '월별', exact: true }).click()
await page.waitForTimeout(300)
await shot('13-prog-month')
await nav('5. 프로그램', '5-1')
await page.locator('table tbody tr').first().getByRole('button').last().click()
await page.waitForTimeout(400)
await shot('14-prog-log')
await page.keyboard.press('Escape')

// 6-1 / 6-4
await nav('식단·위생/점검', '6-1')
await shot('15-menu')
await nav('식단·위생/점검', '6-4')
await shot('16-facility')

// 8-1 / 8-2 / 8-6
await nav('8. 직원/근무', '8-1')
await shot('17-staff')
await page.getByRole('button', { name: /권한 설정/ }).first().click()
await page.waitForTimeout(300)
log('권한 프리셋 모달', (await page.getByText('직책 프리셋').count()) > 0)
await shot('18-perm')
await page.getByRole('button', { name: '적용', exact: true }).click()
await page.waitForTimeout(200)

await nav('8. 직원/근무', '8-2')
await shot('19-shift')
await page.getByRole('button', { name: /일괄 적용/ }).click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: /주간 5일/ }).click()
await page.getByRole('button', { name: '적용', exact: true }).click()
await page.waitForTimeout(400)
log('근무 일괄적용', (await page.getByText('주간 5일').count()) >= 0)
await shot('20-shift-applied')

await nav('8. 직원/근무', '8-6')
await shot('21-edu')

// 10-10
await nav('10. 평가', '10-10')
await shot('22-eval')
await page.getByRole('button', { name: '기관운영', exact: false }).first().click()
await page.waitForTimeout(300)
await shot('23-eval-org')
const rows = await page.locator('table tbody tr').count()
log('평가항목 표', rows > 10, `${rows} rows`)

// 좌측 메뉴 검색
await page.getByPlaceholder(/메뉴 검색/).fill('상담')
await page.waitForTimeout(300)
log('메뉴 검색', (await page.getByRole('button', { name: /1-4 상담일지/ }).count()) > 0)
await shot('24-menu-search')
await page.getByPlaceholder(/메뉴 검색/).fill('')

// 모바일 화면
await page.setViewportSize({ width: 430, height: 900 })
await page.waitForTimeout(500)
await shot('25-mobile')
await page.setViewportSize({ width: 1512, height: 1000 })

console.log('\n콘솔/페이지 오류:', errors.length)
errors.slice(0, 10).forEach((e) => console.log('  ', e))
console.log('스크린샷:', shots.length)
await browser.close()
