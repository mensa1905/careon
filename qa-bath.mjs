import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2-1 요양급여제공 기록 — 목욕 기록(방법·시간·보조자·특이사항)과 인쇄 확인 */
const LIVE = process.env.LIVE === '1'
const PORT = 8159
const BASE = LIVE ? 'https://mensa1905.github.io/careon/' : `http://127.0.0.1:${PORT}/careon/`
const ROOT = '/workspace/work/areumdaun-care'
const OUT = LIVE ? `${ROOT}/screenshots/binder-v2/live` : `${ROOT}/screenshots/binder-v2`
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const server = LIVE
  ? null
  : createServer(async (req, res) => {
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
if (server) await new Promise((r) => server.listen(PORT, '127.0.0.1', r))

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'ko-KR' })).newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
const out = []
const ok = (n, c, x = '') => out.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(900)

/* 2-1 열기 */
const search = page.locator('aside input[placeholder*="메뉴 검색"]:visible').first()
await search.fill('2-1')
await page.waitForTimeout(350)
await page.locator('aside nav button[title^="2-1 "]').first().click()
await page.waitForTimeout(900)
await search.fill('')

/* 보기 모드에서는 입력칸이 잠겨 있으므로 [수정]으로 편집을 연다 */
await page.getByRole('button', { name: /^수정$/ }).first().click()
await page.waitForTimeout(600)
const text = await page.locator('main').innerText()
ok('2-1 목욕 기록 카드', text.includes('목욕 기록') && text.includes('전신입욕'))
ok('목욕 요일 표시', text.includes('목욕일'))

/* 목욕 상세 입력 — 오늘 칸에 방법·시간·보조자 */
const card = page.locator('div', { has: page.locator('h3, div', { hasText: '목욕 기록' }) }).first()
const methodSel = page.getByLabel(/목욕 방법$/).first()
ok('방법 선택 칸', (await methodSel.count()) > 0)
await methodSel.selectOption('샤워')
await page.waitForTimeout(400)
const timeInput = page.getByLabel(/목욕 시간$/).first()
await timeInput.fill('14:30')
await page.waitForTimeout(300)
const helperInput = page.getByLabel(/목욕 보조자$/).first()
await helperInput.fill('직4')
await page.waitForTimeout(600)

const saved = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('areumdaun-care-v26') ?? '{}')
  const keys = Object.keys(s.care ?? {}).filter((k) => k.startsWith('어2|'))
  const rows = keys.map((k) => ({ k, ...s.care[k].texts })).filter((r) => r.bathMethod || r.bathTime)
  return rows.slice(0, 2)
})
ok('목욕 방법·시간 저장', saved.length > 0 && saved[0].bathMethod === '샤워', JSON.stringify(saved[0] ?? {}))

await page.screenshot({ path: `${OUT}/20-care-bath.png` })

/* 인쇄 — 목욕 칸에 ✓(샤워 14:30) */
await page.getByRole('button', { name: /주간 기록지/ }).first().click()
await page.waitForTimeout(900)
const printText = await page.locator('.print-layer').innerText()
ok('인쇄 목욕 칸 표기', /✓ \(샤워 14:30 직4?\)/.test(printText) || printText.includes('샤워 14:30'), '')
ok('인쇄 목욕 상세표', printText.includes('목욕 기록 상세'))
await page.screenshot({ path: `${OUT}/21-care-bath-print.png` })

ok('콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(out.join('\n'))
await browser.close()
if (server) server.close()
