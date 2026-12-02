import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const PORT = 8161
const BASE = `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const OUT = `${ROOT}/screenshots/nurse-reorg`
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
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1200 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1000)

const body = () => page.locator('body').innerText()

/* 1) 좌측 대분류 번호·이름 */
const t1 = await body()
for (const [no, name] of [['3', '간호급여 기록'], ['4', '조리실 관리 기록'], ['5', '물리(작업)치료 기록'], ['6', '프로그램'], ['7', '안전·시설·운영 점검'], ['8', '직원관리'], ['9', '본인 부담금관리'], ['10', '기초설정 및 운영관리'], ['12', '기타']]) {
  ok(`대분류 ${no}.${name}`, new RegExp(`${no}\\s*${name.replace('(', '\\(').replace(')', '\\)')}`).test(t1))
}
await page.locator('nav button', { hasText: '조리실 관리 기록' }).first().click()
await page.waitForTimeout(400)
const t1b = await body()
ok('4번에 주간식단표(4-1)', t1b.includes('4-1') && t1b.includes('주간식단표') && t1b.includes('조리실 관리일지'))

/* 화면 이동 도우미 — 좌측 메뉴 검색 */
async function openMenu(q, expectText) {
  await page.getByPlaceholder(/메뉴 검색/).first().fill(q)
  await page.waitForTimeout(250)
  const item = page.locator('nav button', { hasText: q }).first()
  await item.click()
  await page.waitForTimeout(700)
  const t = await body()
  return t.includes(expectText)
}

/* 2) 3-2 감염병 건강진단 */
ok('3-2 감염병 건강진단 화면', await openMenu('감염병 건강진단', '감염병 건강진단 기록'))
ok('3-2 첨부 칸', (await body()).includes('건강진단서 · 결핵검진 결과서'))

/* 3) 3-3 각종 의료서류 — 등록 모달 */
ok('3-3 각종 의료서류 화면', await openMenu('각종 의료서류', '진단서, 혈액검사 결과서'))
await page.getByRole('button', { name: '서류 등록' }).click()
await page.waitForTimeout(400)
ok('3-3 서류 등록 창', (await body()).includes('의료서류 등록'))
await page.getByRole('button', { name: '취소' }).last().click()
await page.waitForTimeout(300)

/* 4) 3-4 간호통합사정 4탭 + Braden 총점 자동계산 */
ok('3-4 간호통합사정', await openMenu('간호통합사정', '낙상위험도'))
let t = await body()
ok('3-4 네 탭', ['3-4-1', '3-4-2', '3-4-3', '3-4-4'].every((n) => t.includes(n)))
ok('3-4-1 Huhn 원본 표', t.includes('Huhn의 낙상위험측정도구') && t.includes('지난7일간'))
await page.locator('button', { hasText: '욕창위험도' }).first().click()
await page.waitForTimeout(500)
t = await body()
ok('3-4-2 Braden 원본 표', t.includes('Braden Scale') && t.includes('감각인지정도'))
await page.getByRole('button', { name: /수정|작성하기/ }).first().click()
await page.waitForTimeout(400)
await page.locator('button', { hasText: '4 - 손상 없음' }).first().click()
await page.locator('button', { hasText: '4 - 거의 젖지않음' }).first().click()
await page.waitForTimeout(300)
t = await body()
ok('3-4-2 합계 자동계산(8점)', t.includes('8점 · 위험이 매우 높음'), t.match(/\d+점 · [^\n]+/)?.[0] ?? '')
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(500)
ok('3-4-2 저장 반영', (await body()).includes('8점'))

await page.locator('button', { hasText: '인지기능(K-MMSE)' }).first().click()
await page.waitForTimeout(400)
ok('3-4-3 K-MMSE 30점', (await body()).includes('측정점수 합계(30점 만점)'))

/* 5) 3-5 진료기록 */
ok('3-5 진료기록 화면', await openMenu('간호 및 의료서비스', '진료기록'))
await page.getByRole('button', { name: '진료 추가' }).click()
await page.waitForTimeout(400)
await page.getByPlaceholder(/한빛요양병원/).fill('가상병원')
await page.locator('textarea').first().fill('정기 진찰(테스트)')
await page.getByRole('button', { name: /^저장$/ }).last().click()
await page.waitForTimeout(600)
t = await body()
ok('3-5 등록 행 표시', t.includes('가상병원') && t.includes('정기 진찰'))

/* 6) 3-6 욕창 고위험군 관찰 */
ok('3-6 욕창관찰 화면', await openMenu('욕창발생고위험군', '욕창발생 고위험군 관찰 기록'))
t = await body()
ok('3-6 T177 부위 8종', ['팔꿈치', '어깨', '후두부', '발꿈치', '복숭아뼈', '천골/미골', '장골/고관절', '귀'].every((x) => t.includes(x)))
await page.getByRole('button', { name: /수정|작성하기/ }).first().click()
await page.waitForTimeout(300)
const cell = page.locator('table tbody tr').first().locator('td button').first()
await cell.click()
await page.waitForTimeout(200)
ok('3-6 칸 찍기 ○', (await cell.innerText()).includes('○'))
await page.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(400)

/* 7) 3-7 유치도뇨관 */
ok('3-7 유치도뇨관 화면', await openMenu('유치도뇨관 관리기록', '유치도뇨관 관리기록'))
ok('3-7 5주 표', (await body()).includes('URINE BAG 위치'))

/* 8) 1-1-2 두 칸 */
await page.getByPlaceholder(/메뉴 검색/).first().fill('1-1-2')
await page.waitForTimeout(300)
await page.locator('nav button', { hasText: '1-1-2' }).first().click()
await page.waitForTimeout(800)
t = await body()
ok('1-1-2 ① 인정서 칸', t.includes('① 장기요양인정서'))
ok('1-1-2 ② 이용계획서 칸', t.includes('② 표준장기요양이용계획서'))
ok('1-1-2 각각 파일 칸', t.includes('① 인정서 파일 올리기') && t.includes('② 표준이용계획서 파일 올리기'))

/* 9) 8-3 평가 점검 일정 27건 */
ok('8-3 연간 일정계획', await openMenu('8-3', '월별 중점 계획'))
t = await body()
ok('8-3 평가 점검 일정 카드', t.includes('평가 점검 일정(구글 캘린더)'))
const rowsAll = await page.locator('table tbody tr').count()
ok('8-3 전체 일정 27건 이상', rowsAll >= 27, `행 ${rowsAll}`)
await page.locator('button', { hasText: '2026' }).first().click()
await page.waitForTimeout(300)
const rows2026 = await page.locator('table tbody tr').count()
ok('8-3 2026 일정 8건', rows2026 === 8, `행 ${rows2026}`)
await page.locator('button', { hasText: '2027' }).first().click()
await page.waitForTimeout(300)
const rows2027 = await page.locator('table tbody tr').count()
ok('8-3 2027 일정 19건', rows2027 === 19, `행 ${rows2027}`)

/* 10) 평가 매뉴얼 기간 고정 */
await page.getByRole('button', { name: /평가 매뉴얼/ }).first().click()
await page.waitForTimeout(900)
t = await body()
ok('평가 기간 고정 문구', t.includes('2026.01.01 ~ 2027.12.31'))
ok('과거 연도 버튼 없음', !t.includes('2023~2025') && !t.includes('2024~2026'))
ok('직접 입력 버튼 없음', !t.includes('직접 입력'))

/* 11) 8-11 간호조무사·요양보호사·조리원 기본 잠금 */
await page.getByPlaceholder(/메뉴 검색/).first().fill('8-11')
await page.waitForTimeout(300)
await page.locator('nav button', { hasText: '8-11' }).first().click()
await page.waitForTimeout(800)
t = await body()
ok('8-11 화면', t.includes('직책별 권한 설정'))
for (const [role, wantView] of [['간호조무사', 11], ['요양보호사', 1], ['조리원', 4]]) {
  await page.locator('button', { hasText: role }).first().click()
  await page.waitForTimeout(400)
  const tt = await body()
  const m = tt.match(/열람\s*(\d+)/)
  ok(`8-11 ${role} 열람 ${wantView}건`, m ? Number(m[1]) === wantView : false, m?.[0] ?? '없음')
}

await page.screenshot({ path: `${OUT}/desktop-perms.png`, fullPage: false })
await ctx.close()

/* 모바일 390 — 3-2·3-4 화면과 가로 넘침 */
const m = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR' })).newPage()
m.on('console', (x) => { if (x.type() === 'error') errors.push('MOBILE ' + x.text()) })
m.on('pageerror', (e) => errors.push('MOBILE PAGEERROR ' + e.message))
await m.goto(BASE, { waitUntil: 'networkidle' })
await m.getByLabel('아이디', { exact: true }).fill('staff02')
await m.getByLabel('비밀번호').fill('0000')
await m.getByRole('button', { name: /^로그인$/ }).first().click()
await m.waitForTimeout(1000)
await m.getByTitle('메뉴 열기').click()
await m.waitForTimeout(400)
await m.getByPlaceholder(/메뉴 검색/).last().fill('간호통합사정')
await m.waitForTimeout(300)
await m.locator('nav button', { hasText: '간호통합사정' }).last().click()
await m.waitForTimeout(800)
const overflow = await m.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
ok('모바일 3-4 가로 넘침 0', overflow <= 0, `${overflow}px`)
await m.screenshot({ path: `${OUT}/mobile-3-4.png` })

console.log(out.join('\n'))
console.log('\n콘솔 오류:', errors.length ? errors.join(' | ') : '0건')
await browser.close()
server.close()
