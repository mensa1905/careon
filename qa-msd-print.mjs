import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

/* 근골격계 조사표 인쇄 양식 확인
 *  ① 5-5 조사표 인쇄 — 2쪽(원본 PDF 구성)
 *  ② 평가 준비 공단서식 49 — 작성 창이 원본 클릭식 양식인지 + 발급 미리보기가 2쪽인지
 */
const ROOT = '/workspace/work/areumdaun-care/docs'
const PORT = Number(process.env.PORT ?? 8402)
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
const OUT = '/workspace/downloads'
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}

const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.getByLabel('아이디', { exact: true }).fill('staff02')
await page.getByLabel('비밀번호').fill('0000')
await page.getByRole('button', { name: /^로그인$/ }).first().click()
await page.waitForTimeout(1200)

/* ① 5-5 — 조사표 작성 후 인쇄 */
await page.locator('input[placeholder*="메뉴 검색"]:visible').first().fill('5-5')
await page.waitForTimeout(300)
await page.locator('nav:visible button').filter({ hasText: '5-5' }).first().click()
await page.waitForTimeout(1000)
await page.getByLabel('직장경력 년', { exact: true }).fill('3')
await page.getByLabel('직장경력 개월', { exact: true }).fill('6')
await page.locator('[data-msd-any="yes"]').first().scrollIntoViewIfNeeded()
await page.locator('[data-msd-any="yes"]').first().click()
await page.waitForTimeout(300)
for (const [part, field, opt] of [
  ['back', 'level', '중간 통증'],
  ['back', 'period', '1~6개월 미만'],
  ['wrist', 'side', '양쪽 모두'],
]) {
  const el = page.locator(`[data-msd-part="${part}"][data-msd-field="${field}"][data-msd-opt="${opt}"]`).first()
  await el.scrollIntoViewIfNeeded()
  await el.click()
}
await page.getByRole('button', { name: /^조사표 인쇄$/ }).first().click()
await page.waitForTimeout(1200)
const layer = await page.evaluate(() => document.querySelector('.print-layer')?.innerText.replace(/\s+/g, ' ') ?? '')
ok('5-5 인쇄 — 1쪽 머리', /성 명/.test(layer) && /현 직장경력/.test(layer), layer.slice(0, 90))
ok('5-5 인쇄 — 문항 1~5', /여가 및 취미활동/.test(layer) && /육체적 부담/.test(layer))
ok('5-5 인쇄 — 2쪽 6부위 표', /통증 부위/.test(layer) && /다리\/발/.test(layer) && /지난 1주일/.test(layer))
const pages = await page.evaluate(() => document.querySelectorAll('.print-layer .print-page').length)
ok('5-5 인쇄 — A4 두 장', pages === 2, `${pages}장`)
await page.emulateMedia({ media: 'print' })
await page.waitForTimeout(400)
await page.screenshot({ path: `${OUT}/_shot-print-msd.png`, fullPage: true })
await page.emulateMedia({ media: 'screen' })

/* ② 평가 준비 공단서식 49 */
await page.evaluate(() => sessionStorage.setItem('careon-eval-open', '5'))
await page.getByRole('button', { name: /평가 매뉴얼/ }).first().click()
await page.waitForTimeout(1600)
ok('평가 매뉴얼 5번 지표 열림', (await page.getByText('근골격').count()) > 0)
/* 서류함/서식 목록에서 공단서식 49 */
const row49 = page
  .locator('div')
  .filter({ has: page.getByText('근골격계증상조사표', { exact: true }) })
  .last()
if (await row49.count()) {
  await row49.getByRole('button', { name: /작성/ }).first().click()
  await page.waitForTimeout(1200)
  const hasMsd = await page.locator('[data-msd]').count()
  ok('공단서식 49 작성 창 — 원본 클릭식 양식', hasMsd > 0)
  ok('공단서식 49 — 직원 고르기', (await page.locator('[data-msd-staff-picker]').count()) > 0)
  await page.locator('[data-msd-any="yes"]').first().scrollIntoViewIfNeeded()
  await page.locator('[data-msd-any="yes"]').first().click()
  await page.waitForTimeout(250)
  const lvl = page.locator('[data-msd-part="back"][data-msd-field="level"][data-msd-opt="심한 통증"]').first()
  await lvl.scrollIntoViewIfNeeded()
  await lvl.click()
  await page.screenshot({ path: `${OUT}/_shot-eval-49-write.png` })
  await page.getByRole('button', { name: /^저장$/ }).last().click()
  await page.waitForTimeout(1200)
  const printBtn = row49.getByRole('button', { name: /출력/ }).first()
  if (await printBtn.count()) {
    await printBtn.click()
    await page.waitForTimeout(1200)
    const layer2 = await page.evaluate(() => document.querySelector('.print-layer')?.innerText.replace(/\s+/g, ' ') ?? '')
    ok('공단서식 49 인쇄 미리보기 — 2쪽 원본', /근골격계 증상 조사표/.test(layer2) && /통증 부위/.test(layer2), layer2.slice(0, 80))
    await page.emulateMedia({ media: 'print' })
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${OUT}/_shot-print-eval49.png`, fullPage: true })
    await page.emulateMedia({ media: 'screen' })
  } else {
    ok('공단서식 49 출력 버튼', false, '버튼을 찾지 못함')
  }
} else {
  ok('평가 준비 공단서식 49 항목', false, '목록에서 찾지 못함')
}
console.log('errors:', errors.slice(0, 6))
console.log(`\n${pass} PASS / ${fail} FAIL`)
await browser.close()
server.close()
process.exit(fail ? 1 : 0)
