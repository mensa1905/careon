import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const PORT = 8162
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
const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
const errors = []

async function login(id) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1200 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${id}: ${m.text()}`) })
  page.on('pageerror', (e) => errors.push(`${id} PAGEERROR ${e.message}`))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.getByLabel('아이디', { exact: true }).fill(id)
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1100)
  return { ctx, page }
}

/* 요양보호사 — 2번만 보여야 한다 */
{
  const { ctx, page } = await login('staff03')
  const t = await page.locator('nav').first().innerText()
  ok('요양보호사: 요양급여 기록만', t.includes('요양급여 기록') && !t.includes('간호급여 기록') && !t.includes('조리실 관리 기록') && !t.includes('직원관리'))
  await page.locator('nav button', { hasText: '요양급여 기록' }).first().click()
  await page.waitForTimeout(400)
  ok('요양보호사: 2-1 요양급여제공 기록', (await page.locator('nav').first().innerText()).includes('요양급여제공 기록'))
  /* 직접 주소로 다른 화면을 열어도 막힌다 — 메뉴 검색으로 강제 이동 시도 */
  await page.getByPlaceholder(/메뉴 검색/).first().fill('8-11')
  await page.waitForTimeout(300)
  ok('요양보호사: 메뉴 검색에도 8-11 없음', !(await page.locator('nav').first().innerText()).includes('8-11'))
  await ctx.close()
}

/* 조리원 — 4번 조리실만 */
{
  const { ctx, page } = await login('staff07')
  const t = await page.locator('nav').first().innerText()
  ok('조리원: 조리실 기록만', t.includes('조리실 관리 기록') && !t.includes('간호급여 기록') && !t.includes('수급자관리'))
  await page.getByPlaceholder(/메뉴 검색/).first().fill('조리실 관리일지')
  await page.waitForTimeout(300)
  await page.locator('nav button', { hasText: '조리실 관리일지' }).first().click()
  await page.waitForTimeout(800)
  const b = await page.locator('body').innerText()
  ok('조리원: 4-4 조리실 관리일지 열림', b.includes('조리실 관리일지') && b.includes('냉장고'))
  await page.screenshot({ path: `${OUT}/desktop-4-4-kitchen.png` })
  /* 권한 없는 화면 직접 이동 차단 — 3-2 화면 키로 강제 진입 시도(해시는 없으므로 store go 호출 불가) 생략 */
  await ctx.close()
}

/* 대표 — 화면별 스크린샷 + 가로 넘침 */
{
  const { ctx, page } = await login('staff02')
  const shots = [
    ['3-2 감염병 건강진단', '감염병 건강진단', 'desktop-3-2'],
    ['3-3 의료서류', '각종 의료서류', 'desktop-3-3'],
    ['3-4-2 욕창위험도', '욕창위험도 평가 (Braden)', 'desktop-3-4-2'],
    ['3-6 욕창관찰', '욕창발생고위험군', 'desktop-3-6'],
    ['3-7 유치도뇨관', '유치도뇨관 관리기록', 'desktop-3-7'],
    ['1-1-2', '1-1-2', 'desktop-1-1-2'],
    ['8-3', '8-3', 'desktop-8-3'],
  ]
  for (const [name, q, file] of shots) {
    await page.getByPlaceholder(/메뉴 검색/).first().fill(q)
    await page.waitForTimeout(350)
    await page.locator('nav button', { hasText: q }).first().click()
    await page.waitForTimeout(900)
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    ok(`데스크톱 가로 넘침 0 · ${name}`, ov <= 0, `${ov}px`)
    await page.screenshot({ path: `${OUT}/${file}.png` })
  }
  await ctx.close()
}

/* 모바일 390 — 신규 화면 넘침·오류 */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR' })
  const page = await ctx.newPage()
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`mobile: ${m.text()}`) })
  page.on('pageerror', (e) => errors.push(`mobile PAGEERROR ${e.message}`))
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.getByLabel('아이디', { exact: true }).fill('staff02')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1100)
  for (const [name, q, file] of [
    ['3-2', '감염병 건강진단', 'mobile-3-2'],
    ['3-7', '유치도뇨관 관리기록', 'mobile-3-7'],
    ['1-1-2', '1-1-2', 'mobile-1-1-2'],
  ]) {
    await page.getByTitle('메뉴 열기').click()
    await page.waitForTimeout(350)
    await page.getByPlaceholder(/메뉴 검색/).last().fill(q)
    await page.waitForTimeout(300)
    await page.locator('nav button', { hasText: q }).last().click()
    await page.waitForTimeout(900)
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    ok(`모바일 가로 넘침 0 · ${name}`, ov <= 0, `${ov}px`)
    await page.screenshot({ path: `${OUT}/${file}.png` })
  }
  await ctx.close()
}

console.log(out.join('\n'))
console.log('\n콘솔 오류:', errors.length ? errors.join(' | ') : '0건')
await browser.close()
server.close()
