/* 40지표 전수 회귀 — 패널 열기 · 작성 창 열기 · 콘솔 오류/넘침 확인
 * QA_PORT=8141 node qa-eval-sweep.mjs
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || `http://127.0.0.1:${process.env.QA_PORT || '8141'}/careon/`
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox', '--lang=ko-KR'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' })
const p = await ctx.newPage()
const errs = []
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
p.on('pageerror', (e) => errs.push('PE ' + e.message))
await p.goto(BASE, { waitUntil: 'networkidle' })
await p.waitForTimeout(700)
await p.locator('input').first().fill('staff01')
await p.locator('input[type="password"]').first().fill('0000')
await p.getByRole('button', { name: '로그인', exact: true }).click()
await p.waitForTimeout(900)
await p.locator('header button').filter({ hasText: '평가 매뉴얼' }).first().click()
await p.waitForTimeout(900)

const closeOverlays = async () => {
  for (const sel of ['button[aria-label="기관기호 목록 닫기"]', 'button[aria-label="기관기호 목록 열기"]']) {
    const el = p.locator(sel)
    if (await el.count()) { try { await el.first().click({ force: true, timeout: 800 }) } catch {} ; await p.waitForTimeout(120) }
  }
}
const rows = p.locator('main button[aria-expanded]')
const n = await rows.count()
let opened = 0
let overflowMax = 0
const problems = []
for (let i = 0; i < n; i++) {
  const row = rows.nth(i)
  const label = (await row.innerText()).split('\n')[0].slice(0, 40)
  const before = errs.length
  await p.keyboard.press('Escape')
  await closeOverlays()
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await p.waitForTimeout(80)
  await row.click()
  await p.waitForTimeout(220)
  const panel = p.locator('[data-panel-item]')
  if ((await panel.count()) < 1) problems.push(`${label} — 패널 없음`)
  else opened++
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  overflowMax = Math.max(overflowMax, ov)
  if (errs.length > before) problems.push(`${label} — ${errs.slice(before).join(' | ').slice(0, 120)}`)
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await p.waitForTimeout(60)
  await row.click()
  await p.waitForTimeout(120)
  await p.keyboard.press('Escape')
}
console.log(`지표 행 ${n}개 · 패널 열림 ${opened}개 · 가로 넘침 최대 ${overflowMax}px · 콘솔 오류 ${errs.length}건`)
console.log(problems.length ? '문제:\n' + problems.join('\n') : '문제 없음')

/* 주요 서식 작성 창 열기 — 렌더 오류 확인 (109·65·50·52·23·79·901) */
const target = [[1, '운영규정'], [22, '수급자 건강관리'], [24, '급여제공계획'], [25, '구강관리'], [26, '목욕'], [28, '투약'], [34, '간호'], [36, '백신']]
for (const [no, title] of target) {
  const row = p.locator('main button[aria-expanded]').filter({ hasText: new RegExp(`^${no}\\s*${title}`) }).first()
  if (!(await row.count())) { console.log(`건너뜀 ${no} ${title}`); continue }
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await p.waitForTimeout(60)
  await row.click()
  await p.waitForTimeout(250)
  const panel = p.locator(`[data-panel-item="${no}"]`)
  const btn = panel.locator('[data-form-row] button').filter({ hasText: /작성|수정/ }).first()
  if (!(await btn.count())) { console.log(`${no} ${title} — 패널에 서식 단추 없음(전용 카드)`); await row.click(); continue }
  const before = errs.length
  await closeOverlays()
  await btn.click()
  await p.waitForTimeout(500)
  const modal = p.locator('.fixed.inset-0').filter({ hasText: '지표' }).last()
  const ok = (await p.locator('[data-attach-box="eval"]').count()) > 0
  console.log(`${no} ${title} — 작성 창 ${ok ? 'OK' : '첨부칸 없음'}${errs.length > before ? ' · 오류 ' + errs.slice(before).join(' | ') : ''}`)
  await p.keyboard.press('Escape')
  await p.waitForTimeout(350)
  if (await p.locator('.fixed.inset-0').count()) { const c = p.getByRole('button', { name: '닫기', exact: true }).last(); if (await c.count()) await c.click() }
  await p.waitForTimeout(300)
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await row.click()
  await p.waitForTimeout(150)
  await p.keyboard.press('Escape')
}
console.log('최종 콘솔 오류', errs.length)
await browser.close()
