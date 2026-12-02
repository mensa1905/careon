import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 3-2 감염병 건강진단 · 3-3 의료서류의 입소일 기준 판정 확인
 *  - 입소일 이전·당일 = 정상, 입소일 이후 = 경고
 *  - 3-3 기본 발급일 = 입소일, 목록 카드·모달 경고, 일일현황판 연동
 */
const PORT = 8163
const BASE = `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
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

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('dialog', (d) => d.accept())
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
const body = () => page.locator('body').innerText()

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1200)

const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d + n)
  const p = (x) => String(x).padStart(2, '0')
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`
}

async function goHome() {
  await page.keyboard.press('Escape').catch(() => {})
  await page.locator('header button[title*="첫 화면"]').first().click()
  await page.waitForTimeout(900)
}
async function openMenu(q) {
  await page.keyboard.press('Escape').catch(() => {})
  const search = page.getByPlaceholder(/메뉴 검색/).first()
  await search.fill(q)
  await page.waitForTimeout(300)
  await page.locator('nav button', { hasText: q }).first().click()
  await page.waitForTimeout(700)
}
async function issueCount() {
  const t = await body()
  const m = t.match(/어긋난 기록 (\d+)건/)
  return m ? Number(m[1]) : 0
}
async function setDate(locator, value) {
  await locator.evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, value)
  await page.waitForTimeout(400)
}

/* ── 홈 기준 이슈 건수 ── */
await goHome()
const baseline = await issueCount()
ok('일일현황판 기준 이슈 건수 읽기', true, `baseline=${baseline}`)

/* ── 3-2 감염병 건강진단 ── */
await openMenu('3-2')
let t = await body()
ok('3-2 화면 열림', t.includes('감염병 건강진단'))
const am = t.match(/입소일 (\d{4}-\d{2}-\d{2}) — 입소일 이전/)
const admit = am?.[1] ?? ''
ok('3-2 입소일 안내 표시', !!admit, admit)
const before = addDays(admit, -1)
const after = addDays(admit, 1)

await page.getByRole('button', { name: /^(작성하기|수정)$/ }).first().click()
await page.waitForTimeout(700)
const date32 = page.locator('input[type="date"]').first()
const v32 = await date32.inputValue().catch(() => '')
ok('3-2 기본 검진일 = 입소일', v32 === admit, `value=${v32}`)

await setDate(date32, before)
t = await body()
ok('3-2 입소일 전날 = 경고 없음', !t.includes('이후입니다'))

await setDate(date32, admit)
t = await body()
ok('3-2 입소일 당일 = 경고 없음', !t.includes('이후입니다'))

await setDate(date32, after)
t = await body()
ok('3-2 입소일 다음날 = 경고', t.includes('이후입니다') && t.includes(admit))
await page.screenshot({ path: `${ROOT}/screenshots/admit-3-2-warn.png` })
await page.getByRole('button', { name: /^취소$/ }).first().click()
await page.waitForTimeout(500)

/* ── 3-3 의료서류 ── */
await openMenu('3-3')
t = await body()
ok('3-3 화면 열림', t.includes('진단서') && t.includes('의료서류'))

const modal = page.locator('div.fixed.inset-0')
await page.getByRole('button', { name: /서류 등록/ }).first().click()
await page.waitForTimeout(600)
const kindSel = modal.locator('select').first()
const kinds = await kindSel.locator('option').allInnerTexts()
ok('3-3 서류 종류에 건강검진표', kinds.some((k) => k.includes('건강검진')), kinds.join(' / '))
const modalDate = modal.locator('input[type="date"]').first()
const v33 = await modalDate.inputValue()
ok('3-3 기본 발급일 = 입소일', v33 === admit, `value=${v33}`)

await setDate(modalDate, after)
t = await body()
ok('3-3 입소일 이후 = 모달 경고', t.includes('이후입니다'))
await page.screenshot({ path: `${ROOT}/screenshots/admit-3-3-modal-warn.png` })
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(800)
t = await body()
ok('3-3 저장 후 목록 카드 경고', t.includes('발급일') && t.includes('이후입니다'), t.match(/발급일[^\n]*이후입니다/)?.[0] ?? '')
await page.screenshot({ path: `${ROOT}/screenshots/admit-3-3-list-warn.png` })

await goHome()
const afterSave = await issueCount()
ok('일일현황판 이슈 +1 (3-3 연동)', afterSave === baseline + 1, `${baseline} → ${afterSave}`)

/* 정상 날짜로 고치면 카드 경고·현황판 이슈가 사라지는지 */
await openMenu('3-3')
const editBtn = page.getByRole('button', { name: /^수정$/ }).first()
await editBtn.click()
await page.waitForTimeout(600)
const editDate = modal.locator('input[type="date"]').first()
await setDate(editDate, admit)
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(800)
t = await body()
ok('3-3 입소일로 수정 = 목록 카드 경고 없음', !t.includes('이후입니다'))

await goHome()
const afterFix = await issueCount()
ok('3-3 정상화 후 현황판 이슈 원복', afterFix === baseline, `${afterSave} → ${afterFix}`)

/* 테스트로 만든 3-3 행 삭제 */
await openMenu('3-3')
const del = page.getByRole('button', { name: /^삭제$/ }).first()
if (await del.count()) await del.click()
await page.waitForTimeout(600)
t = await body()
ok('테스트 3-3 행 정리', t.includes('등록된 의료서류가 없습니다'), '')

ok('콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))

await page.screenshot({ path: `${ROOT}/screenshots/admit-dates-3-2-3-3.png` })
console.log(out.join('\n'))
console.log(`\n${out.filter((x) => x.startsWith('PASS')).length}/${out.length} passed`)
await browser.close()
server.close()
