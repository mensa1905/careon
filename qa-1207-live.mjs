import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

/* 라이브(mensa1905.github.io/careon) — [결과 보기] 미리보기·필수 확인사항·감점 통합 검증 */
const LIBDIR = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu'
process.env.LD_LIBRARY_PATH = [LIBDIR, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')
const FILES = '/workspace/work/areumdaun-care/tmp/qa-files'
const BASE = 'https://mensa1905.github.io/careon/'
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'], env: { ...process.env } })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
const failed = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText}`))

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff01')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(2000)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) await ack.first().click()
}
await page.waitForTimeout(800)
await page.locator('aside button').filter({ hasText: '평가 매뉴얼' }).first().click()
await page.waitForTimeout(1600)
const row = page.locator('button[aria-expanded]').filter({ hasText: /^\s*1\b/ }).first()
if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click()
await page.waitForTimeout(700)
const panel = page.locator('[data-panel-item="1"]')
ok('라이브 — 필수 확인사항', (await panel.locator('[data-required-checks="1"]').count()) === 1)
ok('라이브 — 감점 방지 카드 안 통합', (await panel.locator('[data-required-checks="1"] [data-kick-inline="1"]').count()) === 1)
ok('라이브 — 별도 감점 박스 없음', (await page.locator('[data-kick-card]').count()) === 0)
ok('라이브 — 901 [결과 보기]', (await panel.locator('[data-form-row="901"] button').filter({ hasText: '결과 보기' }).count()) === 1)

await panel.locator('[data-form-row="901"] button').filter({ hasText: /수정|작성/ }).first().click()
await page.waitForTimeout(1000)
const modal = page.locator('.fixed.inset-0').last()
await modal.locator('input[data-attach-input="plan"]').setInputFiles(`${FILES}/계획공문.pdf`)
await page.waitForTimeout(1200)
await modal.locator('input[data-attach-input="result"]').setInputFiles(`${FILES}/결과공문.pdf`)
await page.waitForTimeout(2200)
await modal.locator('input[data-attach-input="report"]').setInputFiles(`${FILES}/운영규정.hwpx`)
await page.waitForTimeout(2200)
await modal.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(1600)
await panel.locator('[data-form-row="901"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(1500)
const rv = page.locator('[data-result-view="901"]')
ok('라이브 — 결과 보기 열림', (await rv.count()) === 1)
await page.waitForTimeout(8000)
const pages = await rv.locator('[data-pdf-page]').count()
ok('라이브 — PDF 5쪽 렌더(워커·서브경로)', pages === 5, `pages=${pages}`)
const txt = await rv.innerText()
ok('라이브 — 한글 안내', txt.includes('한글 파일은 시제품에서'))
ok('라이브 — 결과 보기 안에 다음 빈칸 없음', !txt.includes('다음 빈칸 채우기'))
await page.screenshot({ path: '/workspace/downloads/careon-live-result-preview.png' })
ok('라이브 — 워커 실패 없음', failed.filter((f) => /worker|pdf/i.test(f)).length === 0, failed.slice(0, 2).join(' | '))
ok('라이브 — 콘솔 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '))
console.log(`\n== ${pass} PASS / ${fail} FAIL ==`)
await browser.close()
process.exit(fail ? 1 : 0)
