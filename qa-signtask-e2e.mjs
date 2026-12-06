import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2026-12-06 — 근골격계 정식 양식 + 열람 및 서명 요청 E2E
 * ① 관리자(대표 staff02)가 5-5·5-6에서 [열람 및 서명 요청] 발송(전체 직원 / 운영위원)
 * ② 직원(직6 최은정) 홈 배너 → 내 서명·제출함 → 조사표 작성 → 서명 제출
 * ③ 운영위원 #sign 링크 → 본인 선택 → 열람 → 손서명 → 제출
 * ④ 관리자 취합 현황 → [최종 결재] → 5번(m-8-8) 반영
 *
 * 저장본(localStorage)은 기기마다 따로이므로, 각 역할은 컨텍스트를 나누고
 * 상태를 넘겨 주며 검사한다(한 기기의 저장본을 다음 사람이 이어받는 시제품 구조 그대로).
 */

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8401)
const KEY = 'areumdaun-care-v33'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(ROOT, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch {
    res.writeHead(404)
    res.end('nf')
  }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const BASE = `http://127.0.0.1:${PORT}/careon/`
const DL = '/workspace/downloads'

let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const errors = []
const wire = (p) => {
  p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
}

async function login(page, id) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const box = page.getByLabel('아이디', { exact: true })
  if (!(await box.count())) return
  await box.fill(id)
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1400)
}

/** 그 컨텍스트의 저장본을 다른 사람 것으로 바꿔 끼운다(세션 포함) */
async function seed(page, state, session) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(500)
  await page.evaluate(
    ([k, json]) => localStorage.setItem(k, json),
    [KEY, JSON.stringify({ ...state, session })],
  )
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1400)
}

const readState = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)

async function go(page, no, text) {
  const search = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill(no)
  await page.waitForTimeout(320)
  await page.locator('nav:visible button').filter({ hasText: text }).first().click()
  await page.waitForTimeout(950)
}

async function draw(page, scope) {
  const canvas = scope ? page.locator(scope).locator('canvas').first() : page.locator('canvas').first()
  await canvas.scrollIntoViewIfNeeded()
  const b = await canvas.boundingBox()
  await page.mouse.move(b.x + 30, b.y + b.height * 0.6)
  await page.mouse.down()
  for (let i = 0; i < 22; i++) await page.mouse.move(b.x + 30 + i * 7, b.y + b.height * 0.6 - Math.sin(i / 2.2) * 26, { steps: 2 })
  await page.mouse.up()
  await page.waitForTimeout(250)
}

/* ───────── ① 관리자 — 두 건의 요청 발송 ───────── */
const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const admin = await adminCtx.newPage()
wire(admin)
admin.setDefaultTimeout(25000)
await login(admin, 'staff02')
ok('관리자 로그인', (await admin.getByText('일일 현황').count()) > 0)

await go(admin, '5-5', '5-5')
const reqBtn = admin.locator('[data-signtask-open] button').first()
ok('5-5 화면에 [열람 및 서명 요청] 버튼', (await reqBtn.count()) > 0)
await reqBtn.click()
await admin.waitForTimeout(500)
ok('요청 창 — 유형 기본 "양식 작성·서명 제출"', (await admin.locator('[data-signtask-kind="write"][aria-pressed="true"]').count()) > 0)
ok('요청 창 — 대상 기본 "전체 직원"', (await admin.locator('[data-signtask-group="all"][aria-pressed="true"]').count()) > 0)
await admin.screenshot({ path: `${DL}/_shot-request-modal.png` })
await admin.locator('[data-signtask-send] button').click()
await admin.waitForTimeout(1000)

await go(admin, '5-6', '5-6')
await admin.locator('[data-signtask-open] button').first().click()
await admin.waitForTimeout(500)
ok('5-6 요청 창 — 대상 기본 "운영위원"', (await admin.locator('[data-signtask-group="committee"][aria-pressed="true"]').count()) > 0)
await admin.locator('[data-signtask-pick] button').filter({ hasText: '박정숙' }).first().click()
await admin.locator('[data-signtask-pick] button').filter({ hasText: '최영수' }).first().click()
await admin.locator('[data-signtask-send] button').click()
await admin.waitForTimeout(1000)

const S1 = await readState(admin)
const tasks = S1.signTasks ?? []
ok('요청 2건 생성', tasks.length === 2, tasks.map((t) => `${t.title}(${t.targets.length}명)`).join(' / '))
const msdTask = tasks.find((t) => t.kind === 'write')
const readTask = tasks.find((t) => t.kind === 'read')
ok('전체 직원 요청 대상 수', msdTask.targets.length === 7, `${msdTask.targets.length}명`)
ok('운영위원 요청 대상 수', readTask.targets.length === 2, `${readTask.targets.length}명`)

/* ───────── ② 직원(최은정) — 홈 배너 → 조사표 작성 → 서명 제출 ───────── */
const staffCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
const staff = await staffCtx.newPage()
wire(staff)
staff.setDefaultTimeout(25000)
await seed(staff, S1, { userId: '직6', at: new Date().toISOString() })
const banner = staff.locator('[data-signtask-banner]')
ok('직원 홈 — 열람 및 서명 요청 배너', (await banner.count()) > 0)
await staff.screenshot({ path: `${DL}/careon-staff-inbox.png` })
await banner.getByRole('button', { name: /열람 및 서명 요청함 열기/ }).click()
await staff.waitForTimeout(1000)
ok('내 서명·제출함 열림', (await staff.locator('[data-mysign-inbox]').count()) > 0)
ok('직원 화면에는 취합·결재 탭 없음', (await staff.locator('[data-signtab="board"]').count()) === 0)
await staff.screenshot({ path: `${DL}/_shot-staff-inbox-list.png` })

await staff.locator('[data-mysign-open] button').first().click()
await staff.waitForTimeout(800)
ok('조사표 편집기 열림', (await staff.locator('[data-msd]').count()) > 0)
ok('1쪽 머리 자동 프리필(성명)', (await staff.locator('[data-msd-field="name"]').first().inputValue()) === '최은정', await staff.locator('[data-msd-field="name"]').first().inputValue())

await staff.locator('[data-msd-question="1"] button').nth(3).click()
await staff.waitForTimeout(150)
await staff.locator('[data-msd-any="yes"]').first().scrollIntoViewIfNeeded()
await staff.locator('[data-msd-any="yes"]').first().click()
await staff.waitForTimeout(300)
ok('II "예" → 6개 부위 표 활성', (await staff.locator('[data-msd-part="back"]').count()) > 0)
for (const [part, field, opt] of [
  ['back', 'period', '1~6개월 미만'],
  ['back', 'level', '중간 통증'],
  ['back', 'freq', '1달에 1번'],
  ['back', 'lastWeek', '예'],
  ['back', 'action', '병원·한의원 치료'],
  ['shoulder', 'side', '오른쪽'],
  ['shoulder', 'level', '약한 통증'],
]) {
  const el = staff.locator(`[data-msd-part="${part}"][data-msd-field="${field}"][data-msd-opt="${opt}"]`).first()
  await el.scrollIntoViewIfNeeded()
  await el.click()
  await staff.waitForTimeout(120)
}
ok('2쪽 체크 반영(허리·어깨)', (await staff.locator('[data-msd-part="back"][data-msd-field="level"][data-msd-opt="중간 통증"][aria-pressed="true"]').count()) > 0)

const sigScope = '[data-mysign-sign]'
await staff.locator(sigScope).scrollIntoViewIfNeeded()
const hasPad = await staff.locator(`${sigScope} canvas`).count()
if (hasPad) await draw(staff, sigScope)
else ok('등록된 본인 서명으로 제출(서명 패드 없음)', true)
await staff.waitForTimeout(300)
await staff.screenshot({ path: `${DL}/careon-msd-form.png`, fullPage: true })
const submitBtn = staff.locator('[data-mysign-submit] button')
ok('제출 버튼 활성(서명 후)', !(await submitBtn.isDisabled()))
await submitBtn.click()
await staff.waitForTimeout(1200)
const S2 = await readState(staff)
const t2 = S2.signTasks.find((x) => x.kind === 'write')
const myRow = t2.targets.find((x) => x.key === 'staff:직6')
ok('직원 제출 저장', myRow.state === 'done' && !!myRow.signature && !!myRow.data, `${myRow.state} · ${myRow.signedAt?.slice(0, 16)}`)
const msdSaved = myRow.data ? JSON.parse(myRow.data) : null
ok('제출 조사표 값 — 허리 통증', !!msdSaved?.parts?.back?.checked && msdSaved.parts.back.level === '중간 통증' && msdSaved.anyPain === 'yes')

/* ───────── ③ 운영위원 — #sign 링크 서명 ───────── */
const guestCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
const guest = await guestCtx.newPage()
wire(guest)
guest.setDefaultTimeout(25000)
await seed(guest, S2, { userId: '', at: '' })
await guest.goto(`${BASE}#sign/${readTask.id}`, { waitUntil: 'networkidle' })
await guest.waitForTimeout(900)
ok('운영위원 링크 — 본인 선택 화면', (await guest.locator('[data-signtask-picker]').count()) > 0)
await guest.locator('[data-signtask-pick="위원:위3"]').click()
await guest.waitForTimeout(700)
ok('운영위원 — 서명 패드 열림', (await guest.locator('canvas').count()) > 0)
await guest.screenshot({ path: `${DL}/_shot-guest-sign.png` })
await draw(guest)
await guest.locator('[data-signtask-submit] button').click()
await guest.waitForTimeout(1000)
const S3 = await readState(guest)
const gRow = S3.signTasks.find((x) => x.kind === 'read').targets.find((x) => x.key === '위원:위3')
ok('운영위원 서명 제출', gRow.state === 'done' && !!gRow.signature, gRow.state)

/* ───────── ④ 관리자 — 취합 현황 → 최종 결재 ───────── */
const admin2 = await adminCtx.newPage()
wire(admin2)
admin2.setDefaultTimeout(25000)
await seed(admin2, S3, { userId: '직2', at: new Date().toISOString() })
await go(admin2, '5-7', '5-7')
await admin2.waitForTimeout(800)
ok('취합 현황 카드', (await admin2.locator('[data-signtask-board]').count()) > 0)
const boardText = await admin2.locator('[data-signtask-board]').innerText()
ok('취합 현황 — 직원 1/7명 완료', /1\/7명 완료/.test(boardText), (boardText.match(/\d+\/\d+명[^\n]*/g) ?? []).join(' | ').slice(0, 120))
ok('취합 현황 — 운영위원 1/2명 완료', /1\/2명 완료/.test(boardText))
await admin2.locator('[data-signtask-board]').screenshot({ path: `${DL}/_board-pre.png` })

await admin2.locator(`[data-signtask-toggle="${msdTask.id}"] button`).click()
await admin2.waitForTimeout(600)
await admin2.locator('[data-signtask-board]').screenshot({ path: `${DL}/_board-mid.png` })
await admin2.locator(`[data-signtask-approve="${msdTask.id}"] button`).click()
await admin2.waitForTimeout(1000)
const S4 = await readState(admin2)
const t4 = S4.signTasks.find((x) => x.kind === 'write')
const row4 = (S4.records['m-8-8'] ?? []).find((r) => r.values.staff === '직6' && String(r.values.year) === '2026')
ok('최종 결재 완료', t4.status === 'approved' && !!t4.approvedBy, `${t4.status} · ${t4.approvedBy}`)
ok('5번(m-8-8) 반영 — 최은정 근골격계 유소견', row4?.values.musculo === '유소견', `${row4?.values.musculo} · ${row4?.values.musculoParts}`)
ok('5번 반영 — 검진일·서명일 기록', !!row4?.values.date && !!row4?.values.sigAt, `${row4?.values.date} / ${row4?.values.sigAt}`)
await admin2.locator('[data-signtask-board]').screenshot({ path: `${DL}/_board-post.png` })

console.log('errors:', errors.slice(0, 8))
console.log(`\n${pass} PASS / ${fail} FAIL`)
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
