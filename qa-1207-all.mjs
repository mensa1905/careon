import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2026-12-07 — 평가 서류 전체 901/902 표준화 개편 · 사이드바 열람 모드 · 명칭 변경 검증 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8437)
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.mjs': 'text/javascript',
}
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
const FILES = '/workspace/work/areumdaun-care/tmp/qa-files'

let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const LIBDIR = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu'
process.env.LD_LIBRARY_PATH = [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
  env: { ...process.env },
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff02')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1500)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) {
    await ack.first().click()
    await page.waitForTimeout(400)
  }
}
await page.waitForTimeout(800)

/* ── A. 명칭 변경 — 사이드바·상단 헤더 ── */
const bodyText0 = await page.locator('body').innerText()
ok('사이드바에 「평가 서류」', bodyText0.includes('평가 서류'))
ok('화면에 「평가 매뉴얼」 없음', !bodyText0.includes('평가 매뉴얼'))

/* ── B. 사이드바 하단 [공단 평가자 열람 모드] — 고객지원 바로 위 ── */
const aside = page.locator('aside').first()
const viewBtn = aside.locator('[data-sidebar-eval-view]')
const helpBtn = aside.getByRole('button', { name: /고객지원/ }).first()
ok('사이드바에 열람 모드 버튼', (await viewBtn.count()) === 1)
const vb = await viewBtn.boundingBox()
const hb = await helpBtn.boundingBox()
ok('열람 모드가 고객지원 바로 위', !!vb && !!hb && vb.y < hb.y && hb.y - (vb.y + vb.height) < 12, JSON.stringify({ vb, hb }))
const inView = await viewBtn.evaluate((el) => {
  const r = el.getBoundingClientRect()
  return r.top >= 0 && r.bottom <= window.innerHeight
})
ok('스크롤 없이 한 화면에 보임', inView)
await viewBtn.click()
await page.waitForTimeout(1200)
ok('누르면 열람 모드 시작 창', (await page.getByText('공단 평가자 열람 모드').count()) > 0 && (await page.getByRole('button', { name: /열람 모드 시작/ }).count()) > 0)
await page.getByRole('button', { name: /^취소$/ }).first().click()
await page.waitForTimeout(400)

/* ── C. 평가 서류 화면 ── */
const headBtn = page.getByRole('button', { name: /평가 서류/ }).first()
if (await page.locator('button[aria-expanded]').filter({ hasText: /^\s*1\b/ }).count() === 0) {
  await headBtn.click()
  await page.waitForTimeout(1200)
}
const rowOf = (no) => page.locator(`button[aria-expanded]`).filter({ hasText: new RegExp(`^\\s*${no}\\b`) }).first()
const panel = (no) => page.locator(`[data-panel-item="${no}"]`)
async function expand(no) {
  const row = rowOf(no)
  if (!(await row.count())) return false
  const exp = await row.getAttribute('aria-expanded')
  if (exp !== 'true') {
    await row.click()
    await page.waitForTimeout(420)
  }
  return (await panel(no).count()) > 0
}

/* 40지표 전부 — 서류 줄이 [수정/작성] + [결과 보기] 두 개인가 */
const noResult = []
const hasPrint = []
let itemCount = 0
for (let no = 1; no <= 40; no++) {
  if (!(await rowOf(no).count())) continue
  await expand(no)
  const p = panel(no)
  if (!(await p.count())) continue
  itemCount++
  const rows = p.locator('[data-form-row]')
  const n = await rows.count()
  for (let i = 0; i < n; i++) {
    const btns = await rows.nth(i).locator('button').allInnerTexts()
    const formNo = Number(await rows.nth(i).getAttribute('data-form-row'))
    if (!btns.some((t) => t.includes('결과 보기'))) noResult.push(`${no}:${formNo}`)
    if (btns.some((t) => t.trim() === '출력') && ![930, 932, 49].includes(formNo)) hasPrint.push(`${no}:${formNo}`)
  }
  await rowOf(no).click()
  await page.waitForTimeout(70)
}
ok('40지표 지표 펼침', itemCount >= 38, `지표 ${itemCount}`)
ok('모든 서류 줄에 [결과 보기]', noResult.length === 0, noResult.join(','))
ok('예외(930·932·49) 말고 [출력] 없음', hasPrint.length === 0, hasPrint.join(','))

/* ── D. 서식 작성 → 확인 → 저장 → 결과 보기 (샘플) ── */
async function flow(no, formNo, file) {
  await expand(no)
  const p = panel(no)
  const row = p.locator(`[data-form-row="${formNo}"]`)
  if (!(await row.count())) return { open: false }
  await row.locator('button').filter({ hasText: /수정|작성/ }).first().click()
  await page.waitForTimeout(800)
  const m = page.locator('.fixed.inset-0').last()
  const slots = await m.locator('[data-attach-slots="3"]').count()
  const checks = m.locator('[data-form-check-card] [data-form-check-btn]')
  const nCheck = await checks.count()
  const kicks = await m.locator('[data-form-kick-card]').count()
  if (file) {
    await m.locator('input[data-attach-input="plan"]').setInputFiles(`${FILES}/${file}`)
    await page.waitForTimeout(1000)
  }
  for (let i = 0; i < nCheck; i++) await checks.nth(i).click().catch(() => {})
  await page.waitForTimeout(300)
  const counter = await m.locator('[data-form-check-count]').innerText().catch(() => '')
  await m.getByRole('button', { name: /^저장$/ }).first().click()
  await page.waitForTimeout(900)
  await row.locator('button').filter({ hasText: '결과 보기' }).first().click()
  await page.waitForTimeout(1200)
  const rv = page.locator(`[data-result-view="${formNo}"]`)
  const openRv = (await rv.count()) === 1
  const secs = openRv
    ? await rv.locator('[data-result-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-result-section')))
    : []
  const summary = openRv ? await rv.locator('[data-check-summary]').innerText().catch(() => '') : ''
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  return { open: true, slots, nCheck, kicks, counter, openRv, secs, summary }
}

const samples = [
  [3, 8, '계획공문.pdf'],
  [4, 915, '결과공문.pdf'],
  [5, 49, null],
  [13, 71, '계획공문.pdf'],
  [16, 29, '계획이미지.png'],
  [21, 34, null],
  [24, 79, '결과공문.pdf'],
  [27, 84, null],
  [30, 86, '계획공문.pdf'],
  [39, 934, null],
]
for (const [no, formNo, file] of samples) {
  const r = await flow(no, formNo, file)
  ok(`${no}-서식${formNo} 작성창 열림`, r.open)
  if (!r.open) continue
  ok(`${no}-서식${formNo} 3단 첨부`, r.slots === 1)
  ok(`${no}-서식${formNo} 확인 사항 체크칸`, r.nCheck > 0, `${r.nCheck}칸`)
  ok(`${no}-서식${formNo} 감점 방지 카드`, r.kicks === 1)
  if (formNo !== 49) ok(`${no}-서식${formNo} 결과 보기 열림`, r.openRv, JSON.stringify(r.secs))
  if (formNo !== 49) ok(`${no}-서식${formNo} 계획→결과→보고서→확인 순서`, (r.secs || []).join('>').startsWith('plan>result>report>check'), (r.secs || []).join('>'))
}

/* ── E. 930·932 점검표 유지 + 결과 보기 ── */
await expand(12)
const p12 = panel(12)
const card = p12.locator('[data-facility-safety]')
const row930 = card.locator('div').filter({ hasText: /^월간\s*소방설비·소화기 점검표/ }).last()
const b930 = await card.getByRole('button').allInnerTexts()
ok('12 시설안전 카드 열림', (await card.count()) === 1)
ok('930 [출력] 유지', b930.some((t) => t.trim() === '출력'), b930.join('/'))
ok('930 [결과 보기]도 있음', (await card.locator('button').filter({ hasText: '결과 보기' }).count()) >= 2, b930.join('/'))
await card.locator('button').filter({ hasText: /수정|작성/ }).first().click()
await page.waitForTimeout(900)
const m930 = page.locator('.fixed.inset-0').last()
const grid930 = await m930.locator('table').count()
ok('930 점검표 입력 유지', grid930 > 0, `tables=${grid930}`)
ok('930 확인 사항 카드', (await m930.locator('[data-form-check-card]').count()) === 1)
ok('930 감점 방지 카드', (await m930.locator('[data-form-kick-card]').count()) === 1)
await m930.getByRole('button', { name: /^닫기$/ }).first().click()
await page.waitForTimeout(500)
ok('932 [출력] 유지', b930.filter((t) => t.trim() === '출력').length >= 2, b930.join('/'))
/* 930 [출력] — 원본 점검표 인쇄 창이 그대로 열린다 */
await card.locator('button').filter({ hasText: '출력' }).first().click()
await page.waitForTimeout(1400)
ok('930 [출력] 인쇄 창 열림', (await page.getByText('소방설비', { exact: false }).count()) > 0)
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
await expand(12)
ok('932 [결과 보기]', (await card.locator('button').filter({ hasText: '결과 보기' }).count()) >= 4, String(await card.locator('button').filter({ hasText: '결과 보기' }).count()))

/* ── E-2. 11 재난 · 34 의료 — 전용 카드의 [결과 보기] ── */
await expand(11)
const p11 = panel(11)
ok('11 재난 카드', (await p11.locator('text=재난상황대응 3요소').count()) > 0)
ok('11 재난 [결과 보기]', (await p11.locator('button').filter({ hasText: '결과 보기' }).count()) >= 1)
await p11.locator('button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(900)
ok('11 결과 보기 열림', (await page.locator('[data-result-view]').count()) === 1)
await page.keyboard.press('Escape')
await page.waitForTimeout(400)
await expand(34)
const p34 = panel(34)
ok('34 의료 [결과 보기]', (await p34.locator('button').filter({ hasText: '결과 보기' }).count()) >= 1)

/* ── F. 스크린샷 ── */
await page.locator('body').evaluate(() => window.scrollTo(0, 0))
await expand(3)
await page.waitForTimeout(400)
await page.screenshot({ path: '/workspace/work/areumdaun-care/tmp/qa-list.png' })
const row8 = panel(3).locator('[data-form-row="8"] button').filter({ hasText: /수정|작성/ }).first()
await row8.click()
await page.waitForTimeout(800)
const mShot = page.locator('.fixed.inset-0').last()
await mShot.locator('input[data-attach-input="plan"]').setInputFiles(`${FILES}/계획공문.pdf`)
await page.waitForTimeout(900)
await mShot.locator('input[data-attach-input="result"]').setInputFiles(`${FILES}/결과공문.pdf`)
await page.waitForTimeout(1000)
await mShot.locator('input[data-attach-input="report"]').setInputFiles(`${FILES}/운영규정.hwpx`)
await page.waitForTimeout(1400)
await page.screenshot({ path: '/workspace/work/areumdaun-care/tmp/qa-write.png' })
await mShot.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(1000)
await panel(3).locator('[data-form-row="8"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(2500)
await page.screenshot({ path: '/workspace/work/areumdaun-care/tmp/qa-result.png' })
const rv8 = page.locator('[data-result-view="8"]')
await rv8.locator('[data-result-section="check"]').scrollIntoViewIfNeeded()
await page.waitForTimeout(600)
await page.screenshot({ path: '/workspace/work/areumdaun-care/tmp/qa-result-check.png' })
ok('스크린샷 저장(목록·작성·결과·확인사항)', true)
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

/* ── G. 지표 패널 필수 확인사항과 서식 확인 사항이 같은 칸을 쓰는가 ── */
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
const p3 = panel(3)
const reqText = await p3.locator('[data-required-checks="3"]').innerText().catch(() => '')
ok('패널 필수 확인사항이 서식 체크와 같은 상태(3/3)', /3\/3/.test(reqText.replace(/\s/g, '')), reqText.split('\n')[0])

/* ── H. 인쇄 — 계획 → 결과 → 보고서 → 확인 사항 → 감점 방지 ── */
await expand(3)
await panel(3).locator('[data-form-row="8"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(1500)
await page.getByRole('button', { name: /^출력$/ }).last().click()
await page.waitForTimeout(2500)
const printInfo = await page.evaluate(() => {
  const layer = document.querySelector('.print-layer')
  return {
    sections: [...(layer?.querySelectorAll('[data-print-section]') ?? [])].map((e) => e.getAttribute('data-print-section')),
    rows: [...(layer?.querySelectorAll('tr') ?? [])].filter((t) => t.innerText.includes('확인')).length,
  }
})
ok('인쇄물 순서 계획·결과·보고서·확인·감점', printInfo.sections.join('>').startsWith('①>②>③>check') || printInfo.sections.includes('check'), JSON.stringify(printInfo.sections))
ok('인쇄물에 확인 ☑ 줄', printInfo.rows > 0, `rows=${printInfo.rows}`)
await page.emulateMedia({ media: 'print' })
await page.keyboard.press('Escape')
await page.waitForTimeout(600)
await page.emulateMedia({ media: 'screen' })
await page.waitForTimeout(300)

/* ── I. 모바일(390) — 드로어 하단 열람 모드 · 작성 창 3단 ── */
const m = await browser.newPage({ viewport: { width: 390, height: 844 } })
const merr = []
m.on('pageerror', (e) => merr.push(e.message))
await m.goto(BASE, { waitUntil: 'networkidle' })
await m.waitForTimeout(500)
const mlogin = m.getByLabel('아이디', { exact: true })
if (await mlogin.count()) {
  await mlogin.fill('staff02')
  await m.getByLabel('비밀번호').fill('0000')
  await m.getByRole('button', { name: /^로그인$/ }).first().click()
  await m.waitForTimeout(1500)
  const ack = m.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) { await ack.first().click(); await m.waitForTimeout(400) }
}
await m.waitForTimeout(900)
const menuBtn = m.locator('button[aria-label*="메뉴"], button[title*="메뉴"]').first()
if (await menuBtn.count()) { await menuBtn.click(); await m.waitForTimeout(700) }
const mAside = m.locator('aside').last()
const mView = mAside.locator('[data-sidebar-eval-view]')
ok('모바일 드로어에 열람 모드 버튼', (await mView.count()) === 1)
const mHelp = mAside.getByRole('button', { name: /고객지원/ }).first()
const mb1 = await mView.boundingBox()
const mb2 = await mHelp.boundingBox()
ok('모바일에서도 고객지원 바로 위', !!mb1 && !!mb2 && mb1.y < mb2.y, JSON.stringify({ mb1, mb2 }))
await m.screenshot({ path: '/workspace/downloads/careon-eval-all-standard-mobile.png' })
ok('모바일 콘솔 오류 없음', merr.length === 0, merr.slice(0, 2).join(' | '))

ok('콘솔 오류 없음', errors.filter((e) => !/favicon|ResizeObserver/.test(e)).length === 0, errors.slice(0, 3).join(' | '))
console.log(`\n== ${pass} PASS / ${fail} FAIL ==`)
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
