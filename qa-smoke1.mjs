import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const PORT = 8152
const BASE = `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon' }
const server = createServer(async (req, res) => {
  try {
    const rel = (req.url ?? '/').split('?')[0].replace(/^\/careon\/?/, '') || 'index.html'
    const body = await readFile(normalize(join(`${ROOT}/docs`, rel)))
    res.writeHead(200, { 'content-type': MIME[extname(rel)] ?? 'application/octet-stream' })
    res.end(body)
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
await page.waitForTimeout(800)

const targets = [
  '1-1 수급자 개인 편철(정보관리)',
  '1-2 대기 수급자 관리',
  '1-3 기초평가 관리',
  '1-3-1 급여제공계획',
  '1-3-2 급여제공결과평가',
  '1-4 상담일지/면담일지',
  '1-5 외출, 외박 관리',
  '1-6 가정통신문',
  '1-7 수급자 연간 현황',
  '1-8 수급자 현황 리포트',
  '1-9 수급자 외출, 외박 리포트',
  '1-10 수급자 월별 통계 리포트',
  '1-11 수급자 호전현황',
  '1-12 연계기록지',
  '1-13 입·퇴소 및 계약종료',
]
const results = []
for (const t of targets) {
  const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
  await search.fill(t.split(' ')[0])
  await page.waitForTimeout(300)
  const btn = page.locator(`aside nav button[title^="${t.split(' ')[0]} "]`).first()
  if (!(await btn.count())) { results.push(`MISSING ${t}`); continue }
  await btn.click()
  await page.waitForTimeout(650)
  const h1 = (await page.locator('main h1').first().innerText().catch(() => '')).trim()
  const len = (await page.locator('main').innerText()).length
  results.push(`${len > 200 ? 'OK ' : 'THIN'} ${t} → ${h1 || '(no h1)'} [${len}]`)
  await search.fill('')
  await page.waitForTimeout(200)
}

/* 기본정보 수정(basic) — 편철 첫 영역에서 이동 */
await page.locator('aside nav button[title^="1-1 "]').first().click()
await page.waitForTimeout(500)
await page.getByRole('button', { name: /기본정보 수정/ }).first().click()
await page.waitForTimeout(900)
const basicH1 = (await page.locator('main h1').first().innerText()).trim()
const basicTabs = await page.locator('main').innerText()
results.push(`${basicH1.includes('개인 편철') && basicTabs.includes('입소시 제공문서') ? 'OK ' : 'BAD'} 기본정보 자리내 수정 → ${basicH1}`)

console.log(results.join('\n'))
console.log('errors:', errors.length, errors.slice(0, 5).join(' | '))
await browser.close()
server.close()
