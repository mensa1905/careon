import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { mkdirSync } from 'node:fs'

/* 회원가입·기관기호 전환·어드민 분리·본사 서비스 제어 검증
 *  BASE=http://127.0.0.1:4173/ OUT=.../screenshots/org-admin node qa-org-admin.mjs
 */
const BASE = process.env.BASE ?? 'https://mensa1905.github.io/areumdaun-care/'
const OUT = process.env.OUT ?? '/workspace/work/areumdaun-care/screenshots/org-admin'
const TAG = process.env.TAG ?? 'local'
mkdirSync(OUT, { recursive: true })

let pass = 0
let fail = 0
const ok = (name, cond, extra = '') => {
  cond ? pass++ : fail++
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const errors = []

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))

const bodyText = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '))
const stateOf = () => page.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}'))
const overflow = () =>
  page.evaluate(() => {
    const d = document.documentElement
    return Math.max(0, d.scrollWidth - d.clientWidth)
  })
const shot = async (name) => page.screenshot({ path: `${OUT}/${TAG}-${name}.png`, fullPage: false })
const openEval = async () => {
  await page.locator('header button').filter({ hasText: '평가 매뉴얼' }).first().click()
  await page.waitForTimeout(700)
}
const goMenu = async (titleStart) => {
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(titleStart)
  await page.waitForTimeout(320)
  const item = page.locator(`nav button[title^="${titleStart} "]`).first()
  await item.click()
  await page.waitForTimeout(650)
}

/* ── 로그인 ─────────────────────────────────────── */
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
if (await page.getByRole('button', { name: '휴대폰 번호' }).count()) {
  await page.getByRole('button', { name: '휴대폰 번호' }).first().click()
  await page.getByLabel('휴대폰 번호').fill('010-0000-0001')
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await page.waitForTimeout(900)
}
ok('로그인 후 요양원 화면', (await bodyText()).includes('일일 현황판'))

/* ── ① 요양원 화면에서 대표님 어드민·HQ 제거 ───────── */
let txt = await bodyText()
ok('좌측 메뉴에 0 대표님 어드민 없음', !txt.includes('대표님 어드민'))
ok('상단 HQ 버튼 없음', (await page.locator('header button').filter({ hasText: /^HQ$/ }).count()) === 0)
const orgBtn = page.locator('[data-org-switch]')
ok('상단 기관기호 전환 버튼 있음', (await orgBtn.count()) > 0, await orgBtn.first().innerText().catch(() => ''))
ok('기관기호 전환 라벨에 기관명·기관기호', (await orgBtn.first().innerText()).includes('아름다운요양원'))

/* 10-11 은 좌측 목록에서 감추고 상단 버튼으로만 */
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('10-11')
await page.waitForTimeout(350)
ok('좌측 목록에 10-11 없음(상단 버튼과 중복 제거)', (await page.locator('nav button[title^="10-11 "]').count()) === 0)
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('')
await page.waitForTimeout(300)
await openEval()
txt = await bodyText()
ok('상단 평가 매뉴얼 버튼으로 10-11 열림', txt.includes('평가 매뉴얼') && txt.includes('기관 유형별 평가지표'))
await shot('10-11-from-header-1440')

/* 8-1 통합 */
await goMenu('8-1')
txt = await bodyText()
ok('8-1 상단에 직원 초대·가입 승인 탭', txt.includes('직원 초대 · 가입 승인'))
ok('8-1 상단에 계정 잠금 탭', txt.includes('계정 잠금(퇴사 처리)'))
await page.getByRole('button', { name: /직원 초대 · 가입 승인/ }).first().click()
await page.waitForTimeout(500)
txt = await bodyText()
ok('8-1 초대 탭 — 초대 코드 발급 화면', txt.includes('초대') && txt.includes('가입'))
await shot('8-1-invite-1440')
await page.getByRole('button', { name: /계정 잠금\(퇴사 처리\)/ }).first().click()
await page.waitForTimeout(500)
txt = await bodyText()
ok('8-1 잠금 탭 — 직원 계정 목록', txt.includes('직원 계정') && txt.includes('계정 잠금'))
await shot('8-1-lock-1440')
await page.getByRole('button', { name: /직원 명부/ }).first().click()
await page.waitForTimeout(400)
/* 8-11 권한 매트릭스 */
await page.getByRole('button', { name: /8-11 권한 설정/ }).first().click()
await page.waitForTimeout(700)
txt = await bodyText()
ok('8-11 권한 설정으로 이동(문서×직책 매트릭스)', txt.includes('직책별 권한 설정') && txt.includes('요양보호사'))
await shot('8-11-perms-1440')

/* 9-1 본사 지원·문의 */
await goMenu('9-1')
txt = await bodyText()
ok('9-1 에 본사 지원·문의 탭', txt.includes('본사 지원 · 문의'))
await page.getByRole('button', { name: '본사 지원 · 문의' }).first().click()
await page.waitForTimeout(500)
txt = await bodyText()
ok('9-1 지원 탭 — 원격 지원 동의·문의', txt.includes('본사 원격 지원 허용') && txt.includes('본사 문의'))
await shot('9-1-support-1440')
/* 사이드바 고객지원 모달 */
await page.getByRole('button', { name: /고객지원 · 본사 문의/ }).first().click()
await page.waitForTimeout(500)
txt = await bodyText()
ok('고객지원 모달 — 원격 지원 허용', txt.includes('본사 원격 지원 허용'))
await shot('support-modal-1440')
await page.getByRole('button', { name: '닫기' }).last().click()
await page.waitForTimeout(300)

/* ── ② 기관기호 원클릭 전환 ───────────────────────── */
await page.locator('[data-org-switch]').first().click()
await page.waitForTimeout(400)
ok('기관기호 목록에 사업체 2개', (await page.locator('[data-org-option]').count()) >= 2, String(await page.locator('[data-org-option]').count()))
await shot('org-switch-open-1440')
await page.locator('[data-org-option="org-areum-day"]').click()
await page.waitForTimeout(900)
let st = await stateOf()
ok('주간보호 기관기호로 전환(activeOrg)', st.activeOrg === 'org-areum-day', st.activeOrg)
ok('주간보호 수급자 수 분리(5명)', (st.residents ?? []).length === 5, String((st.residents ?? []).length))
ok('전환 안내 문구', (await bodyText()).includes('기관기호로 전환'))
await openEval()
txt = await bodyText()
ok('10-11 이 주간보호 36지표로 전환', txt.includes('36지표'))
ok('10-11 에 주야간보호 세트 표시', txt.includes('주야간보호'))
await shot('10-11-daycare-36-1440')
/* 홈은 사이드바 첫 버튼 */
await page.getByRole('button', { name: /일일 현황판/ }).first().click()
await page.waitForTimeout(600)
ok('일일 현황판이 주간보호 수급자(5명)로', (await bodyText()).includes('입소 5') || (await bodyText()).includes('현원 5'))
await shot('home-daycare-1440')
/* 원래 기관으로 복귀 */
await page.locator('[data-org-switch]').first().click()
await page.waitForTimeout(300)
await page.locator('[data-org-option="org-areum-home"]').click()
await page.waitForTimeout(800)
st = await stateOf()
ok('원래 기관(공동생활가정)으로 복귀', st.activeOrg === 'org-areum-home', st.activeOrg)
ok('복귀 후 수급자 9명', (st.residents ?? []).length === 9, String((st.residents ?? []).length))
await openEval()
ok('복귀 후 10-11 40지표', (await bodyText()).includes('40지표'))
await shot('10-11-home-40-1440')

/* ── ②-b 회원가입(복수 사업체) ──────────────────── */
const rnd = String(Date.now()).slice(-8)
const codeA = '7' + rnd + '01'
const codeB = '7' + rnd + '02'
await page.goto(BASE + '#apply', { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
ok('회원가입 화면 — 업체·대표자·사업체 3단', (await bodyText()).includes('업체(법인·기관) 정보') && (await bodyText()).includes('대표자 정보 · 관리자 로그인') && (await bodyText()).includes('운영 사업체(기관기호)'))
await page.getByPlaceholder('예) 아름다운복지재단').fill('테스트복지재단')
await page.getByPlaceholder('000-00-00000').fill('123-45-67890')
await page.getByPlaceholder('031-000-0000').fill('031-777-7777')
await page.getByPlaceholder('경기도 000시 000로 00').fill('경기도 김포시 테스트로 1')
await page.getByPlaceholder('예) 홍길동').fill('홍길동')
await page.getByPlaceholder('010-0000-0000').fill('010-2222-3333')
await page.getByPlaceholder('example@example.kr').fill('test@example.kr')
await page.getByPlaceholder('예) areum-ceo').fill('test-ceo')
await page.getByPlaceholder('••••').fill('1234')
/* 사업체 2개 */
await page.getByRole('button', { name: '2개', exact: true }).click()
await page.waitForTimeout(300)
ok("사업체 2개 줄 생성", (await page.locator('[aria-label$="번째 사업체 장기요양기관기호"]').count()) === 2)
await page.getByPlaceholder('예) 아름다운요양원').fill('테스트요양원')
await page.getByLabel('1번째 사업체 장기요양기관기호').fill(codeA)
await page.getByPlaceholder('예) 아름다운주간보호').fill('테스트주간보호')
await page.getByLabel('2번째 사업체 장기요양기관기호').fill(codeB)
/* 두 번째 사업체 유형 주야간보호 */
await page.getByRole('button', { name: '주야간보호', exact: true }).nth(1).click()
await page.waitForTimeout(200)
txt = await bodyText()
ok('신청 요약에 사업체 2개·평가 세트', txt.includes('신청 요약') && txt.includes('사업체 2개'))
await shot('apply-2units-1440')
await page.locator('input[type="checkbox"]').last().check()
await page.getByRole('button', { name: '가입 신청' }).click()
await page.waitForTimeout(800)
txt = await bodyText()
ok('가입 신청 접수 완료', txt.includes('가입 신청을 접수했습니다'))
ok('접수 화면에 사업체 2개·기관기호', txt.includes('테스트주간보호') && txt.includes(codeB.slice(0, 3)))
await shot('apply-done-1440')
const applyId = await page.evaluate(() => (JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}').hq?.members ?? []).at(-1)?.id)
st = await stateOf()
const newMember = (st.hq?.members ?? []).find((m) => m.id === applyId)
ok('회원사로 저장 — 승인대기', newMember?.status === '승인대기', newMember?.status)
ok('회원사에 사업체 2개 저장', (newMember?.orgs ?? []).length === 2, String((newMember?.orgs ?? []).length))

/* ── ②-c 본사 승인 → 기관기호 확인 ───────────────── */
await page.goto(BASE + '#hq', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
txt = await bodyText()
ok('#hq 진입 — 본사 운영자 로그인', txt.includes('본사 운영자 로그인') || txt.includes('본사 계정'))
await shot('hq-login-1440')
await page.getByLabel('본사 비밀번호').fill('0000')
await page.getByRole('button', { name: '본사 로그인' }).click()
await page.waitForTimeout(1000)
txt = await bodyText()
ok('본사 슈퍼어드민 진입', txt.includes('본사 슈퍼어드민') || txt.includes('HQ'))
await page.getByRole('button', { name: /회원사 관리/ }).first().click()
await page.waitForTimeout(600)
await page.getByPlaceholder('기관명·대표·연락처').fill('테스트복지재단')
await page.waitForTimeout(500)
await shot('hq-member-pending-1440')
const row = page.locator('tr', { hasText: '테스트복지재단' }).first()
ok('회원사 목록에 신청 기관', (await row.count()) > 0)
await row.getByRole('button', { name: '상세' }).first().click()
await page.waitForTimeout(600)
txt = await bodyText()
ok('상세에 운영 사업체 2개·기관기호', txt.includes('운영 사업체(기관기호) 2개') && txt.includes('테스트주간보호'))
await shot('hq-member-detail-1440')
await page.getByRole('button', { name: '닫기' }).first().click()
await page.waitForTimeout(300)
await row.getByRole('button', { name: '승인' }).first().click()
await page.waitForTimeout(700)
st = await stateOf()
ok('본사 승인 완료', (st.hq?.members ?? []).find((m) => m.id === applyId)?.status === '활성')

/* ── 원격 지원 — 본사→회원사 화면, 상단 띠로만 표시 ── */
await page.getByPlaceholder('기관명·대표·연락처').fill('아름다운요양원')
await page.waitForTimeout(400)
const prow = page.locator('tr', { hasText: '아름다운요양원' }).first()
await prow.getByRole('button', { name: '원격 지원' }).first().click()
await page.waitForTimeout(900)
txt = await bodyText()
ok('원격 지원 진입 — 상단 띠 표시', txt.includes('원격 지원 중'))
ok('원격 중에도 요양원 화면에 HQ 버튼 없음', (await page.locator('header button').filter({ hasText: /^HQ$/ }).count()) === 0)
await shot('remote-banner-1440')
await page.getByRole('button', { name: '본사 어드민으로 복귀' }).first().click()
await page.waitForTimeout(800)
ok('원격 종료 후 본사 어드민 복귀', (await bodyText()).includes('회원사 관리'))

/* ── ③ 서비스 제어 ─────────────────────────────── */
await page.getByRole('button', { name: /서비스 제어/ }).first().click()
await page.waitForTimeout(700)
txt = await bodyText()
ok('HQ-6 서비스 제어 화면', txt.includes('메뉴 대분류 일괄 On/Off') && txt.includes('실버케어존 재무회계'))
await shot('hq-control-1440')
/* 12번 재무회계 끄기 */
await page.locator('[data-svc-switch="12"]').click()
await page.waitForTimeout(600)
st = await stateOf()
ok('12번 재무회계 스위치 꺼짐 저장', st.hq?.service?.groups?.['12']?.on === false)
/* 공지 띠 켜기 */
await page.getByPlaceholder('예) 12월 6일 02:00~04:00 정기 점검').fill('12월 6일 02:00~04:00 정기 점검 — 저장은 자동으로 이어집니다.')
await page.getByRole('button', { name: /표시하기/ }).click()
await page.waitForTimeout(500)
st = await stateOf()
ok('공지 띠 켜짐 저장', st.hq?.service?.banner?.on === true)
await shot('hq-control-off12-banner-1440')
/* 요양원 화면으로 복귀 */
await page.getByRole('button', { name: /로그아웃/ }).first().click()
await page.waitForTimeout(900)
txt = await bodyText()
ok('요양원 화면 복귀', txt.includes('일일 현황판'))
ok('본사 공지 띠 표시', txt.includes('12월 6일 02:00~04:00'))
const groups = await page.evaluate(() =>
  Array.from(document.querySelectorAll('aside nav > div > button')).map((b) => b.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean),
)
ok('12번 재무회계 메뉴 숨김', !groups.some((g) => g.startsWith('12')), groups.slice(0, 12).join(' / '))
await shot('member-banner-12hidden-1440')
/* 되돌리기 — 12번 켜고 띠 끄기 */
await page.goto(BASE + '#hq', { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await page.getByLabel('본사 비밀번호').fill('0000')
await page.getByRole('button', { name: '본사 로그인' }).click()
await page.waitForTimeout(900)
await page.getByRole('button', { name: /서비스 제어/ }).first().click()
await page.waitForTimeout(600)
await page.locator('[data-svc-switch="12"]').click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: '끄기' }).first().click()
await page.waitForTimeout(400)
st = await stateOf()
ok('12번 재무회계 원복', st.hq?.service?.groups?.['12']?.on === true)
ok('공지 띠 원복', st.hq?.service?.banner?.on === false)
await page.getByRole('button', { name: /로그아웃/ }).first().click()
await page.waitForTimeout(800)

/* ── 등록 서명 원클릭 날인 (PC) ───────────────────── */
await goMenu('2-1')
await page.waitForTimeout(500)
const stampBtn = page.locator('[data-sign-now="staff"]').first()
ok('결재란 [서명하기] 버튼 있음', (await stampBtn.count()) > 0)
await stampBtn.click()
await page.waitForTimeout(600)
let ds = await stateOf()
let lastSign = Object.values(ds.docSigns ?? {}).at(-1)
ok('등록 서명이 바로 날인됨(모달 없이)', (await page.locator('[data-sign-mode]').count()) === 0 && !!lastSign)
ok('날인 기록 source=registered', lastSign?.source === 'registered', String(lastSign?.source))
ok('날인 서명 이미지가 등록 서명(SVG)', String(lastSign?.dataUrl ?? '').startsWith('data:image/svg'))
await shot('sign-oneclick-1440')
/* 다시 쓰기 — 데스크톱에서는 최초 등록 안내 + QR */
await page.locator('[data-rewrite="staff"]').first().click()
await page.waitForTimeout(600)
txt = await bodyText()
ok('다시 쓰기는 서명 창(PC는 휴대폰 등록 안내·QR)', txt.includes('최초 서명 등록은 본인 휴대폰') || txt.includes('QR'))
await shot('sign-rewrite-desktop-1440')
await page.getByRole('button', { name: '닫기' }).last().click()
await page.waitForTimeout(300)

/* ── 대표 계정 — 8-1·8-11 관리 기능 통합 ──────────── */
const ceoPage = await ctx.newPage()
await ceoPage.goto(BASE, { waitUntil: 'networkidle' })
await ceoPage.waitForTimeout(800)
if (await ceoPage.getByLabel('로그아웃').count()) {
  await ceoPage.getByLabel('로그아웃').first().click()
  await ceoPage.waitForTimeout(600)
}
if (await ceoPage.getByRole('button', { name: '휴대폰 번호' }).count()) {
  await ceoPage.getByRole('button', { name: '휴대폰 번호' }).first().click()
  await ceoPage.getByLabel('휴대폰 번호').fill('010-0000-0002')
  await ceoPage.getByRole('button', { name: '로그인', exact: true }).click()
  await ceoPage.waitForTimeout(900)
}
await ceoPage.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('8-1')
await ceoPage.waitForTimeout(300)
await ceoPage.locator('nav button[title^="8-1 "]').first().click()
await ceoPage.waitForTimeout(700)
txt = await ceoPage.evaluate(() => document.body.innerText.replace(/\s+/g, ' '))
ok('대표 계정 8-1 — 대표 모드 안내', txt.includes('대표(원장) 모드'))
ok('대표 계정 — 초대 탭 열림', (await ceoPage.getByRole('button', { name: /직원 초대 · 가입 승인/ }).first().isDisabled()) === false)
ok('대표 계정 — 계정 잠금 탭 열림', (await ceoPage.getByRole('button', { name: /계정 잠금/ }).first().isDisabled()) === false)
await ceoPage.screenshot({ path: `${OUT}/${TAG}-8-1-ceo-1440.png` })
await ceoPage.getByRole('button', { name: /8-11 권한 설정/ }).first().click()
await ceoPage.waitForTimeout(700)
const permCell = ceoPage.locator('table td button').first()
const cellCount = await ceoPage.locator('table td button').count()
ok('대표 계정 — 8-11 매트릭스 조작 가능', cellCount > 0, `cells=${cellCount}`)
if (cellCount > 0) {
  const before = JSON.stringify((await stateOf()).permMatrix)
  await permCell.click()
  await ceoPage.waitForTimeout(500)
  const after = JSON.stringify((await stateOf()).permMatrix)
  ok('8-11 셀 클릭이 저장됨(대표)', before !== after)
  await permCell.click()
  await ceoPage.waitForTimeout(400)
}
await ceoPage.screenshot({ path: `${OUT}/${TAG}-8-11-ceo-1440.png` })
await ceoPage.close()

/* ── 최소 권한 — 요양보호사는 초대·잠금 불가 ─────────── */
const pp = await ctx.newPage()
await pp.goto(BASE, { waitUntil: 'networkidle' })
await pp.waitForTimeout(800)
/* 지금 로그인(시설장)에서 로그아웃하고 요양보호사 계정으로 들어간다 */
if (await pp.getByLabel('로그아웃').count()) {
  await pp.getByLabel('로그아웃').first().click()
  await pp.waitForTimeout(700)
}
if (await pp.getByRole('button', { name: '휴대폰 번호' }).count()) {
  await pp.getByRole('button', { name: '휴대폰 번호' }).first().click()
  await pp.getByLabel('휴대폰 번호').fill('010-0000-0003')
  await pp.getByRole('button', { name: '로그인', exact: true }).click()
  await pp.waitForTimeout(900)
}
await pp.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('8-1')
await pp.waitForTimeout(300)
await pp.locator('nav button[title^="8-1 "]').first().click()
await pp.waitForTimeout(700)
const invBtn = pp.getByRole('button', { name: /직원 초대 · 가입 승인/ }).first()
ok('요양보호사는 초대 탭 잠김', (await invBtn.isDisabled()) === true)
await pp.screenshot({ path: `${OUT}/${TAG}-8-1-permguard-1440.png` })
await pp.close()

/* ── 예전 저장본(v25) 마이그레이션 — 입력값 보존 ────── */
const mig = await ctx.newPage()
await mig.goto(BASE, { waitUntil: 'networkidle' })
await mig.waitForTimeout(900)
const hadV26 = await mig.evaluate(() => !!localStorage.getItem('areumdaun-care-v26'))
if (hadV26) {
  await mig.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('areumdaun-care-v26'))
    s.residents[0].name = '어1-이전저장'
    delete s.orgs
    delete s.activeOrg
    delete s.orgData
    s.v = 25
    localStorage.removeItem('areumdaun-care-v26')
    localStorage.setItem('areumdaun-care-v25', JSON.stringify(s))
  })
  await mig.reload({ waitUntil: 'networkidle' })
  await mig.waitForTimeout(900)
  if (await mig.getByRole('button', { name: '휴대폰 번호' }).count()) {
    await mig.getByRole('button', { name: '휴대폰 번호' }).first().click()
    await mig.getByLabel('휴대폰 번호').fill('010-0000-0001')
    await mig.getByRole('button', { name: '로그인', exact: true }).click()
    await mig.waitForTimeout(900)
  }
  const ms2 = await mig.evaluate(() => JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}'))
  ok('v25 저장본 → v26 자동 정리(기관기호 2개)', (ms2.orgs ?? []).length === 2, String((ms2.orgs ?? []).length))
  ok('이전 입력값 보존', (ms2.residents ?? [])[0]?.name === '어1-이전저장', (ms2.residents ?? [])[0]?.name)
  ok('마이그레이션 후에도 대표님 어드민 없음', !(await mig.evaluate(() => document.body.innerText)).includes('대표님 어드민'))
}
await mig.close()

/* ── 가로 넘침·콘솔 오류 (1440) ─────────────────── */
const wide = {}
for (const [name, act] of [
  ['home', async () => page.getByRole('button', { name: /일일 현황판/ }).first().click()],
  ['8-1', async () => goMenu('8-1')],
  ['9-1-support', async () => { await goMenu('9-1'); await page.getByRole('button', { name: '본사 지원 · 문의' }).first().click() }],
  ['10-11', async () => openEval()],
]) {
  await act()
  await page.waitForTimeout(500)
  wide[name] = await overflow()
}
ok('데스크톱(1440) 가로 넘침 0', Object.values(wide).every((v) => v === 0), JSON.stringify(wide))

/* ── 모바일(390) ────────────────────────────────── */
const mob = await ctx.newPage()
mob.on('console', (m) => { if (m.type() === 'error') errors.push('MOBILE ' + m.text()) })
mob.on('pageerror', (e) => errors.push('MOBILE PAGEERROR ' + e.message))
await mob.setViewportSize({ width: 390, height: 844 })
await mob.goto(BASE, { waitUntil: 'networkidle' })
await mob.waitForTimeout(900)
if (await mob.getByRole('button', { name: '휴대폰 번호' }).count()) {
  await mob.getByRole('button', { name: '휴대폰 번호' }).first().click()
  await mob.getByLabel('휴대폰 번호').fill('010-0000-0001')
  await mob.getByRole('button', { name: '로그인', exact: true }).click()
  await mob.waitForTimeout(900)
}
const mOverflow = async () => mob.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth))
const mHome = await mOverflow()
await mob.screenshot({ path: `${OUT}/${TAG}-home-390.png` })
/* 기관기호 드롭다운 */
await mob.locator('[data-org-switch]').first().click()
await mob.waitForTimeout(400)
const mDrop = await mOverflow()
await mob.screenshot({ path: `${OUT}/${TAG}-org-switch-390.png` })
await mob.locator('[data-org-option="org-areum-day"]').click()
await mob.waitForTimeout(800)
const mDay = await mOverflow()
await mob.screenshot({ path: `${OUT}/${TAG}-home-daycare-390.png` })
/* 메뉴 서랍에서 8-1 */
await mob.getByRole('button', { name: '메뉴 열기' }).first().click()
await mob.waitForTimeout(500)
await mob.locator('aside').getByRole('button', { name: /직원 정보관리|8-1/ }).first().click().catch(async () => {
  await mob.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('8-1')
  await mob.waitForTimeout(300)
  await mob.locator('nav button[title^="8-1 "]').first().click()
})
await mob.waitForTimeout(800)
const m81 = await mOverflow()
await mob.screenshot({ path: `${OUT}/${TAG}-8-1-390.png` })
ok('모바일(390) 가로 넘침 0', [mHome, mDrop, mDay, m81].every((v) => v === 0), JSON.stringify({ mHome, mDrop, mDay, m81 }))
/* 회원가입·본사 화면 모바일 */
await mob.goto(BASE + '#apply', { waitUntil: 'networkidle' })
await mob.waitForTimeout(700)
const mApply = await mOverflow()
await mob.screenshot({ path: `${OUT}/${TAG}-apply-390.png` })
await mob.goto(BASE + '#hq', { waitUntil: 'networkidle' })
await mob.waitForTimeout(700)
const mHq = await mOverflow()
await mob.screenshot({ path: `${OUT}/${TAG}-hq-login-390.png` })
ok('모바일 회원가입·본사 로그인 넘침 0', mApply === 0 && mHq === 0, JSON.stringify({ mApply, mHq }))

/* ── 모바일 최초 서명: 패드로 서명 → 최초 서명 등록 ── */
const mp = await ctx.newPage()
mp.on('console', (m) => { if (m.type() === 'error') errors.push('MOBILE-SIGN ' + m.text()) })
mp.on('pageerror', (e) => errors.push('MOBILE-SIGN PAGEERROR ' + e.message))
await mp.setViewportSize({ width: 390, height: 844 })
await mp.goto(BASE, { waitUntil: 'networkidle' })
await mp.waitForTimeout(800)
if (await mp.getByLabel('로그아웃').count()) {
  await mp.getByLabel('로그아웃').first().click()
  await mp.waitForTimeout(600)
}
if (await mp.getByRole('button', { name: '휴대폰 번호' }).count()) {
  await mp.getByRole('button', { name: '휴대폰 번호' }).first().click()
  await mp.getByLabel('휴대폰 번호').fill('010-0000-0003')
  await mp.getByRole('button', { name: '로그인', exact: true }).click()
  await mp.waitForTimeout(900)
}
await mp.getByRole('button', { name: '메뉴 열기' }).first().click()
await mp.waitForTimeout(400)
await mp.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('2-1')
await mp.waitForTimeout(300)
await mp.locator('nav button[title^="2-1 "]').first().click()
await mp.waitForTimeout(800)
const mBtn = mp.locator('[data-sign-now="staff"]').first()
if (await mBtn.count()) {
  await mBtn.click()
  await mp.waitForTimeout(700)
  const pad = mp.locator('canvas[data-sign-pad]')
  ok('모바일 최초 서명 — 서명 패드 열림', (await pad.count()) > 0)
  const box = await pad.boundingBox()
  if (box) {
    await mp.mouse.move(box.x + 40, box.y + 90)
    await mp.mouse.down()
    for (let i = 1; i <= 12; i++) await mp.mouse.move(box.x + 40 + i * 18, box.y + 90 + Math.sin(i) * 22)
    await mp.mouse.up()
    await mp.waitForTimeout(300)
  }
  await mp.screenshot({ path: `${OUT}/${TAG}-sign-pad-390.png` })
  await mp.getByRole('button', { name: /서명 완료/ }).first().click()
  await mp.waitForTimeout(800)
  const ms = await stateOf()
  const sig3 = ms.signatures?.['staff:직3']
  const dsign = Object.values(ms.docSigns ?? {}).at(-1)
  ok('모바일 서명 — 결재란에 날인(source=touch)', dsign?.source === 'touch', String(dsign?.source))
  ok('모바일 서명 — 최초 서명으로 저장', !!sig3?.dataUrl)
  await mp.screenshot({ path: `${OUT}/${TAG}-sign-after-390.png` })
} else {
  ok('모바일 최초 서명 — 서명 버튼 있음', false)
}
await mp.close()

ok('콘솔 오류 0', errors.length === 0, errors.slice(0, 5).join(' | '))
console.log(`\n== ${TAG} : PASS ${pass} / FAIL ${fail} ==`)
await browser.close()
process.exit(fail ? 1 : 0)
