import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const PORT = 8166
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
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR' })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1200)

const targets = [
  ['3-1', '간호급여 제공기록'],
  ['3-2', '감염병 건강진단'],
  ['3-3', '진단서, 혈액검사'],
  ['3-4', '간호통합사정'],
  ['3-4-1', '낙상위험도 평가 (Huhn)'],
  ['3-4-2', '욕창위험도 평가 (Braden)'],
  ['3-4-3', '인지기능상태검사'],
  ['3-4-4', '수급자간호사정'],
  ['3-5', '간호 및 의료서비스'],
  ['3-6', '욕창발생고위험군'],
  ['3-7', '유치도뇨관 관리기록'],
  ['4-1', '주간식단표'],
  ['4-2', '일일점검(급식운영'],
  ['4-3', '식사(간식) 선호도'],
  ['4-4', '조리실 관리일지'],
  ['5-1', '물리(작업)치료 일정'],
  ['5-2', '물리(작업)치료 제공기록'],
  ['6-1', '프로그램 계획·일정'],
  ['6-2', '프로그램 제공기록'],
  ['7-1', '정기점검'],
  ['7-2', '감염병 관리'],
  ['7-3', '고충처리·노인인권'],
  ['7-4', '재해재난·비상연락망'],
  ['7-5', '시설운영일지'],
  ['9-1', '본인부담금 간편계산기'],
  ['9-2', '본인부담금 청구관리'],
  ['10-1', '시설정보설정'],
  ['12-8', '욕창예방 관리(체위변경)'],
  ['12-15', '투약관리'],
]

const fails = []
for (const [no, label] of targets) {
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(label)
  await page.waitForTimeout(220)
  const btn = page.locator('nav button:visible').filter({ hasText: label }).first()
  if (!(await btn.count())) {
    fails.push(`${no} 메뉴 없음 (${label})`)
    continue
  }
  await btn.click()
  await page.waitForTimeout(420)
  const main = await page.locator('main').innerText()
  const shown = await page.locator('main').evaluate((el) => el.querySelector('h1')?.textContent ?? '')
  if (main.includes('접근 권한이 없습니다')) fails.push(`${no} 권한 없음`)
  if (!main.trim()) fails.push(`${no} 빈 화면`)
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (ov > 0) fails.push(`${no} 가로 넘침 ${ov}px`)
  console.log(`${fails.some((f) => f.startsWith(no + ' ')) ? 'FAIL' : 'PASS'} ${no} ${label} — ${shown.slice(0, 24)}`)
}
console.log('\n실패:', fails.length ? fails.join(' | ') : '없음')
console.log('콘솔 오류:', errors.length ? errors.slice(0, 8).join(' | ') : '0건')
await browser.close()
server.close()
