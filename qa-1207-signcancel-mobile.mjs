import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 모바일(390×844) — 모든 서명 화면에서 [서명 취소]가 겹치지 않고 눌리는지 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const LIBDIR = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu'
process.env.LD_LIBRARY_PATH = [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
const PORT = Number(process.env.PORT ?? 8442)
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
const shots = '/workspace/downloads/careon-sign-cancel-m'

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
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const page = await ctx.newPage()
page.on('dialog', async (d) => d.accept())
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

async function login(id) {
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  const lid = page.getByLabel('아이디', { exact: true })
  if (await lid.count()) {
    await lid.fill(id)
    await page.getByLabel('비밀번호').fill('0000')
    await page.getByRole('button', { name: /^로그인$/ }).first().click()
    await page.waitForTimeout(1800)
  }
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) await ack.first().click()
  await page.waitForTimeout(600)
}

async function openMenu(label, no) {
  const burger = page.getByTitle('메뉴 열기')
  if (await burger.count()) {
    await burger.click()
    await page.waitForTimeout(600)
  }
  const search = page.locator('input[placeholder*="메뉴 검색"]:visible').first()
  if (await search.count()) {
    await search.fill(no)
    await page.waitForTimeout(500)
  }
  const hit = page.locator('nav:visible button').filter({ hasText: label }).first()
  if (await hit.count()) {
    await hit.click()
    await page.waitForTimeout(1400)
    return true
  }
  return false
}

await login('staff01')

/* ① 2-1 요양기록지 — 모바일 표의 서명 칸 + 취소 버튼 */
const careOk = await openMenu('요양급여제공 기록', '2-1')
ok('M①-1 2-1 열기', careOk)
const cell2 = page.locator('td.c-writer [data-rec-sign]').filter({ has: page.locator('[data-sign-now]') }).first()
if (await cell2.count()) {
  const key = await cell2.getAttribute('data-rec-sign')
  await cell2.locator('[data-sign-now]').first().click()
  await page.waitForTimeout(800)
  const stamp = page.getByRole('button', { name: /내 등록 서명으로 서명/ }).first()
  if (await stamp.count()) {
    await stamp.click()
    await page.waitForTimeout(800)
  }
  const el = page.locator(`[data-rec-sign="${key}"]`)
  await el.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  const cancel = el.locator('[data-cancel-sign="sign"]')
  ok('M①-2 모바일 2-1 취소 버튼', (await cancel.count()) === 1)
  const b = await cancel.boundingBox()
  ok('M①-3 취소 버튼 터치 크기', !!b && b.width >= 14 && b.height >= 14, b ? `${Math.round(b.width)}×${Math.round(b.height)}` : 'none')
  await page.screenshot({ path: `${shots}-01-care21-signed.png` })
  await cancel.click()
  await page.waitForTimeout(700)
  ok('M①-4 모바일 2-1 취소', (await el.getAttribute('data-signers')) === '0')
  await page.screenshot({ path: `${shots}-02-care21-canceled.png` })
} else {
  ok('M①-2 모바일 2-1 취소 버튼', false, '서명 칸 없음')
}

/* ② 결재란 — 모바일 결재 창 */
await openMenu('근무일정표', '5-2')
await page.waitForTimeout(700)
const docBtn = page.getByRole('button', { name: /결재·서명/ }).first()
if (await docBtn.count()) {
  await docBtn.click()
  await page.waitForTimeout(800)
  const ap = page.locator('[data-doc-approval]').last()
  const now = ap.locator('[data-sign-now="staff"]').first()
  if (await now.count()) {
    await now.click()
    await page.waitForTimeout(900)
  }
  const cancelDoc = ap.locator('[data-cancel-sign="doc"]')
  ok('M②-1 모바일 결재란 취소 버튼', (await cancelDoc.count()) > 0)
  await page.screenshot({ path: `${shots}-03-docapproval.png` })
  if (await cancelDoc.count()) {
    await cancelDoc.first().click()
    await page.waitForTimeout(800)
    ok('M②-2 모바일 결재란 취소', (await ap.locator('img[alt*="서명"]').count()) === 0)
    await page.screenshot({ path: `${shots}-04-docapproval-canceled.png` })
  }
} else {
  ok('M②-1 모바일 결재란 취소 버튼', false, '[결재·서명] 없음')
}

/* ③ 3-2 투약기록 compact */
/* 결재 창을 닫고 이동 */
for (let i = 0; i < 3; i++) {
  if (!(await page.locator('[data-app-dialog]').count())) break
  const close = page.locator('[data-app-dialog] button[aria-label="닫기"]').last()
  if (await close.count()) await close.click()
  else await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
}
await openMenu('투약기록', '3-2')
await page.waitForTimeout(800)
const medCell = page.locator('[data-rec-sign^="nurse-med|"]:visible').first()
const medVisible = await medCell.count()
if (medVisible) {
  await medCell.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
}
await page.screenshot({ path: `${shots}-05-nursemed.png`, fullPage: false })
ok('M③-1 3-2 화면(서명 칸 확인)', medVisible > 0)

console.log(`\n— 모바일 결과 ${pass} 통과 / ${fail} 실패`)
if (errors.length) console.log('콘솔 오류:', errors.slice(0, 3).join(' | '))
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
