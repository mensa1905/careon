import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'

/* 2026-12-07 — 라이브(mensa1905.github.io/careon) 검증: 평가 서류 표준화 · 사이드바 열람 모드 · 명칭 */
const BASE = 'https://mensa1905.github.io/careon/'
const FILES = '/workspace/work/areumdaun-care/tmp/qa-files'
let pass = 0
let fail = 0
const ok = (n, c, x = '') => {
  c ? pass++ : fail++
  console.log(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)
}
process.env.LD_LIBRARY_PATH = '/workspace/work/areumdaun-care/tmp/deblibs/x/usr/lib/x86_64-linux-gnu:' + (process.env.LD_LIBRARY_PATH || '')
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'], env: { ...process.env } })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})

await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
const login = page.getByLabel('아이디', { exact: true })
if (await login.count()) {
  await login.fill('staff02')
  await page.getByLabel('비밀번호').fill('0000')
  await page.getByRole('button', { name: /^로그인$/ }).first().click()
  await page.waitForTimeout(1800)
  const ack = page.getByRole('button', { name: /^확인$/ })
  if (await ack.count()) {
    await ack.first().click()
    await page.waitForTimeout(500)
  }
}
await page.waitForTimeout(1000)

const body = await page.locator('body').innerText()
ok('라이브 — 사이드바「평가 서류」', body.includes('평가 서류'))
ok('라이브 — 「평가 매뉴얼」 없음', !body.includes('평가 매뉴얼'))
const aside = page.locator('aside').first()
const viewBtn = aside.locator('[data-sidebar-eval-view]')
ok('라이브 — 열람 모드 단추', (await viewBtn.count()) === 1)
const vb = await viewBtn.boundingBox()
const hb = await aside.getByRole('button', { name: /고객지원/ }).first().boundingBox()
ok('라이브 — 고객지원 바로 위·스크롤 없이', !!vb && !!hb && vb.y < hb.y && vb.y + vb.height <= 1000, JSON.stringify({ vb, hb }))
await viewBtn.click()
await page.waitForTimeout(1500)
ok('라이브 — 열람 모드 시작 창', (await page.getByRole('button', { name: /열람 모드 시작/ }).count()) > 0)
await page.getByRole('button', { name: /^취소$/ }).first().click()
await page.waitForTimeout(600)

const rowOf = (no) => page.locator('button[aria-expanded]').filter({ hasText: new RegExp(`^\\s*${no}\\b`) }).first()
const panel = (no) => page.locator(`[data-panel-item="${no}"]`)
async function expand(no) {
  const r = rowOf(no)
  if (!(await r.count())) return false
  if ((await r.getAttribute('aria-expanded')) !== 'true') {
    await r.click()
    await page.waitForTimeout(450)
  }
  return (await panel(no).count()) > 0
}
if (!(await rowOf(1).count())) {
  await page.getByRole('button', { name: /평가 서류/ }).first().click()
  await page.waitForTimeout(1500)
}

const noResult = []
let items = 0
for (let no = 1; no <= 40; no++) {
  if (!(await rowOf(no).count())) continue
  await expand(no)
  if (!(await panel(no).count())) continue
  items++
  const rows = panel(no).locator('[data-form-row]')
  const n = await rows.count()
  for (let i = 0; i < n; i++) {
    const btns = await rows.nth(i).locator('button').allInnerTexts()
    if (!btns.some((t) => t.includes('결과 보기'))) noResult.push(`${no}:${await rows.nth(i).getAttribute('data-form-row')}`)
  }
  await rowOf(no).click()
  await page.waitForTimeout(60)
}
ok('라이브 — 40지표', items === 40, `지표 ${items}`)
ok('라이브 — 모든 서류 줄 [결과 보기]', noResult.length === 0, noResult.join(','))

await expand(3)
const p3 = panel(3)
await p3.locator('[data-form-row="8"] button').filter({ hasText: /수정|작성/ }).first().click()
await page.waitForTimeout(900)
const m = page.locator('.fixed.inset-0').last()
ok('라이브 — 3단 첨부', (await m.locator('[data-attach-slots="3"]').count()) === 1)
ok('라이브 — 확인 사항', (await m.locator('[data-form-check-card] [data-form-check-btn]').count()) === 3)
ok('라이브 — 감점 방지', (await m.locator('[data-form-kick-card]').count()) === 1)
await m.locator('input[data-attach-input="plan"]').first().setInputFiles(`${FILES}/계획공문.pdf`)
await page.waitForTimeout(1200)
const checks = m.locator('[data-form-check-card] [data-form-check-btn]')
const nc = await checks.count()
for (let i = 0; i < nc; i++) await checks.nth(i).click().catch(() => {})
await page.waitForTimeout(300)
ok('라이브 — 확인 3/3', /3\s*\/\s*3/.test((await m.locator('[data-form-check-count]').innerText()).replace(/\s/g, '')), await m.locator('[data-form-check-count]').innerText())
await m.getByRole('button', { name: /^저장$/ }).first().click()
await page.waitForTimeout(1200)
await p3.locator('[data-form-row="8"] button').filter({ hasText: '결과 보기' }).first().click()
await page.waitForTimeout(2500)
const rv = page.locator('[data-result-view="8"]')
ok('라이브 — 결과 보기 열림', (await rv.count()) === 1)
const secs = await rv.locator('[data-result-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-result-section')))
ok('라이브 — 계획→결과→보고서→확인→감점', secs.join('>') === 'plan>result>report>check>kick', secs.join('>'))
ok('라이브 — PDF 미리보기', (await rv.locator('[data-pdf-page]').count()) >= 1)
await page.screenshot({ path: '/workspace/downloads/careon-live-eval-standard.png' })
await page.keyboard.press('Escape')
await page.waitForTimeout(500)

/* 930·932 점검표 유지 */
await expand(12)
const fs = panel(12).locator('[data-facility-safety]')
const fsBtns = await fs.getByRole('button').allInnerTexts()
ok('라이브 — 930·932 [출력] 유지', fsBtns.filter((t) => t.trim() === '출력').length >= 2, fsBtns.join('/'))
ok('라이브 — 930·932 [결과 보기]', fsBtns.filter((t) => t.includes('결과 보기')).length >= 4, String(fsBtns.filter((t) => t.includes('결과 보기')).length))

ok('라이브 — 콘솔 오류 없음', errors.filter((e) => !/favicon|ResizeObserver/.test(e)).length === 0, errors.slice(0, 3).join(' | '))
console.log(`\n== 라이브 ${pass} PASS / ${fail} FAIL ==`)
await browser.close()
process.exit(fail ? 1 : 0)
