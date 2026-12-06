import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

/* 라이브(GitHub Pages) 확인 — 근골격계 정식 양식 + 열람 및 서명 요청
 *  배포본에서 ① 정식 조사표(1·2쪽) ② 요청 발송 ③ 직원 제출 ④ 운영위원 #sign ⑤ 취합·최종 결재
 */
const BASE = 'https://mensa1905.github.io/careon/'
const KEY = 'areumdaun-care-v33'
const OUT = '/workspace/downloads'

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
  await page.waitForTimeout(600)
  const box = page.getByLabel('아이디', { exact: true })
  if (!(await box.count())) return
  await box.fill(id)
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1600)
}
async function seed(page, state, session) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(600)
  await page.evaluate(([k, json]) => localStorage.setItem(k, json), [KEY, JSON.stringify({ ...state, session })])
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1600)
}
const readState = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)
async function go(page, no, text) {
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(no)
  await page.waitForTimeout(350)
  await page.locator('nav:visible button').filter({ hasText: text }).first().click()
  await page.waitForTimeout(1100)
}
async function draw(page, scope) {
  const canvas = scope ? page.locator(scope).locator('canvas').first() : page.locator('canvas').first()
  await canvas.scrollIntoViewIfNeeded()
  const b = await canvas.boundingBox()
  await page.mouse.move(b.x + 30, b.y + b.height * 0.6)
  await page.mouse.down()
  for (let i = 0; i < 20; i++) await page.mouse.move(b.x + 30 + i * 7, b.y + b.height * 0.6 - Math.sin(i / 2.2) * 24, { steps: 2 })
  await page.mouse.up()
  await page.waitForTimeout(250)
}

/* ① 관리자 — 5-5 정식 양식 + 요청 발송 */
const ACTX = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const admin = await ACTX.newPage()
wire(admin)
admin.setDefaultTimeout(30000)
await login(admin, 'staff02')
ok('라이브 로그인', (await admin.getByText('일일 현황').count()) > 0)

await go(admin, '5-5', '5-5')
ok('5-5 정식 조사표 — 인적·작업 표', (await admin.locator('[data-msd-field="name"]').count()) > 0)
ok('5-5 정식 조사표 — 문항 1~5', (await admin.locator('[data-msd-question="5"]').count()) > 0)
await admin.locator('[data-msd-any="yes"]').first().scrollIntoViewIfNeeded()
await admin.locator('[data-msd-any="yes"]').first().click()
await admin.waitForTimeout(400)
ok('5-5 정식 조사표 — 6개 부위 × 6질문', (await admin.locator('[data-msd-part="leg"]').count()) > 0)
await admin.getByRole('button', { name: /^조사표 인쇄$/ }).first().click()
await admin.waitForTimeout(1400)
const pages = await admin.evaluate(() => document.querySelectorAll('.print-layer .print-page').length)
const printTxt = await admin.evaluate(() => document.querySelector('.print-layer')?.innerText.replace(/\s+/g, ' ') ?? '')
ok('인쇄 — A4 두 장(1쪽·2쪽)', pages === 2, `${pages}장`)
ok('인쇄 — 원본 문구', /근골격계 증상 조사표/.test(printTxt) && /통증 부위/.test(printTxt) && /지금까지|지난 1주일/.test(printTxt))

await admin.locator('[data-signtask-open] button').first().click()
await admin.waitForTimeout(600)
await admin.locator('[data-signtask-send] button').click()
await admin.waitForTimeout(1200)
await go(admin, '5-6', '5-6')
await admin.locator('[data-signtask-open] button').first().click()
await admin.waitForTimeout(600)
await admin.locator('[data-signtask-pick] button').filter({ hasText: '한지훈' }).first().click()
await admin.locator('[data-signtask-send] button').click()
await admin.waitForTimeout(1200)
const S1 = await readState(admin)
ok('라이브 요청 2건 생성', (S1.signTasks ?? []).length === 2, (S1.signTasks ?? []).map((t) => `${t.title}(${t.targets.length})`).join(' / '))
const msdTask = S1.signTasks.find((t) => t.kind === 'write')
const readTask = S1.signTasks.find((t) => t.kind === 'read')
await admin.screenshot({ path: `${OUT}/_live-board0.png` })

/* ② 직원 — 홈 배너 → 조사표 → 제출 */
const SCTX = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
const staff = await SCTX.newPage()
wire(staff)
staff.setDefaultTimeout(30000)
await seed(staff, S1, { userId: '직3', at: new Date().toISOString() })
ok('라이브 홈 — 열람 및 서명 요청 배너', (await staff.locator('[data-signtask-banner]').count()) > 0)
await staff.screenshot({ path: `${OUT}/careon-staff-inbox.png` })
await staff.locator('[data-signtask-banner]').getByRole('button', { name: /열람 및 서명 요청함 열기/ }).click()
await staff.waitForTimeout(1100)
await staff.screenshot({ path: `${OUT}/_live-inbox-list.png` })
await staff.locator('[data-mysign-open] button').first().click()
await staff.waitForTimeout(900)
ok('라이브 내 서명·제출함 — 조사표 열림', (await staff.locator('[data-msd]').count()) > 0)
await staff.locator('[data-msd-any="yes"]').first().scrollIntoViewIfNeeded()
await staff.locator('[data-msd-any="yes"]').first().click()
await staff.waitForTimeout(350)
for (const [part, field, opt] of [
  ['back', 'period', '1~6개월 미만'],
  ['back', 'level', '심한 통증'],
  ['leg', 'level', '약한 통증'],
]) {
  const el = staff.locator(`[data-msd-part="${part}"][data-msd-field="${field}"][data-msd-opt="${opt}"]`).first()
  await el.scrollIntoViewIfNeeded()
  await el.click()
}
await staff.locator('[data-mysign-sign]').scrollIntoViewIfNeeded()
if (await staff.locator('[data-mysign-sign] canvas').count()) await draw(staff, '[data-mysign-sign]')
await staff.screenshot({ path: `${OUT}/careon-msd-form.png`, fullPage: true })
await staff.locator('[data-mysign-submit] button').click()
await staff.waitForTimeout(1400)
const S2 = await readState(staff)
const row2 = S2.signTasks.find((x) => x.kind === 'write').targets.find((x) => x.key === 'staff:직3')
ok('라이브 직원 제출', row2.state === 'done' && !!row2.data && !!row2.signature, row2.state)

/* ③ 운영위원 — #sign */
const GCTX = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', isMobile: true, hasTouch: true })
const guest = await GCTX.newPage()
wire(guest)
guest.setDefaultTimeout(30000)
await seed(guest, S2, { userId: '', at: '' })
await guest.goto(`${BASE}#sign/${readTask.id}`, { waitUntil: 'networkidle' })
await guest.waitForTimeout(1200)
ok('라이브 #sign — 본인 선택', (await guest.locator('[data-signtask-picker]').count()) > 0)
const pick = guest.locator('[data-signtask-pick]').filter({ hasText: '한지훈' }).first()
await pick.click()
await guest.waitForTimeout(800)
ok('라이브 #sign — 서명 패드', (await guest.locator('canvas').count()) > 0)
await guest.screenshot({ path: `${OUT}/_live-guest.png` })
await draw(guest)
await guest.locator('[data-signtask-submit] button').click()
await guest.waitForTimeout(1200)
const S3 = await readState(guest)
ok('라이브 운영위원 서명 제출', S3.signTasks.find((x) => x.kind === 'read').targets.find((x) => x.key === '위원:위6')?.state === 'done')

/* ④ 관리자 — 취합 → 최종 결재 */
const A2 = await ACTX.newPage()
wire(A2)
A2.setDefaultTimeout(30000)
await seed(A2, S3, { userId: '직2', at: new Date().toISOString() })
await go(A2, '5-7', '5-7')
const boardTxt = await A2.locator('[data-signtask-board]').innerText()
ok('라이브 취합 현황 — 1/7명 완료', /1\/7명 완료/.test(boardTxt))
ok('라이브 취합 현황 — 운영위원 1/1명 완료', /1\/1명 완료/.test(boardTxt))
await A2.locator(`[data-signtask-toggle="${msdTask.id}"] button`).click()
await A2.waitForTimeout(700)
await A2.screenshot({ path: `${OUT}/careon-sign-request-flow.png`, fullPage: true })
await A2.locator(`[data-signtask-approve="${msdTask.id}"] button`).click()
await A2.waitForTimeout(1400)
const S4 = await readState(A2)
const t4 = S4.signTasks.find((x) => x.kind === 'write')
const row4 = (S4.records['m-8-8'] ?? []).find((r) => r.values.staff === '직3' && String(r.values.year) === '2026')
ok('라이브 최종 결재', t4.status === 'approved', `${t4.status} · ${t4.approvedBy}`)
ok('라이브 5-8 반영 — 김미숙 유소견', row4?.values.musculo === '유소견', `${row4?.values.musculo} · ${row4?.values.musculoParts}`)

console.log('errors:', errors.slice(0, 8))
console.log(`\n${pass} PASS / ${fail} FAIL`)
await browser.close()
process.exit(fail ? 1 : 0)
