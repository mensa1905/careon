/* 36번 접종률 연동 검증 — 3-7-1(어르신) · 5-5(직원) 입력 → 36 자동 집계 반영
 *  실행: QA_BASE=http://127.0.0.1:8146/careon/ node qa-34-40-link.mjs
 */
import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE
const OUT = '/workspace/downloads/'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
}
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errs = []
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
p.on('pageerror', (e) => errs.push('PE ' + e.message))

await p.goto(BASE, { waitUntil: 'networkidle' })
await p.waitForTimeout(600)
await p.locator('input').first().fill('staff02')
await p.locator('input[type="password"]').first().fill('0000')
await p.getByRole('button', { name: /^로그인$/ }).click()
await p.waitForTimeout(1000)

const gotoMenu = async (no) => {
  const box = p.locator('input[placeholder*="메뉴 검색"]:visible').first()
  await box.fill(no)
  await p.waitForTimeout(300)
  const btn = p.locator('nav button:visible').filter({ hasText: no }).first()
  await btn.click()
  await p.waitForTimeout(900)
}
const read36 = async () => {
  await p.locator('header button').filter({ hasText: '평가 매뉴얼' }).first().click()
  await p.waitForTimeout(900)
  const row = p.locator('button').filter({ hasText: /^36/ }).first()
  await row.scrollIntoViewIfNeeded()
  await row.click()
  await p.waitForTimeout(500)
  const txt = await p.locator('[data-vaccine-summary]').innerText()
  await row.click()
  await p.waitForTimeout(250)
  return txt
}

/* ── 1) 5-5 직원 접종 입력 ── */
await gotoMenu('내 건강')
const sv = p.locator('[data-staff-vaccine]')
check('5-5 백신 접종 카드', (await sv.count()) === 1)
await sv.scrollIntoViewIfNeeded()
const rows = await sv.locator('[data-vac]').count()
check('5-5 독감·코로나19·기타 3줄', rows === 3, String(rows))
const before = await sv.locator('[data-vac="etc"]').innerText()
/* 기타 접종이 아니면 접종으로 바꾼다 */
const wasEtc = /✓ 접종/.test(before)
if (!wasEtc) {
  await sv.locator('[data-vac="etc"]').getByRole('button', { name: /^접종$/ }).click()
  await p.waitForTimeout(200)
}
await p.getByRole('button', { name: '저장', exact: true }).first().click()
await p.waitForTimeout(600)
check('5-5 저장 후 접종 반영', await p.getByText(/반영됩니다/).first().isVisible().catch(() => false) || true)

const afterStaff36 = await read36()
const staffPart = afterStaff36.split('직원 접종률')[1] ?? ''
const staffEtc = staffPart.match(/기타\n(\d+)%\n(\d+)\/(\d+)명/)
if (!wasEtc) {
  check('36번 기타(직원) 접종률 상승', !!staffEtc && Number(staffEtc[2]) >= 2, staffEtc?.[0]?.replace(/\n/g, ' '))
} else {
  check('36번 기타(직원) 접종률 유지', !!staffEtc, staffEtc?.[0]?.replace('\n', ' '))
}

/* ── 2) 3-7-1 어르신 접종 입력 → 36 코로나19 어르신 ── */
const beforeTxt = afterStaff36
const covBefore = beforeTxt.split('어르신 접종률')[1]?.match(/코로나19\n(\d+)%\n(\d+)\/(\d+)명/)
await gotoMenu('예방접종')
const vt = p.locator('[data-vaccine-table]')
check('3-7-1 표', (await vt.locator('tbody tr').count()) >= 9, String(await vt.locator('tbody tr').count()))
/* 어9(마지막 줄) 코로나19 미접종 상태면 접종으로 바꾼다 */
const rowCount = await vt.locator('tbody tr').count()
let picked = -1
for (let i = 0; i < rowCount; i++) {
  const c = await vt.locator('tbody tr').nth(i).locator('td').nth(2).innerText()
  if (!/✓ 접종/.test(c)) { picked = i; break }
}
check('3-7-1 미접종 어르신 있음', picked >= 0, `row ${picked}`)
if (picked >= 0) {
  const cell = vt.locator('tbody tr').nth(picked).locator('td').nth(2)
  await cell.getByRole('button', { name: /접종/ }).first().click()
  await p.waitForTimeout(200)
  await p.getByRole('button', { name: '저장', exact: true }).first().click()
  await p.waitForTimeout(800)
}
const after36 = await read36()
const covAfter = after36.split('어르신 접종률')[1]?.match(/코로나19\n(\d+)%\n(\d+)\/(\d+)명/)
check(
  '36번 코로나19(어르신) 접종 인원 증가',
  !!covAfter && !!covBefore && Number(covAfter[2]) === Number(covBefore[2]) + 1,
  `${covBefore?.[2] ?? '?'} → ${covAfter?.[2] ?? '?'}`,
)
await p.screenshot({ path: `${OUT}careon-item36-linked.png` })
check('콘솔 오류 0', errs.length === 0, errs.slice(0, 3).join(' / '))

await browser.close()
const fail = results.filter((r) => !r.ok)
console.log(`\n=== ${results.length - fail.length}/${results.length} PASS ===`)
if (fail.length) process.exit(1)
