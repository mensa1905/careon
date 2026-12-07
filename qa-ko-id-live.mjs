/* 라이브(https://mensa1905.github.io/careon/) 확인 — 한글 실명 아이디·성함 로그인 */
import { open, login, logout, goStaff, approveJoin } from './qa-ko-id-lib.mjs'

const BASE = 'https://mensa1905.github.io/careon/'
const OUT = '/workspace/downloads'
const results = []
const ok = (n, p, note = '') => {
  results.push({ n, p })
  console.log(`${p ? 'PASS' : 'FAIL'} — ${n}${note ? ' · ' + note : ''}`)
}
const shot = (page, f) => page.screenshot({ path: `${OUT}/${f}` })
const body = (page) => page.locator('body').innerText()

const { browser, page, errors } = await open(BASE, { viewport: { width: 1280, height: 980 } })
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)

let t = await body(page)
ok('라이브 — 로그인 화면 라벨 “아이디 (본인 성함)”', t.includes('아이디 (본인 성함)'))
ok('라이브 — 기본 계정이 성함으로 안내', t.includes('김병조·이상훈·김미숙'))
await shot(page, 'ko-id-live-01-로그인.png')

/* 1) 성함 로그인 */
await login(page, '김미숙', '0000')
t = await body(page)
ok('라이브 — 성함(김미숙) 로그인 성공', t.includes('일일 현황판'))
await shot(page, 'ko-id-live-02-성함로그인.png')
await logout(page)

/* 2) 가입 신청 — 2자 한글 실명 아이디 */
await page.goto(`${BASE}#join/NEW001`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await page.getByLabel('가입 성함').fill('전복순')
await page.waitForTimeout(300)
ok('라이브 — 성함을 적으면 아이디 자동 채움', (await page.getByLabel('가입 아이디').inputValue()) === '전복순')
await page.getByLabel('가입 휴대폰').fill('010-3333-1111')
await page.getByLabel('가입 비밀번호', { exact: true }).fill('1')
await page.getByLabel('가입 비밀번호 확인').fill('1')
await shot(page, 'ko-id-live-03-가입-성함아이디.png')
await page.getByRole('button', { name: /가입 신청 보내기/ }).click()
await page.waitForTimeout(1000)
t = await body(page)
ok('라이브 — 2자 한글 아이디 + 1자리 비밀번호로 신청 접수', t.includes('가입 신청을 접수했습니다'))

/* 3) 대표가 승인 → 그 한글 아이디로 로그인 */
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
await login(page, '이상훈', '0000')
await page.waitForTimeout(800)
await goStaff(page)
await page.getByRole('button', { name: /직원 초대 · 가입 승인/ }).click()
await page.waitForTimeout(700)
await approveJoin(page, '전복순')
await shot(page, 'ko-id-live-04-가입승인.png')
await logout(page)
await login(page, '전복순', '1')
t = await body(page)
ok('라이브 — 승인된 한글 아이디(전복순)로 로그인', t.includes('일일 현황판'))
await shot(page, 'ko-id-live-05-신규직원-로그인.png')
await logout(page)

/* 4) 5-1 에서 직원 아이디를 한글 실명으로 수정·저장 → 그 아이디로 로그인 */
await login(page, '이상훈', '0000')
await page.waitForTimeout(800)
await goStaff(page)
await page.locator('button', { hasText: '김미숙' }).first().click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: '수정', exact: true }).first().click()
await page.waitForTimeout(600)
await page.getByLabel('아이디', { exact: true }).fill('김미숙2')
await page.waitForTimeout(300)
await shot(page, 'ko-id-live-06-51-아이디수정.png')
await page.getByRole('button', { name: '저장', exact: true }).first().click()
await page.waitForTimeout(900)
t = await body(page)
ok('라이브 — 5-1 아이디 수정·저장', t.includes('직원 정보를 저장했습니다'))
await shot(page, 'ko-id-live-07-51-저장완료.png')
await logout(page)
await login(page, '김미숙2', '0000')
t = await body(page)
ok('라이브 — 5-1에서 바꾼 한글 아이디로 로그인', t.includes('일일 현황판'))
await logout(page)
await login(page, '김미숙', '0000')
t = await body(page)
ok('라이브 — 아이디가 달라도 성함으로 로그인', t.includes('일일 현황판'))

/* 모바일 */
const m = await open(BASE, { viewport: { width: 390, height: 844 } })
await m.page.goto(BASE, { waitUntil: 'networkidle' })
await m.page.waitForTimeout(1200)
await shot(m.page, 'ko-id-live-08-모바일-로그인.png')
ok('라이브 — 휴대폰 화면 로그인 렌더', (await body(m.page)).includes('아이디 (본인 성함)'))
await m.browser.close()

console.log('errors:', errors.length ? errors.join(' | ') : '없음')
console.log(`${results.filter((r) => r.p).length}/${results.length} 통과`)
await browser.close()
