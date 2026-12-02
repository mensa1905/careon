import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

const BASE = 'http://127.0.0.1:8099/'
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1366, height: 880 }, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text())
})
const log = (n, ok, extra = '') => console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${extra ? ' — ' + extra : ''}`)
const shot = (n) => page.screenshot({ path: `/workspace/work/areumdaun-care/shots/q-${n}.png` })

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
log('첫 화면 = 일일 현황', (await page.locator('main h1').first().innerText()) === '일일 현황')
log('상단에 홈 버튼 없음', (await page.getByRole('button', { name: '홈', exact: true }).count()) === 0)

/* 로고 클릭 → 홈 */
await page.getByPlaceholder(/메뉴 검색/).fill('1-1')
await page.waitForTimeout(200)
await page.locator('nav button').filter({ hasText: /^1-1/ }).first().click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: /아름다운요양원/ }).first().click()
await page.waitForTimeout(400)
log('로고 클릭 → 일일 현황', (await page.locator('main h1').first().innerText()) === '일일 현황')
await shot('01-home')

/* 1-1 조회 → 수정 */
await page.getByPlaceholder(/메뉴 검색/).fill('1-1')
await page.waitForTimeout(200)
await page.locator('nav button').filter({ hasText: /^1-1/ }).first().click()
await page.waitForTimeout(400)
log('1-1 조회 모드', (await page.getByText('조회 모드').count()) > 0)
log('1-1 날짜 표기', (await page.getByText('2026-01-15 ~ 2027-01-14').count()) > 0)
const editBtn = page.getByRole('button', { name: /^수정$|^작성하기$/ }).first()
log('1-1 수정 버튼 활성', await editBtn.isEnabled())
await editBtn.click()
await page.waitForTimeout(300)
log('1-1 수정 모드 전환', (await page.getByText('수정 중').count()) > 0)
const nameInput = page.locator('input').nth(1)
await page.getByRole('button', { name: '취소' }).first().click()
await page.waitForTimeout(300)
log('1-1 취소 → 조회 모드', (await page.getByText('조회 모드').count()) > 0)
await shot('02-basic')

/* 직책 전환 — 요양보호사 */
const sel = page.locator('header select')
await sel.selectOption({ label: '직4 · 요양보호사' })
await page.waitForTimeout(400)
log('직책 전환 표시', (await page.locator('header').innerText()).includes('요양보호사'))
const locked = page.getByRole('button', { name: /^수정$/ }).first()
log('타인(담당 직5) 문서 수정 잠김', !(await locked.isEnabled().catch(() => false)))
log('수정 잠금 사유 안내', (await page.getByText(/본인 담당 문서만 수정/).count()) > 0)
await shot('03-locked')

/* 요양보호사 → 권한 없는 3-1 */
await page.getByPlaceholder(/메뉴 검색/).fill('4-2')
await page.waitForTimeout(200)
await page.locator('nav button').filter({ hasText: /^4-2/ }).first().click()
await page.waitForTimeout(400)
log('권한 없는 화면 차단', (await page.getByText('접근 권한이 없습니다').count()) > 0)
log('차단 화면에 직책 안내', (await page.getByText(/현재 직책/).count()) > 0)
await shot('04-noaccess')

/* 대표로 복귀 */
await sel.selectOption({ label: '직1 · 대표' })
await page.waitForTimeout(400)
log('대표는 차단 화면 해제', (await page.getByText('접근 권한이 없습니다').count()) === 0)

/* 1-3 척도 체크 */
await page.getByPlaceholder(/메뉴 검색/).fill('1-3')
await page.waitForTimeout(200)
await page.locator('nav button').filter({ hasText: '기초평가 관리' }).first().click()
await page.waitForTimeout(400)
const before = await page.locator('main').innerText()
await page.getByRole('button', { name: /^수정$|^작성하기$/ }).first().click()
await page.waitForTimeout(300)
const opt = page.locator('button').filter({ hasText: '85세 이상' }).first()
await opt.click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: /저장/ }).first().click()
await page.waitForTimeout(400)
const savedFall = await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('areumdaun-care-v12'))
  const a = st.assessments['어2'][0]
  return a.fall.age
})
log('1-3 척도 체크 후 저장', savedFall === 3, `연령 점수 ${savedFall}`)
await shot('05-assess')

/* 2-1 수정·취소 */
await page.getByPlaceholder(/메뉴 검색/).fill('2-1')
await page.waitForTimeout(200)
await page.locator('nav button').filter({ hasText: '요양급여제공 기록' }).first().click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(300)
log('2-1 수정 모드', (await page.getByText('수정 중').count()) > 0)
const cell = page.locator('button.mcell').first()
const cellBefore = await cell.innerText()
await cell.click()
await page.waitForTimeout(200)
const cellAfter = await cell.innerText()
await page.getByRole('button', { name: '취소' }).first().click()
await page.waitForTimeout(400)
log('2-1 셀 편집·취소 복원', cellBefore !== cellAfter && (await page.locator('button.mcell').first().innerText()) === cellBefore, `${cellBefore}→${cellAfter}`)
await shot('06-care')

/* 8-11 권한 설정 */
await page.getByPlaceholder(/메뉴 검색/).fill('8-11')
await page.waitForTimeout(250)
await page.locator('nav button').filter({ hasText: /^8-11/ }).first().click()
await page.waitForTimeout(400)
log('8-11 대표 전용 화면', (await page.getByText('대표 모드').count()) > 0)
await shot('07-perms')

/* 10-12 전자서명 */
await page.getByPlaceholder(/메뉴 검색/).fill('10-12')
await page.waitForTimeout(250)
await page.locator('nav button').filter({ hasText: /^10-12/ }).first().click()
await page.waitForTimeout(400)
log('10-12 진입', (await page.locator('main h1').first().innerText()).includes('전자서명'))
await page.getByRole('button', { name: /서명 요청/ }).first().click()
await page.waitForTimeout(300)
await shot('08-sign-modal')
await page.getByRole('button', { name: /요청 만들기/ }).click()
await page.waitForTimeout(500)
const codeText = await page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v12')).signRequests[0].code)
log('서명 요청 생성·코드', /^\d{6}$/.test(codeText), codeText)
await shot('09-sign-list')

/* 보호자 서명 화면 */
const code = codeText.trim()
await page.goto(`${BASE}#sign/${code}`, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
log('보호자 서명 화면', (await page.getByText('보호자 전자서명').count()) > 0)
const canvas = page.locator('canvas').first()
const box = await canvas.boundingBox()
await page.mouse.move(box.x + 40, box.y + 90)
await page.mouse.down()
await page.mouse.move(box.x + 110, box.y + 50, { steps: 8 })
await page.mouse.move(box.x + 170, box.y + 100, { steps: 8 })
await page.mouse.move(box.x + 230, box.y + 60, { steps: 8 })
await page.mouse.up()
await page.waitForTimeout(200)
await page.getByRole('checkbox').check()
await page.waitForTimeout(200)
await shot('10-guardian-sign')
await page.getByRole('button', { name: /서명 제출/ }).click()
await page.waitForTimeout(600)
log('서명 제출 완료', (await page.getByText('서명이 완료되었습니다').count()) > 0)
await shot('11-guardian-done')

/* 1-1에 서명 반영 */
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.getByPlaceholder(/메뉴 검색/).fill('1-1')
await page.waitForTimeout(200)
await page.locator('nav button').filter({ hasText: /^1-1/ }).first().click()
await page.waitForTimeout(500)
log('1-1 보호자 서명 반영', (await page.locator('img[alt="보호자 서명"]').count()) > 0)
await shot('12-basic-sign')

console.log('ERRORS', JSON.stringify(errors))
await browser.close()
