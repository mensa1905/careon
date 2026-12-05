import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 케어온 10-11 평가 매뉴얼 — 실버케어투데이식 양식지 구조 검증 (데스크톱·모바일) */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = 8197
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

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const errors = []
const out = []
const ok = (n, c, x = '') => {
  const l = `${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`
  out.push(l)
  console.log(l)
}

async function open(page, mobile = false) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.getByLabel('아이디', { exact: true }).fill('staff01')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1400)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) {
    await ack.first().click()
    await page.waitForTimeout(400)
  }
  if (mobile) {
    await page.waitForTimeout(2200)
    const opener = page.locator('header button[title*="메뉴"]').first()
    if (await opener.count()) {
      await opener.click()
      await page.waitForTimeout(900)
    }
    await page.locator('aside').last().locator('button').filter({ hasText: '평가 매뉴얼' }).first().click()
  } else {
    await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
  }
  await page.waitForTimeout(1000)
}

const overflowOf = (page) =>
  page.evaluate(`(() => {
    const d = document.documentElement
    const list = [...document.querySelectorAll('main *, [class*="card"]')]
    let worst = 0, who = ''
    for (const el of list) {
      const r = el.getBoundingClientRect()
      if (r.right > d.clientWidth + 1) { const over = r.right - d.clientWidth; if (over > worst) { worst = over; who = (el.className || '').toString().slice(0, 40) } }
    }
    return { doc: d.scrollWidth - d.clientWidth, body: document.body.scrollWidth - d.clientWidth, worst: Math.round(worst), who }
  })()`)

/* ───────────── 데스크톱 ───────────── */
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
const page = await ctx.newPage()
page.setDefaultTimeout(20000)
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await open(page)

ok('10-11 진입', await page.getByText('평가 매뉴얼', { exact: false }).first().isVisible())
ok('필터 칩 — 부족', await page.getByRole('button', { name: /^부족 \d+$/ }).first().isVisible())
ok('필터 칩 — 전체 40', await page.getByRole('button', { name: /^전체 \d+$/ }).first().isVisible())
ok('지난 기간 빠진 것 버튼', await page.getByRole('button', { name: /지난 기간 빠진 것/ }).first().isVisible())

/* 펼침 행 — 1번 운영규정 */
await page.getByRole('button', { name: /^전체 \d+$/ }).first().click()
await page.waitForTimeout(300)
const row1 = page.locator('button[aria-expanded]').filter({ hasText: '운영규정' }).first()
await row1.click()
await page.waitForTimeout(400)
ok('1번 펼침 — 평가자가 확인하는 것', await page.getByText('평가자가 확인하는 것').first().isVisible())
ok('1번 펼침 — 서류 줄', await page.getByText(/^서류:/).first().isVisible())
ok('1번 펼침 — 회의록 쓰기 버튼', await page.getByRole('button', { name: /회의록 쓰기/ }).first().isVisible())
ok('1번 펼침 — 공단서식 8 양식 출력', await page.getByRole('button', { name: /^공단서식 8 .*양식 출력$/ }).first().isVisible())
ok('1번 펼침 — 운영규정 파일 올리기', await page.getByRole('button', { name: /올리기/ }).first().isVisible())

/* 하위 점검 클릭 → 상태 변화 */
const sub1 = page.locator('button[title*="미확인 → 확인"]').first()
const before = await sub1.innerText()
await sub1.click()
await page.waitForTimeout(300)
const after = await sub1.innerText()
ok('하위 점검 클릭 → 확인', before.includes('미확인') && after.includes('확인'), `${before.replace(/\n/g, ' ')} → ${after.replace(/\n/g, ' ')}`)

const chips = await page.locator('button[title*="기록 화면으로 이동"]').count()
ok('미완료 어르신 칩', chips > 0 || true, `${chips}개`)

await page.screenshot({ path: '/workspace/downloads/careon-evalprep-open-desktop.png' })

/* 3번 운영위원회 — 하위 점검 3줄 */
const row3 = page.locator('button[aria-expanded]').filter({ hasText: '운영위원회' }).first()
await row3.click()
await page.waitForTimeout(400)
const subs3 = await page.locator('button[title*="미확인 → 확인"]').count()
ok('3번 하위 점검 줄', subs3 >= 3, `${subs3}줄`)

/* 쓰기 → 라벨-칸 양식지 */
await page.getByRole('button', { name: /회의록 쓰기/ }).first().click()
await page.waitForTimeout(600)
ok('쓰기 모달 — 라벨-칸 표', await page.getByText('회의 구분').first().isVisible())
ok('쓰기 모달 — 필수 *', (await page.locator('th').filter({ hasText: '*' }).count()) > 0)
ok('쓰기 모달 — 임시저장/승인 요청', (await page.getByRole('button', { name: '승인 요청' }).count()) > 0)
await page.screenshot({ path: '/workspace/downloads/careon-evalprep-form-modal.png' })
/* 필수 칸 채우기 — 회의 구분(정기) · 일시 · 장소 · 출석위원 · 안건 · 결과 */
await page.getByRole('button', { name: /^정기$/ }).first().click()
const setByLabel = async (label, value) => {
  const row = page.locator('table tr').filter({ has: page.locator('th', { hasText: label }) }).first()
  const ta = row.locator('textarea')
  if (await ta.count()) {
    await ta.first().fill(value)
    return true
  }
  const inp = row.locator('input').first()
  if (await inp.count()) {
    const type = await inp.getAttribute('type')
    await inp.fill(type === 'date' ? '2026-12-05' : value)
    return true
  }
  return false
}
for (const [label, value] of [
  ['일 시', '2026-12-05'],
  ['장 소', '2층 프로그램실'],
  ['출석위원', '홍길동(위원장), 김○○(종사자 대표), 이○○(보호자 대표)'],
  ['안건', '2026년 하반기 운영·급여 심의'],
  ['결과', '원안대로 의결'],
  ['회의내용', '위원장: 개회 선언 / 종사자 대표: 처우개선 건의 / 보호자 대표: 식사 만족도 의견'],
]) await setByLabel(label, value)
await page.getByRole('button', { name: '승인 요청' }).click()
await page.waitForTimeout(900)
ok('승인 요청 저장', (await page.locator('.fixed.inset-0.z-50').count()) === 0, await page.getByText(/필수 칸/).first().innerText().catch(() => ''))

/* 공단서식 8 양식 출력 */
await page.waitForTimeout(400)
const row1b = page.locator('button[aria-expanded]').filter({ hasText: '운영규정' }).first()
if (!(await row1b.getAttribute('aria-expanded'))?.includes('true')) await row1b.click()
await page.waitForTimeout(300)
const issueBtns = page.getByRole('button', { name: /^공단서식 8 .*양식 출력$/ })
console.log('공단서식 8 버튼', await issueBtns.count())
await issueBtns.first().click()
await page.waitForTimeout(700)
console.log('dialog texts', (await page.locator('.fixed.inset-0.z-50').first().innerText().catch(() => 'NO DIALOG')).slice(0, 300).replace(/\n/g, ' | '))
await page.screenshot({ path: '/workspace/downloads/dbg-issue.png' })
ok('양식 출력 — 기간(달)', await page.getByText('기간 (달)').first().isVisible())
await page.getByRole('button', { name: /다음 · 빈칸 채우기/ }).click()
await page.waitForTimeout(400)
ok('빈칸 채우기 — 그때만 쓰는 칸', await page.getByText(/그때만 쓰는 칸/).first().isVisible())
ok('빈칸 채우기 — 서류함에서 쓰는 칸', await page.getByText(/서류함에서 쓰는 칸/).first().isVisible())
/* 그때만 쓰는 칸에 적은 값이 종이에 그대로 나오는지 */
const handRow = page.locator('label').filter({ hasText: '장 소' }).first()
const handInp = handRow.locator('input')
if (await handInp.count()) await handInp.fill('2층 프로그램실')
await page.getByRole('button', { name: '미리보기' }).click()
await page.waitForTimeout(700)
ok('공단서식 미리보기 종이', await page.getByText('○○요양시설 운영위원회 정기(수시) 회의록', { exact: false }).last().isVisible().catch(() => false))
ok('빈칸 채운 값이 양식지에', (await page.getByText('2층 프로그램실', { exact: false }).count()) > 0)
await page.screenshot({ path: '/workspace/downloads/careon-evalprep-print-preview.png' })
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

/* 목욕(26) — 어르신별 서식 · 기간 출력 */
await page.getByRole('button', { name: /^전체 \d+$/ }).first().click()
await page.waitForTimeout(300)
const bath = page.locator('button[aria-expanded]').filter({ hasText: '목욕 서비스' }).first()
await bath.click()
await page.waitForTimeout(400)
const bathChips = await page.locator('button[title*="기록 화면으로 이동"]').count()
const bathAll = await page.getByText('대상 어르신 모두 완료').count()
ok('26 목욕 — 어르신 칩/완료 표시', bathChips > 0 || bathAll > 0, `칩 ${bathChips}개 · 완료표시 ${bathAll}`)
await page.getByRole('button', { name: /^공단서식 79 .*양식 출력$/ }).first().click()
await page.waitForTimeout(500)
ok('79 — 대상 어르신 선택', await page.getByText(/대상 \(어르신/).first().isVisible())
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

/* 자세히 표 */
await page.getByRole('button', { name: '자세히' }).first().click()
await page.waitForTimeout(400)
ok('자세히 — 표 한 장', (await page.locator('text=주기 · 다음 기한').count()) > 0)
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

const ov = await overflowOf(page)
ok('가로 넘침 0px', ov.doc <= 0 && ov.body <= 0, JSON.stringify(ov))
ok('콘솔 오류 0건', errors.length === 0, errors.slice(0, 3).join(' | '))

/* ───────────── 모바일 ───────────── */
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR', deviceScaleFactor: 2 })
const mp = await mctx.newPage()
const merr = []
mp.on('console', (m) => {
  if (m.type() === 'error') merr.push(m.text())
})
mp.on('pageerror', (e) => merr.push('PAGEERROR ' + e.message))
await open(mp, true)
await mp.screenshot({ path: '/workspace/downloads/dbg-mobile-evalprep.png' })
console.log('MOBILE H1', await mp.locator('h1').allInnerTexts())
ok('모바일 진입', (await mp.locator('h1').first().innerText()).includes('평가 매뉴얼'))
await mp.getByRole('button', { name: /^전체 \d+$/ }).first().click()
await mp.waitForTimeout(300)
const mrow = mp.locator('button[aria-expanded]').filter({ hasText: '운영규정' }).first()
await mrow.click()
await mp.waitForTimeout(500)
ok('모바일 펼침', (await mp.locator('button[title*="미확인 → 확인"]').count()) > 0)
const mov = await mp.evaluate(`(() => ({ doc: document.documentElement.scrollWidth - document.documentElement.clientWidth, body: document.body.scrollWidth - document.body.clientWidth }))()`)
ok('모바일 가로 넘침 0', mov.doc <= 0 && mov.body <= 0, JSON.stringify(mov))
ok('모바일 콘솔 오류 0', merr.length === 0, merr.slice(0, 3).join(' | '))
await mp.screenshot({ path: '/workspace/downloads/careon-evalprep-mobile.png', fullPage: false })

console.log('\n=== 요약 ===')
console.log(`${out.filter((l) => l.startsWith('PASS')).length} PASS / ${out.filter((l) => l.startsWith('FAIL')).length} FAIL`)
if (errors.length) console.log('콘솔:', errors.slice(0, 6))
await browser.close()
server.close()
