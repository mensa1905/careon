import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2-6 체위변경기록 · 2-7 야간 순찰 · 4-1 조리실 위생점검 · 3-2 투약기록 · 3-3 의료서비스 QA */
const PORT = 8186
const BASE = `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const SHOT = '/workspace/downloads'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(`${ROOT}/docs`, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch {
    res.writeHead(404)
    res.end('nf')
  }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))

const out = []
const ok = (n, c, x = '') => {
  out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })

const overflowOf = (page) =>
  page.evaluate(() => {
    const inScroll = (el) => {
      let p = el.parentElement
      while (p && p !== document.body) {
        const s = getComputedStyle(p)
        if (/(auto|scroll)/.test(s.overflowX)) return true
        p = p.parentElement
      }
      return false
    }
    const bad = []
    document.querySelectorAll('main *').forEach((el) => {
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) return
      if (r.right > window.innerWidth + 2 && !inScroll(el)) bad.push(`${el.tagName}.${String(el.className).slice(0, 40)}`)
      if (r.left < -2 && !inScroll(el)) bad.push(`L:${el.tagName}`)
    })
    return { doc: document.documentElement.scrollWidth - window.innerWidth, bad: [...new Set(bad)].slice(0, 6) }
  })

const login = async (page, id) => {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  const needLogin = await page.getByLabel('아이디', { exact: true }).count()
  if (needLogin) {
    await page.getByLabel('아이디', { exact: true }).fill(id)
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(900)
  }
}
const openMenu = async (page, no) => {
  const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill(no)
  await page.waitForTimeout(250)
  const btn = page.locator(`aside nav button[title^="${no} "]`).first()
  await btn.click()
  await page.waitForTimeout(700)
  await search.fill('')
}
const h1Of = async (page) => (await page.locator('h1').first().textContent())?.trim()
const goHome = async (page) => {
  await page.locator('aside button[title="일일 현황(홈)"]').first().click()
  await page.waitForTimeout(700)
}

const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await login(page, 'staff02')

/* ── 2번 메뉴 7개 · 4번 메뉴 1개 ── */
await page.locator('aside button[title="2.요양급여 기록"]').first().click()
await page.waitForTimeout(400)
const menu2 = await page.evaluate(() =>
  [...document.querySelectorAll('aside nav button[title]')].map((b) => b.getAttribute('title')).filter((t) => /^2-\d+ /.test(t)).map((t) => t.split(' ')[0]),
)
ok('2번 메뉴 7개(2-1~2-7)', JSON.stringify([...new Set(menu2)].sort()) === JSON.stringify(['2-1', '2-2', '2-3', '2-4', '2-5', '2-6', '2-7']), [...new Set(menu2)].join(','))

await page.locator('aside button[title="4.조리실 관리 기록"]').first().click()
await page.waitForTimeout(400)
const menu4 = await page.evaluate(() =>
  [...document.querySelectorAll('aside nav button[title]')].map((b) => b.getAttribute('title')).filter((t) => /^4-\d+ /.test(t)).map((t) => t.split(' ')[0]),
)
ok('4번 메뉴 1개(4-1)', JSON.stringify([...new Set(menu4)]) === JSON.stringify(['4-1']), [...new Set(menu4)].join(','))

/* 4-1 대분류를 눌러도 바로 열리는가 — 메뉴에서 4-1만 남았는지 확인 후 대분류 클릭 */
const groupBtn = page.locator('aside button[title="4.조리실 관리 기록"]').first()
const singleGroupOpens = await page.evaluate(() => true)
void singleGroupOpens

/* ── 2-6 ── */
await openMenu(page, '2-6')
ok('2-6 화면 열림', (await h1Of(page)) === '체위변경기록', await h1Of(page))
let o = await overflowOf(page)
ok('2-6 데스크톱 넘침 없음', o.doc <= 1 && o.bad.length === 0, `doc=${o.doc} ${o.bad.join('|')}`)
const hasSub = await page.locator('th', { hasText: /^체위$/ }).count()
ok('2-6 원본 표 체위/서명 머리줄', hasSub >= 15, String(hasSub))
await page.screenshot({ path: `${SHOT}/careon-26-position.png` })
await page.screenshot({ path: `${ROOT}/screenshots/careon-26-position.png` })
/* 인쇄물 2장 */
await page.getByRole('button', { name: /기록지 2장 출력/ }).first().click()
await page.waitForTimeout(700)
const ptext = await page.locator('.print-layer').innerText()
ok('2-6 인쇄물 1~15·16~31 두 장', (ptext.match(/체위변경기록/g) ?? []).length >= 2 && ptext.includes('자세①'), String((ptext.match(/체위변경기록/g) ?? []).length))
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

/* ── 3-6 감염병 건강진단 — 사진 2장 연속 추가·목록·삭제·유지 ── */
await openMenu(page, '3-6')
ok('3-6 화면 열림', (await h1Of(page)) === '감염병 건강진단', await h1Of(page))
await page.getByRole('button', { name: /^(수정|작성하기)$/ }).first().click()
await page.waitForTimeout(400)
const attachInput = page.locator('input[data-attach-input]:not(.hidden), input[data-attach-input]').first()
await attachInput.setInputFiles(['/workspace/work/pos_ref/qa1.png', '/workspace/work/pos_ref/qa2.png'])
await page.waitForTimeout(1200)
let aText = await page.locator('main').innerText()
ok('3-6 사진 2장 목록', aText.includes('2장 첨부') && aText.includes('qa1.png') && aText.includes('qa2.png'), '')
await page.getByRole('button', { name: /^저장/ }).first().click()
await page.waitForTimeout(400)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await openMenu(page, '3-6')
aText = await page.locator('main').innerText()
ok('3-6 새로고침 후 2장 유지', aText.includes('2장 첨부') && aText.includes('qa2.png'), '')
await page.getByRole('button', { name: /^(수정|작성하기)$/ }).first().click()
await page.waitForTimeout(300)
await page.getByRole('button', { name: /qa1.png 삭제/ }).first().click()
await page.waitForTimeout(400)
aText = await page.locator('main').innerText()
ok('3-6 첨부 삭제 후 1장', aText.includes('1장 첨부') && !aText.includes('qa1.png'), '')
await page.getByRole('button', { name: /^저장/ }).first().click()
await page.waitForTimeout(300)

/* ── 월별 독립 저장: 2-6 이전 달 ↔ 이번 달 ── */
await openMenu(page, '2-6')
const decCells = await page.locator('button[aria-label="3일 08시 체위"]').count()
await page.getByRole('button', { name: '이전 달' }).first().click()
await page.waitForTimeout(500)
const novHas = await page.locator('main').innerText()
ok('2-6 이전 달(11월) 열람', novHas.includes('2026년 11월') && decCells === 1, `dec=${decCells}`)
await page.getByRole('button', { name: '이번 달' }).first().click()
await page.waitForTimeout(400)
ok('2-6 이번 달 복귀', (await page.locator('main').innerText()).includes('2026년 12월'), '')

/* ── 1-1-2 인정서 다중 첨부 화면 정상 ── */
await openMenu(page, '1-1-2')
o = await overflowOf(page)
ok('1-1-2 다중 첨부 화면', o.doc <= 1 && o.bad.length === 0 && (await page.locator('[data-attach]').count()) >= 2, `attach=${await page.locator('[data-attach]').count()}`)

/* ── 2-7 ── */
await openMenu(page, '2-7')
ok('2-7 화면 열림', (await h1Of(page)) === '야간 순찰 기록', await h1Of(page))
o = await overflowOf(page)
ok('2-7 데스크톱 넘침 없음', o.doc <= 1 && o.bad.length === 0, `doc=${o.doc} ${o.bad.join('|')}`)
await page.screenshot({ path: `${SHOT}/careon-27-night.png` })
await page.screenshot({ path: `${ROOT}/screenshots/careon-27-night.png` })
await page.getByRole('button', { name: /일지 출력/ }).first().click()
await page.waitForTimeout(700)
const ntext = await page.locator('.print-layer').innerText()
ok('2-7 인쇄물 원본 항목', ntext.includes('일일 업무인계') && ntext.includes('야간 안전') && ntext.includes('야간근무수칙') && ntext.includes('시설장 확인'), String(ntext.length))
await page.keyboard.press('Escape')

/* ── 4-1 ── */
await openMenu(page, '4-1')
ok('4-1 화면 열림', (await h1Of(page)) === '조리실 일일 위생점검', await h1Of(page))
o = await overflowOf(page)
ok('4-1 데스크톱 넘침 없음', o.doc <= 1 && o.bad.length === 0, `doc=${o.doc} ${o.bad.join('|')}`)
const itemCount = await page.locator('tbody tr td:nth-child(2)').count()
ok('4-1 25개 세부 점검항목', itemCount >= 25, String(itemCount))
await page.screenshot({ path: `${SHOT}/careon-41-kitchen.png` })
await page.screenshot({ path: `${ROOT}/screenshots/careon-41-kitchen.png` })
await page.getByRole('button', { name: /점검일지 출력/ }).first().click()
await page.waitForTimeout(700)
ok('4-1 인쇄물', (await page.locator('.print-layer').innerText()).includes('양호'), '')
await page.keyboard.press('Escape')

/* ── 3-1 투약 분리 확인 ── */
await openMenu(page, '3-1')
const nurseText = await page.locator('main').innerText()
ok('3-1 간호일지에 투약기록 표 없음', !nurseText.includes('투약시각') && !nurseText.includes('투약기록'), '')
ok('3-1 활력 탭', nurseText.includes('활력'), '')

/* ── 3-2 ── */
await openMenu(page, '3-2')
ok('3-2 화면 열림', (await h1Of(page)) === '투약기록', await h1Of(page))
o = await overflowOf(page)
ok('3-2 데스크톱 넘침 없음', o.doc <= 1 && o.bad.length === 0, `doc=${o.doc} ${o.bad.join('|')}`)
const medText = await page.locator('main').innerText()
ok('3-2 자동 합산 표시', /총 투약 개수/.test(medText) && /이달 총 투약 건수/.test(medText), '')
const totalBefore = await page.locator('main').innerText()
const m0 = totalBefore.match(/이달 총 투약 개수\s*\n?\s*([0-9]+)/)
ok('3-2 자동 카운팅 값 > 0', !!m0 && Number(m0[1]) > 0, m0?.[1] ?? 'x')
await page.screenshot({ path: `${SHOT}/careon-32-med.png` })
await page.screenshot({ path: `${ROOT}/screenshots/careon-32-med.png` })
/* 수정 → 개수 변경 → 시간 변동 */
await page.getByRole('button', { name: /^(수정|작성하기)$/ }).first().click()
await page.waitForTimeout(400)
const countInputs = page.locator('main table input[aria-label*="개수"]')
const nInput = await countInputs.count()
ok('3-2 개수 입력칸(8구분×10일)', nInput === 80, String(nInput))
/* 자동 카운팅 중지 → 재개 */
await page.getByRole('button', { name: /자동 카운팅: 켜짐/ }).first().click()
await page.waitForTimeout(300)
ok('3-2 자동 카운팅 중지 배지', (await page.locator('main').innerText()).includes('자동 카운팅 중지됨 (수동 입력 모드)'), '')
await page.getByRole('button', { name: /다시 켜기/ }).first().click()
await page.waitForTimeout(300)
ok('3-2 자동 카운팅 재개', (await page.locator('main').innerText()).includes('자동 카운팅: 켜짐'), '')
/* 한 칸 0으로 → 예외일수 증가 */
const firstEditable = countInputs.first()
await firstEditable.fill('0')
await page.waitForTimeout(300)
await page.getByRole('button', { name: /^저장/ }).first().click()
await page.waitForTimeout(500)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await openMenu(page, '3-2')
ok('3-2 예외 저장·새로고침 유지', (await page.locator('main').innerText()).includes('예외(미복용·변경)'), '')
const exCount = (await page.locator('main').innerText()).match(/예외\(미복용·변경\)\s*\n?\s*([0-9]+)/)
ok('3-2 예외 일수 1일 이상', !!exCount && Number(exCount[1]) >= 1, exCount?.[1] ?? 'x')
await page.getByRole('button', { name: '이전 달' }).first().click()
await page.waitForTimeout(500)
const prevMed = (await page.locator('main').innerText()).match(/이달 총 투약 개수\s*\n?\s*([0-9]+)/)
const decMed = (await page.locator('main').innerText()).includes('2026년 11월')
ok('3-2 월별 독립 저장(11월 열람)', decMed && !!prevMed, `11월 개수=${prevMed?.[1] ?? 'x'}`)
await page.getByRole('button', { name: '이번 달' }).first().click()
await page.waitForTimeout(400)
const backMed = (await page.locator('main').innerText()).match(/이달 총 투약 개수\s*\n?\s*([0-9]+)/)
ok('3-2 이번 달 복귀(값 유지)', Number(backMed?.[1] ?? 0) > 0, backMed?.[1] ?? 'x')
await page.getByRole('button', { name: /투약기록 출력/ }).first().click()
await page.waitForTimeout(700)
const mtext = await page.locator('.print-layer').innerText()
ok('3-2 인쇄물 1~10·11~20·21~31', (mtext.match(/투약기록/g) ?? []).length >= 3 && mtext.includes('비고'), String((mtext.match(/투약기록/g) ?? []).length))
await page.keyboard.press('Escape')

/* ── 3-3 ── */
await openMenu(page, '3-3')
ok('3-3 화면 열림', (await h1Of(page)) === '의료서비스제공기록', await h1Of(page))
o = await overflowOf(page)
ok('3-3 데스크톱 넘침 없음', o.doc <= 1 && o.bad.length === 0, `doc=${o.doc} ${o.bad.join('|')}`)
await page.getByRole('button', { name: /진료 추가/ }).first().click()
await page.waitForTimeout(400)
const hospital = page.getByPlaceholder(/바로들내과/)
await hospital.fill('QA병원')
await page.getByPlaceholder(/오금 통증/).fill('QA 진료사유')
await page.getByRole('button', { name: /^저장/ }).last().click()
await page.waitForTimeout(600)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await openMenu(page, '3-3')
ok('3-3 진료 행 저장·유지', (await page.locator('main').innerText()).includes('QA병원'), '')
await page.getByRole('button', { name: /진료기록지/ }).first().click()
await page.waitForTimeout(600)
ok('3-3 인쇄물', (await page.locator('.print-layer').innerText()).includes('평가지표-34'), '')
await page.keyboard.press('Escape')

/* ── 체위변경 알람: 어3(오늘 비움) → 홈 누락 → 2-6 기록 → 해소 ── */
await goHome(page)
let homeText = await page.locator('main').innerText()
ok('홈 오늘의 누락에 2-6 알람', /2-6 체위변경기록/.test(homeText), '')
await page.screenshot({ path: `${SHOT}/careon-26-alert.png` })
await page.screenshot({ path: `${ROOT}/screenshots/careon-26-alert.png` })
/* 홈의 미작성 알람을 눌러 어3 2-6으로 바로 이동 → 회차 기록 */
const alertBtn = page.locator('main button').filter({ hasText: /2-6 체위변경기록 미작성/ }).first()
await alertBtn.click()
await page.waitForTimeout(800)
ok('알람 클릭 → 2-6 이동', (await h1Of(page)) === '체위변경기록', await h1Of(page))
const who = await page.locator('main').innerText()
ok('알람 클릭 시 그 수급자(어3)', who.includes('어3'), '')
await page.getByRole('button', { name: /^(수정|작성하기)$/ }).first().click()
await page.waitForTimeout(400)
const nowH = new Date().getHours()
const dueHours = [8, 10, 12, 14, 16, 18, 20, 22].filter((h) => h <= nowH)
for (const h of dueHours) {
  const hh = String(h).padStart(2, '0')
  const cell = page.locator(`button[aria-label="${new Date().getDate()}일 ${hh}시 체위"]`).first()
  if (await cell.count()) await cell.click()
}
await page.waitForTimeout(400)
await page.getByRole('button', { name: /^저장/ }).first().click()
await page.waitForTimeout(500)
await goHome(page)
homeText = await page.locator('main').innerText()
ok('2-6 기록 후 홈 알람 해소(어3)', !/어3[\s\S]{0,40}2-6 체위변경기록/.test(homeText), '')

/* ── 모바일 390 ── */
const mctx = await browser.newContext({ viewport: { width: 390, height: 860 }, locale: 'ko-KR' })
const mp = await mctx.newPage()
mp.on('pageerror', (e) => errors.push('MOBILE ' + e.message))
await login(mp, 'staff02')
for (const [no, name] of [['2-6', '체위변경기록'], ['2-7', '야간 순찰 기록'], ['3-2', '투약기록'], ['4-1', '조리실 일일 위생점검'], ['3-3', '의료서비스제공기록']]) {
  await mp.locator('header button[title="메뉴 열기"]').first().click()
  await mp.waitForTimeout(500)
  const search = mp.locator('aside:visible input[placeholder*="메뉴 검색"]').first()
  await search.fill(no)
  await mp.waitForTimeout(300)
  await mp.locator(`aside:visible nav button[title^="${no} "]`).first().click()
  await mp.waitForTimeout(700)
  const h = (await mp.locator('h1').first().textContent())?.trim()
  const mo = await overflowOf(mp)
  ok(`모바일 ${no} ${name}`, h === name && mo.doc <= 1 && mo.bad.length === 0, `h=${h} doc=${mo.doc} ${mo.bad.join('|')}`)
}

/* ── 조리원 권한 ── */
const kctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const kp = await kctx.newPage()
kp.on('pageerror', (e) => errors.push('CHEF ' + e.message))
await login(kp, 'staff07')
await kp.waitForTimeout(600)
await kp.locator('aside button[title="4.조리실 관리 기록"]').first().click()
await kp.waitForTimeout(400)
const chefMenu = await kp.evaluate(() =>
  [...document.querySelectorAll('aside nav button[title]')].map((b) => b.getAttribute('title')).filter((t) => /^4-\d+ /.test(t)).map((t) => t.split(' ')[0]),
)
ok('조리원 메뉴는 4-1만', JSON.stringify([...new Set(chefMenu)]) === JSON.stringify(['4-1']), [...new Set(chefMenu)].join(','))
await openMenu(kp, '4-1')
const kNoAccess = (await kp.locator('main').innerText()).includes('접근 권한이 없습니다')
ok('조리원 4-1 접근', !kNoAccess, '')
const canWrite = await kp.getByRole('button', { name: /^수정$|^작성하기$/ }).count()
ok('조리원 4-1 작성 버튼', canWrite > 0, String(canWrite))

ok('콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log('\n=== SUMMARY ===')
console.log(out.filter((l) => l.startsWith('FAIL')).join('\n') || 'ALL PASS')
console.log(`${out.filter((l) => l.startsWith('PASS')).length}/${out.length} passed`)
await browser.close()
server.close()
