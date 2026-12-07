/* 케어온 — 한글(실명) 아이디 · 성함 로그인 전 과정 검증 (로컬 빌드 docs/)
 *  1) 가입 신청에서 성함을 적으면 아이디가 따라 채워지고, 2자 한글 아이디로 신청·승인
 *  2) 5-1 에서 직원 아이디를 한글 실명으로 바꿔 저장
 *  3) 로그인에서 성함(2~3자 한글)·아이디·예전 staffNN 모두 들어가지는지
 *  4) 같은 성함이 둘이면 안내 문구
 */
import { open, startServer, login, logout, goStaff, approveJoin } from './qa-ko-id-lib.mjs'

const PORT = 8182
const BASE = `http://127.0.0.1:${PORT}/careon/`
const OUT = '/workspace/downloads'
const shots = []
const results = []
const ok = (name, pass, note = '') => {
  results.push({ name, pass, note })
  console.log(`${pass ? 'PASS' : 'FAIL'} — ${name}${note ? ' · ' + note : ''}`)
}
const shot = async (page, file) => {
  await page.screenshot({ path: `${OUT}/${file}` })
  shots.push(`${OUT}/${file}`)
}
const body = (page) => page.locator('body').innerText()

const server = await startServer(PORT)
const { browser, page, errors } = await open(BASE, { viewport: { width: 1280, height: 980 } })

/* ── 0. 로그인 화면 ─────────────────────────────────────── */
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
let t = await body(page)
ok('로그인 화면 — 아이디 칸 라벨이 “아이디 (본인 성함)”', t.includes('아이디 (본인 성함)'))
ok('로그인 화면 — “성함만 넣어도 됩니다” 안내', t.includes('성함만 넣어도 됩니다'))
ok('로그인 화면 — 비밀번호 [보기] 단추', t.includes('보기'))
ok('로그인 화면 — 기본 계정이 성함으로 안내', t.includes('김병조·이상훈·김미숙'))
const idFont = await page.getByLabel('아이디', { exact: true }).evaluate((el) => getComputedStyle(el).fontSize)
ok('아이디 칸 글자 크기 17px(어르신 가독)', idFont === '17px', idFont)
await shot(page, 'ko-id-01-로그인화면.png')

/* ── 0-1. 한글 IME 조합 입력이 깨지지 않는지(실제 조합 이벤트) ── */
const cdp = await page.context().newCDPSession(page)
const idBox = page.getByLabel('아이디', { exact: true })
await idBox.click()
for (const t2 of ['ㄱ', '가', '김', '김미', '김미숙']) {
  await cdp.send('Input.imeSetComposition', { text: t2, selectionStart: t2.length, selectionEnd: t2.length })
  await page.waitForTimeout(60)
}
await cdp.send('Input.insertText', { text: '김미숙' })
await page.waitForTimeout(150)
const composed = await idBox.inputValue()
ok('한글 조합 입력 — 아이디 칸에 “김미숙”이 그대로 들어감', composed === '김미숙', composed)
await idBox.fill('')


/* ── 1. 성함 로그인 (시드 staff03 → 이름 김미숙) ─────────── */
await login(page, '김미숙', '0000')
t = await body(page)
ok('성함 로그인 — 김미숙/0000 성공', t.includes('일일 현황판'))
await shot(page, 'ko-id-02-성함로그인-성공.png')

/* ── 2. 예전 시제품 아이디(staff03)도 그대로 ─────────────── */
await logout(page)
await login(page, 'staff03', '0000')
t = await body(page)
ok('예전 아이디 staff03 으로도 로그인(호환)', t.includes('일일 현황판'))
await logout(page)

/* ── 3. 비밀번호가 틀리면 성함은 맞았다고 안내 ───────────── */
await login(page, '김미숙', '9999')
t = await body(page)
ok('비밀번호 오류 — “비밀번호가 맞지 않습니다” 안내', t.includes('비밀번호가 맞지 않습니다'))

/* ── 4. 가입 신청 — 성함을 적으면 아이디가 따라온다 ─────── */
await page.goto(`${BASE}#join/NEW001`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
await page.getByLabel('가입 성함').fill('홍길동')
await page.waitForTimeout(300)
const autoId = await page.getByLabel('가입 아이디').inputValue()
ok('가입 — 성함(홍길동)을 적으면 아이디가 자동으로 채워짐', autoId === '홍길동', autoId)
t = await body(page)
ok('가입 — “성명 홍길동 · 아이디 홍길동 — 같습니다” 대조 표시', t.includes('같습니다'))
await shot(page, 'ko-id-03-가입-아이디자동채움.png')

/* 비밀번호는 1자리도 통과해야 한다(자릿수 제한 없음) */
await page.getByLabel('가입 휴대폰').fill('010-2222-3333')
await page.getByLabel('가입 비밀번호', { exact: true }).fill('7')
await page.getByLabel('가입 비밀번호 확인').fill('7')
await page.getByRole('button', { name: /가입 신청 보내기/ }).click()
await page.waitForTimeout(900)
t = await body(page)
ok('가입 신청 — 2자 한글 아이디 + 1자리 비밀번호로 접수', t.includes('가입 신청을 접수했습니다'))
await shot(page, 'ko-id-04-가입접수-2자아이디.png')

/* ── 5. 승인 전 로그인은 “승인 대기” ─────────────────────── */
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await login(page, '홍길동', '7')
t = await body(page)
ok('승인 전 로그인 — 승인 대기 안내', t.includes('승인 대기'))

/* ── 6. 대표로 승인 ─────────────────────────────────────── */
await login(page, '이상훈', '0000')
await page.waitForTimeout(800)
await goStaff(page)
await page.getByRole('button', { name: /직원 초대 · 가입 승인/ }).click()
await page.waitForTimeout(600)
await approveJoin(page, '홍길동')
t = await body(page)
ok('가입 승인 — 홍길동 승인 완료', t.includes('가입을 승인했습니다'))
await shot(page, 'ko-id-05-가입승인-완료.png')

/* ── 7. 승인된 2자 한글 아이디로 로그인 ─────────────────── */
await logout(page)
await login(page, '홍길동', '7')
t = await body(page)
ok('승인 후 — 홍길동/7 로그인 성공', t.includes('일일 현황판'))
await shot(page, 'ko-id-06-가입자-한글이름-로그인.png')
await logout(page)

/* ── 8. 5-1 에서 직원 아이디를 한글 실명으로 변경·저장 ───── */
await login(page, '이상훈', '0000')
await page.waitForTimeout(700)
await goStaff(page)
await page.locator('button', { hasText: '김미숙' }).first().click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: '수정', exact: true }).first().click()
await page.waitForTimeout(600)
const idInput = page.getByLabel('아이디', { exact: true })
await idInput.fill('김미숙2')
await page.waitForTimeout(300)
await shot(page, 'ko-id-07-51-아이디수정중.png')
await page.getByRole('button', { name: '저장', exact: true }).first().click()
await page.waitForTimeout(900)
t = await body(page)
ok('5-1 — 아이디를 김미숙2 로 바꿔 저장', t.includes('직원 정보를 저장했습니다'))
ok('5-1 — 성명/아이디 대조 안내 표시', t.includes('성명') && t.includes('아이디'))
await shot(page, 'ko-id-08-51-수정저장-완료.png')
await logout(page)

/* ── 9. 바꾼 한글 아이디로 로그인 + 성함으로도 로그인 ───── */
await login(page, '김미숙2', '0000')
t = await body(page)
ok('5-1에서 바꾼 한글 아이디(김미숙2)로 로그인', t.includes('일일 현황판'))
await logout(page)
await login(page, '김미숙', '0000')
t = await body(page)
ok('아이디가 달라도 성함(김미숙)으로 로그인', t.includes('일일 현황판'))
await logout(page)

/* ── 10. 같은 성함이 두 명이면 안내 ─────────────────────── */
await login(page, '이상훈', '0000')
await page.waitForTimeout(700)
await goStaff(page)
await page.getByRole('button', { name: /직원 초대 · 가입 승인/ }).click()
await page.waitForTimeout(500)
/* 새 초대 코드 발급 */
await page.getByRole('button', { name: /초대 코드 발급/ }).first().click()
await page.waitForTimeout(900)
t = await body(page)
const code = (t.match(/초대 코드가 발급되었습니다[\s\S]{0,80}?\n([A-Z0-9]{6})\n/) ?? [])[1]
ok('초대 코드 발급 (동명이인 시험용)', !!code, code ?? '코드 못 찾음')
await logout(page)

if (code) {
  await page.goto(`${BASE}#join/${code}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  await page.getByLabel('가입 성함').fill('김미숙')
  await page.getByLabel('가입 아이디').fill('김미숙3')
  await page.getByLabel('가입 휴대폰').fill('010-2222-4444')
  await page.getByLabel('가입 비밀번호', { exact: true }).fill('9')
  await page.getByLabel('가입 비밀번호 확인').fill('9')
  await page.getByRole('button', { name: /가입 신청 보내기/ }).click()
  await page.waitForTimeout(900)
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await login(page, '이상훈', '0000')
  await page.waitForTimeout(700)
  await goStaff(page)
  await page.getByRole('button', { name: /직원 초대 · 가입 승인/ }).click()
  await page.waitForTimeout(600)
  await approveJoin(page, '김미숙')
  await logout(page)
  await login(page, '김미숙', '0000')
  t = await body(page)
  ok('동명이인 — “같은 성함이 2명” 안내', t.includes('같은 성함이 2명'), t.slice(0, 120).replace(/\n/g, ' '))
  await shot(page, 'ko-id-09-동명이인-안내.png')
  await login(page, '김미숙3', '9')
  t = await body(page)
  ok('동명이인 — 아이디(김미숙3)로는 로그인 성공', t.includes('일일 현황판'))
}

/* ── 11. 휴대폰 화면에서 로그인 화면 ────────────────────── */
const m = await open(BASE, { viewport: { width: 390, height: 844 } })
await m.page.goto(BASE, { waitUntil: 'networkidle' })
await m.page.waitForTimeout(1200)
await shot(m.page, 'ko-id-10-모바일-로그인.png')
ok('모바일 로그인 화면 렌더', (await body(m.page)).includes('아이디 (본인 성함)'))
await m.browser.close()

console.log('\n--- 오류(콘솔) ---')
console.log(errors.length ? errors.join('\n') : '없음')
const failed = results.filter((r) => !r.pass)
console.log(`\n${results.length - failed.length}/${results.length} 통과`)
console.log(JSON.stringify({ shots, failed: failed.map((f) => f.name) }))
await browser.close()
server.close()
