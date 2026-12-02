import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 통합 검증 — 1-7/1-11 합침, 10. 부가서비스 제거, 실제 동의서 본문, 계약서 약관 전문 */
const PORT = 8168
const ROOT = '/workspace/work/areumdaun-care'
const OUT = `${ROOT}/screenshots/binder-v2/live`
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const b = await readFile(normalize(join(`${ROOT}/docs`, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(b)
  } catch { res.writeHead(404); res.end('nf') }
})
await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const br = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await br.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'ko-KR' })).newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

await page.goto('https://mensa1905.github.io/careon/', { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(900)

const navTop = await page.locator('aside nav').innerText()
ok('좌측 메뉴에 10. 부가서비스 없음', !navTop.includes('부가서비스'))
await page.locator('aside nav button', { hasText: '수급자관리' }).first().click()
await page.waitForTimeout(500)
const nav = await page.locator('aside nav').innerText()
ok('좌측 메뉴에 1-11 없음', !/1-11/.test(nav))
ok('1-7 이름에 호전현황', /1-7/.test(nav) && nav.includes('호전현황'))
await page.screenshot({ path: `${OUT}/23-menu-no10.png` })

/* 1-7 탭 */
const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
await search.fill('1-7'); await page.waitForTimeout(300)
await page.locator('aside nav button[title^="1-7 "]').first().click()
await page.waitForTimeout(900)
await search.fill('')
let t = await page.locator('main').innerText()
ok('1-7 관절·욕창 탭', t.includes('관절 · 욕창 호전현황'))
await page.getByRole('button', { name: /관절 · 욕창 호전현황/ }).first().click()
await page.waitForTimeout(700)
t = await page.locator('main').innerText()
ok('호전현황 표', t.includes('욕창 호전현황') && t.includes('관절 호전현황'))
/* 관절 기록 추가 */
await page.getByLabel(/통증/).first().fill('4')
await page.getByLabel(/ROM/).first().fill('110')
await page.getByRole('button', { name: /기록 추가/ }).first().click()
await page.waitForTimeout(700)
t = await page.locator('main').innerText()
ok('관절 기록 저장', t.includes('통증 4') && t.includes('ROM 110°'))
await page.screenshot({ path: `${OUT}/24-recovery-tab.png` })

/* 1-1-3 실제 동의서 문구 */
await search.fill('1-1-3'); await page.waitForTimeout(300)
await page.locator('aside nav button[title^="1-1-3 "]').first().click()
await page.waitForTimeout(800)
await search.fill('')
t = await page.locator('main').innerText()
const labels = ['입소 서약서', '안전사고 관련 서약서', '개인정보 수집·이용 및 제3자 제공 동의서', '월', 'CCTV 촬영(영상정보처리기기) 동의서', '수급자 제재(신체보호대) 설명서·동의서', '장기요양급여 제공 상호협력 동의서', '처방전 등 의료기록 대리수령 위임장']
ok('실제 서류 목록', labels.filter((l) => l !== '월').every((l) => t.includes(l)), labels.filter((l) => l !== '월' && !t.includes(l)).join(','))
/* 개인정보 동의서 본문 */
const priv = page.locator('main button[title*="눌러서 본문 보기"]', { hasText: '개인정보 수집·이용 및 제3자 제공 동의서' }).first()
await priv.scrollIntoViewIfNeeded()
await priv.click()
await page.waitForTimeout(500)
if (!(await page.locator('main').innerText()).includes('문서 본문')) {
  await priv.click()
  await page.waitForTimeout(600)
}
t = await page.locator('main').innerText()
ok('개인정보 본문 실물 문구', t.includes('개인정보보호법 제15조') && t.includes('제3자 제공'))
/* CCTV 본문 */
await page.locator('main button[title*="눌러서 본문 보기"]', { hasText: 'CCTV 촬영(영상정보처리기기) 동의서' }).first().click()
await page.waitForTimeout(600)
t = await page.locator('main').innerText()
ok('CCTV 본문 실물 문구', t.includes('침실 4, 조리실 1') && t.includes('폐쇄회로 CCTV'))
await page.screenshot({ path: `${OUT}/25-pledges-real.png` })

/* 1-1-1 계약서 약관 전문 */
await search.fill('1-1-1'); await page.waitForTimeout(300)
await page.locator('aside nav button[title^="1-1-1 "]').first().click()
await page.waitForTimeout(800)
t = await page.locator('main').innerText()
ok('계약서 조문 목록', t.includes('제22조') && t.includes('약관 전문 보기'))
await page.locator('summary', { hasText: '약관 전문 보기' }).first().click()
await page.waitForTimeout(500)
t = await page.locator('main').innerText()
ok('약관 전문 본문', t.includes('제1조(목적)') && t.includes('노인요양공동생활가정 표준이용약관'))
await page.screenshot({ path: `${OUT}/26-contract-terms.png` })

ok('콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(out.join('\n'))
await br.close()
server.close()
