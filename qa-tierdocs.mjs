import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = process.env.BASE || 'http://127.0.0.1:8099/careon/'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
let pass = 0
let fail = 0
const ok = (c, m) => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${m}`)
}

const SCREENS = [
  { q: '10-1', label: '시설정보설정', want: 2, name: '10-1 운영규정·업무분장' },
  { q: '10-5', label: '운영관리 (CCTV', want: 1, name: '10-5 직원인권보호' },
  { q: '8-8', label: '연간관리현황', want: 3, name: '8-8 직원건강관리' },
  { q: '8-9', label: '질향상노력', want: 3, name: '8-9 질향상·인권지킴이·ESG' },
  { q: '1-4', label: '상담일지', want: 1, name: '1-4 상담' },
  { q: '1-6', label: '가정통신문', want: 1, name: '1-6 소식지' },
  { q: '6-2', label: '프로그램 제공기록', want: 2, name: '6-2 프로그램' },
  { q: '6-2-2', label: '가족 및 지역사회 교류', want: 1, name: '6-2-2 가족·지역사회' },
  { q: '4-3', label: '선호도 조사', want: 2, name: '4-3 선호·비선호' },
  { q: '4-4', label: '조리실 관리일지', want: 1, name: '4-4 조리실' },
  { q: '3-5', label: '간호 및 의료서비스', want: 1, name: '3-5 전원연계' },
  { q: '12-15', label: '투약관리', want: 1, name: '12-15 의약품 점검' },
]

async function login(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.getByLabel('아이디').fill('staff02')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: '로그인', exact: true }).first().click()
  await page.waitForTimeout(1200)
}

async function goMenu(page, q, label) {
  const search = page.getByPlaceholder(/메뉴 검색/)
  await search.fill(q)
  await page.waitForTimeout(350)
  const row = page.locator('nav button').filter({ hasText: label }).first()
  await row.click({ timeout: 5000 })
  await page.waitForTimeout(700)
}

const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

await login(page)

/* 일일현황판 입소일 경고 0건 */
const homeText = await page.locator('body').innerText()
ok(!homeText.includes('입소일 기준 날짜가 어긋난 기록'), '일일현황판 입소일 역전 경고 0건')
ok(!homeText.includes('시설장 확인 '), '일일현황판 시설장 확인 배지 없음')

for (const s of SCREENS) {
  await goMenu(page, s.q, s.label)
  const body = await page.locator('body').innerText()
  const cards = await page.getByRole('button', { name: '펼치기' }).count()
  ok(body.includes('3단 공문'), `${s.name} — 3단 공문 카드 표시`)
  ok(cards === s.want, `${s.name} — 공문 ${s.want}종(실제 ${cards})`)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  ok(overflow <= 1, `${s.name} — 1440 가로 넘침 ${overflow}px`)

  /* 첫 카드 펼쳐 본문·탭·일괄 출력 확인 */
  await page.getByRole('button', { name: '펼치기' }).first().click()
  await page.waitForTimeout(250)
  const planNo = await page.getByText(new RegExp(`${s.q}-\\d{4,6}-\\d{2}`)).first().textContent().catch(() => '')
  ok(!!planNo, `${s.name} — 문서번호 표시(${planNo})`)
  await page.getByRole('button', { name: /② 결과보고서/ }).first().click()
  await page.waitForTimeout(200)
  const reportShown = await page.locator('body').innerText()
  ok(reportShown.includes('결과보고서'), `${s.name} — 결과보고서 탭 전환`)
  await page.getByRole('button', { name: /③ 결과공문/ }).first().click()
  await page.waitForTimeout(200)
  await page.getByRole('button', { name: /3장 일괄 출력/ }).first().click()
  await page.waitForTimeout(400)
  const pages = await page.evaluate(() => document.querySelectorAll('.print-layer .print-page').length)
  ok(pages === 3, `${s.name} — 3장 일괄 출력 ${pages}장`)
  await page.getByRole('button', { name: /③ 결과공문/ }).first().click()
  await page.getByRole('button', { name: '접기' }).first().click().catch(() => {})
}

/* 저장·월별 분리 검증 — 1-4 상담 공문 */
await goMenu(page, '1-4', '상담일지')
await page.getByRole('button', { name: '작성·수정' }).first().click()
await page.waitForTimeout(300)
const titleBox = page.locator('label').filter({ hasText: '제목' }).locator('input').first()
const before = await titleBox.inputValue()
await titleBox.fill(before + ' [검증]')
await page.getByRole('button', { name: '저장', exact: true }).first().click()
await page.waitForTimeout(500)
const savedTitle = await page.locator('label').filter({ hasText: '제목' }).locator('input').first().inputValue()
ok(savedTitle.endsWith('[검증]'), '3단 공문 작성·수정 저장')
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(800)
await goMenu(page, '1-4', '상담일지')
const keptTitle = await page.locator('label').filter({ hasText: '제목' }).locator('input').first().inputValue()
ok(keptTitle.endsWith('[검증]'), '새로고침 뒤에도 저장 유지')

/* 월별 문서 분리 — 4-4 조리실 */
await goMenu(page, '4-4', '조리실 관리일지')
await page.getByRole('button', { name: '작성·수정' }).first().click()
await page.waitForTimeout(300)
await page.locator('label').filter({ hasText: '제목' }).locator('input').first().fill('11월 검증 제목')
await page.getByRole('button', { name: '저장', exact: true }).first().click()
await page.waitForTimeout(400)
await page.locator('input[type=month]').first().fill('2026-10')
await page.waitForTimeout(500)
const otherMonth = await page.locator('label').filter({ hasText: '제목' }).locator('input').first().inputValue()
ok(!otherMonth.includes('11월 검증'), '월을 바꾸면 그 달 문서로 분리(11월 저장이 10월에 안 보임)')
await page.locator('input[type=month]').first().fill('2026-12')
await page.waitForTimeout(500)

/* 3-1 구강관리(지표 25) — 체중·구강·응급 탭 */
await goMenu(page, '3-1', '간호급여 제공기록')
await page.getByRole('button', { name: /체중·구강·응급/ }).first().click()
await page.waitForTimeout(500)
const nurseBody = await page.locator('body').innerText()
ok(nurseBody.includes('구강관리') && nurseBody.includes('3단 공문'), '3-1 구강관리 3단 공문 표시')
await page.screenshot({ path: 'screenshots/tierdocs/01-nurse-oral-1440.png', fullPage: false })

/* 대표 스크린샷 — 8-8(3종)·6-2(월간) */
await goMenu(page, '8-8', '연간관리현황')
await page.getByRole('button', { name: '펼치기' }).first().click()
await page.getByRole('button', { name: /② 결과보고서/ }).first().click()
await page.waitForTimeout(300)
await page.screenshot({ path: 'screenshots/tierdocs/02-health-8-8-1440.png', fullPage: false })

await goMenu(page, '6-2', '프로그램 제공기록')
await page.getByRole('button', { name: '펼치기' }).first().click()
await page.getByRole('button', { name: /② 결과보고서/ }).first().click()
await page.waitForTimeout(300)
await page.screenshot({ path: 'screenshots/tierdocs/03-prog-6-2-monthly-1440.png', fullPage: false })

ok(errors.length === 0, `콘솔 오류 0건 (${errors.slice(0, 4).join(' | ')})`)

/* 모바일 390 — 가로 넘침 0 */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const mpage = await mctx.newPage()
const merr = []
mpage.on('console', (m) => {
  if (m.type() === 'error') merr.push(m.text())
})
mpage.on('pageerror', (e) => merr.push('PAGEERROR ' + e.message))
await login(mpage)
for (const s of [...SCREENS, { q: '3-1', label: '간호급여 제공기록', name: '3-1 구강(모바일)' }]) {
  await mpage.getByTitle('메뉴 열기').click()
  await mpage.waitForTimeout(400)
  const search = mpage.getByPlaceholder(/메뉴 검색/).last()
  await search.fill(s.q)
  await mpage.waitForTimeout(350)
  await mpage.locator('nav').last().locator('button').filter({ hasText: s.label }).first().click({ timeout: 6000 })
  await mpage.waitForTimeout(600)
  if (s.q === '3-1') {
    await mpage.getByRole('button', { name: /체중·구강·응급/ }).first().click().catch(() => {})
    await mpage.waitForTimeout(400)
  }
  if (s.q === '10-1') await mpage.screenshot({ path: 'screenshots/tierdocs/04-mobile-390-10-1.png' })
  const ov = await mpage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  ok(ov <= 1, `${s.name} — 390 가로 넘침 ${ov}px`)
}
ok(merr.length === 0, `모바일 콘솔 오류 0건 (${merr.slice(0, 3).join(' | ')})`)

console.log(`\n=== ${pass} PASS / ${fail} FAIL ===`)
await browser.close()
process.exit(fail ? 1 : 0)
