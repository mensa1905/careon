/* 2026-12-06 — 서명 UI 2차 검증: 2-2·2-4·2-5 화면에서 일반 직원에게 이름 목록이 없고,
 * 5-2 근무일(12/01·12/04)에만 서명 버튼이 보이는지 확인한다. */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8253)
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
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

let pass = 0, fail = 0
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`) }

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.getByLabel('아이디', { exact: true }).fill('staff06')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1400)

async function open(q, text) {
  await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill(q)
  await page.waitForTimeout(320)
  await page.locator('nav:visible button').filter({ hasText: text }).first().click()
  await page.waitForTimeout(900)
}

/* 서명 칸 안의 이름 버튼(작성자 선택)이 있는지 — 서명 칸 기준으로만 본다 */
const nameButtonsInSignArea = () =>
  page.evaluate(() => {
    const names = ['김병조', '이상훈', '김미숙', '이영자', '박선미', '한정희']
    const areas = [...document.querySelectorAll('[data-rec-sign]')]
    const hit = []
    areas.forEach((a) => a.querySelectorAll('button').forEach((b) => {
      const t = (b.textContent ?? '').trim()
      if (names.some((n) => t.includes(n))) hit.push(t)
    }))
    return hit
  })

const visibleSignBtns = () =>
  page.evaluate(() => [...document.querySelectorAll('[data-sign-now]')].filter((b) => !!(b.offsetWidth || b.offsetHeight)).length)

for (const [q, text, label] of [['2-2', '2-2', '식이형태 및 섭취량'], ['2-4', '2-4', '배설관찰기록'], ['2-5', '2-5', '목욕기록']]) {
  await open(q, text)
  const names = await nameButtonsInSignArea()
  ok(`${q} ${label} — 서명 칸 안 다른 직원 이름 버튼`, names.length === 0, names.join(','))
  const n = await visibleSignBtns()
  /* 2-2·2-4는 7일 모두 칸이 있고, 2-5는 목욕한 날만 줄이 있다 — 어느 쪽이든 근무일(2일)을 넘지 않아야 한다 */
  ok(`${q} ${label} — 보이는 서명 버튼 ≤ 근무일 2일`, n >= 1 && n <= 2, `${n}개`)
  await page.screenshot({ path: `/workspace/work/areumdaun-care/screenshots/qa-sign-${q}.png`, fullPage: false })
}

ok('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))
console.log(`\n${pass} pass · ${fail} fail`)
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
