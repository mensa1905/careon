import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2026-12-07 — '모든 서명은 취소도 할 수 있게' 검증 (로컬 / LIVE=1 이면 라이브)
 *   ① 결재란 DocApproval — 서명 → 새로고침 유지 → 서명 취소 → 새로고침 후 취소 유지
 *   ② 2-1 요양기록지 영역별 서명(micro·multiple)
 *   ③ 3-2 투약기록 시간대/일자 제공자 서명(compact)
 *   ④ 1-1 개인편철 보호자 전자서명(계약서·동의서) — 요청 → 보호자 서명 → 취소
 *   ⑤ 10-12 전자서명 관리 목록의 [서명 취소]
 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const LIBDIR = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu'
process.env.LD_LIBRARY_PATH = [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
const PORT = Number(process.env.PORT ?? 8441)
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.mjs': 'text/javascript' }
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
const LIVE = !!process.env.LIVE
if (LIVE) server.close()
else await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const BASE = LIVE ? 'https://mensa1905.github.io/careon/' : `http://127.0.0.1:${PORT}/careon/`

let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}
const shots = process.env.SHOT_PREFIX ?? '/workspace/downloads/careon-sign-cancel'

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await ctx.newPage()
const errors = []
const dialogs = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('dialog', async (d) => {
  dialogs.push(d.message())
  await d.accept()
})

async function login(id) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  const loginId = page.getByLabel('아이디', { exact: true })
  if (await loginId.count()) {
    await loginId.fill(id)
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1600)
    const ack = page.getByRole('button', { name: /^확인$/ })
    if (await ack.count()) await ack.first().click()
  }
  await page.waitForTimeout(700)
}

async function openMenu(label, no) {
  const search = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
  if (await search.count()) {
    await search.fill(no)
    await page.waitForTimeout(400)
    const hit = page.locator('nav:visible button').filter({ hasText: label }).first()
    if (await hit.count()) {
      await hit.click()
      await page.waitForTimeout(1200)
      return true
    }
  }
  const btn = page.locator('aside button').filter({ hasText: label }).first()
  if (await btn.count()) {
    await btn.click()
    await page.waitForTimeout(1200)
    return true
  }
  return false
}

async function reload() {
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1400)
}

/* ─────────── ① 결재란 DocApproval (5-2 근무일정표) ─────────── */
await login(process.env.QA_USER ?? 'staff01')
ok('①-0 로그인', (await page.locator('aside button').count()) > 0)

const opened = await openMenu('근무일정표', '5-2')
ok('①-1 5-2 근무일정표 열기', opened)
const docBtn = page.getByRole('button', { name: /결재·서명/ }).first()
ok('①-2 [결재·서명] 버튼', (await docBtn.count()) > 0)
await docBtn.click()
await page.waitForTimeout(900)
const approval = page.locator('[data-doc-approval]').last()
ok('①-3 결재란 열림', (await approval.count()) > 0)

const staffCell = approval.locator('[data-sign-now="staff"]')
if (await staffCell.count()) {
  await staffCell.first().click()
  await page.waitForTimeout(900)
}
const signedNow = await approval.locator('img[alt*="서명"]').count()
ok('①-4 담당자 칸 서명됨', signedNow > 0, `서명 이미지 ${signedNow}`)
const cancelDocBtn = approval.locator('[data-cancel-sign="doc"]')
ok('①-5 결재란에 [서명 취소] 버튼', (await cancelDocBtn.count()) > 0)
await page.screenshot({ path: `${shots}-01-docapproval-signed.png` })

/* 새로고침 후 유지 */
await reload()
await openMenu('근무일정표', '5-2')
await page.getByRole('button', { name: /결재·서명/ }).first().click()
await page.waitForTimeout(900)
const kept = await page.locator('[data-doc-approval]').last().locator('img[alt*="서명"]').count()
ok('①-6 새로고침 후에도 서명 유지', kept > 0, `서명 이미지 ${kept}`)

/* 취소 */
await page.locator('[data-doc-approval]').last().locator('[data-cancel-sign="doc"]').first().click()
await page.waitForTimeout(900)
const afterCancel = await page.locator('[data-doc-approval]').last().locator('img[alt*="서명"]').count()
const signBtnBack = await page.locator('[data-doc-approval]').last().locator('[data-sign-now="staff"]').count()
ok('①-7 서명 취소 — 결재란에서 사라짐', afterCancel === 0 && signBtnBack > 0, `서명 ${afterCancel} / 서명하기 ${signBtnBack}`)
await page.screenshot({ path: `${shots}-02-docapproval-canceled.png` })

await reload()
await openMenu('근무일정표', '5-2')
await page.getByRole('button', { name: /결재·서명/ }).first().click()
await page.waitForTimeout(900)
const keptCancel = await page.locator('[data-doc-approval]').last().locator('img[alt*="서명"]').count()
ok('①-8 새로고침 후에도 취소 유지', keptCancel === 0, `서명 이미지 ${keptCancel}`)
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

/* ─────────── ② 2-1 요양기록지 (micro · multiple) ─────────── */
await openMenu('요양급여제공 기록', '2-1')
await page.waitForTimeout(800)
const microCell = page.locator('td.c-writer [data-rec-sign]').filter({ has: page.locator('[data-sign-now]') }).first()
ok('②-1 2-1 영역별 서명 칸', (await microCell.count()) > 0)
const microKey = await microCell.getAttribute('data-rec-sign')
await microCell.locator('[data-sign-now]').first().click()
await page.waitForTimeout(800)
/* 관리자(시설장)는 사람 고르는 창이 뜬다 — 내 등록 서명으로 서명 */
const stampMine = page.getByRole('button', { name: /내 등록 서명으로 서명/ }).first()
if (await stampMine.count()) {
  await stampMine.click()
  await page.waitForTimeout(800)
}
const micro1 = await page.locator(`[data-rec-sign="${microKey}"]`).getAttribute('data-signers')
ok('②-2 2-1 서명 들어감', micro1 === '1', `${microKey} → ${micro1}`)
const microCancel = page.locator(`[data-rec-sign="${microKey}"] [data-cancel-sign="sign"]`)
ok('②-3 2-1 서명 옆 [취소] 버튼 보임', (await microCancel.count()) === 1)
await page.screenshot({ path: `${shots}-03-care21-signed.png` })

await reload()
await openMenu('요양급여제공 기록', '2-1')
await page.waitForTimeout(600)
ok('②-4 새로고침 후 서명 유지', (await page.locator(`[data-rec-sign="${microKey}"]`).getAttribute('data-signers')) === '1')

await page.locator(`[data-rec-sign="${microKey}"] [data-cancel-sign="sign"]`).first().click()
await page.waitForTimeout(800)
ok('②-5 2-1 서명 취소', (await page.locator(`[data-rec-sign="${microKey}"]`).getAttribute('data-signers')) === '0')
await reload()
await openMenu('요양급여제공 기록', '2-1')
await page.waitForTimeout(600)
ok('②-6 새로고침 후 취소 유지', (await page.locator(`[data-rec-sign="${microKey}"]`).getAttribute('data-signers')) === '0')
await page.screenshot({ path: `${shots}-04-care21-canceled.png` })

/* ─────────── ③ 3-2 투약기록 (compact) ─────────── */
await openMenu('투약기록', '3-2')
await page.waitForTimeout(900)
const medCell = page.locator('[data-rec-sign^="nurse-med|"]').filter({ has: page.locator('[data-sign-now]') }).first()
const medCount = await page.locator('[data-rec-sign^="nurse-med|"]').count()
ok('③-1 3-2 제공자 서명 칸', medCount > 0, `${medCount}칸`)
if (await medCell.count()) {
  const medKey = await medCell.getAttribute('data-rec-sign')
  await medCell.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(700)
  const stamp2 = page.getByRole('button', { name: /내 등록 서명으로 서명/ }).first()
  if (await stamp2.count()) {
    await stamp2.click()
    await page.waitForTimeout(700)
  }
  const m1 = await page.locator(`[data-rec-sign="${medKey}"]`).getAttribute('data-signers')
  ok('③-2 3-2 서명 들어감', m1 === '1', `${medKey} → ${m1}`)
  await page.screenshot({ path: `${shots}-05-nursemed-signed.png` })
  await reload()
  await openMenu('투약기록', '3-2')
  await page.waitForTimeout(700)
  ok('③-3 새로고침 후 서명 유지', (await page.locator(`[data-rec-sign="${medKey}"]`).getAttribute('data-signers')) === '1')
  /* 3-2는 조회 모드에서 표가 비활성 fieldset 안에 있다 — 표를 한 번 눌러 수정 모드로 연 뒤 누른다 */
  const holder = page.locator(`[data-rec-sign="${medKey}"]`).first()
  const hb = await holder.boundingBox()
  if (hb) await page.mouse.click(hb.x + 2, hb.y + 2)
  await page.waitForTimeout(700)
  await page.locator(`[data-rec-sign="${medKey}"] [data-cancel-sign="sign"]`).first().click()
  await page.waitForTimeout(700)
  ok('③-4 3-2 서명 취소', (await page.locator(`[data-rec-sign="${medKey}"]`).getAttribute('data-signers')) === '0')
  await reload()
  await openMenu('투약기록', '3-2')
  await page.waitForTimeout(700)
  ok('③-5 새로고침 후 취소 유지', (await page.locator(`[data-rec-sign="${medKey}"]`).getAttribute('data-signers')) === '0')
  await page.screenshot({ path: `${shots}-06-nursemed-canceled.png` })
}

/* ─────────── ④ 보호자 전자서명 (1-1 개인편철) ─────────── */
const readState = () =>
  page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('areumdaun-care')) ?? ''
    return k ? JSON.parse(localStorage.getItem(k) ?? '{}') : {}
  })
async function openBinderPledges() {
  await openMenu('수급자 개인 편철', '1-1')
  await page.waitForTimeout(900)
  const step = page.locator('button').filter({ hasText: /각종 서약서 및 동의서/ }).first()
  if (await step.count()) {
    await step.click()
    await page.waitForTimeout(1000)
  }
}
async function openGuardianModal() {
  const b = page
    .getByRole('button', { name: /^(보호자 서명 요청|서명 요청 관리|보호자 서명·증빙)$/ })
    .first()
  if (await b.count()) {
    await b.click()
    await page.waitForTimeout(900)
    return true
  }
  return false
}

const binderOk = await openMenu('수급자 개인 편철', '1-1')
ok('④-1 1-1 개인편철 열기', binderOk)
await openBinderPledges()
const gsOk = await openGuardianModal()
ok('④-2 [보호자 서명 요청] 버튼', gsOk)

const reqBtn = page.getByRole('button', { name: /서명 요청 보내기/ }).first()
if (await reqBtn.count()) {
  await reqBtn.click()
  await page.waitForTimeout(1000)
}
const st1 = await readState()
const req1 = (st1.signRequests ?? []).filter((r) => r.status === 'sent').sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0]
const code = req1?.code ?? ''
ok('④-3 보호자 서명 요청 코드 생성', /^\d{6}$/.test(code), code ?? '')
await page.screenshot({ path: `${shots}-07-guardian-request.png` })

/* 보호자(외부) 화면 — 별도 페이지(모바일 폭)에서 서명 */
const gPage = await ctx.newPage()
await gPage.setViewportSize({ width: 390, height: 844 })
gPage.on('dialog', async (d) => d.accept())
await gPage.goto(`${BASE}#sign/${code}`, { waitUntil: 'networkidle' })
await gPage.waitForTimeout(1400)
await gPage.locator('input[type=checkbox]').first().check({ force: true })
const canvas = gPage.locator('canvas[data-sign-pad]').first()
const box = await canvas.boundingBox()
if (box) {
  await gPage.mouse.move(box.x + 30, box.y + box.height / 2)
  await gPage.mouse.down()
  for (let i = 1; i <= 12; i++) await gPage.mouse.move(box.x + 30 + i * 14, box.y + box.height / 2 + (i % 2 ? -14 : 14))
  await gPage.mouse.up()
  await gPage.waitForTimeout(400)
}
await gPage.getByRole('button', { name: /서명 제출/ }).first().click({ force: true })
await gPage.waitForTimeout(1400)
const gDone = await gPage.getByText(/서명이 완료되었습니다/).count()
ok('④-4 보호자 휴대폰 서명 제출', gDone > 0)
await gPage.screenshot({ path: `${shots}-08-guardian-signed-mobile.png` })
await gPage.close()

/* 시설 화면에서 확인 → 취소 */
await reload()
await openBinderPledges()
const gsOk2 = await openGuardianModal()
ok('④-4b 서명 뒤 [보호자 서명·증빙] 열림', gsOk2)
const gCancel = page.locator('[data-cancel-sign="guardian"]').first()
ok('④-5 보호자 서명 [서명 취소] 버튼', (await gCancel.count()) > 0)
await page.screenshot({ path: `${shots}-09-guardian-modal.png` })
if (await gCancel.count()) {
  await gCancel.click()
  await page.waitForTimeout(1000)
  const st2 = await readState()
  const gKey = `guardian:${req1?.rid ?? ''}:${req1?.slot ?? req1?.docType ?? ''}`
  ok('④-6 보호자 서명 취소 — 그 서류 서명이 저장본에서 지워짐', !(st2.signatures ?? {})[gKey], gKey)
  const reqBack = (st2.signRequests ?? []).find((r) => r.id === (req1?.id ?? ''))
  ok('④-7 서명 요청은 다시 받을 수 있게 되돌아감', reqBack?.status === 'sent' && !reqBack?.signature, `status=${reqBack?.status}`)
  await page.screenshot({ path: `${shots}-10-guardian-canceled.png` })
}

/* ─────────── ⑤ 10-12 전자서명 관리 목록의 [서명 취소] ─────────── */
/* 열린 창(보호자 서명 창)을 닫고 이동한다 */
for (let i = 0; i < 3; i++) {
  if (!(await page.locator('[data-app-dialog]').count())) break
  const close = page.locator('[data-app-dialog] button[aria-label="닫기"]').last()
  if (await close.count()) await close.click()
  else await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
}
/* 먼저 취소할 서류 서명을 하나 만든다 (5-2 결재란) */
await openMenu('근무일정표', '5-2')
await page.waitForTimeout(600)
await page.getByRole('button', { name: /결재·서명/ }).first().click()
await page.waitForTimeout(700)
const cellAgain = page.locator('[data-doc-approval] [data-sign-now="staff"]').first()
if (await cellAgain.count()) {
  await cellAgain.click()
  await page.waitForTimeout(800)
}
const docSignedCount = await page.locator('[data-doc-approval] img[alt*="서명"]').count()
await page.keyboard.press('Escape')
await page.waitForTimeout(400)
ok('⑤-1 10-12에서 취소할 서류 서명 준비', docSignedCount > 0)

/* 5-6 운영위원 화면의 10-12 안내 링크로 전자서명 화면을 연다(좌측 메뉴에는 감춰져 있음) */
await openMenu('운영위원', '5-6')
await page.waitForTimeout(800)
const signLink = page.locator('button').filter({ hasText: /전자서명·보호자 서명 관리/ }).first()
let opened12 = false
if (await signLink.count()) {
  await signLink.scrollIntoViewIfNeeded()
  await signLink.click()
  await page.waitForTimeout(1400)
  opened12 = (await page.getByRole('button', { name: /서류 서명/ }).count()) > 0
}
if (!opened12) console.log('  (⑤-2 미열림 — 버튼', await signLink.count(), '개, 현재 화면:', (await page.locator('h1').first().innerText().catch(() => '?')), ')')
ok('⑤-2 10-12 전자서명 화면 열기', opened12)

if (opened12) {
  const docTab = page.getByRole('button', { name: /서류 서명/ }).first()
  if (await docTab.count()) {
    await docTab.click()
    await page.waitForTimeout(800)
  }
  const rows = await page.locator('[data-docsign-row]').count()
  const cancels = await page.locator('[data-docsign-row] [data-cancel-sign="doc"]').count()
  ok('⑤-3 서류 서명 목록에 [서명 취소]', rows > 0 && cancels === rows, `행 ${rows} · 취소 ${cancels}`)
  await page.screenshot({ path: `${shots}-11-signcenter-doc-tab.png` })
  if (cancels) {
    const firstKey = await page.locator('[data-docsign-row]').first().getAttribute('data-docsign-row')
    await page.locator('[data-docsign-row] [data-cancel-sign="doc"]').first().click()
    await page.waitForTimeout(900)
    const after = await page.locator('[data-docsign-row]').count()
    const st3 = await readState()
    ok('⑤-4 10-12에서 취소 — 목록·저장본에서 빠짐', after === rows - 1 && !(st3.docSigns ?? {})[firstKey ?? ''], `${rows} → ${after} · ${firstKey}`)
    await page.screenshot({ path: `${shots}-12-signcenter-after-cancel.png` })
  }
}

/* ─────────── ⑥ 일반 직원(요양보호사)이 본인 서명을 취소 — 5-7 열람 및 서명 요청 ─────────── */
/* ① 시설장이 5-5에서 전 직원에게 근골격계 조사표 서명 요청을 보낸다 */
await openMenu('내 건강', '5-5')
await page.waitForTimeout(800)
const rq = page.getByRole('button', { name: /열람 및 서명 요청/ }).first()
ok('⑥-1 5-5 [열람 및 서명 요청] 버튼', (await rq.count()) > 0)
if (await rq.count()) {
  await rq.click()
  await page.waitForTimeout(900)
  const send = page.getByRole('button', { name: /요청 발송/ }).first()
  await send.click()
  await page.waitForTimeout(1200)
}
/* ② 일반 직원으로 전환 */
const switcher = page.getByLabel('접속 직원·직책 전환')
await switcher.selectOption('직3')
await page.waitForTimeout(1600)
ok('⑥-2 직원 전환(김미숙·요양보호사)', (await switcher.inputValue()) === '직3')
/* ③ 내 서명·제출함에서 서명·제출 → 취소 */
const inboxOk = await openMenu('열람 및 서명 요청', '5-7')
ok('⑥-3 5-7 열기', inboxOk)
await page.waitForTimeout(900)
const openTask = page.locator('[data-mysign-open]').first()
ok('⑥-4 내가 서명할 요청 있음', (await openTask.count()) > 0)
if (await openTask.count()) {
  await openTask.locator('button').first().click()
  await page.waitForTimeout(1000)
  const submitBtn = page.locator('[data-mysign-submit] button').first()
  if (await submitBtn.count()) {
    await submitBtn.click()
    await page.waitForTimeout(1200)
  }
  const doneBadge = await page.getByText(/제출 완료/).count()
  ok('⑥-5 일반 직원 서명·제출', doneBadge > 0)
  const myCancel = page.locator('[data-cancel-sign="task"]').first()
  ok('⑥-6 일반 직원 — 본인 서명 옆 [서명 취소]', (await myCancel.count()) > 0)
  await page.screenshot({ path: `${shots}-13-staff-own-sign.png` })
  if (await myCancel.count()) {
    await myCancel.click()
    await page.waitForTimeout(1100)
    const st4 = await readState()
    const task0 = (st4.signTasks ?? [])[0]
    const tgt = task0?.targets?.find((x) => x.key === 'staff:직3')
    ok('⑥-7 본인 서명 취소 — 저장본에서 서명 사라짐', !tgt || (tgt.state !== 'done' && !tgt.signature), `state=${tgt?.state}`)
    await page.screenshot({ path: `${shots}-14-staff-own-cancel.png` })
  }
}

console.log(`\n— 결과 ${pass} 통과 / ${fail} 실패`)
if (dialogs.length) console.log(`확인 창 ${dialogs.length}건: ${dialogs[0].replace(/\n/g, ' / ')}`)
if (errors.length) console.log('콘솔 오류:', errors.slice(0, 5).join(' | '))
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
