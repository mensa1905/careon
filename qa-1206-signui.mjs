/* 2026-12-06 — 서명 UI 검증
 *  ① 일반 직원(최은정 staff06): 작성자 이름 선택 목록 없음, 본인 서명 버튼만
 *  ② 그날 근무일(12/01·12/04)이면 눌러서 최은정 서명이 바로 들어감
 *  ③ 그날 휴무(12/02)면 서명 버튼 자체가 없음
 *  ④ 대표(staff02)는 근무자 선택 목록이 그대로
 *  ⑤ 인쇄 서식 1쪽에 3개 영역 작성자 성명(서명)과 실제 서명이 찍힘
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8241)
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
const LIVE = !!process.env.LIVE
if (LIVE) server.close()
else await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const BASE = LIVE ? 'https://mensa1905.github.io/careon/' : `http://127.0.0.1:${PORT}/careon/`

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  ;(c ? pass++ : fail++)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

async function login(id) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.getByLabel('아이디', { exact: true }).fill(id)
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1400)
}

async function openCare() {
  const search = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
  if (await search.count()) {
    await search.fill('2-1')
    await page.waitForTimeout(350)
    await page.locator('nav:visible button').filter({ hasText: '요양급여제공' }).first().click()
  } else {
    await page.getByRole('button', { name: /요양급여제공 기록/ }).first().click()
  }
  await page.waitForTimeout(1000)
}

/* 영역 4행 × 7일 = td.c-writer 28칸 (행: 신체활동·인지·건강·기능회복 / 열: 월~일) */
const cell = (row, day) => page.locator('td.c-writer').nth(row * 7 + day)

await login(process.env.QA_USER ?? 'staff06')
await openCare()

/* ① 이름 선택 목록이 없어야 한다 */
const pickers = await page.locator('button[aria-label*="작성자"]').count()
ok('① 일반 직원 — 작성자 이름 선택 목록 0개', pickers === 0, `발견 ${pickers}개`)
const names = await page.evaluate(() => {
  const ws = [...document.querySelectorAll('td.c-writer')]
  const found = new Set()
  ws.forEach((td) => td.querySelectorAll('button').forEach((b) => {
    const t = (b.textContent ?? '').trim()
    if (['김병조', '이상훈', '김미숙', '이영자', '박선미', '한정희'].includes(t)) found.add(t)
  }))
  return [...found]
})
ok('①-2 일반 직원 — 다른 직원 이름 버튼 없음', names.length === 0, names.join(','))

/* ② 근무일(화 12/01) — 모든 영역에 내 서명 버튼 */
const tueBtns = []
for (let r = 0; r < 4; r++) tueBtns.push((await cell(r, 1).getByText('내 서명', { exact: true }).count()) > 0)
ok('② 근무일(12/01) 영역 4곳 모두 내 서명 버튼', tueBtns.every(Boolean), JSON.stringify(tueBtns))

/* ②-2 눌러서 최은정 서명이 바로 들어가는지 — 신체활동 지원 화면 */
const before = await page.locator('td.c-writer').nth(1).locator('[data-rec-sign]').getAttribute('data-signers')
await cell(0, 1).getByText('내 서명', { exact: true }).click()
await page.waitForTimeout(600)
const after = await cell(0, 1).locator('[data-rec-sign]').getAttribute('data-signers')
const signerNames = await cell(0, 1).evaluate((el) => [...el.querySelectorAll('img[alt$="서명"]')].map((i) => i.getAttribute('alt')))
ok('②-2 신체활동 지원 — 내 서명 누르면 최은정 서명', after === '1' && signerNames.join().includes('최은정'), `before=${before} after=${after} ${JSON.stringify(signerNames)}`)

/* 기능회복훈련(4번째 행)·건강 및 간호관리(3번째 행)도 같은 방식으로 */
await cell(2, 4).getByText('내 서명', { exact: true }).click()
await page.waitForTimeout(500)
const healthSigner = await cell(2, 4).evaluate((el) => [...el.querySelectorAll('img[alt$="서명"]')].map((i) => i.getAttribute('alt')))
ok('②-3 건강 및 간호관리 — 내 서명 누르면 최은정 서명', healthSigner.join().includes('최은정'), JSON.stringify(healthSigner))
await cell(3, 4).getByText('내 서명', { exact: true }).click()
await page.waitForTimeout(600)
const funcSigner = await cell(3, 4).evaluate((el) => [...el.querySelectorAll('img[alt$="서명"]')].map((i) => i.getAttribute('alt')))
ok('②-4 기능회복훈련 — 내 서명 누르면 최은정 서명', funcSigner.join().includes('최은정'), JSON.stringify(funcSigner))

/* ③ 휴무일(수 12/02) — 서명 버튼 자체가 없음 */
const off = []
for (let r = 0; r < 4; r++) {
  const c = cell(r, 2)
  off.push({
    row: r,
    btn: await c.getByText('내 서명', { exact: true }).count(),
    sign: await c.locator('[data-sign-now]').count(),
    imgs: await c.locator('img[alt$="서명"]').count(),
  })
}
ok('③ 휴무일(12/02) — 영역 4곳 모두 서명 버튼 0', off.every((o) => o.btn === 0 && o.sign === 0), JSON.stringify(off))

/* 화면 캡처 — 작성자 성명 4행(빨간색으로 표시된 3영역 포함) */
const funcRow = page.locator('tr').filter({ hasText: '기능회복훈련 작성자 성명' }).first()
await funcRow.scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
const clip = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('tr')].filter((tr) => /작성자 성명/.test(tr.innerText))
  const first = rows[0].getBoundingClientRect()
  const last = rows[rows.length - 1].getBoundingClientRect()
  return { x: Math.max(0, Math.round(first.left)), y: Math.max(0, Math.round(first.top - 6)), width: Math.round(first.width), height: Math.round(last.bottom - first.top + 12) }
})
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/qa-sign-staff-table.png', clip })
await page.screenshot({ path: '/workspace/downloads/careon-care-sign-3areas.png', clip })
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/qa-sign-staff.png', fullPage: true })

/* ⑤ 인쇄 — 3개 영역 작성자 성명 + 실제 서명 이미지 */
await page.getByRole('button', { name: /주간 기록지/ }).first().click()
await page.waitForTimeout(900)
const printInfo = await page.evaluate(() => {
  const layer = document.querySelector('.print-layer')
  if (!layer) return null
  const rows = [...layer.querySelectorAll('tr')].filter((tr) => /작성자 성명/.test(tr.innerText))
  return rows.map((tr) => ({
    label: tr.querySelector('th')?.innerText.trim(),
    imgs: tr.querySelectorAll('img').length,
    alt: [...tr.querySelectorAll('img')].map((i) => i.getAttribute('alt')),
    text: tr.innerText.replace(/\s+/g, ' ').slice(0, 120),
  }))
})
ok('⑤ 인쇄 — 작성자 성명 행 4개(영역별)', !!printInfo && printInfo.length >= 4, JSON.stringify(printInfo?.map((r) => r.label)))
const three = ['신체활동 지원', '건강 및 간호관리', '기능회복훈련']
/* 작성자 성명 행은 영역 순서(신체활동·인지·건강·기능회복)대로 4줄 — 빨간색으로 표시된 3영역은 0·2·3번째 */
const MARKED = [0, 2, 3]
MARKED.forEach((idx) => {
  const r = printInfo?.[idx]
  ok(`⑤ 인쇄 — ${three[MARKED.indexOf(idx)]} 작성자 서명 인쇄`, !!r && r.imgs > 0, r ? `imgs=${r.imgs} ${r.alt.join(',')}` : '행 없음')
})
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(400)
await page.screenshot({ path: '/workspace/downloads/careon-care-print-p1.png', fullPage: true }).catch(() => {})
await page.screenshot({ path: '/workspace/work/areumdaun-care/screenshots/qa-sign-print-p1.png', fullPage: true })
await page.emulateMedia({ media: 'screen' })

/* ⑥ 대표 — 근무자 선택 목록 그대로 + 다른 직원(김미숙) 대신 서명 */
await login('staff02')
await openCare()
const mgrPickers = await page.locator('button[aria-label*="작성자"]').count()
ok('⑥ 대표 — 근무자 선택 목록 유지', mgrPickers > 0, `버튼 ${mgrPickers}개`)
const mgrCell = cell(3, 0)
await mgrCell.getByText('서명', { exact: true }).first().click()
await page.waitForTimeout(600)
const addBtn = page.locator('[data-add-staff="직3"]').first()
ok('⑥-2 대표 — 다른 직원(김미숙) 선택 창', (await addBtn.count()) > 0, `data-add-staff=${await addBtn.count()}`)
if (await addBtn.count()) {
  await addBtn.click()
  await page.waitForTimeout(600)
}
const mgrSigners = await mgrCell.evaluate((el) => [...el.querySelectorAll('img[alt$="서명"]')].map((i) => i.getAttribute('alt')))
ok('⑥-3 대표 — 김미숙 서명 대신 날인', mgrSigners.join().includes('김미숙'), JSON.stringify(mgrSigners))
ok('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log(`\n${pass} pass · ${fail} fail`)
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
