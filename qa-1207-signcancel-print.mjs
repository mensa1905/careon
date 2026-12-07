import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 2026-12-07 — 서명 취소가 인쇄물(PrintDocs)에도 바로 반영되는지
 *   2-1 요양급여제공 기록지: 서명 → [주간 기록지] 인쇄 → 인쇄 레이어에 서명 이미지 1장
 *                            서명 취소 → 다시 인쇄 → 서명 이미지 0장
 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const LIBDIR = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu'
process.env.LD_LIBRARY_PATH = [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
const PORT = Number(process.env.PORT ?? 8445)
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
const LIVE = !!process.env.LIVE
if (LIVE) server.close()
else await new Promise((r) => server.listen(PORT, '127.0.0.1', r))
const BASE = LIVE ? 'https://mensa1905.github.io/careon/' : `http://127.0.0.1:${PORT}/careon/`

let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  if (c) pass++
  else fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
page.on('dialog', async (d) => d.accept())

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const lid = page.getByLabel('아이디', { exact: true })
if (await lid.count()) {
  await lid.fill(process.env.QA_USER ?? 'staff01')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1800)
}
const ack = page.getByRole('button', { name: /^확인$/ })
if (await ack.count()) await ack.first().click()

const search = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
await search.fill('2-1')
await page.waitForTimeout(400)
await page.locator('nav:visible button').filter({ hasText: '요양급여제공' }).first().click()
await page.waitForTimeout(1500)

const cell = page.locator('td.c-writer [data-rec-sign]').filter({ has: page.locator('[data-sign-now]') }).first()
const key = await cell.getAttribute('data-rec-sign')
ok('P① 2-1 서명 칸', !!key, key ?? '')
await cell.locator('[data-sign-now]').first().click()
await page.waitForTimeout(700)
const stamp = page.getByRole('button', { name: /내 등록 서명으로 서명/ }).first()
if (await stamp.count()) {
  await stamp.click()
  await page.waitForTimeout(700)
}
ok('P② 서명 들어감', (await page.locator(`[data-rec-sign="${key}"]`).getAttribute('data-signers')) === '1')

const printImgs = async () => {
  await page.getByRole('button', { name: /주간 기록지/ }).first().click()
  await page.waitForTimeout(4000)
  return page.evaluate(() => document.querySelectorAll('.print-layer img').length)
}
const before = await printImgs()
ok('P③ 인쇄물에 서명 이미지', before === 1, `${before}장`)
await page.emulateMedia({ media: 'print' })
await page.screenshot({ path: '/workspace/downloads/careon-sign-cancel-15-print-signed.png' })
await page.emulateMedia({ media: 'screen' })
await page.waitForTimeout(500)

await page.locator(`[data-rec-sign="${key}"] [data-cancel-sign="sign"]`).first().click({ force: true })
await page.waitForTimeout(900)
ok('P④ 서명 취소', (await page.locator(`[data-rec-sign="${key}"]`).getAttribute('data-signers')) === '0')
const after = await printImgs()
ok('P⑤ 인쇄물에서도 서명 사라짐', after === 0, `${after}장`)
await page.emulateMedia({ media: 'print' })
await page.screenshot({ path: '/workspace/downloads/careon-sign-cancel-16-print-canceled.png' })

console.log(`\n— 인쇄 반영 ${pass} 통과 / ${fail} 실패`)
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
