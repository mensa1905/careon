import { chromium } from '/workspace/tools/qa/node_modules/playwright-core/index.mjs'
const BASE = process.env.QA_BASE || 'http://127.0.0.1:8811/'
const D = '/workspace/work/areumdaun-care/screenshots/multi-role'
const browser = await chromium.launch({ executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
const page = await ctx.newPage()
const errs = []
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()) })
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForTimeout(400)
await page.getByLabel('휴대폰 번호').fill('010-0000-0002')
await page.getByRole('button', { name: '로그인', exact: true }).click()
await page.waitForTimeout(800)

/* 예전(v17) 저장본을 흉내 낸다 — 단일 role · 직8·직9 포함 · workType 없음 */
const before = await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem('areumdaun-care-v18'))
  const oldRoles = { 직1: '대표', 직2: '시설장', 직3: '간호조무사', 직4: '요양보호사', 직5: '요양보호사', 직6: '요양보호사', 직7: '사회복지사', 직8: '조리원', 직9: '물리치료사' }
  raw.v = 17
  raw.staff = Object.entries(oldRoles).map(([id, role]) => ({
    id,
    name: id === '직1' ? '김병조' : id,
    role,
    birth: '1970-01-01',
    hireDate: '2020-01-01',
    phone: `010-0000-000${id.slice(1)}`,
    loginId: `staff0${id.slice(1)}`,
    contract: '근로계약 완료',
    insurance: '4대보험 가입',
    permissions: ['수급자 정보'],
    signDone: true,
    memo: '',
  }))
  raw.records['m-2-2'] = [{ id: 'old1', values: { date: '2026-11-20', author: '직8', memo: '예전 기록' } }]
  localStorage.removeItem('areumdaun-care-v18')
  localStorage.setItem('areumdaun-care-v17', JSON.stringify(raw))
  return { staff: raw.staff.length, v: raw.v }
})
console.log('주입한 예전 저장본:', JSON.stringify(before))

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(900)
const after = await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem('areumdaun-care-v18') || '{}')
  return {
    v: raw.v,
    staff: (raw.staff ?? []).map((s) => ({ id: s.id, name: s.name, roles: s.roles, role: s.role, workType: s.workType })),
  }
})
console.log('마이그레이션 결과 v:', after.v)
after.staff.forEach((s) => console.log('   ', JSON.stringify(s)))
const still17 = await page.evaluate(() => !!localStorage.getItem('areumdaun-care-v17'))
console.log('v17 키 남음:', still17)
await page.getByPlaceholder(/메뉴 검색/).fill('8-1')
await page.waitForTimeout(250)
await page.locator('nav button').filter({ hasText: /^8-1/ }).first().click()
await page.waitForTimeout(700)
const rows = await page.evaluate(() => Array.from(document.querySelectorAll('button')).map((b) => b.innerText.replace(/\n/g, ' / ')).filter((t) => /입사/.test(t)))
console.log('마이그레이션 후 8-1:', rows.length)
rows.forEach((r) => console.log('   ', r))
await page.screenshot({ path: `${D}/15-migrated-8-1.png` })
console.log('콘솔 오류:', errs.length, errs.slice(0, 5))
await browser.close()
